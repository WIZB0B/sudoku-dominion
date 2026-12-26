import React from 'react';
import { Eraser, Lightbulb, Pencil, RotateCcw, ShieldAlert } from 'lucide-react';

export interface NumberPadProps {
  board: number[];
  noteMode: boolean;
  onToggleNoteMode: () => void;
  onDigitPress: (digit: number) => void;
  onErase: () => void;
  onUndo?: () => void;
  canUndo?: boolean;
  onHint?: () => void;
  hintsLeft?: number;
  lockoutRemainingSec?: number;
  targetDigits?: number[];
}

export const NumberPad: React.FC<NumberPadProps> = ({
  board,
  noteMode,
  onToggleNoteMode,
  onDigitPress,
  onErase,
  onUndo,
  canUndo = false,
  onHint,
  hintsLeft,
  lockoutRemainingSec = 0,
  targetDigits = [],
}) => {
  const counts = React.useMemo(() => {
    const map = new Array<number>(10).fill(0);
    for (const v of board) {
      if (v >= 1 && v <= 9) map[v]++;
    }
    return map;
  }, [board]);

  const isLocked = lockoutRemainingSec > 0.05;

  return (
    <div className="numpad-container">
      {isLocked && (
        <div className="lockout-banner" role="alert">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <ShieldAlert size={16} /> Overheat Lockout
          </span>
          <span className="tabular-nums">{lockoutRemainingSec.toFixed(1)}s</span>
        </div>
      )}

      <div className="numpad-tools">
        <button
          type="button"
          className={`tool-btn ${noteMode ? 'active' : ''}`}
          onClick={onToggleNoteMode}
          title="Toggle Pencil Marks (Shortcut: N)"
        >
          <Pencil size={16} />
          <span>Notes {noteMode ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          className="tool-btn"
          onClick={onErase}
          disabled={isLocked}
          title="Clear Cell or Notes (Backspace)"
        >
          <Eraser size={16} />
          <span>Erase</span>
        </button>

        {onUndo && (
          <button
            type="button"
            className="tool-btn"
            onClick={onUndo}
            disabled={!canUndo || isLocked}
            title="Undo Move (Z)"
          >
            <RotateCcw size={16} />
            <span>Undo</span>
          </button>
        )}

        {onHint && (
          <button
            type="button"
            className="tool-btn"
            onClick={onHint}
            disabled={isLocked || (hintsLeft !== undefined && hintsLeft <= 0)}
            title="Logical Deduction Tutor"
          >
            <Lightbulb size={16} />
            <span>Hint {hintsLeft !== undefined ? `(${hintsLeft})` : ''}</span>
          </button>
        )}
      </div>

      <div className="numpad-digits">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
          const placed = counts[d];
          const remaining = Math.max(0, 9 - placed);
          const isDone = remaining === 0;
          const isTarget = targetDigits.includes(d);

          return (
            <button
              key={d}
              type="button"
              className={`digit-btn ${isDone ? 'completed' : ''}`}
              disabled={isLocked || (!noteMode && isDone)}
              onClick={() => onDigitPress(d)}
              style={
                isTarget && !isDone
                  ? { borderColor: 'var(--accent-secondary)', boxShadow: '0 0 0 1px var(--accent-secondary)' }
                  : undefined
              }
            >
              <span className="digit-btn-num">{d}</span>
              <span className="digit-btn-rem tabular-nums">
                {isDone ? '✓' : `${remaining} left`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
