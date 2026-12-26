import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Bot,
  Check,
  Clock,
  Copy,
  MessageSquare,
  RotateCcw,
  Share2,
  Shield,
  Users,
  Zap,
} from 'lucide-react';
import {
  CELL_PEERS,
  getCandidatesForCell,
  getCol,
  getRow,
  getSector,
  getSectorCells,
} from '../../shared/sudokuEngine';
import type { CardId, PublicRoomSnapshot } from '../../shared/types';
import { soundEngine } from '../audio/soundEngine';
import { connectMatchRoomSocket } from '../services/multiplayerSocket';
import type { PlayerProfile } from '../services/supabaseClient';
import { SudokuBoard } from './SudokuBoard';
import { NumberPad } from './NumberPad';
import { TacticalDeckBar } from './TacticalDeckBar';

export interface MultiplayerMatchViewProps {
  roomCode: string;
  autoSpawnBot?: boolean;
  profile: PlayerProfile;
  onExit: () => void;
  onOpenFriendsToInvite: (roomCode: string) => void;
  onMatchFinishedRefreshProfile: () => void;
}

const QUICK_EMOTES = ['Nice deduction!', 'Sector contested!', 'Close duel!', 'Good game!'];

export const MultiplayerMatchView: React.FC<MultiplayerMatchViewProps> = ({
  roomCode,
  autoSpawnBot = false,
  profile,
  onExit,
  onOpenFriendsToInvite,
  onMatchFinishedRefreshProfile,
}) => {
  const [snapshot, setSnapshot] = useState<PublicRoomSnapshot | null>(null);
  const [mySlot, setMySlot] = useState<'A' | 'B' | 'spectator'>('A');
  const [selectedCell, setSelectedCell] = useState<number | null>(40);
  const [noteMode, setNoteMode] = useState<boolean>(false);
  const [notes, setNotes] = useState<Record<number, number[]>>({});
  const [hintCell, setHintCell] = useState<number | null>(null);
  const [errorCell, setErrorCell] = useState<number | null>(null);
  const [emoteToast, setEmoteToast] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [nowTs, setNowTs] = useState<number>(Date.now());
  const [clockOffset, setClockOffset] = useState<number>(0);

  const socketRef = useRef<ReturnType<typeof connectMatchRoomSocket> | null>(null);
  const autoBotTriggeredRef = useRef<boolean>(false);
  const celebratedRef = useRef<boolean>(false);

  useEffect(() => {
    const tick = window.setInterval(() => setNowTs(Date.now()), 200);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    celebratedRef.current = false;
    autoBotTriggeredRef.current = false;

    const conn = connectMatchRoomSocket({
      roomCode,
      onOpen: () => {
        conn.send({
          type: 'join',
          playerId: profile.id,
          handle: profile.handle,
          crest: profile.crest,
          mmr: profile.mmr,
          rankTier: profile.rank_tier,
          equippedCards: profile.equipped_cards,
        });
      },
      onMessage: (msg) => {
        if (msg.type === 'snapshot') {
          setSnapshot(msg.snapshot);
          setClockOffset(msg.snapshot.serverNow - Date.now());
          setMySlot(msg.assignedSlot);
          if (
            autoSpawnBot &&
            !autoBotTriggeredRef.current &&
            msg.snapshot.status === 'waiting' &&
            !msg.snapshot.players.B
          ) {
            autoBotTriggeredRef.current = true;
            conn.send({ type: 'add_bot' });
          }
        } else if (msg.type === 'move_result') {
          setSnapshot(msg.snapshot);
          setClockOffset(msg.snapshot.serverNow - Date.now());
          if (msg.correct) {
            // Prune peer notes on our board
            if (msg.digit) {
              setNotes((prev) => {
                const next = { ...prev };
                delete next[msg.cellIndex];
                for (const peer of CELL_PEERS[msg.cellIndex]) {
                  if (next[peer]?.includes(msg.digit!)) {
                    next[peer] = next[peer].filter((n) => n !== msg.digit);
                  }
                }
                return next;
              });
            }
            if (msg.triadCaptured || msg.sectorCaptured !== undefined) {
              soundEngine.playSectorCapture(Boolean(msg.triadCaptured));
            } else if (msg.slot === mySlot) {
              const me = msg.snapshot.players[msg.slot];
              soundEngine.playPlace(
                me?.combo ?? 1,
                msg.snapshot.nexusCells.includes(msg.cellIndex)
              );
            }
          } else if (msg.slot === mySlot) {
            soundEngine.playMistake();
            setErrorCell(msg.cellIndex);
            window.setTimeout(() => setErrorCell(null), 350);
          }
        } else if (msg.type === 'card_cast') {
          setSnapshot(msg.snapshot);
          setClockOffset(msg.snapshot.serverNow - Date.now());
          const isEnemy = msg.effect.casterSlot !== mySlot;
          soundEngine.playCardCast(isEnemy);

          if (msg.effect.cardId === 'logic_lens' && msg.effect.casterSlot === mySlot && msg.logicHintCell !== undefined) {
            const target = msg.logicHintCell;
            setHintCell(target);
            setSelectedCell(target);
            const activeB =
              msg.snapshot.rulesMode === 'sprint' &&
              (mySlot === 'A' || mySlot === 'B') &&
              msg.snapshot.players[mySlot]?.sprintBoard
                ? msg.snapshot.players[mySlot]!.sprintBoard!
                : msg.snapshot.board;
            const secCells = getSectorCells(getSector(target));
            setNotes((prev) => {
              const next = { ...prev };
              for (const idx of secCells) {
                if (activeB[idx] === 0) {
                  next[idx] = getCandidatesForCell(activeB, idx);
                }
              }
              return next;
            });
          }
        } else if (msg.type === 'emote') {
          setEmoteToast(`${msg.handle}: “${msg.text}”`);
          window.setTimeout(() => setEmoteToast(null), 3200);
        }
      },
    });

    socketRef.current = conn;
    return () => {
      conn.close();
    };
  }, [roomCode, autoSpawnBot, profile, mySlot]);

  const serverTimeNow = nowTs + clockOffset;

  const me =
    snapshot && (mySlot === 'A' || mySlot === 'B') ? snapshot.players[mySlot] : snapshot?.players.A;
  const rivalSlot: 'A' | 'B' = mySlot === 'B' ? 'A' : 'B';
  const rival = snapshot?.players[rivalSlot] ?? null;

  useEffect(() => {
    if (snapshot?.status === 'finished' && !celebratedRef.current) {
      celebratedRef.current = true;
      onMatchFinishedRefreshProfile();
      if (snapshot.winnerSlot === mySlot) {
        soundEngine.playVictory();
        confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
      }
    }
    if (snapshot?.status === 'countdown') {
      celebratedRef.current = false;
      setNotes({});
      setHintCell(null);
    }
  }, [snapshot?.status, snapshot?.winnerSlot, mySlot, onMatchFinishedRefreshProfile]);

  const displayBoard = useMemo(() => {
    if (!snapshot) return new Array<number>(81).fill(0);
    if (
      snapshot.rulesMode === 'sprint' &&
      (mySlot === 'A' || mySlot === 'B') &&
      snapshot.players[mySlot]?.sprintBoard
    ) {
      return snapshot.players[mySlot]!.sprintBoard!;
    }
    return snapshot.board;
  }, [snapshot, mySlot]);

  const activeEffects = useMemo(
    () => (snapshot?.activeEffects ?? []).filter((e) => e.expiresAt > serverTimeNow),
    [snapshot?.activeEffects, serverTimeNow]
  );

  const cryoLockedAgainstMe = useMemo(() => {
    const locked: number[] = [];
    for (const eff of activeEffects) {
      if (eff.cardId === 'cryo_lock' && eff.casterSlot !== mySlot && eff.lockedCells) {
        locked.push(...eff.lockedCells);
      }
    }
    return locked;
  }, [activeEffects, mySlot]);

  const shroudedSectorAgainstMe = useMemo(() => {
    const eff = activeEffects.find(
      (e) => e.cardId === 'ink_shroud' && e.casterSlot !== mySlot
    );
    return eff?.targetSector ?? null;
  }, [activeEffects, mySlot]);

  const notesMaskedAgainstMe = useMemo(
    () =>
      activeEffects.some((e) => e.cardId === 'candidate_static' && e.casterSlot !== mySlot),
    [activeEffects, mySlot]
  );

  const lockoutRemainingSec = me
    ? Math.max(0, (me.lockoutUntil - serverTimeNow) / 1000)
    : 0;

  const handleSelectCell = useCallback(
    (idx: number) => {
      setSelectedCell(idx);
      soundEngine.playSelect();
      const sec = getSector(idx);
      if (me && me.focusedSector !== sec) {
        socketRef.current?.send({ type: 'focus_sector', sector: sec });
      }
    },
    [me]
  );

  const handleDigitInput = useCallback(
    (digit: number) => {
      if (!snapshot || snapshot.status !== 'active' || selectedCell === null) return;
      if (displayBoard[selectedCell] !== 0) return;
      if (lockoutRemainingSec > 0.05) return;

      if (noteMode) {
        soundEngine.playNoteTick();
        setNotes((prev) => {
          const cur = prev[selectedCell] ?? [];
          const next = cur.includes(digit)
            ? cur.filter((d) => d !== digit)
            : [...cur, digit].sort((a, b) => a - b);
          return { ...prev, [selectedCell]: next };
        });
        return;
      }

      if (cryoLockedAgainstMe.includes(selectedCell)) {
        soundEngine.playMistake();
        return;
      }

      setHintCell((hc) => (hc === selectedCell ? null : hc));
      socketRef.current?.send({
        type: 'place_digit',
        cellIndex: selectedCell,
        digit,
      });
    },
    [snapshot, selectedCell, displayBoard, lockoutRemainingSec, noteMode, cryoLockedAgainstMe]
  );

  const handleErase = useCallback(() => {
    if (selectedCell === null || displayBoard[selectedCell] !== 0) return;
    setNotes((prev) => {
      const next = { ...prev };
      delete next[selectedCell];
      return next;
    });
  }, [selectedCell, displayBoard]);

  const handleCastCard = useCallback(
    (cardId: CardId) => {
      const targetSector = selectedCell !== null ? getSector(selectedCell) : 4;
      socketRef.current?.send({ type: 'cast_card', cardId, targetSector });
    },
    [selectedCell]
  );

  // Keyboard support in live multiplayer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        handleDigitInput(Number(e.key));
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setNoteMode((m) => !m);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleErase();
      } else if (selectedCell !== null) {
        const r = getRow(selectedCell);
        const c = getCol(selectedCell);
        if (e.key === 'ArrowUp' || e.key === 'w') {
          e.preventDefault();
          handleSelectCell(((r + 8) % 9) * 9 + c);
        } else if (e.key === 'ArrowDown' || e.key === 's') {
          e.preventDefault();
          handleSelectCell(((r + 1) % 9) * 9 + c);
        } else if (e.key === 'ArrowLeft' || e.key === 'a') {
          e.preventDefault();
          handleSelectCell(r * 9 + ((c + 8) % 9));
        } else if (e.key === 'ArrowRight' || e.key === 'd') {
          e.preventDefault();
          handleSelectCell(r * 9 + ((c + 1) % 9));
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleDigitInput, handleErase, handleSelectCell, selectedCell]);

  const copyShareInvite = () => {
    const shareUrl = `${window.location.origin}/?room=${encodeURIComponent(roomCode)}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  if (!snapshot) {
    return (
      <div className="glass-panel" style={{ textAlign: 'center', padding: '3rem' }}>
        Connecting to Cloudflare Durable Object Room <strong className="tabular-nums">{roomCode}</strong>...
      </div>
    );
  }

  const myScore = me?.score ?? 0;
  const rivalScore = rival?.score ?? 0;
  const totalScore = myScore + rivalScore;
  const myPct = totalScore === 0 ? 50 : Math.max(12, Math.min(88, (myScore / totalScore) * 100));

  const timeLeftSec = snapshot.endsAt
    ? Math.max(0, Math.ceil((snapshot.endsAt - serverTimeNow) / 1000))
    : 360;
  const countdownSec = snapshot.countdownEndsAt
    ? Math.max(1, Math.ceil((snapshot.countdownEndsAt - serverTimeNow) / 1000))
    : 3;

  const latestTelemetry = snapshot.telemetryFeed[0];
  const mySectors = snapshot.sectorOwners.filter((o) => o === mySlot).length;
  const rivalSectors = snapshot.sectorOwners.filter((o) => o === rivalSlot).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      {/* Duel Top Tug-of-War & Sector Matrix HUD */}
      <div className="duel-hud">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <button type="button" className="icon-btn" onClick={onExit}>
              <ArrowLeft size={15} /> Leave
            </button>
            <span className="badge tabular-nums">ROOM {snapshot.roomCode}</span>
            <span className="badge">
              {snapshot.queueType.toUpperCase()} • {snapshot.rulesMode.toUpperCase()}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            {emoteToast && (
              <span className="badge" style={{ borderColor: 'var(--accent-primary)' }}>
                {emoteToast}
              </span>
            )}
            <span className="badge tabular-nums" style={{ fontSize: '0.84rem' }}>
              <Clock size={13} />{' '}
              {Math.floor(timeLeftSec / 60)}:{String(timeLeftSec % 60).padStart(2, '0')}
            </span>
          </div>
        </div>

        <div className="duel-players-row">
          {/* Self (Cyan Crest) */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: 'var(--crest-cyan)',
                }}
              />
              <span style={{ fontWeight: 800, fontSize: '1.02rem' }}>
                {me?.handle ?? profile.handle} (You)
              </span>
              {(me?.combo ?? 0) > 1 && (
                <span className="badge" style={{ color: 'var(--accent-secondary)' }}>
                  {me?.combo}× Combo
                </span>
              )}
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--crest-cyan)' }}>
              {myScore} <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>pts • {mySectors} Sectors</span>
            </div>
          </div>

          {/* Center 3x3 Mini-Sector Ownership Matrix */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
            <div className="mini-sector-map" title="3x3 Sector Ownership Map">
              {snapshot.sectorOwners.map((owner, sIdx) => (
                <div
                  key={sIdx}
                  className={[
                    'mini-sector-dot',
                    owner === mySlot ? 'sec-a' : owner === rivalSlot ? 'sec-b' : '',
                  ].join(' ')}
                />
              ))}
            </div>
            <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 700 }}>
              SECTORS
            </span>
          </div>

          {/* Rival (Crimson Crest) */}
          <div style={{ textAlign: 'right' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '0.45rem',
                flexWrap: 'wrap',
              }}
            >
              {rival && (
                <span
                  className="badge tabular-nums"
                  title="Rival Focus Energy — watch out for Card casts at 4-5⚡!"
                >
                  <Zap size={11} color="var(--accent-secondary)" /> {rival.energy}⚡
                </span>
              )}
              <span style={{ fontWeight: 800, fontSize: '1.02rem' }}>
                {rival ? rival.handle : 'Awaiting Rival...'}
              </span>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: 'var(--crest-crimson)',
                }}
              />
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--crest-crimson)' }}>
              {rivalScore}{' '}
              <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                pts • {rivalSectors} Sectors
              </span>
            </div>
          </div>
        </div>

        <div className="tug-bar">
          <div className="tug-fill-a" style={{ width: `${myPct}%` }} />
          <div className="tug-fill-b" style={{ width: `${100 - myPct}%` }} />
        </div>

        {/* Live Telemetry Callout Strip */}
        {latestTelemetry && (
          <div
            style={{
              background: 'var(--surface-2)',
              borderRadius: '10px',
              padding: '0.45rem 0.8rem',
              fontSize: '0.82rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderLeft: '3px solid var(--accent-primary)',
            }}
          >
            <span>
              <strong>LIVE:</strong> {latestTelemetry.headline}{' '}
              {latestTelemetry.detail ? `— ${latestTelemetry.detail}` : ''}
            </span>
            {activeEffects.some((e) => e.cardId === 'aegis_ward' && e.casterSlot === mySlot) && (
              <span className="badge" style={{ color: '#60a5fa' }}>
                <Shield size={11} /> Ward Active
              </span>
            )}
          </div>
        )}
      </div>

      {/* Waiting Room Invite / Bot Sparring Banner */}
      {snapshot.status === 'waiting' && (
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
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.08rem' }}>
              Room Code: <span className="tabular-nums" style={{ color: 'var(--accent-primary)' }}>{roomCode}</span> — Waiting for Challenger
            </div>
            <div style={{ fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
              Share this Room Code or invite link with a friend, send a direct invite from your
              Friends list, or spawn an AI Rival Bot immediately!
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="secondary-btn" onClick={copyShareInvite}>
              {copiedCode ? <Check size={15} /> : <Copy size={15} />}
              {copiedCode ? 'Invite Link Copied!' : 'Copy Invite Link'}
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => onOpenFriendsToInvite(roomCode)}
            >
              <Users size={15} /> Invite Online Friend
            </button>
            <button
              type="button"
              className="primary-btn"
              onClick={() => socketRef.current?.send({ type: 'add_bot' })}
            >
              <Bot size={16} /> Spar Rival Bot Now
            </button>
          </div>
        </div>
      )}

      {/* 3-2-1 Sync Countdown Banner */}
      {snapshot.status === 'countdown' && (
        <div
          className="glass-panel"
          style={{
            textAlign: 'center',
            borderColor: 'var(--accent-secondary)',
            padding: '1.1rem',
          }}
        >
          <span style={{ fontSize: '1.25rem', fontWeight: 800 }}>
            Challenger Locked! Duel starts in <span className="tabular-nums">{countdownSec}</span>...
          </span>
        </div>
      )}

      {/* 2-Column Arena */}
      <div className="sudoku-stage-layout">
        <SudokuBoard
          givens={snapshot.givens}
          board={displayBoard}
          notes={notes}
          selectedCell={selectedCell}
          onSelectCell={handleSelectCell}
          cellOwners={snapshot.rulesMode === 'dominion' ? snapshot.cellOwners : undefined}
          mySlot={mySlot === 'B' ? 'B' : 'A'}
          nexusCells={snapshot.nexusCells}
          cryoLockedCells={cryoLockedAgainstMe}
          shroudedSector={shroudedSectorAgainstMe}
          notesMasked={notesMaskedAgainstMe}
          suppressSameDigitHighlight={shroudedSectorAgainstMe !== null}
          rivalFocusedSector={rival?.focusedSector ?? null}
          hintCell={hintCell}
          errorCell={errorCell}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div className="glass-panel">
            <NumberPad
              board={displayBoard}
              noteMode={noteMode}
              onToggleNoteMode={() => setNoteMode((m) => !m)}
              onDigitPress={handleDigitInput}
              onErase={handleErase}
              lockoutRemainingSec={lockoutRemainingSec}
            />
          </div>

          {snapshot.cardsEnabled && me && (
            <TacticalDeckBar
              cards={me.equippedCards}
              energy={me.energy}
              cooldowns={me.cardCooldowns}
              now={serverTimeNow}
              disabled={snapshot.status !== 'active'}
              onCastCard={handleCastCard}
            />
          )}

          {/* Quick Emotes & Share Bar */}
          <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <MessageSquare size={13} /> Sportsmanlike Callouts
            </div>
            <div style={{ display: 'flex', gap: '0.38rem', flexWrap: 'wrap' }}>
              {QUICK_EMOTES.map((txt) => (
                <button
                  key={txt}
                  type="button"
                  className="icon-btn"
                  style={{ fontSize: '0.73rem', padding: '0.32rem 0.55rem' }}
                  onClick={() => socketRef.current?.send({ type: 'emote', text: txt })}
                >
                  {txt}
                </button>
              ))}
              <button
                type="button"
                className="icon-btn"
                style={{ fontSize: '0.73rem', padding: '0.32rem 0.55rem' }}
                onClick={copyShareInvite}
                title="Copy Room Link"
              >
                <Share2 size={12} /> Link
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Post-Match Result Modal */}
      {snapshot.status === 'finished' && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <span className="badge" style={{ alignSelf: 'center' }}>
              {snapshot.queueType.toUpperCase()} RESULT
            </span>
            <h2 style={{ fontSize: '1.8rem', fontWeight: 800 }}>
              {snapshot.winnerSlot === 'draw'
                ? 'Honored Draw!'
                : snapshot.winnerSlot === mySlot
                ? 'Dominion Victory!'
                : 'Defeat — Well Fought!'}
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              {snapshot.winReason}
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '0.75rem',
                background: 'var(--surface-2)',
                padding: '0.95rem',
                borderRadius: '14px',
              }}
            >
              <div>
                <div style={{ fontWeight: 700 }}>{me?.handle ?? 'You'}</div>
                <div className="tabular-nums" style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--crest-cyan)' }}>
                  {myScore} pts
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                  {mySectors} Sectors • {me?.cellsSolved ?? 0} Cells • {me?.mistakes ?? 0} Errors
                </div>
                {snapshot.mmrDeltas && (mySlot === 'A' || mySlot === 'B') && snapshot.mmrDeltas[mySlot] !== 0 && (
                  <div
                    className="tabular-nums"
                    style={{
                      marginTop: '4px',
                      fontWeight: 800,
                      color:
                        snapshot.mmrDeltas[mySlot] > 0
                          ? 'var(--accent-success)'
                          : 'var(--accent-danger)',
                    }}
                  >
                    {snapshot.mmrDeltas[mySlot] > 0 ? '+' : ''}
                    {snapshot.mmrDeltas[mySlot]} MMR
                  </div>
                )}
              </div>

              <div>
                <div style={{ fontWeight: 700 }}>{rival?.handle ?? 'Rival'}</div>
                <div className="tabular-nums" style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--crest-crimson)' }}>
                  {rivalScore} pts
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                  {rivalSectors} Sectors • {rival?.cellsSolved ?? 0} Cells • {rival?.mistakes ?? 0} Errors
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'center' }}>
              <button type="button" className="secondary-btn" onClick={onExit}>
                Back to Arena
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => socketRef.current?.send({ type: 'rematch' })}
              >
                <RotateCcw size={15} /> Play Rematch
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
