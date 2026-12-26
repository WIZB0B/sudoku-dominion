import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Crown,
  Flame,
  Globe,
  KeyRound,
  Loader2,
  Medal,
  Send,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { validateDeck } from '../../shared/cards';
import type { Difficulty, MultiplayerRulesMode, QueueType } from '../../shared/types';
import {
  fetchLeaderboard,
  fetchRecentMatches,
  getTabSessionKey,
  type MatchHistoryRow,
  type OnlinePresenceUser,
  type PlayerProfile,
} from '../services/supabaseClient';
import {
  connectQueueSocket,
  createMultiplayerRoomInstant,
  type RoomLaunchSpec,
} from '../services/multiplayerSocket';
import {
  ArcadeButton,
  HoloBattleCard,
  SpotlightCard,
} from './ui/ArcadePrimitives';

export interface MultiplayerHubProps {
  profile: PlayerProfile;
  onlineUsers: OnlinePresenceUser[];
  defaultTab?: 'casual' | 'ranked' | 'private';
  onEnterRoom: (spec: RoomLaunchSpec) => void;
  onInstantChallenge: (user: OnlinePresenceUser) => void;
  onOpenFriends: () => void;
  onOpenArmory: () => void;
}

export const MultiplayerHub: React.FC<MultiplayerHubProps> = ({
  profile,
  onlineUsers,
  defaultTab = 'casual',
  onEnterRoom,
  onInstantChallenge,
  onOpenFriends,
  onOpenArmory,
}) => {
  const [tab, setTab] = useState<'casual' | 'ranked' | 'private'>(defaultTab);
  const [rulesMode, setRulesMode] = useState<MultiplayerRulesMode>('dominion');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [cardsEnabled, setCardsEnabled] = useState<boolean>(true);
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');

  // Matchmaking radar state
  const [queuingType, setQueuingType] = useState<'casual' | 'ranked' | null>(null);
  const [queueSeconds, setQueueSeconds] = useState<number>(0);
  const [activeInQueue, setActiveInQueue] = useState<number>(1);
  const queueHandleRef = useRef<ReturnType<typeof connectQueueSocket> | null>(null);

  // Standings & Recent Duels
  const [leaderboard, setLeaderboard] = useState<PlayerProfile[]>([]);
  const [recentMatches, setRecentMatches] = useState<MatchHistoryRow[]>([]);

  const mySessionKey = getTabSessionKey();
  const liveChallengers = onlineUsers.filter((u) => u.sessionKey !== mySessionKey);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    fetchLeaderboard(15).then(setLeaderboard).catch(() => {});
    fetchRecentMatches(8).then(setRecentMatches).catch(() => {});
  }, []);

  useEffect(() => {
    if (!queuingType) {
      setQueueSeconds(0);
      return;
    }
    const t = window.setInterval(() => setQueueSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [queuingType]);

  useEffect(() => {
    return () => {
      queueHandleRef.current?.leave();
    };
  }, []);

  const startMatchmaking = (qType: 'casual' | 'ranked') => {
    queueHandleRef.current?.leave();
    setQueuingType(qType);
    setQueueSeconds(0);

    const targetMode = qType === 'ranked' ? 'dominion' : rulesMode;
    const targetDiff = qType === 'ranked' ? 'hard' : difficulty;

    queueHandleRef.current = connectQueueSocket({
      playerId: profile.id,
      handle: profile.handle,
      mmr: profile.mmr,
      queueType: qType,
      rulesMode: targetMode,
      difficulty: targetDiff,
      onQueued: (count) => setActiveInQueue(count),
      onMatchFound: ({ roomCode, queueType, rulesMode: foundMode, difficulty: foundDiff, autoBot }) => {
        setQueuingType(null);
        queueHandleRef.current?.leave();
        queueHandleRef.current = null;
        onEnterRoom({
          roomCode,
          queueType: queueType ?? qType,
          rulesMode: foundMode ?? targetMode,
          difficulty: foundDiff ?? targetDiff,
          cardsEnabled: true,
          autoBot,
        });
      },
    });
  };

  const cancelQueue = () => {
    queueHandleRef.current?.leave();
    queueHandleRef.current = null;
    setQueuingType(null);
  };

  const handleInstantCreateRoom = (queueType: QueueType = 'private', autoBot = false) => {
    const spec = createMultiplayerRoomInstant({
      queueType,
      rulesMode,
      difficulty,
      cardsEnabled,
    });
    onEnterRoom({ ...spec, autoBot });
  };

  const rankedDeck = validateDeck(profile.equipped_cards, true);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      {/* Arena Header & Mode Switcher */}
      <SpotlightCard
        accentColor="var(--crest-cyan)"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="badge" style={{ borderColor: 'var(--crest-cyan)', color: 'var(--crest-cyan)' }}>
              <Zap size={11} /> Instant Live PvP
            </span>
            <span className="badge tabular-nums" style={{ color: 'var(--accent-secondary)' }}>
              <Crown size={11} /> {profile.rank_tier} • {profile.mmr} MMR
            </span>
          </div>
          <h1 className="arcade-title" style={{ fontSize: '1.55rem', fontWeight: 800, marginTop: '0.3rem' }}>
            PvP Battle Arena
          </h1>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <ArcadeButton
            variant={tab === 'casual' ? 'cyan' : 'neutral'}
            size="sm"
            onClick={() => setTab('casual')}
          >
            <Globe size={15} /> Casual Match
          </ArcadeButton>
          <ArcadeButton
            variant={tab === 'ranked' ? 'gold' : 'neutral'}
            size="sm"
            onClick={() => setTab('ranked')}
          >
            <Trophy size={15} /> Ranked Ladder
          </ArcadeButton>
          <ArcadeButton
            variant={tab === 'private' ? 'emerald' : 'neutral'}
            size="sm"
            onClick={() => setTab('private')}
          >
            <KeyRound size={15} /> Friend Rooms
          </ArcadeButton>
        </div>
      </SpotlightCard>

      {/* Instant Live Contenders Challenge Strip */}
      {liveChallengers.length > 0 && (
        <SpotlightCard
          accentColor="#34d399"
          style={{
            padding: '0.85rem 1.1rem',
            borderColor: 'rgba(52, 211, 153, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <span className="online-pulse-dot" />
            <span className="arcade-title" style={{ fontWeight: 800, fontSize: '0.92rem' }}>
              Players Ready in Lobby ({liveChallengers.length})
            </span>
          </div>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            {liveChallengers.slice(0, 4).map((u) => (
              <ArcadeButton
                key={u.sessionKey}
                variant="emerald"
                size="sm"
                onClick={() => onInstantChallenge(u)}
              >
                <Send size={13} /> Duel {u.handle}
              </ArcadeButton>
            ))}
          </div>
        </SpotlightCard>
      )}

      {/* Active Matchmaking Radar Banner */}
      {queuingType && (
        <SpotlightCard
          accentColor="var(--accent-primary)"
          style={{
            borderColor: 'var(--accent-primary)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <Loader2 size={26} color="var(--accent-primary)" className="spin" />
            <div>
              <div className="arcade-title" style={{ fontWeight: 800, fontSize: '1.08rem' }}>
                Scanning {queuingType.toUpperCase()} Arena... ({queueSeconds}s)
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {activeInQueue} contender(s) searching • Match locks automatically on rival connect, or spar an AI Rival right now!
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.55rem' }}>
            <ArcadeButton
              variant="gold"
              size="sm"
              onClick={() => queueHandleRef.current?.sparBotNow()}
            >
              <Bot size={15} /> Battle Rival Bot Now
            </ArcadeButton>
            <ArcadeButton variant="crimson" size="sm" onClick={cancelQueue}>
              Cancel
            </ArcadeButton>
          </div>
        </SpotlightCard>
      )}

      {/* Main Arena Staging + Trophy Standings Split */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '1.2rem',
          alignItems: 'start',
        }}
      >
        {/* TAB 1: PUBLIC CASUAL */}
        {tab === 'casual' && (
          <SpotlightCard style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge">Global Unranked Duel</span>
              <span className="badge tabular-nums">{profile.casual_wins} Wins</span>
            </div>

            <div>
              <h2 className="arcade-title" style={{ fontSize: '1.3rem', fontWeight: 800 }}>
                Casual Battle Queue
              </h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                Capture 3×3 Sectors on a shared board or race head-to-head with full Tactical Cards enabled.
              </p>
            </div>

            {/* Tactile Format Pills */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <span style={{ fontSize: '0.73rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.06em' }}>
                Battle Rules
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setRulesMode('dominion')}
                  className={`tool-btn ${rulesMode === 'dominion' ? 'active' : ''}`}
                  style={{ padding: '0.65rem 0.5rem' }}
                >
                  <span style={{ fontWeight: 800, fontSize: '0.82rem' }}>Dominion</span>
                  <span style={{ fontSize: '0.64rem', opacity: 0.85 }}>Shared 9×9 Turf War</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRulesMode('sprint')}
                  className={`tool-btn ${rulesMode === 'sprint' ? 'active' : ''}`}
                  style={{ padding: '0.65rem 0.5rem' }}
                >
                  <span style={{ fontWeight: 800, fontSize: '0.82rem' }}>Sprint Race</span>
                  <span style={{ fontSize: '0.64rem', opacity: 0.85 }}>Separate Identical Grids</span>
                </button>
              </div>
            </div>

            {/* Tactile Difficulty Pills */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <span style={{ fontSize: '0.73rem', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.06em' }}>
                Grid Grade
              </span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem' }}>
                {(
                  [
                    { id: 'easy', label: 'Easy (40)' },
                    { id: 'medium', label: 'Med (33)' },
                    { id: 'hard', label: 'Hard (28)' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDifficulty(d.id)}
                    className={`tool-btn ${difficulty === d.id ? 'active' : ''}`}
                    style={{ padding: '0.55rem 0.35rem' }}
                  >
                    <span style={{ fontWeight: 800, fontSize: '0.8rem' }}>{d.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
              <ArcadeButton
                variant="gold"
                size="lg"
                shimmer
                style={{ flex: 1 }}
                disabled={queuingType !== null}
                onClick={() => startMatchmaking('casual')}
              >
                <Swords size={17} /> Find Match
              </ArcadeButton>
              <ArcadeButton
                variant="cyan"
                size="lg"
                onClick={() => handleInstantCreateRoom('casual', true)}
              >
                <Bot size={17} /> Bot Duel
              </ArcadeButton>
            </div>
          </SpotlightCard>
        )}

        {/* TAB 2: RANKED LADDER */}
        {tab === 'ranked' && (
          <SpotlightCard
            accentColor="#f59e0b"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '1rem',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge" style={{ color: '#facc15', borderColor: '#f59e0b' }}>
                <Crown size={12} /> {profile.rank_tier} • {profile.mmr} MMR
              </span>
              <span className="badge tabular-nums">
                {profile.ranked_wins}W – {profile.ranked_losses}L • {profile.win_streak}🔥
              </span>
            </div>

            <div>
              <h2 className="arcade-title" style={{ fontSize: '1.3rem', fontWeight: 800 }}>
                Ranked Championship Queue
              </h2>
              <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                High-stakes 28-clue Dominion Control. Capture 5+ Sectors or outscore your rival under tournament parity.
              </p>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '0.45rem',
                background: 'var(--surface-2)',
                padding: '0.7rem',
                borderRadius: '14px',
                border: '1px solid var(--border-subtle)',
                textAlign: 'center',
              }}
            >
              <div>
                <div className="arcade-title" style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--crest-cyan)' }}>
                  28 Clues
                </div>
                <div style={{ fontSize: '0.67rem', color: 'var(--text-secondary)' }}>Hard Logic</div>
              </div>
              <div>
                <div className="arcade-title" style={{ fontWeight: 800, fontSize: '0.88rem', color: '#facc15' }}>
                  Max 1 Hex
                </div>
                <div style={{ fontSize: '0.67rem', color: 'var(--text-secondary)' }}>Fair Deck Cap</div>
              </div>
              <div>
                <div className="arcade-title" style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--crest-crimson)' }}>
                  Overheat
                </div>
                <div style={{ fontSize: '0.67rem', color: 'var(--text-secondary)' }}>Anti-Guessing</div>
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <ShieldCheck size={13} color="var(--accent-success)" /> YOUR RANKED HAND
                </span>
                <button
                  type="button"
                  onClick={onOpenArmory}
                  style={{ background: 'none', border: 'none', color: 'var(--accent-primary)', fontSize: '0.74rem', fontWeight: 800, cursor: 'pointer' }}
                >
                  Edit Deck →
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem' }}>
                {rankedDeck.map((cid) => (
                  <HoloBattleCard key={cid} cardId={cid} compact equipped onClick={onOpenArmory} />
                ))}
              </div>
            </div>

            <ArcadeButton
              variant="gold"
              size="lg"
              shimmer
              fullWidth
              disabled={queuingType !== null}
              onClick={() => startMatchmaking('ranked')}
            >
              <Trophy size={18} /> Queue Ranked ({profile.mmr} MMR)
            </ArcadeButton>
          </SpotlightCard>
        )}

        {/* TAB 3: PRIVATE FRIEND ROOMS */}
        {tab === 'private' && (
          <SpotlightCard
            accentColor="#34d399"
            style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge" style={{ borderColor: '#34d399', color: '#34d399' }}>
                Instant 6-Char Room PIN
              </span>
              <ArcadeButton variant="neutral" size="sm" onClick={onOpenFriends}>
                <Users size={14} /> Friends & Invites
              </ArcadeButton>
            </div>

            <div>
              <h2 className="arcade-title" style={{ fontSize: '1.3rem', fontWeight: 800 }}>
                Create or Join Friend Room
              </h2>
              <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                Create a private arena room in 0ms and send the Room PIN or invite link to a friend.
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setRulesMode('dominion')}
                className={`tool-btn ${rulesMode === 'dominion' ? 'active' : ''}`}
                style={{ padding: '0.6rem 0.4rem' }}
              >
                <span style={{ fontWeight: 800, fontSize: '0.8rem' }}>Dominion Shared</span>
              </button>
              <button
                type="button"
                onClick={() => setRulesMode('sprint')}
                className={`tool-btn ${rulesMode === 'sprint' ? 'active' : ''}`}
                style={{ padding: '0.6rem 0.4rem' }}
              >
                <span style={{ fontWeight: 800, fontSize: '0.8rem' }}>Sprint Race</span>
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.4rem' }}>
              {(
                [
                  { id: 'easy', label: 'Easy' },
                  { id: 'medium', label: 'Med' },
                  { id: 'hard', label: 'Hard' },
                  { id: 'very_hard', label: 'Expert' },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className={`tool-btn ${difficulty === d.id ? 'active' : ''}`}
                  style={{ padding: '0.48rem 0.25rem' }}
                >
                  <span style={{ fontWeight: 800, fontSize: '0.76rem' }}>{d.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setCardsEnabled((c) => !c)}
              className="tool-btn"
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                padding: '0.6rem 0.85rem',
                borderColor: cardsEnabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
              }}
            >
              <span>Tactical Battle Cards</span>
              <span style={{ color: cardsEnabled ? 'var(--accent-success)' : 'var(--text-muted)', fontWeight: 800 }}>
                {cardsEnabled ? 'ENABLED' : 'PURE SUDOKU'}
              </span>
            </button>

            <ArcadeButton
              variant="emerald"
              size="lg"
              shimmer
              fullWidth
              onClick={() => handleInstantCreateRoom('private', false)}
            >
              <KeyRound size={17} /> Create Instant Room
            </ArcadeButton>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = joinCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
                if (cleaned.length >= 4) {
                  onEnterRoom({ roomCode: cleaned });
                }
              }}
              style={{ display: 'flex', gap: '0.5rem' }}
            >
              <input
                type="text"
                placeholder="ENTER ROOM CODE (E.G. K9X4P2)"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                maxLength={10}
                className="tabular-nums"
                style={{
                  flex: 1,
                  padding: '0.62rem 0.85rem',
                  borderRadius: '12px',
                  background: 'var(--surface-2)',
                  border: '1.5px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontWeight: 800,
                  letterSpacing: '0.08em',
                }}
              />
              <ArcadeButton type="submit" variant="cyan" size="md">
                Join
              </ArcadeButton>
            </form>
          </SpotlightCard>
        )}

        {/* RIGHT COLUMN: TROPHY LEADERBOARD & LIVE BATTLE FEED */}
        <SpotlightCard style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 className="arcade-title" style={{ fontSize: '1.08rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Trophy size={17} color="#facc15" /> Champions Standings
            </h3>
            <span className="badge">Season 1</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.42rem', maxHeight: '275px', overflowY: 'auto' }}>
            {leaderboard.length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Loading arena standings...
              </div>
            ) : (
              leaderboard.map((row, idx) => {
                const medalColor =
                  idx === 0 ? '#facc15' : idx === 1 ? '#cbd5e1' : idx === 2 ? '#fb923c' : 'var(--text-muted)';
                return (
                  <div
                    key={row.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '0.52rem 0.72rem',
                      borderRadius: '12px',
                      background: row.id === profile.id ? 'var(--surface-3)' : 'var(--surface-2)',
                      border:
                        row.id === profile.id
                          ? '1.5px solid var(--accent-primary)'
                          : '1px solid var(--border-subtle)',
                      fontSize: '0.84rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                      <span
                        className="tabular-nums"
                        style={{
                          fontWeight: 800,
                          width: '26px',
                          color: medalColor,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '2px',
                        }}
                      >
                        {idx < 3 ? <Medal size={14} color={medalColor} /> : `#${idx + 1}`}
                      </span>
                      <span style={{ fontWeight: 800 }}>{row.handle}</span>
                      <span className="badge" style={{ fontSize: '0.62rem' }}>
                        {row.rank_tier}
                      </span>
                    </div>
                    <span className="tabular-nums" style={{ fontWeight: 800, color: 'var(--accent-secondary)' }}>
                      {row.mmr}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {recentMatches.length > 0 && (
            <>
              <div className="arcade-title" style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.2rem' }}>
                <Flame size={13} color="var(--accent-danger)" /> Recent Arena Results
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.38rem' }}>
                {recentMatches.slice(0, 4).map((m) => (
                  <div
                    key={m.id}
                    style={{
                      fontSize: '0.77rem',
                      padding: '0.45rem 0.68rem',
                      borderRadius: '10px',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span className="tabular-nums">
                      <strong>{m.player_a_handle}</strong> ({m.player_a_score}) vs{' '}
                      <strong>{m.player_b_handle}</strong> ({m.player_b_score})
                    </span>
                    <span className="badge" style={{ fontSize: '0.6rem' }}>
                      {m.queue_type}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </SpotlightCard>
      </div>
    </div>
  );
};
