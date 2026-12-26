import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Swords } from 'lucide-react';
import { getCampaignLevel } from '../shared/campaignData';
import type { CampaignLevelDef, CardId, Difficulty, SkinId } from '../shared/types';
import { soundEngine } from './audio/soundEngine';
import {
  fetchCampaignProgress,
  fetchFriendsList,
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
import { createMultiplayerRoom } from './services/multiplayerSocket';
import { TopNav, type AppScreen } from './components/TopNav';
import { HomeHub } from './components/HomeHub';
import { ClassicView } from './components/ClassicView';
import { CampaignMapView } from './components/CampaignMapView';
import { SoloGameView, type SoloGameConfig } from './components/SoloGameView';
import { MultiplayerHub } from './components/MultiplayerHub';
import { MultiplayerMatchView } from './components/MultiplayerMatchView';
import { FriendsDrawer } from './components/FriendsDrawer';

export const App: React.FC = () => {
  const [screen, setScreen] = useState<AppScreen>('hub');
  const [skin, setSkin] = useState<SkinId>('obsidian');
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());

  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [campaignMap, setCampaignMap] = useState<Record<number, CampaignLevelRecord>>(() =>
    loadLocalCampaignMap()
  );

  const [soloConfig, setSoloConfig] = useState<SoloGameConfig | null>(null);
  const [soloReturnScreen, setSoloReturnScreen] = useState<'hub' | 'classic' | 'campaign'>('hub');

  const [mpDefaultTab, setMpDefaultTab] = useState<'casual' | 'ranked' | 'private'>('casual');
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [autoBotOnJoin, setAutoBotOnJoin] = useState<boolean>(false);

  // Social & Realtime Presence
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

  // Boot profile, campaign progress, and ?room=CODE deep-link
  useEffect(() => {
    let mounted = true;
    (async () => {
      const p = await loadOrInitProfile();
      if (!mounted) return;
      setProfile(p);
      applyTheme(p.selected_skin || 'obsidian');

      const camp = await fetchCampaignProgress(p.id);
      if (mounted) setCampaignMap(camp);

      const fl = await fetchFriendsList(p.id);
      if (mounted) setFriends(fl);

      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room');
      if (roomParam && /^[A-Za-z0-9_-]{3,16}$/.test(roomParam)) {
        setActiveRoomCode(roomParam.toUpperCase());
        setScreen('duel_room');
        window.history.replaceState({}, '', window.location.pathname);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [applyTheme]);

  // Subscribe to Supabase Realtime Presence & Invites once profile is loaded
  useEffect(() => {
    if (!profile) return;
    socialSubRef.current?.cleanup();
    socialSubRef.current = subscribeLobbySocial({
      profile,
      activity: 'In Hub',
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
  }, [profile?.id, profile?.handle]);

  // Broadcast live activity label to online friends
  useEffect(() => {
    let label = 'In Hub';
    if (screen === 'classic') label = 'Browsing Classic';
    else if (screen === 'campaign') label = 'Campaign Atlas';
    else if (screen === 'solo_play') {
      label = soloConfig?.campaignLevel
        ? `Campaign Lv.${soloConfig.campaignLevel.levelNumber}`
        : `Classic (${soloConfig?.difficulty ?? 'medium'})`;
    } else if (screen === 'multiplayer') label = 'Multiplayer Lobby';
    else if (screen === 'duel_room') label = `In Duel (${activeRoomCode})`;

    socialSubRef.current?.updateActivity(label);
  }, [screen, soloConfig, activeRoomCode]);

  const handleManualSkinChange = async (nextSkin: SkinId) => {
    applyTheme(nextSkin);
    if (profile) {
      const updated = await updatePlayerPreferences(profile, { selected_skin: nextSkin });
      setProfile(updated);
    }
  };

  const handleUpdateDeck = async (nextDeck: CardId[]) => {
    if (!profile) return;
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
      label: customLabel ?? `Classic Sudoku — ${difficulty.replace('_', ' ').toUpperCase()}`,
    });
    setScreen('solo_play');
  };

  const launchCampaignLevel = (lvl: CampaignLevelDef) => {
    applyTheme(lvl.biome); // Automatically immerse player in the chapter's Biome visual & audio theme!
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

  const handleEnterRoom = (roomCode: string, autoBot = false) => {
    setActiveRoomCode(roomCode);
    setAutoBotOnJoin(autoBot);
    setScreen('duel_room');
  };

  const handleChallengePlayer = async (
    targetPlayerId: string,
    existingRoomCode?: string | null
  ) => {
    let roomCode = existingRoomCode;
    if (!roomCode) {
      const created = await createMultiplayerRoom({
        queueType: 'private',
        rulesMode: 'dominion',
        difficulty: 'medium',
        cardsEnabled: true,
      });
      roomCode = created.roomCode;
    }
    await sendDirectMatchInvite({
      toPlayerId: targetPlayerId,
      roomCode,
      mode: 'dominion',
      difficulty: 'medium',
    });
    setFriendsOpen(false);
    handleEnterRoom(roomCode, false);
  };

  return (
    <div className="app-shell">
      <TopNav
        screen={screen}
        onNavigate={(dest) => {
          if (profile && dest === 'hub') applyTheme(profile.selected_skin);
          setScreen(dest);
        }}
        skin={skin}
        onChangeSkin={handleManualSkinChange}
        muted={muted}
        onToggleMute={() => setMuted(soundEngine.toggleMute())}
        profile={profile}
        onlineCount={Math.max(1, onlineUsers.length)}
        pendingRequestsCount={friends.filter((f) => f.status === 'pending' && f.isIncoming).length}
        onOpenFriends={() => {
          setInviteContextRoom(screen === 'duel_room' ? activeRoomCode : null);
          setFriendsOpen(true);
        }}
      />

      <main className="main-container">
        {screen === 'hub' && profile && (
          <HomeHub
            profile={profile}
            campaignMap={campaignMap}
            skin={skin}
            onChangeSkin={handleManualSkinChange}
            onUpdateDeck={handleUpdateDeck}
            onStartClassic={(diff) => startClassic(diff)}
            onOpenCampaign={() => setScreen('campaign')}
            onPlayCampaignLevel={(lvlNum) => launchCampaignLevel(getCampaignLevel(lvlNum))}
            onOpenMultiplayer={(tab = 'casual') => {
              setMpDefaultTab(tab);
              setScreen('multiplayer');
            }}
          />
        )}

        {screen === 'classic' && <ClassicView onStartClassic={startClassic} />}

        {screen === 'campaign' && (
          <CampaignMapView
            campaignMap={campaignMap}
            highestUnlocked={profile?.highest_level ?? 1}
            onSelectLevel={launchCampaignLevel}
          />
        )}

        {screen === 'solo_play' && soloConfig && (
          <SoloGameView
            config={soloConfig}
            equippedCards={profile?.equipped_cards ?? ['sovereign_surge', 'logic_lens', 'aegis_ward']}
            onBack={() => {
              if (profile) applyTheme(profile.selected_skin);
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

        {screen === 'multiplayer' && profile && (
          <MultiplayerHub
            profile={profile}
            defaultTab={mpDefaultTab}
            onEnterRoom={handleEnterRoom}
            onOpenFriends={() => {
              setInviteContextRoom(null);
              setFriendsOpen(true);
            }}
          />
        )}

        {screen === 'duel_room' && profile && activeRoomCode && (
          <MultiplayerMatchView
            roomCode={activeRoomCode}
            autoSpawnBot={autoBotOnJoin}
            profile={profile}
            onExit={() => {
              setActiveRoomCode(null);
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

      {profile && (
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
      )}

      {/* Global Incoming Friend Challenge Toast */}
      {incomingInvite && (
        <div className="invite-toast" role="alertdialog" aria-label="Incoming Match Challenge">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 800 }}>
            <Swords size={18} color="var(--accent-primary)" />
            <span>Duel Challenge from {incomingInvite.from_handle}!</span>
          </div>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0.4rem 0 0.8rem' }}>
            Room <strong className="tabular-nums">{incomingInvite.room_code}</strong> •{' '}
            {incomingInvite.mode.toUpperCase()} ({incomingInvite.difficulty})
          </p>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              className="primary-btn"
              style={{ flex: 1, padding: '0.48rem' }}
              onClick={async () => {
                const code = incomingInvite.room_code;
                await respondToMatchInvite(incomingInvite.id, 'accepted');
                setIncomingInvite(null);
                handleEnterRoom(code, false);
              }}
            >
              Accept Duel
            </button>
            <button
              type="button"
              className="secondary-btn"
              style={{ padding: '0.48rem 0.75rem' }}
              onClick={async () => {
                await respondToMatchInvite(incomingInvite.id, 'declined');
                setIncomingInvite(null);
              }}
            >
              Decline
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
