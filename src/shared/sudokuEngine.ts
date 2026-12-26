import type { Difficulty } from './types';

/**
 * Deterministic 32-bit PRNG (Mulberry32) from any string seed.
 * Ensures identical puzzles across Campaign levels, Daily Challenges, and Multiplayer rooms.
 */
export function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed: string): () => number {
  let a = hashSeed(seed) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getRow(idx: number): number {
  return Math.floor(idx / 9);
}

export function getCol(idx: number): number {
  return idx % 9;
}

export function getSector(idx: number): number {
  return Math.floor(getRow(idx) / 3) * 3 + Math.floor(getCol(idx) / 3);
}

export function getSectorCells(sector: number): number[] {
  const startRow = Math.floor(sector / 3) * 3;
  const startCol = (sector % 3) * 3;
  const cells: number[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      cells.push((startRow + r) * 9 + (startCol + c));
    }
  }
  return cells;
}

export function getOrthogonalNeighbors(idx: number): number[] {
  const r = getRow(idx);
  const c = getCol(idx);
  const out: number[] = [];
  if (r > 0) out.push((r - 1) * 9 + c);
  if (r < 8) out.push((r + 1) * 9 + c);
  if (c > 0) out.push(r * 9 + (c - 1));
  if (c < 8) out.push(r * 9 + (c + 1));
  return out;
}

// Precompute peer indices (20 peers per cell) for ultra-fast constraint checks (<1ms)
export const CELL_PEERS: number[][] = Array.from({ length: 81 }, (_, idx) => {
  const r = getRow(idx);
  const c = getCol(idx);
  const s = getSector(idx);
  const set = new Set<number>();
  for (let i = 0; i < 81; i++) {
    if (i !== idx && (getRow(i) === r || getCol(i) === c || getSector(i) === s)) {
      set.add(i);
    }
  }
  return Array.from(set);
});

