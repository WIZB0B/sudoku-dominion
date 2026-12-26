import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Swords } from 'lucide-react';
import { getCampaignLevel } from '../shared/campaignData';
import type { CampaignLevelDef, CardId, Difficulty, SkinId } from '../shared/types';
import { soundEngine } from './audio/soundEngine';
import {
  fetchCampaignProgress,
  fetchFriendsList,
  getInitialProfileSync,
  loadLocalCampaignMap,
  loadOrInitProfile,
  recordCampaignCompletion,
  refreshProfileFromCloud,
  respondToFriendRequest,
  respondToMatchInvite,
  sendDirectMatchInvite,
  sendFriendRequest,
  subscribeLobbySocial,
  updatePlayerPreferences,
  type CampaignLevelRecord,
  type FriendEntry,
  type MatchInviteRow,
  type OnlinePresenceUser,
  type PlayerProfile,
} from './services/supabaseClient';
import {
  createMultiplayerRoomInstant,
  type RoomLaunchSpec,
} from './services/multiplayerSocket';
import { TopNav, type AppScreen } from './components/TopNav';
import { HomeHub } from './components/HomeHub';
import { ClassicView } from './components/ClassicView';
import { CampaignMapView } from './components/CampaignMapView';
import { SoloGameView, type SoloGameConfig } from './components/SoloGameView';
import { MultiplayerHub } from './components/MultiplayerHub';
import { MultiplayerMatchView } from './components/MultiplayerMatchView';
import { DeckArmoryView } from './components/DeckArmoryView';
import { FriendsDrawer } from './components/FriendsDrawer';
import { ArcadeButton, ArenaBackdrop } from './components/ui/ArcadePrimitives';

