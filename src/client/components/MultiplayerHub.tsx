import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Crown,
  Globe,
  KeyRound,
  Loader2,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { TACTICAL_CARDS, validateDeck } from '../../shared/cards';
import type { Difficulty, MultiplayerRulesMode, QueueType } from '../../shared/types';
import {
  fetchLeaderboard,
  fetchRecentMatches,
  type MatchHistoryRow,
  type PlayerProfile,
} from '../services/supabaseClient';
import { connectQueueSocket, createMultiplayerRoom } from '../services/multiplayerSocket';

export interface MultiplayerHubProps {
  profile: PlayerProfile;
  defaultTab?: 'casual' | 'ranked' | 'private';
  onEnterRoom: (roomCode: string, autoSpawnBot?: boolean) => void;
  onOpenFriends: () => void;
}

export const MultiplayerHub: React.FC<MultiplayerHubProps> = ({
  profile,
  defaultTab = 'casual',
  onEnterRoom,
  onOpenFriends,
}) => {
  const [tab, setTab] = useState<'casual' | 'ranked' | 'private'>(defaultTab);
  const [rulesMode, setRulesMode] = useState<MultiplayerRulesMode>('dominion');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [cardsEnabled, setCardsEnabled] = useState<boolean>(true);
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [creatingRoom, setCreatingRoom] = useState<boolean>(false);

  // Queue state
  const [queuingType, setQueuingType] = useState<'casual' | 'ranked' | null>(null);
  const [queueSeconds, setQueueSeconds] = useState<number>(0);
  const [activeInQueue, setActiveInQueue] = useState<number>(1);
  const queueHandleRef = useRef<ReturnType<typeof connectQueueSocket> | null>(null);

  // Live Supabase Ranked Leaderboard & Match Ledger
  const [leaderboard, setLeaderboard] = useState<PlayerProfile[]>([]);
  const [recentMatches, setRecentMatches] = useState<MatchHistoryRow[]>([]);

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

    queueHandleRef.current = connectQueueSocket({
      playerId: profile.id,
      handle: profile.handle,
      mmr: profile.mmr,
      queueType: qType,
      rulesMode: qType === 'ranked' ? 'dominion' : rulesMode,
      difficulty: qType === 'ranked' ? 'hard' : difficulty,
      onQueued: (count) => setActiveInQueue(count),
      onMatchFound: ({ roomCode, autoBot }) => {
        setQueuingType(null);
        queueHandleRef.current?.leave();
        queueHandleRef.current = null;
        onEnterRoom(roomCode, autoBot);
      },
    });
  };

  const cancelQueue = () => {
    queueHandleRef.current?.leave();
    queueHandleRef.current = null;
    setQueuingType(null);
  };

  const handleCreatePrivateRoom = async (queueType: QueueType = 'private', autoBot = false) => {
    setCreatingRoom(true);
    try {
      const { roomCode } = await createMultiplayerRoom({
        queueType,
        rulesMode,
        difficulty,
        cardsEnabled,
      });
      onEnterRoom(roomCode, autoBot);
    } finally {
      setCreatingRoom(false);
    }
  };

  const rankedDeck = validateDeck(profile.equipped_cards, true);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Mode Sub-Tabs */}
      <div
        className="glass-panel"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800 }}>Real-Time Multiplayer Arena</h1>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Authoritative Cloudflare Durable Objects rooms (&lt;20ms move validation, hidden
            server-only solutions) + live Supabase Ranked ladder.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={tab === 'casual' ? 'primary-btn' : 'secondary-btn'}
            onClick={() => setTab('casual')}
          >
            <Globe size={15} /> Public Casual
          </button>
          <button
            type="button"
            className={tab === 'ranked' ? 'primary-btn' : 'secondary-btn'}
            onClick={() => setTab('ranked')}
          >
            <Trophy size={15} /> Ranked Ladder
          </button>
          <button
            type="button"
            className={tab === 'private' ? 'primary-btn' : 'secondary-btn'}
            onClick={() => setTab('private')}
          >
            <KeyRound size={15} /> Private Rooms & Friends
          </button>
        </div>
      </div>

      {/* Active Matchmaking Queue Banner */}
      {queuingType && (
        <div
          className="glass-panel"
          style={{
            borderColor: 'var(--accent-primary)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
            <Loader2 size={24} color="var(--accent-primary)" className="spin" />
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>
                Searching {queuingType.toUpperCase()} Global Queue... ({queueSeconds}s)
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                {activeInQueue} solver(s) connected to MatchmakingDO • Open a 2nd browser tab to match
                live, or launch an instant Rival Bot duel!
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.55rem' }}>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => queueHandleRef.current?.sparBotNow()}
            >
              <Bot size={15} /> Spar Rival Bot Now
            </button>
            <button type="button" className="danger-btn" onClick={cancelQueue}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Main Queue / Room Config + Leaderboard Split */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '1.25rem',
          alignItems: 'start',
        }}
      >
        {/* Left Card: Selected Queue / Room Controls */}
        {tab === 'casual' && (
          <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge">Unranked Global Matchmaking</span>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {profile.casual_wins} Casual Wins
              </span>
            </div>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>Public Casual Queue</h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Experiment with Tactical Glyph loadouts and contest shared 3×3 Sectors against players
              worldwide without MMR pressure.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Preferred Format
                </label>
                <select
                  value={rulesMode}
                  onChange={(e) => setRulesMode(e.target.value as MultiplayerRulesMode)}
                  style={{
                    width: '100%',
                    marginTop: '4px',
                    padding: '0.55rem',
                    borderRadius: '10px',
                    background: 'var(--surface-2)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <option value="dominion">Dominion Control (Shared Grid)</option>
                  <option value="sprint">Parallel Sprint (Separate Grids)</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Puzzle Grade
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                  style={{
                    width: '100%',
                    marginTop: '4px',
                    padding: '0.55rem',
                    borderRadius: '10px',
                    background: 'var(--surface-2)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="primary-btn"
                style={{ flex: 1 }}
                disabled={queuingType !== null}
                onClick={() => startMatchmaking('casual')}
              >
                <Swords size={16} /> Find Casual Match
              </button>
              <button
                type="button"
                className="secondary-btn"
                disabled={creatingRoom}
                onClick={() => handleCreatePrivateRoom('casual', true)}
              >
                <Bot size={16} /> Instant Bot Duel
              </button>
            </div>
          </div>
        )}

        {tab === 'ranked' && (
          <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', borderColor: 'var(--border-strong)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge" style={{ color: 'var(--accent-secondary)' }}>
                <Crown size={12} /> {profile.rank_tier} • {profile.mmr} MMR
              </span>
              <span className="tabular-nums" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {profile.ranked_wins}W – {profile.ranked_losses}L (Streak: {profile.win_streak})
              </span>
            </div>

            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>Ranked Competitive Dominion</h2>

            <div
              style={{
                background: 'var(--surface-2)',
                borderRadius: '12px',
                padding: '0.85rem',
                fontSize: '0.82rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
              }}
            >
              <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <ShieldCheck size={15} color="var(--accent-success)" /> How Ranked Differs From Casual:
              </div>
              <ul style={{ paddingLeft: '1.15rem', color: 'var(--text-secondary)', lineHeight: 1.48 }}>
                <li>
                  <strong>Standardized Rules:</strong> Always <em>Dominion Control</em> on verified{' '}
                  <strong>Hard-grade (28-clue)</strong> grids with a strict 6-minute match clock.
                </li>
                <li>
                  <strong>Tournament Deck Parity:</strong> Equal card stats for all players; maximum{' '}
                  <strong>1 Disruption card</strong> allowed per 3-card loadout.
                </li>
                <li>
                  <strong>Escalating Anti-Guess Overheat:</strong> Mistakes cost <code>-60 pts</code>{' '}
                  and escalate lockout (<code>3.5s → 5.0s → 6.5s</code>).
                </li>
                <li>
                  <strong>Elo/MMR + Dominion Sweep Bonus:</strong> Dynamic K-factor (`K=36` placement,
                  `K=24` standard) + `±3 MMR` bonus for capturing 6+ Sectors.
                </li>
              </ul>
            </div>

            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              <strong>Your Validated Ranked Loadout:</strong>{' '}
              {rankedDeck.map((c) => TACTICAL_CARDS[c].name).join(' • ')}
            </div>

            <button
              type="button"
              className="primary-btn"
              disabled={queuingType !== null}
              onClick={() => startMatchmaking('ranked')}
            >
              <Trophy size={16} /> Queue Ranked Ladder ({profile.mmr} MMR)
            </button>
          </div>
        )}

        {tab === 'private' && (
          <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge">Custom Lobby & Direct Invites</span>
              <button
                type="button"
                className="icon-btn"
                style={{ fontSize: '0.76rem', padding: '0.3rem 0.65rem' }}
                onClick={onOpenFriends}
              >
                <Users size={14} /> Challenge Online Friend
              </button>
            </div>

            <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>Private Room & Code Join</h2>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Match Mode
                </label>
                <select
                  value={rulesMode}
                  onChange={(e) => setRulesMode(e.target.value as MultiplayerRulesMode)}
                  style={{
                    width: '100%',
                    marginTop: '4px',
                    padding: '0.52rem',
                    borderRadius: '10px',
                    background: 'var(--surface-2)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <option value="dominion">Dominion Control (Shared)</option>
                  <option value="sprint">Parallel Sprint (Race)</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Difficulty
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                  style={{
                    width: '100%',
                    marginTop: '4px',
                    padding: '0.52rem',
                    borderRadius: '10px',
                    background: 'var(--surface-2)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                  <option value="very_hard">Very Hard</option>
                </select>
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={cardsEnabled}
                onChange={(e) => setCardsEnabled(e.target.checked)}
              />
              <span>Enable Tactical Glyph Cards in Room</span>
            </label>

            <button
              type="button"
              className="primary-btn"
              disabled={creatingRoom}
              onClick={() => handleCreatePrivateRoom('private', false)}
            >
              <KeyRound size={16} /> {creatingRoom ? 'Creating Room...' : 'Create Private Room Code'}
            </button>

            <hr style={{ border: 'none', borderTop: '1px solid var(--border-subtle)' }} />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = joinCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
                if (cleaned.length >= 4) onEnterRoom(cleaned);
              }}
              style={{ display: 'flex', gap: '0.5rem' }}
            >
              <input
                type="text"
                placeholder="Enter 6-char Room Code (e.g. K9X4P2)"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                maxLength={10}
                className="tabular-nums"
                style={{
                  flex: 1,
                  padding: '0.62rem 0.85rem',
                  borderRadius: '10px',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontWeight: 700,
                }}
              />
              <button type="submit" className="secondary-btn">
                Join Room
              </button>
            </form>
          </div>
        )}

        {/* Right Card: Global Ranked Leaderboard & Recent Duels */}
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.08rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Trophy size={17} color="#facc15" /> Global Ranked Standings
            </h3>
            <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
               Bronze &lt;1150 • Silver 1150+ • Gold 1350+ • Plat 1550+
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: '260px', overflowY: 'auto' }}>
            {leaderboard.length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Loading standings...
              </div>
            ) : (
              leaderboard.map((row, idx) => (
                <div
                  key={row.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.5rem 0.7rem',
                    borderRadius: '10px',
                    background: row.id === profile.id ? 'var(--surface-3)' : 'var(--surface-2)',
                    border:
                      row.id === profile.id
                        ? '1px solid var(--accent-primary)'
                        : '1px solid transparent',
                    fontSize: '0.84rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <span className="tabular-nums" style={{ fontWeight: 800, width: '22px', color: 'var(--text-muted)' }}>
                      #{idx + 1}
                    </span>
                    <span style={{ fontWeight: 700 }}>{row.handle}</span>
                    <span className="badge" style={{ fontSize: '0.64rem' }}>
                      {row.rank_tier}
                    </span>
                  </div>
                  <span className="tabular-nums" style={{ fontWeight: 800, color: 'var(--accent-secondary)' }}>
                    {row.mmr} MMR
                  </span>
                </div>
              ))
            )}
          </div>

          {recentMatches.length > 0 && (
            <>
              <h4 style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-secondary)', marginTop: '0.3rem' }}>
                Recent Settled Duels
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                {recentMatches.slice(0, 4).map((m) => (
                  <div
                    key={m.id}
                    style={{
                      fontSize: '0.77rem',
                      padding: '0.42rem 0.65rem',
                      borderRadius: '8px',
                      background: 'var(--surface-2)',
                      display: 'flex',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span>
                      <strong>{m.player_a_handle}</strong> ({m.player_a_score}) vs{' '}
                      <strong>{m.player_b_handle}</strong> ({m.player_b_score})
                    </span>
                    <span className="badge" style={{ fontSize: '0.62rem' }}>
                      {m.queue_type}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
