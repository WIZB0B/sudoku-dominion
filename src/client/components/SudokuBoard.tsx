import React from 'react';
import { Snowflake } from 'lucide-react';
import { CELL_PEERS, getCol, getRow, getSector } from '../../shared/sudokuEngine';
import { FloatingCombatOverlay, type CombatPopupItem } from './ui/ArcadePrimitives';

export interface SudokuBoardProps {
  givens: number[];
  board: number[];
  notes: Record<number, number[]>;
  selectedCell: number | null;
  onSelectCell: (index: number) => void;
  cellOwners?: ('given' | 'A' | 'B' | null)[];
  mySlot?: 'A' | 'B';
  optimisticCells?: Set<number>;
  combatPopups?: CombatPopupItem[];
  nexusCells?: number[];
  relicCells?: number[];
  frostCells?: number[];
  cryoLockedCells?: number[];
  fogSectors?: number[];
  shroudedSector?: number | null;
  notesMasked?: boolean;
  suppressSameDigitHighlight?: boolean;
  rivalFocusedSector?: number | null;
  ritualCell?: number | null;
  hintCell?: number | null;
  errorCell?: number | null;
}

export const SudokuBoard: React.FC<SudokuBoardProps> = ({
  givens,
  board,
  notes,
  selectedCell,
  onSelectCell,
  cellOwners,
  mySlot = 'A',
  optimisticCells,
  combatPopups = [],
  nexusCells = [],
  relicCells = [],
  frostCells = [],
  cryoLockedCells = [],
  fogSectors = [],
  shroudedSector = null,
  notesMasked = false,
  suppressSameDigitHighlight = false,
  rivalFocusedSector = null,
  ritualCell = null,
  hintCell = null,
  errorCell = null,
}) => {
  const selectedDigit = selectedCell !== null ? board[selectedCell] : 0;
  const peerSet = React.useMemo(() => {
    if (selectedCell === null) return new Set<number>();
    return new Set<number>(CELL_PEERS[selectedCell]);
  }, [selectedCell]);

  const nexusSet = React.useMemo(() => new Set(nexusCells), [nexusCells]);
  const relicSet = React.useMemo(() => new Set(relicCells), [relicCells]);
  const frostSet = React.useMemo(() => new Set(frostCells), [frostCells]);
  const cryoSet = React.useMemo(() => new Set(cryoLockedCells), [cryoLockedCells]);
  const fogSet = React.useMemo(() => new Set(fogSectors), [fogSectors]);

  return (
    <div className="board-wrapper">
      {combatPopups.length > 0 && <FloatingCombatOverlay items={combatPopups} />}
      <div className="sudoku-board" role="grid" aria-label="9 by 9 Sudoku Arena Grid">
        {board.map((val, idx) => {
          const r = getRow(idx);
          const c = getCol(idx);
          const s = getSector(idx);
          const isGiven = givens[idx] !== 0;
          const isSelected = selectedCell === idx;
          const isPeer = peerSet.has(idx);
          const isFogged = (fogSet.has(s) || shroudedSector === s) && val !== 0 && isGiven;
          const isFrosted = (frostSet.has(idx) || cryoSet.has(idx)) && val === 0;
          const isSameDigit =
            !suppressSameDigitHighlight &&
            shroudedSector !== s &&
            selectedDigit !== 0 &&
            val === selectedDigit &&
            !isFogged;

          // Check direct peer conflict if non-zero
          const hasConflict =
            val !== 0 && CELL_PEERS[idx].some((pIdx) => board[pIdx] === val);

          const isOptimistic = Boolean(optimisticCells?.has(idx));
          const owner = cellOwners?.[idx];
          const isMyOwner = isOptimistic || Boolean(owner && owner !== 'given' && owner === mySlot);
          const isRivalOwner = !isOptimistic && Boolean(owner && owner !== 'given' && owner !== mySlot);

          const classes = [
            'sudoku-cell',
            c === 2 || c === 5 ? 'col-border-major' : '',
            r === 2 || r === 5 ? 'row-border-major' : '',
            c === 8 ? 'col-last' : '',
            r === 8 ? 'row-last' : '',
            isGiven ? 'is-given' : '',
            isPeer ? 'is-peer' : '',
            isSameDigit ? 'is-same-digit' : '',
            isSelected ? 'is-selected' : '',
            isFrosted ? 'is-frosted' : '',
            isFogged ? 'is-fogged' : '',
            hasConflict ? 'is-conflict' : '',
            isMyOwner ? 'owner-a' : '',
            isRivalOwner ? 'owner-b' : '',
            isOptimistic ? 'is-optimistic' : '',
            rivalFocusedSector === s ? 'rival-sector-focus' : '',
            errorCell === idx ? 'shake-error' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const cellNotes = notes[idx] ?? [];

          return (
            <button
              key={idx}
              type="button"
              role="gridcell"
              aria-label={`Row ${r + 1} Column ${c + 1}${
                isFogged
                  ? ', shrouded clue'
                  : val
                  ? `, value ${val}`
                  : isFrosted
                  ? ', frosted locked cell'
                  : ', empty'
              }`}
              className={classes}
              onClick={() => onSelectCell(idx)}
            >
              {nexusSet.has(idx) && val === 0 && (
                <span className="cell-marker-nexus" title="Nexus Cell: 2x Score & +2 Focus Energy" />
              )}
              {relicSet.has(idx) && val === 0 && (
                <span className="cell-marker-relic" title="Relic Cell: Objective Target" />
              )}
              {ritualCell === idx && val === 0 && (
                <span className="ritual-ring" title="Boss Ritual Target — Solve to Interrupt & Stun!" />
              )}
              {hintCell === idx && val === 0 && (
                <span className="hint-ring" title="Logic Lens Target" />
              )}

              {isFogged ? (
                <span className="fog-veil" title="Umbral Shroud — Solve intersecting cells to illuminate">
                  ?
                </span>
              ) : val !== 0 ? (
                <span
                  className={[
                    'cell-digit',
                    isGiven
                      ? 'given-digit'
                      : cellOwners
                      ? isMyOwner
                        ? 'owner-a-digit'
                        : 'owner-b-digit'
                      : 'player-digit',
                  ].join(' ')}
                >
                  {val}
                </span>
              ) : isFrosted ? (
                <span className="frost-badge" title="Frozen — Solve an orthogonal neighbor to shatter!">
                  <Snowflake size={15} />
                </span>
              ) : !notesMasked && cellNotes.length > 0 ? (
                <div className="pencil-grid">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                    <span
                      key={n}
                      className={`pencil-note ${
                        !suppressSameDigitHighlight && selectedDigit === n ? 'note-match' : ''
                      }`}
                    >
                      {cellNotes.includes(n) ? n : ''}
                    </span>
                  ))}
                </div>
              ) : notesMasked && cellNotes.length > 0 ? (
                <span className="fog-veil" style={{ fontSize: '0.7rem' }}>
                  •••
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
};
