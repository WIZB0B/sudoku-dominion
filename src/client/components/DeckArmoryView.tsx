import React from 'react';
import { Check, Layers, Palette, ShieldCheck, Sparkles } from 'lucide-react';
import { ALL_CARDS, validateDeck } from '../../shared/cards';
import { SKIN_LIST } from '../../shared/skins';
import type { CardId, SkinId } from '../../shared/types';
import type { PlayerProfile } from '../services/supabaseClient';
import { HoloBattleCard, SpotlightCard } from './ui/ArcadePrimitives';

export interface DeckArmoryViewProps {
  profile: PlayerProfile;
  skin: SkinId;
  onChangeSkin: (skin: SkinId) => void;
  onUpdateDeck: (cards: CardId[]) => void;
}

export const DeckArmoryView: React.FC<DeckArmoryViewProps> = ({
  profile,
  skin,
  onChangeSkin,
  onUpdateDeck,
}) => {
  const equipped = profile.equipped_cards;
  const rankedLegal =
    JSON.stringify(validateDeck(equipped, true)) === JSON.stringify(equipped);

  const toggleEquipCard = (cardId: CardId) => {
    if (equipped.includes(cardId)) return;
    const next: CardId[] = [equipped[1], equipped[2], cardId];
    onUpdateDeck(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Equipped 3-Card Active Hand */}
      <SpotlightCard accentColor="var(--accent-secondary)">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
            marginBottom: '1rem',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Layers size={20} color="var(--accent-secondary)" />
              <h1 className="arcade-title" style={{ fontSize: '1.35rem', fontWeight: 800 }}>
                Battle Deck Armory
              </h1>
            </div>
            <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Cards charge strictly from accurate Sudoku solves (0→10⚡). Tap any card below to slot it into your 3-card hand.
            </p>
          </div>

          <span
            className="badge"
            style={{
              borderColor: rankedLegal ? 'var(--accent-success)' : 'var(--accent-secondary)',
              color: rankedLegal ? 'var(--accent-success)' : 'var(--accent-secondary)',
            }}
          >
            <ShieldCheck size={13} />
            {rankedLegal ? 'Ranked Tournament Legal' : 'Casual Deck (Auto-trimmed in Ranked)'}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '0.85rem',
          }}
        >
          {equipped.map((id) => (
            <HoloBattleCard key={id} cardId={id} equipped ready />
          ))}
        </div>
      </SpotlightCard>

      {/* All 8 Collectible Cards */}
      <SpotlightCard>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.9rem' }}>
          <Sparkles size={18} color="var(--accent-primary)" />
          <h2 className="arcade-title" style={{ fontSize: '1.1rem', fontWeight: 800 }}>
            All Collectible Glyphs (8)
          </h2>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(225px, 1fr))',
            gap: '0.85rem',
          }}
        >
          {ALL_CARDS.map((card) => (
            <HoloBattleCard
              key={card.id}
              cardId={card.id}
              equipped={equipped.includes(card.id)}
              onClick={() => toggleEquipCard(card.id)}
            />
          ))}
        </div>
      </SpotlightCard>

      {/* 5 Board Skins with Live Mini 3x3 Previews */}
      <SpotlightCard>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.9rem' }}>
          <Palette size={18} color="var(--accent-primary)" />
          <h2 className="arcade-title" style={{ fontSize: '1.1rem', fontWeight: 800 }}>
            Arena Board Skins (5 Biomes)
          </h2>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '0.85rem',
          }}
        >
          {SKIN_LIST.map((s) => {
            const active = s.id === skin;
            const [bgHex, primaryHex, secondaryHex] = s.previewSwatches;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onChangeSkin(s.id)}
                style={{
                  background: 'var(--surface-2)',
                  border: `2px solid ${active ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                  borderRadius: '16px',
                  padding: '0.9rem',
                  textAlign: 'left',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.6rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  {/* Mini 3x3 Tile Preview */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 18px)',
                      gridTemplateRows: 'repeat(3, 18px)',
                      gap: '2px',
                      padding: '3px',
                      borderRadius: '8px',
                      background: bgHex,
                      border: `2px solid ${primaryHex}`,
                    }}
                  >
                    {[9, 0, 4, 0, 7, 0, 2, 0, 8].map((n, idx) => (
                      <span
                        key={idx}
                        className="tabular-nums"
                        style={{
                          display: 'grid',
                          placeItems: 'center',
                          fontSize: '0.62rem',
                          fontWeight: 800,
                          borderRadius: '3px',
                          background: s.isLight ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.08)',
                          color: idx === 4 ? secondaryHex : primaryHex,
                        }}
                      >
                        {n || ''}
                      </span>
                    ))}
                  </div>

                  {active ? (
                    <span className="badge" style={{ background: 'var(--accent-success)', color: '#032015' }}>
                      <Check size={11} /> Active
                    </span>
                  ) : (
                    <span className="badge">{s.isLight ? 'Daylight' : 'Dark'}</span>
                  )}
                </div>

                <div>
                  <div className="arcade-title" style={{ fontWeight: 800, fontSize: '0.92rem' }}>
                    {s.name}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    {s.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </SpotlightCard>
    </div>
  );
};
