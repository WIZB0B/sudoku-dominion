import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Flame,
  Gem,
  Hash,
  Heart,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  CELL_PEERS,
  checkHouseCompletions,
  findBestLogicalCell,
  generatePuzzle,
  getCandidatesForCell,
  getCol,
  getOrthogonalNeighbors,
  getRow,
  getSector,
  getSectorCells,
} from '../../shared/sudokuEngine';
import { CAMPAIGN_BOSSES } from '../../shared/campaignData';
import { TACTICAL_CARDS } from '../../shared/cards';
import type { CampaignLevelDef, CardId, Difficulty } from '../../shared/types';
import { soundEngine } from '../audio/soundEngine';
import { SudokuBoard } from './SudokuBoard';
import { NumberPad } from './NumberPad';
import { TacticalDeckBar } from './TacticalDeckBar';
import { ArcadeButton, type CombatPopupItem } from './ui/ArcadePrimitives';

export interface SoloGameConfig {
  mode: 'classic' | 'campaign';
  difficulty: Difficulty;
  seed: string;
  label: string;
  campaignLevel?: CampaignLevelDef;
}

export interface SoloGameViewProps {
  config: SoloGameConfig;
  equippedCards: CardId[];
  onBack: () => void;
  onCampaignComplete?: (result: {
    levelNumber: number;
    stars: number;
    timeSec: number;
    score: number;
    isBoss: boolean;
  }) => void;
  onNextCampaignLevel?: (nextLevelNumber: number) => void;
}

interface HistorySnapshot {
  board: number[];
  notes: Record<number, number[]>;
}

