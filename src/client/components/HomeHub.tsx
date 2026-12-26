import React from 'react';
import {
  Check,
  Compass,
  Crown,
  Flame,
  Grid,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import { ALL_CARDS, TACTICAL_CARDS } from '../../shared/cards';
import { SKIN_LIST } from '../../shared/skins';
import { CAMPAIGN_BOSSES, getCampaignLevel } from '../../shared/campaignData';
import type { CardId, Difficulty, SkinId } from '../../shared/types';
import type { CampaignLevelRecord, PlayerProfile } from '../services/supabaseClient';

export interface HomeHubProps {
  profile: PlayerProfile;
  campaignMap: Record<number, CampaignLevelRecord>;
  skin: SkinId;
  onChangeSkin: (skin: SkinId) => void;
  onUpdateDeck: (nextDeck: CardId[]) => void;
  onStartClassic: (diff: Difficulty) => void;
  onOpenCampaign: () => void;
  onPlayCampaignLevel: (levelNumber: number) => void;
  onOpenMultiplayer: (defaultTab?: 'casual' | 'ranked' | 'private') => void;
}

export const HomeHub: React.FC<HomeHubProps> = ({
  profile,
  campaignMap,
  skin,
  onChangeSkin,
  onUpdateDeck,
  onStartClassic,
  onOpenCampaign,
  onPlayCampaignLevel,
  onOpenMultiplayer,
}) => {
  const totalStars = Object.values(campaignMap).reduce((acc, r) => acc + (r.stars || 0), 0);
  const nextLevelNum = Math.min(
    100,
    Math.max(
      1,
      Object.keys(campaignMap).length > 0
        ? Math.max(...Object.keys(campaignMap).map(Number)) + 1
        : profile.highest_level || 1
    )
  );
  const nextLevel = getCampaignLevel(nextLevelNum);
  const upcomingBossLevel = Math.min(100, Math.ceil(nextLevelNum / 10) * 10);
  const upcomingBoss = Object.values(CAMPAIGN_BOSSES).find(
    (b) => b.levelNumber === upcomingBossLevel
  );

  const toggleCardInDeck = (cardId: CardId) => {
    const current = [...profile.equipped_cards];
    if (current.includes(cardId)) return; // Replace oldest slot instead of leaving <3 cards
    const next: CardId[] = [current[1], current[2], cardId];
    onUpdateDeck(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Hero Banner */}
      <section
        className="glass-panel"
        style={{
          padding: '1.75rem',
          background:
            'linear-gradient(135deg, var(--surface-1) 0%, color-mix(in srgb, var(--surface-2) 82%, var(--accent-primary) 18%) 100%)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: '1.5rem',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span className="badge">
                <Crown size={12} color="var(--accent-secondary)" /> {profile.rank_tier} League •{' '}
                {profile.mmr} MMR
              </span>
              <span className="badge">
                <Sparkles size={12} color="var(--accent-primary)" /> {totalStars} / 300 Campaign
                Stars
              </span>
            </div>

            <h1
              style={{
                fontFamily: "'Space Grotesk', sans-serif",
                fontSize: 'clamp(1.75rem, 3.5vw, 2.5rem)',
                lineHeight: 1.1,
                fontWeight: 700,
              }}
            >
              Out-deduce rivals. Claim the 9×9 Dominion.
            </h1>

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.98rem', lineHeight: 1.55 }}>
              Contest shared 3×3 Sectors in real-time multiplayer duels, fuel Tactical Glyph cards
              through pure solving accuracy, and conquer 100 handcrafted biome trials and 10 Boss
              Encounters.
            </p>

            <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
              <button
                type="button"
                className="primary-btn"
                onClick={() => onOpenMultiplayer('casual')}
              >
                <Swords size={17} /> Enter Multiplayer Arena
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => onPlayCampaignLevel(nextLevelNum)}
              >
                <Compass size={17} /> Continue Campaign (Lv. {nextLevelNum})
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => onStartClassic('medium')}
              >
                <Grid size={17} /> Quick Classic Grid
              </button>
            </div>
          </div>

          {/* Next Boss & Ranked Telemetry Card */}
          <div
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '16px',
              padding: '1.15rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.8rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: 'var(--accent-danger)',
                }}
              >
                Chapter Boss Spotlight • Level {upcomingBossLevel}
              </span>
              <span className="badge">{nextLevel.chapterName}</span>
            </div>
            {upcomingBoss && (
              <>
                <div>
                  <div style={{ fontSize: '1.18rem', fontWeight: 800 }}>{upcomingBoss.name}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    {upcomingBoss.title} • Signature: <strong>{upcomingBoss.abilityName}</strong>
                  </div>
                </div>
                <p
                  style={{
                    fontSize: '0.84rem',
                    fontStyle: 'italic',
                    color: 'var(--text-secondary)',
                    borderLeft: `3px solid ${upcomingBoss.accentColor}`,
                    paddingLeft: '0.65rem',
                  }}
                >
                  “{upcomingBoss.quote}”
                </p>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="secondary-btn"
                    style={{ flex: 1, fontSize: '0.8rem', padding: '0.5rem' }}
                    onClick={onOpenCampaign}
                  >
                    View 100-Level Atlas
                  </button>
                  <button
                    type="button"
                    className="danger-btn"
                    style={{ fontSize: '0.8rem' }}
                    onClick={() => onPlayCampaignLevel(upcomingBossLevel)}
                  >
                    <Flame size={14} /> Challenge Boss
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Four Pillar Modes Grid */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(255px, 1fr))',
          gap: '1rem',
        }}
      >
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Grid size={22} color="var(--accent-primary)" />
            <span className="badge">4 Tiers + Daily</span>
          </div>
          <h2 style={{ fontSize: '1.12rem', fontWeight: 700 }}>Classic Sudoku</h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', flex: 1 }}>
            Pure logical craftsmanship across Easy, Medium, Hard, and Very Hard grids with smart
            deduction hints and positional calligraphy notes.
          </p>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {(['easy', 'medium', 'hard', 'very_hard'] as Difficulty[]).map((d) => (
              <button
                key={d}
                type="button"
                className="secondary-btn"
                style={{ padding: '0.38rem 0.65rem', fontSize: '0.76rem' }}
                onClick={() => onStartClassic(d)}
              >
                {d.replace('_', ' ').toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Compass size={22} color="var(--accent-success)" />
            <span className="badge">5 Biomes • 10 Bosses</span>
          </div>
          <h2 style={{ fontSize: '1.12rem', fontWeight: 700 }}>100-Level Campaign</h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', flex: 1 }}>
            Sawtooth-paced progression rotating Relic Harvests, Digit Hunts, Frost Seals, Umbral
            Fog, and reactive Boss Battles every 10th level.
          </p>
          <button type="button" className="secondary-btn" onClick={onOpenCampaign}>
            Explore Campaign Map
          </button>
        </div>

        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Swords size={22} color="var(--accent-secondary)" />
            <span className="badge">Rooms & Global Queue</span>
          </div>
          <h2 style={{ fontSize: '1.12rem', fontWeight: 700 }}>Casual & Friend Duels</h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', flex: 1 }}>
            Queue globally, create a 6-character Private Room code, choose Dominion Control or
            Parallel Sprint, or challenge online friends directly.
          </p>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => onOpenMultiplayer('private')}
          >
            Create Room / Queue Casual
          </button>
        </div>

        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Trophy size={22} color="#f59e0b" />
            <span className="badge">{profile.rank_tier}</span>
          </div>
          <h2 style={{ fontSize: '1.12rem', fontWeight: 700 }}>Ranked Dominion Ladder</h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', flex: 1 }}>
            Standardized Hard-grade shared-grid territory warfare. Equal tournament cards, strict
            Overheat lockouts, and live Elo/MMR tier promotion.
          </p>
          <button
            type="button"
            className="primary-btn"
            onClick={() => onOpenMultiplayer('ranked')}
          >
            Queue Ranked ({profile.mmr} MMR)
          </button>
        </div>
      </section>

      {/* Tactical Deck Loadout Customizer */}
      <section className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Zap size={18} color="var(--accent-secondary)" /> Tactical Glyph Deck (3 Equipped)
            </h2>
            <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
              Earned purely via in-match solving Focus Energy (0→10⚡). Ranked enforces max 1
              Disruption card so Sudoku deduction skill always decides the victor.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {profile.equipped_cards.map((id) => (
              <span
                key={id}
                className="badge"
                style={{ borderColor: TACTICAL_CARDS[id].accentHex }}
              >
                {TACTICAL_CARDS[id].name} ({TACTICAL_CARDS[id].energyCost}⚡)
              </span>
            ))}
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))',
            gap: '0.75rem',
          }}
        >
          {ALL_CARDS.map((card) => {
            const equipped = profile.equipped_cards.includes(card.id);
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => toggleCardInDeck(card.id)}
                style={{
                  background: equipped ? 'var(--surface-3)' : 'var(--surface-2)',
                  border: `1.5px solid ${equipped ? card.accentHex : 'var(--border-subtle)'}`,
                  borderRadius: '14px',
                  padding: '0.85rem',
                  textAlign: 'left',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.35rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      color: card.accentHex,
                    }}
                  >
                    {card.slot} • {card.energyCost}⚡ • {card.cooldownSec}s CD
                  </span>
                  {equipped && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '2px',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        color: 'var(--accent-success)',
                      }}
                    >
                      <Check size={13} /> Equipped
                    </span>
                  )}
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{card.name}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                  {card.description}
                </div>
                <div
                  style={{
                    fontSize: '0.72rem',
                    color: 'var(--text-muted)',
                    marginTop: '0.2rem',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.3rem',
                  }}
                >
                  <Shield size={12} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>{card.counterplay}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5 Board Skins Gallery */}
      <section className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
            Visual Identities & Board Skins (WCAG High-Contrast Numerals)
          </h2>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Every biome transforms surface materials, 3×3 sector joinery, and synthesized harmonic
            timbres while preserving instant digit legibility.
          </p>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '0.7rem',
          }}
        >
          {SKIN_LIST.map((s) => {
            const active = s.id === skin;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onChangeSkin(s.id)}
                style={{
                  background: 'var(--surface-2)',
                  border: `2px solid ${active ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                  borderRadius: '13px',
                  padding: '0.8rem',
                  textAlign: 'left',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.4rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', gap: '5px' }}>
                    {s.previewSwatches.map((hex, i) => (
                      <span
                        key={i}
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: '50%',
                          background: hex,
                          border: '1px solid rgba(255,255,255,0.35)',
                        }}
                      />
                    ))}
                  </div>
                  <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                    {s.isLight ? 'DAYLIGHT' : 'DARK'}
                  </span>
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{s.name}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.3 }}>
                  {s.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
