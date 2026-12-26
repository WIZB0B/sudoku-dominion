import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Bot,
  Check,
  Clock,
  Copy,
  Flag,
  MessageSquare,
  RotateCcw,
  Share2,
  Shield,
  Users,
  Wifi,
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
import {
  connectMatchRoomSocket,
  type RoomLaunchSpec,
} from '../services/multiplayerSocket';
import type { PlayerProfile } from '../services/supabaseClient';
import { SudokuBoard } from './SudokuBoard';
import { NumberPad } from './NumberPad';
import { TacticalDeckBar } from './TacticalDeckBar';
import {
  ArcadeButton,
  SpotlightCard,
  type CombatPopupItem,
} from './ui/ArcadePrimitives';

export interface MultiplayerMatchViewProps {
  launchSpec: RoomLaunchSpec;
  profile: PlayerProfile;
  onExit: () => void;
  onOpenFriendsToInvite: (roomCode: string) => void;
  onMatchFinishedRefreshProfile: () => void;
}

const QUICK_EMOTES = ['Nice solve!', 'My sector!', 'Close duel!', 'GG!'];

export const MultiplayerMatchView: React.FC<MultiplayerMatchViewProps> = ({
  launchSpec,
  profile,
  onExit,
  onOpenFriendsToInvite,
  onMatchFinishedRefreshProfile,
}) => {
  const { roomCode } = launchSpec;

  const [snapshot, setSnapshot] = useState<PublicRoomSnapshot | null>(null);
  const [mySlot, setMySlot] = useState<'A' | 'B' | 'spectator'>('A');
  const [pingMs, setPingMs] = useState<number | null>(null);

  const [selectedCell, setSelectedCell] = useState<number | null>(40);
  const [noteMode, setNoteMode] = useState<boolean>(false);
  const [notes, setNotes] = useState<Record<number, number[]>>({});
  const [optimisticDigits, setOptimisticDigits] = useState<Record<number, number>>({});
  const [combatPopups, setCombatPopups] = useState<CombatPopupItem[]>([]);

  const [hintCell, setHintCell] = useState<number | null>(null);
  const [errorCell, setErrorCell] = useState<number | null>(null);
  const [emoteToast, setEmoteToast] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [confirmForfeit, setConfirmForfeit] = useState<boolean>(false);
  const [nowTs, setNowTs] = useState<number>(Date.now());
  const [clockOffset, setClockOffset] = useState<number>(0);

  // Refs prevent WebSocket teardown when mySlot or profile updates mid-match!
  const socketRef = useRef<ReturnType<typeof connectMatchRoomSocket> | null>(null);
  const mySlotRef = useRef<'A' | 'B' | 'spectator'>('A');
  const profileRef = useRef<PlayerProfile>(profile);
  const launchSpecRef = useRef<RoomLaunchSpec>(launchSpec);
  const celebratedRef = useRef<boolean>(false);
  const moveSeqRef = useRef<number>(1);
  const lastCountdownBeepRef = useRef<number | null>(null);

  profileRef.current = profile;
  launchSpecRef.current = launchSpec;

  const pushPopup = useCallback((text: string, tone: CombatPopupItem['tone']) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setCombatPopups((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setCombatPopups((prev) => prev.filter((p) => p.id !== id));
    }, 900);
  }, []);

  useEffect(() => {
    const tick = window.setInterval(() => setNowTs(Date.now()), 150);
    return () => window.clearInterval(tick);
  }, []);

  // Stable single-connection WebSocket per roomCode (0-RTT query-param join!)
  useEffect(() => {
    celebratedRef.current = false;
    setSnapshot(null);
    setOptimisticDigits({});
    setNotes({});
    setConfirmForfeit(false);

    const p = profileRef.current;
    const spec = launchSpecRef.current;

    const conn = connectMatchRoomSocket({
      roomCode,
      queueType: spec.queueType,
      rulesMode: spec.rulesMode,
      difficulty: spec.difficulty,
      cardsEnabled: spec.cardsEnabled,
      autoBot: spec.autoBot,
      player: {
        id: p.id,
        handle: p.handle,
        crest: p.crest,
        mmr: p.mmr,
        rankTier: p.rank_tier,
        equippedCards: p.equipped_cards,
      },
      onPingMs: (ms) => setPingMs(ms),
      onMessage: (msg) => {
        if (msg.type === 'snapshot') {
          mySlotRef.current = msg.assignedSlot;
          setMySlot(msg.assignedSlot);
          setSnapshot(msg.snapshot);
          setClockOffset(msg.snapshot.serverNow - Date.now());
          if (msg.snapshot.status === 'countdown') {
            setOptimisticDigits({});
          }
        } else if (msg.type === 'focus_update') {
          setSnapshot((prev) => {
            if (!prev) return prev;
            const target = prev.players[msg.slot];
            if (!target) return prev;
            return {
              ...prev,
              players: {
                ...prev.players,
                [msg.slot]: { ...target, focusedSector: msg.sector },
              },
            };
          });
        } else if (msg.type === 'move_result') {
          setSnapshot(msg.snapshot);
          setClockOffset(msg.snapshot.serverNow - Date.now());
          setOptimisticDigits((prev) => {
            if (!(msg.cellIndex in prev)) return prev;
            const next = { ...prev };
            delete next[msg.cellIndex];
            return next;
          });

          const curSlot = mySlotRef.current;
          if (msg.correct) {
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

            if (msg.triadCaptured) {
              soundEngine.playSectorCapture(true);
              pushPopup(
                msg.slot === curSlot ? 'TRIAD SWEEP +250!' : 'RIVAL TRIAD!',
                msg.slot === curSlot ? 'gold' : 'crimson'
              );
            } else if (msg.sectorCaptured !== undefined) {
              soundEngine.playSectorCapture(false);
              pushPopup(
                msg.slot === curSlot
                  ? `SECTOR ${msg.sectorCaptured + 1} CAPTURED!`
                  : `RIVAL TOOK SECTOR ${msg.sectorCaptured + 1}`,
                msg.slot === curSlot ? 'emerald' : 'crimson'
              );
            } else if (msg.slot === curSlot) {
              const meState = msg.snapshot.players[msg.slot];
              const isNexus = msg.snapshot.nexusCells.includes(msg.cellIndex);
              soundEngine.playPlace(meState?.combo ?? 1, isNexus);
              pushPopup(
                isNexus
                  ? `+${msg.pointsDelta} NEXUS!`
                  : (meState?.combo ?? 1) > 1
                  ? `+${msg.pointsDelta} (${meState?.combo}× COMBO)`
                  : `+${msg.pointsDelta}`,
                isNexus ? 'gold' : 'cyan'
              );
            }
          } else if (msg.slot === curSlot) {
            soundEngine.playMistake();
            setErrorCell(msg.cellIndex);
            pushPopup(`OVERHEAT ${msg.pointsDelta}`, 'crimson');
            window.setTimeout(() => setErrorCell(null), 350);
          }
        } else if (msg.type === 'card_cast') {
          setSnapshot(msg.snapshot);
          setClockOffset(msg.snapshot.serverNow - Date.now());
          const curSlot = mySlotRef.current;
          const isEnemy = msg.effect.casterSlot !== curSlot;
          soundEngine.playCardCast(isEnemy);
          pushPopup(
            isEnemy ? `${msg.casterHandle}: ${msg.cardName}!` : `${msg.cardName} ACTIVATED!`,
            isEnemy ? 'crimson' : 'gold'
          );

          if (
            msg.effect.cardId === 'logic_lens' &&
            msg.effect.casterSlot === curSlot &&
            msg.logicHintCell !== undefined
          ) {
            const target = msg.logicHintCell;
            setHintCell(target);
            setSelectedCell(target);
            const activeB =
              msg.snapshot.rulesMode === 'sprint' &&
              (curSlot === 'A' || curSlot === 'B') &&
              msg.snapshot.players[curSlot]?.sprintBoard
                ? msg.snapshot.players[curSlot]!.sprintBoard!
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
  }, [roomCode, pushPopup]);

  const serverTimeNow = nowTs + clockOffset;

  const me =
    snapshot && (mySlot === 'A' || mySlot === 'B') ? snapshot.players[mySlot] : snapshot?.players.A;
  const rivalSlot: 'A' | 'B' = mySlot === 'B' ? 'A' : 'B';
  const rival = snapshot?.players[rivalSlot] ?? null;

  // Countdown audio ticks & Victory fanfare
  const countdownSec = snapshot?.countdownEndsAt
    ? Math.max(0, Math.ceil((snapshot.countdownEndsAt - serverTimeNow) / 1000))
    : 3;

  useEffect(() => {
    if (snapshot?.status === 'countdown') {
      celebratedRef.current = false;
      setNotes({});
      setHintCell(null);
      setConfirmForfeit(false);
      if (countdownSec >= 1 && lastCountdownBeepRef.current !== countdownSec) {
        lastCountdownBeepRef.current = countdownSec;
        soundEngine.playCountdownTick(false);
      }
    } else if (snapshot?.status === 'active' && lastCountdownBeepRef.current !== 0) {
      if (lastCountdownBeepRef.current !== null) {
        soundEngine.playCountdownTick(true);
        pushPopup('FIGHT!', 'gold');
      }
      lastCountdownBeepRef.current = 0;
    }
  }, [snapshot?.status, countdownSec, pushPopup]);

  useEffect(() => {
    if (snapshot?.status === 'finished' && !celebratedRef.current) {
      celebratedRef.current = true;
      onMatchFinishedRefreshProfile();
      if (snapshot.winnerSlot === mySlot) {
        soundEngine.playVictory();
        confetti({ particleCount: 90, spread: 72, origin: { y: 0.6 } });
      }
    }
  }, [snapshot?.status, snapshot?.winnerSlot, mySlot, onMatchFinishedRefreshProfile]);

  const { displayBoard, optimisticCellSet } = useMemo(() => {
    if (!snapshot) {
      return { displayBoard: new Array<number>(81).fill(0), optimisticCellSet: new Set<number>() };
    }
    const base =
      snapshot.rulesMode === 'sprint' &&
      (mySlot === 'A' || mySlot === 'B') &&
      snapshot.players[mySlot]?.sprintBoard
        ? snapshot.players[mySlot]!.sprintBoard!
        : snapshot.board;

    const optKeys = Object.keys(optimisticDigits);
    if (optKeys.length === 0) {
      return { displayBoard: base, optimisticCellSet: new Set<number>() };
    }

    const merged = [...base];
    const optSet = new Set<number>();
    for (const k of optKeys) {
      const idx = Number(k);
      if (merged[idx] === 0) {
        merged[idx] = optimisticDigits[idx];
        optSet.add(idx);
      }
    }
    return { displayBoard: merged, optimisticCellSet: optSet };
  }, [snapshot, mySlot, optimisticDigits]);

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
        pushPopup('CRYO LOCKED!', 'crimson');
        return;
      }

      // 0ms Optimistic Local Render + Immediate Tactile Feedback!
      const seq = moveSeqRef.current++;
      soundEngine.playSelect();
      setOptimisticDigits((prev) => ({ ...prev, [selectedCell]: digit }));
      setHintCell((hc) => (hc === selectedCell ? null : hc));
      socketRef.current?.send({
        type: 'place_digit',
        cellIndex: selectedCell,
        digit,
        seq,
      });
    },
    [snapshot, selectedCell, displayBoard, lockoutRemainingSec, noteMode, cryoLockedAgainstMe, pushPopup]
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

  // Keyboard controls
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
      <SpotlightCard style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
        <div className="arcade-title" style={{ fontSize: '1.35rem', fontWeight: 800 }}>
          Entering Arena Room <span className="tabular-nums" style={{ color: 'var(--accent-primary)' }}>{roomCode}</span>...
        </div>
      </SpotlightCard>
    );
  }

  const myScore = me?.score ?? 0;
  const rivalScore = rival?.score ?? 0;
  const totalScore = myScore + rivalScore;
  const myPct = totalScore === 0 ? 50 : Math.max(12, Math.min(88, (myScore / totalScore) * 100));

  const timeLeftSec = snapshot.endsAt
    ? Math.max(0, Math.ceil((snapshot.endsAt - serverTimeNow) / 1000))
    : 360;

  const latestTelemetry = snapshot.telemetryFeed[0];
  const mySectors = snapshot.sectorOwners.filter((o) => o === mySlot).length;
  const rivalSectors = snapshot.sectorOwners.filter((o) => o === rivalSlot).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      {/* Full-Screen Arcade 3-2-1 Countdown Overlay */}
      <AnimatePresence>
        {snapshot.status === 'countdown' && (
          <m.div
            key="countdown-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="arcade-countdown-overlay"
          >
            <m.div
              key={countdownSec}
              initial={{ scale: 0.45, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.5, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 450, damping: 24 }}
              style={{ textAlign: 'center' }}
            >
              <div
                className="arcade-title tabular-nums"
                style={{
                  fontSize: '5.5rem',
                  fontWeight: 800,
                  color: '#fde047',
                  textShadow: '0 0 36px rgba(250, 204, 21, 0.75)',
                  lineHeight: 1,
                }}
              >
                {Math.max(1, countdownSec)}
              </div>
              <div
                className="arcade-title"
                style={{
                  fontSize: '1.15rem',
                  fontWeight: 800,
                  color: '#fff',
                  marginTop: '0.5rem',
                  letterSpacing: '0.12em',
                }}
              >
                {me?.handle ?? 'YOU'} VS {rival?.handle ?? 'RIVAL'}
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Top PvP Tug-of-War & 3x3 Sector Scoreboard */}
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="icon-btn" onClick={onExit}>
              <ArrowLeft size={15} /> Lobby
            </button>
            <span className="badge tabular-nums">PIN {snapshot.roomCode}</span>
            <span className="badge">
              {snapshot.rulesMode.toUpperCase()} • {snapshot.difficulty.replace('_', ' ').toUpperCase()}
              {(snapshot.roundNumber ?? 1) > 1 ? ` • R${snapshot.roundNumber}` : ''}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            {emoteToast && (
              <span className="badge" style={{ borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }}>
                {emoteToast}
              </span>
            )}
            {pingMs !== null && (
              <span className="badge tabular-nums" style={{ color: 'var(--accent-success)' }} title="Live Arena Ping">
                <Wifi size={11} /> {pingMs}ms
              </span>
            )}
            <span className="badge tabular-nums" style={{ fontSize: '0.84rem' }}>
              <Clock size={13} />{' '}
              {Math.floor(timeLeftSec / 60)}:{String(timeLeftSec % 60).padStart(2, '0')}
            </span>
            {snapshot.status === 'active' && (
              <button
                type="button"
                className="danger-btn"
                style={{ padding: '0.28rem 0.6rem', fontSize: '0.72rem' }}
                onClick={() => {
                  if (!confirmForfeit) {
                    setConfirmForfeit(true);
                    window.setTimeout(() => setConfirmForfeit(false), 3500);
                  } else {
                    socketRef.current?.send({ type: 'forfeit' });
                    setConfirmForfeit(false);
                  }
                }}
              >
                <Flag size={12} /> {confirmForfeit ? 'Tap Confirm' : 'Forfeit'}
              </button>
            )}
          </div>
        </div>

        <div className="duel-players-row">
          {/* Player Crest (Cyan) */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: 'var(--crest-cyan)',
                  boxShadow: '0 0 8px var(--crest-cyan)',
                }}
              />
              <span style={{ fontWeight: 800, fontSize: '1.02rem' }}>
                {me?.handle ?? profile.handle}
              </span>
              {(me?.combo ?? 0) > 1 && (
                <span className="badge" style={{ color: '#facc15', borderColor: '#f59e0b' }}>
                  {me?.combo}× COMBO
                </span>
              )}
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.48rem', fontWeight: 800, color: 'var(--crest-cyan)' }}>
              {myScore}{' '}
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                PTS • {mySectors}/9 SECTORS
              </span>
            </div>
          </div>

          {/* Center 3x3 Mini-Sector Ownership Matrix */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
            <div className="mini-sector-map" title="3x3 Sector Control">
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
            <span className="arcade-title" style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: 800 }}>
              TURF
            </span>
          </div>

          {/* Rival Crest (Crimson) */}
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
                  title="Rival Focus Mana"
                >
                  <Zap size={11} color="#facc15" /> {rival.energy}⚡
                </span>
              )}
              <span style={{ fontWeight: 800, fontSize: '1.02rem' }}>
                {rival ? rival.handle : 'Waiting for Rival...'}
              </span>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: 'var(--crest-crimson)',
                  boxShadow: '0 0 8px var(--crest-crimson)',
                }}
              />
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.48rem', fontWeight: 800, color: 'var(--crest-crimson)' }}>
              {rivalScore}{' '}
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                PTS • {rivalSectors}/9 SECTORS
              </span>
            </div>
          </div>
        </div>

        <div className="tug-bar">
          <div className="tug-fill-a" style={{ width: `${myPct}%` }} />
          <div className="tug-fill-b" style={{ width: `${100 - myPct}%` }} />
        </div>

        {latestTelemetry && (
          <div
            style={{
              background: 'var(--surface-2)',
              borderRadius: '10px',
              padding: '0.42rem 0.8rem',
              fontSize: '0.8rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderLeft: '3px solid var(--accent-primary)',
            }}
          >
            <span>
              <strong>ARENA:</strong> {latestTelemetry.headline}{' '}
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

      {/* Waiting Room Challenger Invite Bar */}
      {snapshot.status === 'waiting' && (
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
          <div>
            <div className="arcade-title" style={{ fontWeight: 800, fontSize: '1.15rem' }}>
              Room PIN:{' '}
              <span className="tabular-nums" style={{ color: 'var(--accent-primary)', letterSpacing: '0.08em' }}>
                {roomCode}
              </span>{' '}
              — Ready for Challenger
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Share this invite link or 6-letter PIN with a friend, beam an instant duel invite, or spar an AI Rival right now!
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <ArcadeButton variant="cyan" size="sm" onClick={copyShareInvite}>
              {copiedCode ? <Check size={14} /> : <Copy size={14} />}
              {copiedCode ? 'Invite Link Copied!' : 'Copy Invite Link'}
            </ArcadeButton>
            <ArcadeButton
              variant="emerald"
              size="sm"
              onClick={() => onOpenFriendsToInvite(roomCode)}
            >
              <Users size={14} /> Challenge Friend
            </ArcadeButton>
            <ArcadeButton
              variant="gold"
              size="sm"
              shimmer
              onClick={() => socketRef.current?.send({ type: 'add_bot' })}
            >
              <Bot size={15} /> Battle Rival Bot
            </ArcadeButton>
          </div>
        </SpotlightCard>
      )}

      {/* 2-Column 9x9 Arena Stage */}
      <div className="sudoku-stage-layout">
        <SudokuBoard
          givens={snapshot.givens}
          board={displayBoard}
          notes={notes}
          selectedCell={selectedCell}
          onSelectCell={handleSelectCell}
          cellOwners={snapshot.rulesMode === 'dominion' ? snapshot.cellOwners : undefined}
          mySlot={mySlot === 'B' ? 'B' : 'A'}
          optimisticCells={optimisticCellSet}
          combatPopups={combatPopups}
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
            <div className="arcade-title" style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <MessageSquare size={13} /> Arena Emotes
            </div>
            <div style={{ display: 'flex', gap: '0.38rem', flexWrap: 'wrap' }}>
              {QUICK_EMOTES.map((txt) => (
                <button
                  key={txt}
                  type="button"
                  className="icon-btn"
                  style={{ fontSize: '0.73rem', padding: '0.32rem 0.58rem' }}
                  onClick={() => socketRef.current?.send({ type: 'emote', text: txt })}
                >
                  {txt}
                </button>
              ))}
              <button
                type="button"
                className="icon-btn"
                style={{ fontSize: '0.73rem', padding: '0.32rem 0.58rem' }}
                onClick={copyShareInvite}
                title="Copy Room Invite Link"
              >
                <Share2 size={12} /> Share
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Post-Match Result Modal */}
      {snapshot.status === 'finished' && (
        <div className="modal-backdrop">
          <m.div
            initial={{ scale: 0.86, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="modal-card"
            style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '1rem' }}
          >
            <span className="badge" style={{ alignSelf: 'center' }}>
              {snapshot.queueType.toUpperCase()} MATCH COMPLETE
            </span>
            <h2 className="arcade-title" style={{ fontSize: '1.9rem', fontWeight: 800 }}>
              {snapshot.winnerSlot === 'draw'
                ? 'Arena Draw!'
                : snapshot.winnerSlot === mySlot
                ? 'Victory!'
                : 'Defeat — GG!'}
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
              {snapshot.winReason}
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '0.75rem',
                background: 'var(--surface-2)',
                padding: '0.95rem',
                borderRadius: '16px',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                <div style={{ fontWeight: 800 }}>{me?.handle ?? 'You'}</div>
                <div className="tabular-nums" style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--crest-cyan)' }}>
                  {myScore} pts
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  {mySectors} Sectors • {me?.cellsSolved ?? 0} Cells • {me?.mistakes ?? 0} Miss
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
                <div style={{ fontWeight: 800 }}>{rival?.handle ?? 'Rival'}</div>
                <div className="tabular-nums" style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--crest-crimson)' }}>
                  {rivalScore} pts
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  {rivalSectors} Sectors • {rival?.cellsSolved ?? 0} Cells • {rival?.mistakes ?? 0} Miss
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'center' }}>
              <ArcadeButton variant="neutral" size="md" onClick={onExit}>
                Arena Lobby
              </ArcadeButton>
              <ArcadeButton
                variant="gold"
                size="md"
                shimmer
                onClick={() => socketRef.current?.send({ type: 'rematch' })}
              >
                <RotateCcw size={15} /> Instant Rematch
              </ArcadeButton>
            </div>
          </m.div>
        </div>
      )}
    </div>
  );
};