export const SoloGameView: React.FC<SoloGameViewProps> = ({
  config,
  equippedCards,
  onBack,
  onCampaignComplete,
  onNextCampaignLevel,
}) => {
  const lvl = config.campaignLevel;
  const boss = lvl?.bossId ? CAMPAIGN_BOSSES[lvl.bossId] : null;

  const puzzle = useMemo(
    () =>
      generatePuzzle(config.seed, config.difficulty, {
        nexusCount: config.mode === 'campaign' ? lvl?.nexusCount ?? 6 : 0,
        relicCount: lvl?.relicCount ?? 0,
        frostCount: lvl?.frostCount ?? 0,
      }),
    [config.seed, config.difficulty, config.mode, lvl]
  );

  const [board, setBoard] = useState<number[]>(() => [...puzzle.givens]);
  const [notes, setNotes] = useState<Record<number, number[]>>({});
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [selectedCell, setSelectedCell] = useState<number | null>(40);
  const [noteMode, setNoteMode] = useState<boolean>(false);

  const [frostCells, setFrostCells] = useState<number[]>(() => [...puzzle.frostCells]);
  const [fogSectors, setFogSectors] = useState<number[]>(() => [...(lvl?.fogSectors ?? [])]);
  const [sectorCrossSolves, setSectorCrossSolves] = useState<Record<number, number>>({});

  const [score, setScore] = useState<number>(0);
  const [mistakes, setMistakes] = useState<number>(0);
  const maxMistakes =
    lvl?.mistakeLimit ??
    (config.difficulty === 'easy' ? 5 : config.difficulty === 'medium' ? 4 : 3);

  const [combo, setCombo] = useState<number>(0);
  const [comboExpiresAt, setComboExpiresAt] = useState<number>(0);
  const [energy, setEnergy] = useState<number>(0);
  const [cardCooldowns, setCardCooldowns] = useState<Partial<Record<CardId, number>>>({});
  const [surgeCharges, setSurgeCharges] = useState<number>(0);
  const [overclockUntil, setOverclockUntil] = useState<number>(0);
  const [wardUntil, setWardUntil] = useState<number>(0);

  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [bonusTimeSec, setBonusTimeSec] = useState<number>(0);
  const [hintsLeft, setHintsLeft] = useState<number>(3);
  const [hintBanner, setHintBanner] = useState<string | null>(null);
  const [hintCell, setHintCell] = useState<number | null>(null);
  const [errorCell, setErrorCell] = useState<number | null>(null);

  // Boss Battle reactive state
  const [bossHp, setBossHp] = useState<number>(boss?.maxIntegrity ?? 0);
  const [ritualCell, setRitualCell] = useState<number | null>(null);
  const [bossNextCastIn, setBossNextCastIn] = useState<number>(boss?.abilityIntervalSec ?? 16);
  const [bossStunSec, setBossStunSec] = useState<number>(0);
  const [bossBlindSec, setBossBlindSec] = useState<number>(0);
  const [bossMaskNotesSec, setBossMaskNotesSec] = useState<number>(0);
  const [statusFeed, setStatusFeed] = useState<string>(
    lvl?.objectiveSummary ?? 'Deduce every cell using pure logic.'
  );

  const [outcome, setOutcome] = useState<'playing' | 'won' | 'lost'>('playing');
  const [combatPopups, setCombatPopups] = useState<CombatPopupItem[]>([]);
  const [nowTs, setNowTs] = useState<number>(Date.now());
  const reportedWinRef = useRef<boolean>(false);

  const pushPopup = useCallback((text: string, tone: CombatPopupItem['tone']) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setCombatPopups((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setCombatPopups((prev) => prev.filter((p) => p.id !== id));
    }, 900);
  }, []);

  // Reset all state when config changes (e.g. clicking Next Level)
  useEffect(() => {
    setBoard([...puzzle.givens]);
    setNotes({});
    setHistory([]);
    setSelectedCell(40);
    setNoteMode(false);
    setFrostCells([...puzzle.frostCells]);
    setFogSectors([...(lvl?.fogSectors ?? [])]);
    setSectorCrossSolves({});
    setScore(0);
    setMistakes(0);
    setCombo(0);
    setComboExpiresAt(0);
    setEnergy(0);
    setCardCooldowns({});
    setSurgeCharges(0);
    setOverclockUntil(0);
    setWardUntil(0);
    setElapsedSec(0);
    setBonusTimeSec(0);
    setHintsLeft(3);
    setHintBanner(null);
    setHintCell(null);
    setErrorCell(null);
    setBossHp(boss?.maxIntegrity ?? 0);
    setRitualCell(null);
    setBossNextCastIn(boss?.abilityIntervalSec ?? 16);
    setBossStunSec(0);
    setBossBlindSec(0);
    setBossMaskNotesSec(0);
    setStatusFeed(lvl?.objectiveSummary ?? 'Deduce every cell using pure logic.');
    setOutcome('playing');
    reportedWinRef.current = false;
  }, [puzzle, lvl, boss]);

  // 1-second authoritative solo game & Boss battle loop
  useEffect(() => {
    if (outcome !== 'playing') return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setNowTs(now);
      setElapsedSec((s) => s + 1);

      setBossBlindSec((s) => Math.max(0, s - 1));
      setBossMaskNotesSec((s) => Math.max(0, s - 1));

      if (boss) {
        setBossStunSec((stun) => {
          if (stun > 0) return stun - 1;

          setBossNextCastIn((cd) => {
            if (cd > 1) return cd - 1;

            // Boss casts or resolves Ritual!
            soundEngine.playBossAlert();
            const isShielded = wardUntil > Date.now();

            setRitualCell((currentRitual) => {
              // If a previous Ritual Cell went unsolved, trigger Boss ability consequence!
              if (currentRitual !== null && board[currentRitual] === 0 && !isShielded) {
                switch (boss.abilityType) {
                  case 'frost_seals':
                  case 'sector_freeze': {
                    const empties = board
                      .map((v, idx) => (v === 0 && !frostCells.includes(idx) ? idx : -1))
                      .filter((i) => i !== -1);
                    const newlyFrozen = empties.slice(0, 2);
                    setFrostCells((prev) => Array.from(new Set([...prev, ...newlyFrozen])));
                    setStatusFeed(`${boss.name} cast ${boss.abilityName} — 2 cells frozen!`);
                    break;
                  }
                  case 'gilded_tribute': {
                    const heal = Math.round(boss.maxIntegrity * 0.1);
                    setBossHp((hp) => Math.min(boss.maxIntegrity, hp + heal));
                    setStatusFeed(`${boss.name} siphoned Tribute (+${heal} Boss Integrity)!`);
                    break;
                  }
                  case 'prism_blind': {
                    setBossBlindSec(10);
                    setStatusFeed(`${boss.name} cast Prismatic Glare — digit highlights suppressed (10s)!`);
                    break;
                  }
                  case 'doomsday_clock': {
                    setBonusTimeSec((b) => b - 10);
                    setStatusFeed(`${boss.name}'s Pendulum tolled (-10s on stage clock)!`);
                    break;
                  }
                  case 'vine_notes': {
                    setBossMaskNotesSec(8);
                    setStatusFeed(`${boss.name} veiled your calligraphy notes for 8s!`);
                    break;
                  }
                  case 'volatile_embers': {
                    setMistakes((m) => m + 1);
                    setStatusFeed(`Volatile Ember detonated! (-1 Shield)`);
                    break;
                  }
                  case 'umbral_eclipse':
                  case 'architect_singularity': {
                    setFogSectors((prev) => (prev.includes(4) ? [0, 8] : [4]));
                    const heal = boss.abilityType === 'architect_singularity' ? 45 : 0;
                    if (heal > 0) {
                      setBossHp((hp) => Math.min(boss.maxIntegrity, hp + heal));
                    }
                    setStatusFeed(`${boss.name} unleashed ${boss.abilityName}!`);
                    break;
                  }
                  case 'iron_armor': {
                    setStatusFeed(`${boss.name} reinforced Aegis Plating — chain >=3x Combos!`);
                    break;
                  }
                }
              } else if (currentRitual !== null && isShielded) {
                setStatusFeed(`Aegis Ward blocked ${boss.name}'s ${boss.abilityName}!`);
              }

              // Select next Ritual Target Cell among open, unfrosted cells
              const candidates = board
                .map((v, idx) => (v === 0 && !frostCells.includes(idx) ? idx : -1))
                .filter((i) => i !== -1);
              if (candidates.length === 0) return null;
              const pick = candidates[(elapsedSec * 7 + 3) % candidates.length];
              if (currentRitual === null) {
                setStatusFeed(
                  `${boss.name} marked a Ritual Cell (Row ${getRow(pick) + 1}, Col ${
                    getCol(pick) + 1
                  }) — solve it to interrupt & stun!`
                );
              }
              return pick;
            });

            const overdrive =
              boss.abilityType === 'architect_singularity' && bossHp < boss.maxIntegrity * 0.5;
            return overdrive ? Math.max(9, boss.abilityIntervalSec - 3) : boss.abilityIntervalSec;
          });

          return 0;
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [outcome, boss, board, frostCells, elapsedSec, wardUntil, bossHp]);

  // Check time limit or mistake loss
  const remainingTimeSec =
    lvl?.timeLimitSec != null ? lvl.timeLimitSec + bonusTimeSec - elapsedSec : null;

  useEffect(() => {
    if (outcome !== 'playing') return;
    if (mistakes >= maxMistakes) {
      setOutcome('lost');
      soundEngine.playMistake();
    } else if (remainingTimeSec !== null && remainingTimeSec <= 0) {
      setOutcome('lost');
      soundEngine.playMistake();
    }
  }, [mistakes, maxMistakes, remainingTimeSec, outcome]);

  // Evaluate Victory Conditions across all 5 Level Archetypes!
  const evaluateWin = useCallback(
    (nextBoard: number[], nextBossHp: number, finalScore: number) => {
      if (reportedWinRef.current) return;

      let won = false;
      const allSolved = nextBoard.every((v) => v !== 0);

      if (!lvl || lvl.objectiveType === 'classic_purge' || lvl.objectiveType === 'tempo_blitz') {
        won = allSolved;
      } else if (lvl.objectiveType === 'relic_harvest') {
        won = puzzle.relicCells.every((idx) => nextBoard[idx] !== 0) || allSolved;
      } else if (lvl.objectiveType === 'digit_hunt') {
        won =
          lvl.targetDigits.every(
            (d) => nextBoard.filter((val) => val === d).length === 9
          ) || allSolved;
      } else if (lvl.objectiveType === 'boss_duel') {
        won = nextBossHp <= 0 || allSolved;
      }

      if (won) {
        reportedWinRef.current = true;
        setOutcome('won');
        soundEngine.playVictory();
        confetti({ particleCount: 75, spread: 68, origin: { y: 0.62 } });

        if (lvl && onCampaignComplete) {
          const [t3, t2] = lvl.starThresholdsSec;
          let stars = 1;
          if (elapsedSec <= t3 && mistakes <= 1) stars = 3;
          else if (elapsedSec <= t2 && mistakes <= 2) stars = 2;

          onCampaignComplete({
            levelNumber: lvl.levelNumber,
            stars,
            timeSec: Math.max(1, elapsedSec),
            score: finalScore,
            isBoss: lvl.objectiveType === 'boss_duel',
          });
        }
      }
    },
    [lvl, puzzle.relicCells, elapsedSec, mistakes, onCampaignComplete]
  );

  const handleDigitInput = useCallback(
    (digit: number) => {
      if (outcome !== 'playing' || selectedCell === null) return;
      if (puzzle.givens[selectedCell] !== 0 || board[selectedCell] !== 0) return;

      if (frostCells.includes(selectedCell)) {
        soundEngine.playMistake();
        setStatusFeed('That cell is encased in Frost! Solve an orthogonal neighbor to shatter it.');
        return;
      }

      if (noteMode) {
        soundEngine.playNoteTick();
        setHistory((h) => [...h.slice(-25), { board: [...board], notes: { ...notes } }]);
        setNotes((prev) => {
          const existing = prev[selectedCell] ?? [];
          const updated = existing.includes(digit)
            ? existing.filter((n) => n !== digit)
            : [...existing, digit].sort((a, b) => a - b);
          return { ...prev, [selectedCell]: updated };
        });
        return;
      }

      const isCorrect = puzzle.solution[selectedCell] === digit;
      if (!isCorrect) {
        soundEngine.playMistake();
        setMistakes((m) => m + 1);
        setCombo(0);
        setComboExpiresAt(0);
        setErrorCell(selectedCell);
        window.setTimeout(() => setErrorCell(null), 360);
        return;
      }

      // Valid placement!
      setHistory((h) => [...h.slice(-25), { board: [...board], notes: { ...notes } }]);
      const nextBoard = [...board];
      nextBoard[selectedCell] = digit;
      setBoard(nextBoard);
      setHintCell((hc) => (hc === selectedCell ? null : hc));

      // Auto-prune matching candidate notes from all 20 peer cells
      setNotes((prev) => {
        const next: Record<number, number[]> = { ...prev };
        delete next[selectedCell];
        for (const peer of CELL_PEERS[selectedCell]) {
          if (next[peer]?.includes(digit)) {
            next[peer] = next[peer].filter((n) => n !== digit);
          }
        }
        return next;
      });

      const now = Date.now();
      const hasOverclock = overclockUntil > now;
      const nextCombo = hasOverclock || comboExpiresAt > now ? combo + 1 : 1;
      setCombo(nextCombo);
      setComboExpiresAt(now + (hasOverclock ? 14000 : 9500));

      const isNexus = puzzle.nexusCells.includes(selectedCell);
      soundEngine.playPlace(nextCombo, isNexus);

      // Shatter adjacent Frost cells
      const ortho = getOrthogonalNeighbors(selectedCell);
      const shattered = frostCells.some((f) => ortho.includes(f));
      if (shattered) {
        setFrostCells((prev) => prev.filter((f) => !ortho.includes(f)));
        soundEngine.playFrostShatter();
        setStatusFeed('Frost Seal shattered by orthogonal deduction!');
      }

      // Illuminate Umbral Fog Sectors when intersecting row/col cells outside the box are solved
      if (fogSectors.length > 0) {
        const r = getRow(selectedCell);
        const c = getCol(selectedCell);
        const nextCounts = { ...sectorCrossSolves };
        const toClear: number[] = [];
        for (const fs of fogSectors) {
          const fsRowBand = Math.floor(fs / 3);
          const fsColBand = fs % 3;
          if (
            getSector(selectedCell) !== fs &&
            (Math.floor(r / 3) === fsRowBand || Math.floor(c / 3) === fsColBand)
          ) {
            nextCounts[fs] = (nextCounts[fs] ?? 0) + 1;
            if (nextCounts[fs] >= 2) toClear.push(fs);
          }
        }
        setSectorCrossSolves(nextCounts);
        if (toClear.length > 0) {
          setFogSectors((prev) => prev.filter((s) => !toClear.includes(s)));
          setStatusFeed(`Illuminated Umbral Sector ${toClear.map((n) => n + 1).join(', ')}!`);
        }
      }

      const houses = checkHouseCompletions(nextBoard, selectedCell);
      const anyHouse = houses.rowCompleted || houses.colCompleted || houses.sectorCompleted;
      if (anyHouse) {
        soundEngine.playSectorCapture(houses.rowCompleted && houses.sectorCompleted);
        if (lvl?.objectiveType === 'tempo_blitz' || boss?.abilityType === 'doomsday_clock') {
          setBonusTimeSec((b) => b + 12);
        }
      }

      let pts = Math.round((isNexus ? 200 : 100) * (1 + Math.min(nextCombo - 1, 6) * 0.15));
      if (surgeCharges > 0) {
        pts *= 2;
        setSurgeCharges((c) => c - 1);
      }
      if (anyHouse) pts += hasOverclock ? 190 : 150;

      const nextScore = score + pts;
      setScore(nextScore);
      setEnergy((e) => Math.min(10, e + 1 + (isNexus ? 1 : 0) + (anyHouse ? 1 : 0)));

      // Boss Integrity Damage Calculation
      let nextBossHp = bossHp;
      if (boss) {
        let dmg = Math.round(14 * (1 + Math.min(nextCombo - 1, 6) * 0.22));
        if (isNexus) dmg = Math.round(dmg * 1.5);
        if (anyHouse) dmg += 38;
        if (boss.abilityType === 'iron_armor' && nextCombo < 3 && !anyHouse) {
          dmg = Math.round(dmg * 0.55);
        }
        if (bossStunSec > 0) {
          dmg = Math.round(dmg * 1.5);
        }
        if (ritualCell === selectedCell) {
          const critMult = boss.abilityType === 'volatile_embers' ? 3 : 2.1;
          dmg = Math.round(dmg * critMult);
          setRitualCell(null);
          setBossStunSec(8);
          setBossNextCastIn(boss.abilityIntervalSec);
          soundEngine.playSectorCapture(true);
          pushPopup(`RITUAL STUN! -${dmg} HP`, 'gold');
          setStatusFeed(`RITUAL INTERRUPTED! ${boss.name} stunned for 8s (${dmg} CRIT DMG)!`);
        } else {
          pushPopup(`-${dmg} BOSS HP`, isNexus ? 'gold' : 'cyan');
        }
        nextBossHp = Math.max(0, bossHp - dmg);
        setBossHp(nextBossHp);
      } else if (anyHouse) {
        pushPopup(`HOUSE CLEAR +${pts}!`, 'emerald');
      } else if (isNexus) {
        pushPopup(`+${pts} NEXUS!`, 'gold');
      } else if (nextCombo > 1) {
        pushPopup(`+${pts} (${nextCombo}× COMBO)`, 'cyan');
      }

      evaluateWin(nextBoard, nextBossHp, nextScore);
    },
    [
      outcome,
      selectedCell,
      puzzle,
      board,
      frostCells,
      noteMode,
      notes,
      overclockUntil,
      comboExpiresAt,
      combo,
      fogSectors,
      sectorCrossSolves,
      lvl,
      boss,
      surgeCharges,
      score,
      bossHp,
      bossStunSec,
      ritualCell,
      pushPopup,
      evaluateWin,
    ]
  );

  const handleErase = useCallback(() => {
    if (outcome !== 'playing' || selectedCell === null) return;
    if (puzzle.givens[selectedCell] !== 0 || board[selectedCell] !== 0) return;
    if ((notes[selectedCell]?.length ?? 0) > 0) {
      setNotes((prev) => {
        const copy = { ...prev };
        delete copy[selectedCell];
        return copy;
      });
    }
  }, [outcome, selectedCell, puzzle.givens, board, notes]);

  const handleUndo = useCallback(() => {
    if (history.length === 0 || outcome !== 'playing') return;
    const last = history[history.length - 1];
    setBoard(last.board);
    setNotes(last.notes);
    setHistory((h) => h.slice(0, -1));
  }, [history, outcome]);

  const handleHint = useCallback(() => {
    if (hintsLeft <= 0 || outcome !== 'playing') return;
    const hint = findBestLogicalCell(board, new Set(frostCells));
    if (!hint) return;
    setHintsLeft((h) => h - 1);
    setSelectedCell(hint.cellIndex);
    setHintCell(hint.cellIndex);
    setHintBanner(`Tutor: ${hint.reason} Candidates: [${hint.candidates.join(', ')}]`);
    setNotes((prev) => ({ ...prev, [hint.cellIndex]: hint.candidates }));
    soundEngine.playSelect();
  }, [hintsLeft, outcome, board, frostCells]);

  const handleCastSoloCard = useCallback(
    (cardId: CardId) => {
      if (outcome !== 'playing') return;
      const def = TACTICAL_CARDS[cardId];
      const now = Date.now();
      if (energy < def.energyCost || (cardCooldowns[cardId] ?? 0) > now) return;

      setEnergy((e) => e - def.energyCost);
      setCardCooldowns((cd) => ({ ...cd, [cardId]: now + def.cooldownSec * 1000 }));
      soundEngine.playCardCast(false);

      switch (cardId) {
        case 'sovereign_surge':
          setSurgeCharges(3);
          setStatusFeed('Sovereign Surge active: next 3 cells deal 2x Score!');
          break;
        case 'overclock':
          setOverclockUntil(now + 14000);
          setStatusFeed('Overclock active: Combo locked for 14s!');
          break;
        case 'logic_lens': {
          const hint = findBestLogicalCell(board, new Set(frostCells));
          if (hint) {
            setSelectedCell(hint.cellIndex);
            setHintCell(hint.cellIndex);
            const secCells = getSectorCells(getSector(hint.cellIndex));
            setNotes((prev) => {
              const next = { ...prev };
              for (const idx of secCells) {
                if (board[idx] === 0) {
                  next[idx] = getCandidatesForCell(board, idx);
                }
              }
              return next;
            });
            setStatusFeed(`Logic Lens scanned Sector ${getSector(hint.cellIndex) + 1}!`);
          }
          break;
        }
        case 'aegis_ward':
          setWardUntil(now + 12000);
          setBossBlindSec(0);
          setBossMaskNotesSec(0);
          setStatusFeed('Aegis Ward active: cleansed debuffs & shielded for 12s!');
          break;
        case 'cryo_lock':
        case 'siphon_pulse':
        case 'ink_shroud':
        case 'candidate_static':
          if (boss) {
            setBossStunSec((s) => s + 5);
            const chip = Math.round(boss.maxIntegrity * 0.08);
            const nextHp = Math.max(0, bossHp - chip);
            setBossHp(nextHp);
            setStatusFeed(`${def.name} disrupted ${boss.name} (-${chip} Integrity, +5s Stun)!`);
            evaluateWin(board, nextHp, score);
          } else {
            setFrostCells((prev) => prev.slice(2));
            setStatusFeed(`${def.name} resonance shattered up to 2 Frost Seals!`);
          }
          break;
      }
    },
    [outcome, energy, cardCooldowns, board, frostCells, boss, bossHp, evaluateWin, score]
  );

  // Full Keyboard Controls (1-9, Arrows/WASD, N for Notes, Backspace, Z Undo)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        handleDigitInput(Number(e.key));
        return;
      }
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setNoteMode((m) => !m);
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleErase();
        return;
      }
      if ((e.key === 'z' || e.key === 'Z') && (e.metaKey || e.ctrlKey || !e.shiftKey)) {
        if (e.key === 'z' || e.key === 'Z') {
          e.preventDefault();
          handleUndo();
          return;
        }
      }

      if (selectedCell !== null) {
        const r = getRow(selectedCell);
        const c = getCol(selectedCell);
        if (e.key === 'ArrowUp' || e.key === 'w') {
          e.preventDefault();
          setSelectedCell(((r + 8) % 9) * 9 + c);
        } else if (e.key === 'ArrowDown' || e.key === 's') {
          e.preventDefault();
          setSelectedCell(((r + 1) % 9) * 9 + c);
        } else if (e.key === 'ArrowLeft' || e.key === 'a') {
          e.preventDefault();
          setSelectedCell(r * 9 + ((c + 8) % 9));
        } else if (e.key === 'ArrowRight' || e.key === 'd') {
          e.preventDefault();
          setSelectedCell(r * 9 + ((c + 1) % 9));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDigitInput, handleErase, handleUndo, selectedCell]);

  const formatTime = (sec: number) => {
    const clean = Math.max(0, sec);
    const m = Math.floor(clean / 60);
    const s = clean % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const relicsRemaining = puzzle.relicCells.filter((idx) => board[idx] === 0).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Stage Top Bar */}
      <div
        className="glass-panel"
        style={{
          padding: '0.85rem 1.15rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button type="button" className="icon-btn" onClick={onBack}>
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{config.label}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{statusFeed}</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          {lvl?.objectiveType === 'relic_harvest' && (
            <span className="badge" style={{ color: 'var(--accent-success)' }}>
              <Gem size={13} /> {relicsRemaining} Relics Left
            </span>
          )}
          {lvl?.objectiveType === 'digit_hunt' && (
            <span className="badge" style={{ color: 'var(--accent-secondary)' }}>
              <Hash size={13} /> Targets: {lvl.targetDigits.join(', ')}
            </span>
          )}
          <span className="badge tabular-nums">
            <Sparkles size={12} color="var(--accent-secondary)" /> {score} pts{' '}
            {combo > 1 ? `(${combo}x)` : ''}
          </span>
          <span className="badge tabular-nums">
            <Heart size={12} color="var(--accent-danger)" /> {maxMistakes - mistakes}/{maxMistakes}{' '}
            Shields
          </span>
          <span className="badge tabular-nums">
            <Clock size={12} />{' '}
            {remainingTimeSec !== null
              ? `${formatTime(remainingTimeSec)} left`
              : formatTime(elapsedSec)}
          </span>
        </div>
      </div>

      {/* Reactive Boss Battle HUD */}
      {boss && (
        <div
          className="glass-panel"
          style={{
            padding: '0.95rem 1.2rem',
            borderColor: boss.accentColor,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.55rem',
          }}
        >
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
              <Flame size={20} color={boss.accentColor} />
              <div>
                <span style={{ fontWeight: 800, fontSize: '1.05rem' }}>{boss.name}</span>{' '}
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  — {boss.title}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              {bossStunSec > 0 ? (
                <span className="badge" style={{ background: 'var(--accent-success)', color: '#fff' }}>
                  STUNNED ({bossStunSec}s • 1.5× DMG)
                </span>
              ) : (
                <span className="badge tabular-nums" style={{ color: boss.accentColor }}>
                  {boss.abilityName} in {bossNextCastIn}s
                </span>
              )}
              <span className="tabular-nums" style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                {bossHp} / {boss.maxIntegrity} HP
              </span>
            </div>
          </div>

          <div
            style={{
              width: '100%',
              height: '11px',
              background: 'var(--surface-3)',
              borderRadius: '99px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${Math.max(0, Math.min(100, (bossHp / boss.maxIntegrity) * 100))}%`,
                height: '100%',
                background: `linear-gradient(90deg, ${boss.accentColor}, var(--accent-danger))`,
                transition: 'width 0.25s ease',
              }}
            />
          </div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            <Shield size={12} style={{ display: 'inline', verticalAlign: 'middle' }} />{' '}
            {boss.counterHint}
          </div>
        </div>
      )}

      {hintBanner && (
        <div
          className="glass-panel"
          style={{
            padding: '0.65rem 1rem',
            borderColor: 'var(--accent-secondary)',
            fontSize: '0.84rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>{hintBanner}</span>
          <button
            type="button"
            className="icon-btn"
            style={{ padding: '0.2rem 0.55rem', fontSize: '0.75rem' }}
            onClick={() => setHintBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main 2-Column Playfield */}
      <div className="sudoku-stage-layout">
        <SudokuBoard
          givens={puzzle.givens}
          board={board}
          notes={notes}
          selectedCell={selectedCell}
          onSelectCell={(idx) => {
            setSelectedCell(idx);
            soundEngine.playSelect();
          }}
          combatPopups={combatPopups}
          nexusCells={puzzle.nexusCells}
          relicCells={puzzle.relicCells}
          frostCells={frostCells}
          fogSectors={fogSectors}
          notesMasked={bossMaskNotesSec > 0}
          suppressSameDigitHighlight={bossBlindSec > 0}
          ritualCell={ritualCell}
          hintCell={hintCell}
          errorCell={errorCell}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div className="glass-panel">
            <NumberPad
              board={board}
              noteMode={noteMode}
              onToggleNoteMode={() => setNoteMode((m) => !m)}
              onDigitPress={handleDigitInput}
              onErase={handleErase}
              onUndo={handleUndo}
              canUndo={history.length > 0}
              onHint={handleHint}
              hintsLeft={hintsLeft}
              targetDigits={lvl?.targetDigits}
            />
          </div>

          {config.mode === 'campaign' && (
            <TacticalDeckBar
              cards={equippedCards}
              energy={energy}
              cooldowns={cardCooldowns}
              now={nowTs}
              disabled={outcome !== 'playing'}
              onCastCard={handleCastSoloCard}
            />
          )}

          <div
            className="glass-panel"
            style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}
          >
            <strong>Controls:</strong> Click or Arrow/WASD keys to navigate •{' '}
            <kbd className="tabular-nums">1–9</kbd> place digit • <kbd>N</kbd> toggle Pencil Notes •{' '}
            <kbd>Z</kbd> Undo.
          </div>
        </div>
      </div>

      {/* Victory / Defeat Modal */}
      {outcome !== 'playing' && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <h2 className="arcade-title" style={{ fontSize: '1.8rem', fontWeight: 800 }}>
              {outcome === 'won'
                ? boss
                  ? `${boss.name} Defeated!`
                  : 'Stage Cleared!'
                : 'Stage Failed'}
            </h2>

            {outcome === 'won' && lvl && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem' }}>
                {[1, 2, 3].map((s) => {
                  const [t3, t2] = lvl.starThresholdsSec;
                  const earned =
                    elapsedSec <= t3 && mistakes <= 1 ? 3 : elapsedSec <= t2 && mistakes <= 2 ? 2 : 1;
                  return (
                    <Star
                      key={s}
                      size={32}
                      fill={s <= earned ? '#facc15' : 'transparent'}
                      color={s <= earned ? '#facc15' : 'var(--text-muted)'}
                    />
                  );
                })}
              </div>
            )}

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
              {outcome === 'won'
                ? `Cleared in ${formatTime(elapsedSec)} with ${score} pts (${mistakes} mistakes).`
                : mistakes >= maxMistakes
                ? 'Your shield integrity reached zero.'
                : 'The stage clock expired before the objective was completed.'}
            </p>

            <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <ArcadeButton variant="neutral" size="md" onClick={onBack}>
                World Map
              </ArcadeButton>
              <ArcadeButton
                variant="cyan"
                size="md"
                onClick={() => {
                  setBoard([...puzzle.givens]);
                  setNotes({});
                  setHistory([]);
                  setMistakes(0);
                  setElapsedSec(0);
                  setBonusTimeSec(0);
                  setScore(0);
                  setEnergy(0);
                  setFrostCells([...puzzle.frostCells]);
                  setBossHp(boss?.maxIntegrity ?? 0);
                  setOutcome('playing');
                  reportedWinRef.current = false;
                }}
              >
                <RotateCcw size={15} /> Replay
              </ArcadeButton>
              {outcome === 'won' && lvl && lvl.levelNumber < 100 && onNextCampaignLevel && (
                <ArcadeButton
                  variant="gold"
                  size="md"
                  shimmer
                  onClick={() => onNextCampaignLevel(lvl.levelNumber + 1)}
                >
                  Level {lvl.levelNumber + 1} <ArrowRight size={16} />
                </ArcadeButton>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