export const SECTOR_TRIADS: [number, number, number][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

/**
 * Bitmask candidate computation (bits 1..9).
 */
export function getCandidateMask(board: number[], idx: number): number {
  if (board[idx] !== 0) return 0;
  let used = 0;
  const peers = CELL_PEERS[idx];
  for (let i = 0; i < peers.length; i++) {
    const val = board[peers[i]];
    if (val > 0) used |= 1 << val;
  }
  return 0x3fe & ~used; // bits 1..9
}

export function maskToDigits(mask: number): number[] {
  const digits: number[] = [];
  for (let d = 1; d <= 9; d++) {
    if (mask & (1 << d)) digits.push(d);
  }
  return digits;
}

export function countBits(n: number): number {
  let c = 0;
  let v = n;
  while (v) {
    v &= v - 1;
    c++;
  }
  return c;
}

export function getCandidatesForCell(board: number[], idx: number): number[] {
  return maskToDigits(getCandidateMask(board, idx));
}

/**
 * Generates a complete valid 9x9 solved grid from a deterministic RNG.
 */
export function generateSolvedGrid(rng: () => number): number[] {
  const board = new Array<number>(81).fill(0);

  function fill(pos: number): boolean {
    if (pos === 81) return true;
    // Choose empty cell with minimum remaining values (MRV) for instant generation
    let bestIdx = -1;
    let bestMask = 0;
    let minCount = 10;

    for (let i = 0; i < 81; i++) {
      if (board[i] === 0) {
        const mask = getCandidateMask(board, i);
        const cnt = countBits(mask);
        if (cnt === 0) return false;
        if (cnt < minCount) {
          minCount = cnt;
          bestIdx = i;
          bestMask = mask;
          if (cnt === 1) break;
        }
      }
    }

    if (bestIdx === -1) return true;
    const digits = shuffleWithRng(maskToDigits(bestMask), rng);
    for (const d of digits) {
      board[bestIdx] = d;
      if (fill(pos + 1)) return true;
      board[bestIdx] = 0;
    }
    return false;
  }

  fill(0);
  return board;
}

/**
 * Counts valid solutions up to `limit` (typically 2) using MRV bitmask backtracking.
 * Guarantees strict unique-solution integrity on every generated puzzle.
 */
export function countSolutions(givens: number[], limit = 2): number {
  const board = [...givens];
  let solutions = 0;

  function search(): void {
    if (solutions >= limit) return;

    let bestIdx = -1;
    let bestMask = 0;
    let minCount = 10;

    for (let i = 0; i < 81; i++) {
      if (board[i] === 0) {
        const mask = getCandidateMask(board, i);
        const cnt = countBits(mask);
        if (cnt === 0) return;
        if (cnt < minCount) {
          minCount = cnt;
          bestIdx = i;
          bestMask = mask;
          if (cnt === 1) break;
        }
      }
    }

    if (bestIdx === -1) {
      solutions++;
      return;
    }

    for (let d = 1; d <= 9; d++) {
      if (bestMask & (1 << d)) {
        board[bestIdx] = d;
        search();
        if (solutions >= limit) {
          board[bestIdx] = 0;
          return;
        }
      }
    }
    board[bestIdx] = 0;
  }

  search();
  return solutions;
}

const TARGET_GIVENS: Record<Difficulty, number> = {
  easy: 40,
  medium: 33,
  hard: 28,
  very_hard: 24,
};

export interface GeneratedPuzzle {
  seed: string;
  difficulty: Difficulty;
  givens: number[];
  solution: number[];
  nexusCells: number[];
  relicCells: number[];
  frostCells: number[];
}

/**
 * Generates a symmetric or semi-symmetric unique-solution Sudoku puzzle
 * plus special tactical cell placements (Nexus, Relics, Frost) from a seed.
 */
export function generatePuzzle(
  seed: string,
  difficulty: Difficulty,
  options?: { nexusCount?: number; relicCount?: number; frostCount?: number }
): GeneratedPuzzle {
  const rng = createRng(`${seed}:${difficulty}`);
  const solution = generateSolvedGrid(rng);
  const givens = [...solution];
  const targetClues = TARGET_GIVENS[difficulty];
  let currentClues = 81;

  // Phase 1: Try rotational symmetry pairs first for aesthetic balance
  const halfIndices = shuffleWithRng(
    Array.from({ length: 41 }, (_, i) => i),
    rng
  );

  for (const idx of halfIndices) {
    if (currentClues <= targetClues) break;
    const mirror = 80 - idx;
    const needed = idx === mirror ? 1 : 2;
    if (currentClues - needed < targetClues) continue;

    const savedA = givens[idx];
    const savedB = givens[mirror];
    givens[idx] = 0;
    givens[mirror] = 0;

    if (countSolutions(givens, 2) === 1) {
      currentClues -= needed;
    } else {
      givens[idx] = savedA;
      givens[mirror] = savedB;
    }
  }

  // Phase 2: Single-cell carving if needed to hit Hard / Very Hard target clue count
  if (currentClues > targetClues) {
    const remaining = shuffleWithRng(
      Array.from({ length: 81 }, (_, i) => i).filter((i) => givens[i] !== 0),
      rng
    );
    for (const idx of remaining) {
      if (currentClues <= targetClues) break;
      const saved = givens[idx];
      givens[idx] = 0;
      if (countSolutions(givens, 2) === 1) {
        currentClues--;
      } else {
        givens[idx] = saved;
      }
    }
  }

  const emptyIndices = shuffleWithRng(
    Array.from({ length: 81 }, (_, i) => i).filter((i) => givens[i] === 0),
    rng
  );

  // Pick symmetric or distributed Nexus cells among empty cells
  const nexusCount = options?.nexusCount ?? 6;
  const nexusCells: number[] = [];
  const usedSectors = new Set<number>();
  for (const idx of emptyIndices) {
    if (nexusCells.length >= nexusCount) break;
    const sec = getSector(idx);
    if (!usedSectors.has(sec) || nexusCells.length >= 9) {
      nexusCells.push(idx);
      usedSectors.add(sec);
    }
  }
  for (const idx of emptyIndices) {
    if (nexusCells.length >= nexusCount) break;
    if (!nexusCells.includes(idx)) nexusCells.push(idx);
  }

  // Pick Relic cells
  const relicCount = options?.relicCount ?? 0;
  const relicPool = emptyIndices.filter((i) => !nexusCells.includes(i));
  const relicCells = relicPool.slice(0, relicCount);

  // Pick Frost cells ensuring every Frost cell has at least 1 already-accessible empty or solvable orthogonal breach path!
  const frostCount = options?.frostCount ?? 0;
  const frostCandidates = emptyIndices.filter(
    (i) =>
      !relicCells.includes(i) &&
      getOrthogonalNeighbors(i).some((n) => givens[n] === 0)
  );
  const frostCells: number[] = [];
  for (const idx of frostCandidates) {
    if (frostCells.length >= frostCount) break;
    // Never freeze all orthogonal neighbors of another frost cell
    const neighbors = getOrthogonalNeighbors(idx);
    const hasOpenNeighbor = neighbors.some(
      (n) => givens[n] === 0 && !frostCells.includes(n)
    );
    if (hasOpenNeighbor) {
      frostCells.push(idx);
    }
  }

  return {
    seed,
    difficulty,
    givens,
    solution,
    nexusCells,
    relicCells,
    frostCells,
  };
}

/**
 * Finds the best logical hint / fewest-candidate empty cell on the current board
 * (used by the Logic Lens card and Solo Hint button).
 */
export function findBestLogicalCell(
  board: number[],
  excludeIndices: Set<number> = new Set()
): { cellIndex: number; candidates: number[]; reason: string } | null {
  let bestIdx = -1;
  let bestCandidates: number[] = [];

  // 1. Look for Naked Single (1 candidate)
  for (let i = 0; i < 81; i++) {
    if (board[i] === 0 && !excludeIndices.has(i)) {
      const cands = getCandidatesForCell(board, i);
      if (cands.length === 1) {
        return {
          cellIndex: i,
          candidates: cands,
          reason: `Row ${getRow(i) + 1}, Col ${getCol(i) + 1} has only one legal candidate.`,
        };
      }
      if (cands.length > 0 && (bestIdx === -1 || cands.length < bestCandidates.length)) {
        bestIdx = i;
        bestCandidates = cands;
      }
    }
  }

  // 2. Look for Hidden Single inside any 3x3 Sector
  for (let s = 0; s < 9; s++) {
    const cells = getSectorCells(s).filter((i) => board[i] === 0 && !excludeIndices.has(i));
    for (let d = 1; d <= 9; d++) {
      const spots = cells.filter((i) => (getCandidateMask(board, i) & (1 << d)) !== 0);
      if (spots.length === 1) {
        return {
          cellIndex: spots[0],
          candidates: getCandidatesForCell(board, spots[0]),
          reason: `Sector ${s + 1} has only one valid position for digit ${d}.`,
        };
      }
    }
  }

  if (bestIdx !== -1) {
    return {
      cellIndex: bestIdx,
      candidates: bestCandidates,
      reason: `Tight intersection narrowed to ${bestCandidates.length} candidates.`,
    };
  }
  return null;
}

/**
 * Checks if completing `cellIndex` just finished its Row, Column, or 3x3 Sector.
 */
export function checkHouseCompletions(
  board: number[],
  cellIndex: number
): { rowCompleted: boolean; colCompleted: boolean; sectorCompleted: boolean; sectorIndex: number } {
  const r = getRow(cellIndex);
  const c = getCol(cellIndex);
  const s = getSector(cellIndex);

  let rowCompleted = true;
  for (let col = 0; col < 9; col++) {
    if (board[r * 9 + col] === 0) {
      rowCompleted = false;
      break;
    }
  }

  let colCompleted = true;
  for (let row = 0; row < 9; row++) {
    if (board[row * 9 + c] === 0) {
      colCompleted = false;
      break;
    }
  }

  const sectorCells = getSectorCells(s);
  const sectorCompleted = sectorCells.every((idx) => board[idx] !== 0);

  return { rowCompleted, colCompleted, sectorCompleted, sectorIndex: s };
}