export const App: React.FC = () => {
  // 0ms synchronous Frame-1 boot — zero blank screen wait!
  const [profile, setProfile] = useState<PlayerProfile>(() => {
    const p = getInitialProfileSync();
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-skin', p.selected_skin || 'obsidian');
    }
    soundEngine.setSkin(p.selected_skin || 'obsidian');
    return p;
  });

  const [skin, setSkin] = useState<SkinId>(() => profile.selected_skin || 'obsidian');
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());

  const [activeRoomSpec, setActiveRoomSpec] = useState<RoomLaunchSpec | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam && /^[A-Za-z0-9_-]{3,16}$/.test(roomParam)) {
      window.history.replaceState({}, '', window.location.pathname);
      return { roomCode: roomParam.toUpperCase() };
    }
    return null;
  });

  const [screen, setScreen] = useState<AppScreen>(() =>
    activeRoomSpec ? 'duel_room' : 'hub'
  );

  const [campaignMap, setCampaignMap] = useState<Record<number, CampaignLevelRecord>>(() =>
    loadLocalCampaignMap()
  );

  const [soloConfig, setSoloConfig] = useState<SoloGameConfig | null>(null);
  const [soloReturnScreen, setSoloReturnScreen] = useState<'hub' | 'classic' | 'campaign'>('hub');
  const [mpDefaultTab, setMpDefaultTab] = useState<'casual' | 'ranked' | 'private'>('casual');

  // Social & Live Edge Lobby Presence
  const [friendsOpen, setFriendsOpen] = useState<boolean>(false);
  const [inviteContextRoom, setInviteContextRoom] = useState<string | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<OnlinePresenceUser[]>([]);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [incomingInvite, setIncomingInvite] = useState<MatchInviteRow | null>(null);

  const socialSubRef = useRef<ReturnType<typeof subscribeLobbySocial> | null>(null);

  const applyTheme = useCallback((nextSkin: SkinId) => {
    setSkin(nextSkin);
    document.documentElement.setAttribute('data-skin', nextSkin);
    soundEngine.setSkin(nextSkin);
  }, []);

  // Background Cloud Profile, Saga Progress & Friends Hydration (never blocks UI!)
  useEffect(() => {
    let mounted = true;
    (async () => {
      const p = await loadOrInitProfile();
      if (!mounted) return;
      setProfile(p);
      if (screen !== 'solo_play') {
        applyTheme(p.selected_skin || 'obsidian');
      }

      const [camp, fl] = await Promise.all([
        fetchCampaignProgress(p.id),
        fetchFriendsList(p.id),
      ]);
      if (!mounted) return;
      setCampaignMap(camp);
      setFriends(fl);
    })();

    return () => {
      mounted = false;
    };
  }, [applyTheme]);

  // Connect immediately on Frame 1 to Edge Lobby Presence & Instant Challenge Socket!
  useEffect(() => {
    socialSubRef.current?.cleanup();
    socialSubRef.current = subscribeLobbySocial({
      profile,
      activity: 'In Lobby',
      onOnlineUsers: setOnlineUsers,
      onIncomingInvite: (inv) => {
        setIncomingInvite(inv);
        soundEngine.playSectorCapture(false);
      },
      onFriendshipsChanged: () => {
        fetchFriendsList(profile.id).then(setFriends).catch(() => {});
      },
    });
    return () => {
      socialSubRef.current?.cleanup();
    };
  }, [profile.id, profile.handle]);

  // Broadcast live activity status to online friends & contenders
  useEffect(() => {
    let label = 'In Lobby';
    if (screen === 'classic') label = 'Solo Menu';
    else if (screen === 'campaign') label = 'Saga World Map';
    else if (screen === 'armory') label = 'Deck Armory';
    else if (screen === 'solo_play') {
      label = soloConfig?.campaignLevel
        ? `Saga Lv.${soloConfig.campaignLevel.levelNumber}`
        : `Solo (${soloConfig?.difficulty ?? 'medium'})`;
    } else if (screen === 'multiplayer') label = 'PvP Arena';
    else if (screen === 'duel_room') label = `Battling (${activeRoomSpec?.roomCode ?? ''})`;

    socialSubRef.current?.updateActivity(label);
  }, [screen, soloConfig, activeRoomSpec]);

  const totalStars = useMemo(() => {
    const localSum = Object.values(campaignMap).reduce((acc, r) => acc + (r.stars || 0), 0);
    return Math.max(localSum, profile.campaign_stars || 0);
  }, [campaignMap, profile.campaign_stars]);

  const handleManualSkinChange = async (nextSkin: SkinId) => {
    applyTheme(nextSkin);
    const updated = await updatePlayerPreferences(profile, { selected_skin: nextSkin });
    setProfile(updated);
  };

  const handleUpdateDeck = async (nextDeck: CardId[]) => {
    const updated = await updatePlayerPreferences(profile, { equipped_cards: nextDeck });
    setProfile(updated);
  };

  const startClassic = (difficulty: Difficulty, customSeed?: string, customLabel?: string) => {
    const seed = customSeed ?? `classic-${crypto.randomUUID()}`;
    setSoloReturnScreen(screen === 'classic' ? 'classic' : 'hub');
    setSoloConfig({
      mode: 'classic',
      difficulty,
      seed,
      label: customLabel ?? `Solo Sudoku — ${difficulty.replace('_', ' ').toUpperCase()}`,
    });
    setScreen('solo_play');
  };

  const launchCampaignLevel = (lvl: CampaignLevelDef) => {
    applyTheme(lvl.biome);
    setSoloReturnScreen('campaign');
    setSoloConfig({
      mode: 'campaign',
      difficulty: lvl.difficulty,
      seed: lvl.seed,
      label: `Lv. ${lvl.levelNumber}: ${lvl.title} (${lvl.chapterName})`,
      campaignLevel: lvl,
    });
    setScreen('solo_play');
  };

  const handleEnterRoom = (spec: RoomLaunchSpec) => {
    setActiveRoomSpec(spec);
    setScreen('duel_room');
  };

  const handleInstantCreateRoom = (autoBot = false) => {
    const spec = createMultiplayerRoomInstant({
      queueType: 'private',
      rulesMode: 'dominion',
      difficulty: 'medium',
      cardsEnabled: true,
    });
    handleEnterRoom({ ...spec, autoBot });
  };

  /**
   * 0ms Instant Challenge: generates room code client-side, beams invite over open Edge WebSocket,
   * and immediately places challenger inside the arena room!
   */
  const handleChallengePlayer = (
    targetPlayerId: string,
    existingRoomCode?: string | null,
    targetSessionKey?: string
  ) => {
    const spec: RoomLaunchSpec = existingRoomCode
      ? {
          roomCode: existingRoomCode,
          queueType: 'private',
          rulesMode: 'dominion',
          difficulty: 'medium',
          cardsEnabled: true,
        }
      : createMultiplayerRoomInstant({
          queueType: 'private',
          rulesMode: 'dominion',
          difficulty: 'medium',
          cardsEnabled: true,
        });

    sendDirectMatchInvite({
      toPlayerId: targetPlayerId,
      toSessionKey: targetSessionKey,
      roomCode: spec.roomCode,
      mode: spec.rulesMode ?? 'dominion',
      difficulty: spec.difficulty ?? 'medium',
    });

    setFriendsOpen(false);
    handleEnterRoom(spec);
  };

  return (
    <div className="app-shell">
      <ArenaBackdrop skin={skin} />

      <TopNav
        screen={screen}
        onNavigate={(dest) => {
          if (dest !== 'solo_play') applyTheme(profile.selected_skin);
          setScreen(dest);
        }}
        skin={skin}
        onChangeSkin={handleManualSkinChange}
        muted={muted}
        onToggleMute={() => setMuted(soundEngine.toggleMute())}
        profile={profile}
        totalStars={totalStars}
        onlineCount={Math.max(1, onlineUsers.length)}
        pendingRequestsCount={friends.filter((f) => f.status === 'pending' && f.isIncoming).length}
        onOpenFriends={() => {
          setInviteContextRoom(screen === 'duel_room' ? activeRoomSpec?.roomCode ?? null : null);
          setFriendsOpen(true);
        }}
      />

      <main className="main-container">
        {screen === 'hub' && (
          <HomeHub
            profile={profile}
            campaignMap={campaignMap}
            onlineUsers={onlineUsers}
            skin={skin}
            onChangeSkin={handleManualSkinChange}
            onStartClassic={startClassic}
            onOpenCampaign={() => setScreen('campaign')}
            onPlayCampaignLevel={(lvlNum) => launchCampaignLevel(getCampaignLevel(lvlNum))}
            onOpenMultiplayer={(tab = 'casual') => {
              setMpDefaultTab(tab);
              setScreen('multiplayer');
            }}
            onInstantCreateRoom={handleInstantCreateRoom}
            onInstantJoinCode={(code) => handleEnterRoom({ roomCode: code })}
            onInstantChallenge={(u) => handleChallengePlayer(u.playerId, null, u.sessionKey)}
            onOpenArmory={() => setScreen('armory')}
          />
        )}

        {screen === 'classic' && <ClassicView onStartClassic={startClassic} />}

        {screen === 'campaign' && (
          <CampaignMapView
            campaignMap={campaignMap}
            highestUnlocked={profile.highest_level || 1}
            onSelectLevel={launchCampaignLevel}
          />
        )}

        {screen === 'armory' && (
          <DeckArmoryView
            profile={profile}
            skin={skin}
            onChangeSkin={handleManualSkinChange}
            onUpdateDeck={handleUpdateDeck}
          />
        )}

        {screen === 'solo_play' && soloConfig && (
          <SoloGameView
            config={soloConfig}
            equippedCards={profile.equipped_cards}
            onBack={() => {
              applyTheme(profile.selected_skin);
              setScreen(soloReturnScreen);
            }}
            onCampaignComplete={async (res) => {
              const { map, updatedProfile } = await recordCampaignCompletion(res);
              setCampaignMap(map);
              if (updatedProfile) setProfile(updatedProfile);
            }}
            onNextCampaignLevel={(nextNum) => launchCampaignLevel(getCampaignLevel(nextNum))}
          />
        )}

        {screen === 'multiplayer' && (
          <MultiplayerHub
            profile={profile}
            onlineUsers={onlineUsers}
            defaultTab={mpDefaultTab}
            onEnterRoom={handleEnterRoom}
            onInstantChallenge={(u) => handleChallengePlayer(u.playerId, null, u.sessionKey)}
            onOpenFriends={() => {
              setInviteContextRoom(null);
              setFriendsOpen(true);
            }}
            onOpenArmory={() => setScreen('armory')}
          />
        )}

        {screen === 'duel_room' && activeRoomSpec && (
          <MultiplayerMatchView
            launchSpec={activeRoomSpec}
            profile={profile}
            onExit={() => {
              setActiveRoomSpec(null);
              setScreen('multiplayer');
            }}
            onOpenFriendsToInvite={(code) => {
              setInviteContextRoom(code);
              setFriendsOpen(true);
            }}
            onMatchFinishedRefreshProfile={async () => {
              const fresh = await refreshProfileFromCloud(profile.id);
              if (fresh) setProfile(fresh);
            }}
          />
        )}
      </main>

      <FriendsDrawer
        open={friendsOpen}
        onClose={() => setFriendsOpen(false)}
        profile={profile}
        onlineUsers={onlineUsers}
        friends={friends}
        activeRoomToInvite={inviteContextRoom}
        onUpdateHandle={async (nextHandle) => {
          const updated = await updatePlayerPreferences(profile, { handle: nextHandle });
          setProfile(updated);
        }}
        onAddFriend={async (query) => {
          const res = await sendFriendRequest(query);
          const fl = await fetchFriendsList(profile.id);
          setFriends(fl);
          return res;
        }}
        onRespondFriend={async (friendshipId, accept) => {
          await respondToFriendRequest(friendshipId, accept);
          const fl = await fetchFriendsList(profile.id);
          setFriends(fl);
        }}
        onChallengePlayer={handleChallengePlayer}
      />

      {/* Instant Live Duel Challenge Toast */}
      {incomingInvite && (
        <div className="invite-toast" role="alertdialog" aria-label="Incoming Duel Challenge">
          <div className="arcade-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800, fontSize: '1.05rem' }}>
            <Swords size={18} color="var(--accent-primary)" />
            <span>{incomingInvite.from_handle} Challenges You!</span>
          </div>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0.4rem 0 0.85rem' }}>
            Room PIN <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>{incomingInvite.room_code}</strong> •{' '}
            {incomingInvite.mode.toUpperCase()} ({incomingInvite.difficulty})
          </p>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <ArcadeButton
              variant="gold"
              size="sm"
              shimmer
              style={{ flex: 1 }}
              onClick={() => {
                const inv = incomingInvite;
                setIncomingInvite(null);
                respondToMatchInvite(inv.id, 'accepted');
                handleEnterRoom({
                  roomCode: inv.room_code,
                  queueType: 'private',
                  rulesMode: inv.mode,
                  difficulty: inv.difficulty,
                  cardsEnabled: true,
                });
              }}
            >
              Accept Duel
            </ArcadeButton>
            <ArcadeButton
              variant="neutral"
              size="sm"
              onClick={() => {
                const inv = incomingInvite;
                setIncomingInvite(null);
                respondToMatchInvite(inv.id, 'declined');
              }}
            >
              Decline
            </ArcadeButton>
          </div>
        </div>
      )}
    </div>
  );
};
