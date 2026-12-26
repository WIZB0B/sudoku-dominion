import React from 'react';
import { Calendar, Grid, Sparkles } from 'lucide-react';
import type { Difficulty } from '../../shared/types';

export interface ClassicViewProps {
  onStartClassic: (difficulty: Difficulty, customSeed?: string, label?: string) => void;
}

const TIERS: {
  id: Difficulty;
  title: string;
  clues: string;
  mistakes: number;
  techniques: string;
  accent: string;
}[] = [
  {
    id: 'easy',
    title: 'Easy — Initiate Flow',
    clues: '40 Givens',
    mistakes: 5,
    techniques: 'Cross-hatching, Full Houses, Naked & Hidden Singles.',
    accent: '#10b981',
  },
  {
    id: 'medium',
    title: 'Medium — Tactician Standard',
    clues: '33 Givens',
    mistakes: 4,
    techniques: 'Pointing Pairs, Box-Line Reduction, structured candidate scanning.',
    accent: '#06b6d4',
  },
  {
    id: 'hard',
    title: 'Hard — Sovereign Trial',
    clues: '28 Givens',
    mistakes: 3,
    techniques: 'Naked & Hidden Pairs/Triples, multi-sector deduction chains.',
    accent: '#f59e0b',
  },
  {
    id: 'very_hard',
    title: 'Very Hard — Grandmaster Abyss',
    clues: '24 Givens',
    mistakes: 3,
    techniques: 'Deep intersection synthesis, X-Wing patterns, surgical note discipline.',
    accent: '#f43f5e',
  },
];

export const ClassicView: React.FC<ClassicViewProps> = ({ onStartClassic }) => {
  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="glass-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <span className="badge">
            <Grid size={12} /> Traditional 9×9 Pure Logic
          </span>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 800, marginTop: '0.4rem' }}>
            Classic Sudoku Sanctuary
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            Every grid is deterministically generated and verified for a strict unique logical
            solution—zero guessing required.
          </p>
        </div>

        <button
          type="button"
          className="primary-btn"
          onClick={() =>
            onStartClassic('hard', `daily-dominion-${todayStr}`, `Daily Challenge (${todayStr})`)
          }
        >
          <Calendar size={16} /> Play Today’s Daily Grid ({todayStr})
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '1rem',
        }}
      >
        {TIERS.map((tier) => (
          <div
            key={tier.id}
            className="glass-panel"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
              borderTop: `3px solid ${tier.accent}`,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge" style={{ color: tier.accent }}>
                {tier.clues}
              </span>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                {tier.mistakes} Shields
              </span>
            </div>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 700 }}>{tier.title}</h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', flex: 1, lineHeight: 1.45 }}>
              {tier.techniques}
            </p>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => onStartClassic(tier.id)}
            >
              <Sparkles size={15} color={tier.accent} /> Launch {tier.id.replace('_', ' ').toUpperCase()}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
