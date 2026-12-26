import React from 'react';
import { Zap } from 'lucide-react';
import { TACTICAL_CARDS } from '../../shared/cards';
import type { CardId } from '../../shared/types';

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
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.8rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: 'var(--text-secondary)',
          }}
        >
          <Zap size={15} color="var(--accent-secondary)" /> Tactical Glyphs
        </span>
        <span className="tabular-nums" style={{ fontSize: '0.84rem', fontWeight: 800 }}>
          {energy} / 10 ⚡ Focus
        </span>
      </div>

      <div className="energy-pips" aria-label={`Focus Energy ${energy} out of 10`}>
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
            <button
              key={id}
              type="button"
              className={`tactical-card-btn ${ready ? 'ready' : ''}`}
              disabled={!ready}
              onClick={() => onCastCard(id)}
              title={`${def.name}: ${def.description}`}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                }}
              >
                <span
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    color: def.accentHex,
                  }}
                >
                  {def.slot}
                </span>
                <span
                  className="tabular-nums"
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    color: canAfford ? 'var(--accent-secondary)' : 'var(--text-muted)',
                  }}
                >
                  {cdLeft > 0 ? `${cdLeft}s` : `${def.energyCost}⚡`}
                </span>
              </div>
              <div style={{ fontWeight: 700, fontSize: '0.82rem', lineHeight: 1.15 }}>
                {def.name}
              </div>
              <div
                style={{
                  fontSize: '0.68rem',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.2,
                }}
              >
                {def.tagline}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
