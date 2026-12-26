import { describe, expect, it } from 'vitest';
import {
  countSolutions,
  findBestLogicalCell,
  generatePuzzle,
  getCandidatesForCell,
  getOrthogonalNeighbors,
} from '../sudokuEngine';
import { CAMPAIGN_BOSSES, CAMPAIGN_LEVELS } from '../campaignData';
import { validateDeck } from '../cards';

describe('Sudoku Dominion Shared Engine', () => {
  it('generates deterministic unique-solution puzzles across difficulties', () => {
    const p1 = generatePuzzle('test-seed-alpha', 'medium', {
      nexusCount: 6,
      relicCount: 8,
      frostCount: 5,
    });
    const p2 = generatePuzzle('test-seed-alpha', 'medium', {
      nexusCount: 6,
      relicCount: 8,
      frostCount: 5,
    });

    expect(p1.givens).toEqual(p2.givens);
    expect(p1.solution).toEqual(p2.solution);
    expect(p1.solution.every((v) => v >= 1 && v <= 9)).toBe(true);
    expect(countSolutions(p1.givens, 2)).toBe(1);
    expect(p1.nexusCells.length).toBe(6);
    expect(p1.relicCells.length).toBe(8);

    // Every frost cell has at least one accessible empty orthogonal neighbor
    for (const f of p1.frostCells) {
      const neighbors = getOrthogonalNeighbors(f);
      expect(neighbors.some((n) => p1.givens[n] === 0)).toBe(true);
    }
  });

  it('finds logical hints without exposing invalid candidates', () => {
    const p = generatePuzzle('hint-check-seed', 'easy');
    const hint = findBestLogicalCell(p.givens);
    expect(hint).not.toBeNull();
    if (hint) {
      const cands = getCandidatesForCell(p.givens, hint.cellIndex);
      expect(cands).toContain(p.solution[hint.cellIndex]);
    }
  });

  it('defines all 100 campaign levels across 5 biomes and 10 boss encounters', () => {
    expect(CAMPAIGN_LEVELS.length).toBe(100);
    const bosses = CAMPAIGN_LEVELS.filter((l) => l.objectiveType === 'boss_duel');
    expect(bosses.length).toBe(10);
    expect(Object.keys(CAMPAIGN_BOSSES).length).toBe(10);

    for (let i = 0; i < 100; i++) {
      expect(CAMPAIGN_LEVELS[i].levelNumber).toBe(i + 1);
    }
  });

  it('enforces Ranked tournament deck limit of at most 1 Disruption card', () => {
    const rankedDeck = validateDeck(['ink_shroud', 'candidate_static', 'cryo_lock'], true);
    expect(rankedDeck.length).toBe(3);
    const disruptions = rankedDeck.filter(
      (c) => c === 'ink_shroud' || c === 'candidate_static'
    );
    expect(disruptions.length).toBe(1);
  });
});
