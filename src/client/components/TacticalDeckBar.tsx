import React from 'react';
import { Zap } from 'lucide-react';
import { TACTICAL_CARDS } from '../../shared/cards';
import type { CardId } from '../../shared/types';
import { HoloBattleCard } from './ui/ArcadePrimitives';

export interface TacticalDeckBarProps {
  cards: CardId[];
  energy: number;
  cooldowns: Partial<Record<CardId, number>>;
  now: number;
  disabled?: boolean;
  onCastCard: (cardId: CardId) => void;
}

export const TacticalDeckBar: React.FC<TacticalDeckBarProps> = ({
  cards,
  energy,
  cooldowns,
  now,
  disabled = false,
  onCastCard,
}) => {
  return (
    <div className="deck-bar">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span
          className="arcade-title"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.38rem',
            fontSize: '0.84rem',
            fontWeight: 800,
            letterSpacing: '0.06em',
            color: 'var(--text-primary)',
          }}
        >
          <Zap size={15} color="#facc15" fill="#facc15" /> Battle Hand
        </span>
        <span
          className="badge tabular-nums"
          style={{
            borderColor: energy >= 4 ? '#facc15' : 'var(--border-subtle)',
            color: energy >= 4 ? '#facc15' : 'var(--text-secondary)',
          }}
        >
          {energy} / 10 ⚡ Mana
        </span>
      </div>

      <div className="energy-pips" aria-label={`Focus Mana ${energy} out of 10`}>
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i} className={`energy-pip ${i < energy ? 'filled' : ''}`} />
        ))}
      </div>

      <div className="tactical-cards-grid">
        {cards.map((id) => {
          const def = TACTICAL_CARDS[id];
          if (!def) return null;
          const cdUntil = cooldowns[id] ?? 0;
          const cdLeft = Math.max(0, Math.ceil((cdUntil - now) / 1000));
          const canAfford = energy >= def.energyCost;
          const ready = !disabled && canAfford && cdLeft === 0;

          return (
            <HoloBattleCard
              key={id}
              cardId={id}
              compact
              ready={ready}
              disabled={!ready}
              cooldownLeftSec={cdLeft}
              onClick={() => onCastCard(id)}
            />
          );
        })}
      </div>
    </div>
  );
};
