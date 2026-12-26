import React from 'react';
import { Calendar, Flame, Grid3X3, Play, Shield, Sparkles } from 'lucide-react';
import type { Difficulty } from '../../shared/types';
import { ArcadeButton, SpotlightCard } from './ui/ArcadePrimitives';

export interface ClassicViewProps {
  onStartClassic: (difficulty: Difficulty, customSeed?: string, label?: string) => void;
}

const TIERS: {
  id: Difficulty;
  title: string;
  subtitle: string;
  clues: string;
  mistakes: number;
  techniques: string;
  accent: string;
  variant: 'emerald' | 'cyan' | 'gold' | 'crimson';
}[] = [
  {
    id: 'easy',
    title: 'Initiate',
    subtitle: 'Relaxed Flow',
    clues: '40 Clues',
    mistakes: 5,
    techniques: 'Fast cross-hatching, Full Houses, and crisp Naked & Hidden Singles.',
    accent: '#34d399',
    variant: 'emerald',
  },
  {
    id: 'medium',
    title: 'Tactician',
    subtitle: 'Arena Standard',
    clues: '33 Clues',
    mistakes: 4,
    techniques: 'Pointing Pairs, Box-Line Reduction, and clean candidate scanning.',
    accent: '#22d3ee',
    variant: 'cyan',
  },
  {
    id: 'hard',
    title: 'Champion',
    subtitle: 'Tournament Grade',
    clues: '28 Clues',
    mistakes: 3,
    techniques: 'Naked & Hidden Pairs/Triples and multi-sector deduction chains.',
    accent: '#f59e0b',
    variant: 'gold',
  },
  {
    id: 'very_hard',
    title: 'Grandmaster',
    subtitle: 'Zero-Mercy Logic',
    clues: '24 Clues',
    mistakes: 3,
    techniques: 'Deep intersection synthesis, X-Wing patterns, and surgical note discipline.',
    accent: '#fb7185',
    variant: 'crimson',
  },
];

export const ClassicView: React.FC<ClassicViewProps> = ({ onStartClassic }) => {
  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Daily Trial Hero Stage */}
      <SpotlightCard
        accentColor="#f59e0b"
        style={{
          borderColor: 'var(--border-strong)',
          background:
            'linear-gradient(145deg, var(--surface-1), color-mix(in srgb, var(--surface-2) 82%, #f59e0b 18%))',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <span className="badge" style={{ borderColor: '#f59e0b', color: '#facc15' }}>
              <Flame size={12} /> Global Seed • {todayStr}
            </span>
            <span className="badge">
              <Grid3X3 size={12} /> Single-Solution Pure Logic
            </span>
          </div>
          <h1 className="arcade-title" style={{ fontSize: '1.55rem', fontWeight: 800 }}>
            Daily Championship Grid
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', maxWidth: '560px' }}>
            Every player faces the exact same 28-clue Championship board today. Test your clean solve speed with zero guessing.
          </p>
        </div>

        <ArcadeButton
          variant="gold"
          size="lg"
          shimmer
          onClick={() =>
            onStartClassic('hard', `daily-arena-${todayStr}`, `Daily Trial (${todayStr})`)
          }
        >
          <Calendar size={17} /> Play Daily Trial
        </ArcadeButton>
      </SpotlightCard>

      {/* 4 Arcade Difficulty Medallions */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(245px, 1fr))',
          gap: '1rem',
        }}
      >
        {TIERS.map((tier) => (
          <SpotlightCard
            key={tier.id}
            accentColor={tier.accent}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.8rem',
              borderTop: `3px solid ${tier.accent}`,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge tabular-nums" style={{ color: tier.accent, borderColor: tier.accent }}>
                <Sparkles size={11} /> {tier.clues}
              </span>
              <span className="badge tabular-nums">
                <Shield size={11} color="var(--accent-danger)" /> {tier.mistakes} Shields
              </span>
            </div>

            <div>
              <h2 className="arcade-title" style={{ fontSize: '1.25rem', fontWeight: 800 }}>
                {tier.title}
              </h2>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: tier.accent, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {tier.subtitle}
              </div>
            </div>

            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', flex: 1, lineHeight: 1.45 }}>
              {tier.techniques}
            </p>

            <ArcadeButton
              variant={tier.variant}
              size="md"
              fullWidth
              onClick={() => onStartClassic(tier.id)}
            >
              <Play size={15} fill="currentColor" /> Start {tier.title}
            </ArcadeButton>
          </SpotlightCard>
        ))}
      </div>
    </div>
  );
};
