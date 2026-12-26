import React, { useState } from 'react';
import {
  Clock,
  Crown,
  Flame,
  Gem,
  Hash,
  Lock,
  Snowflake,
  Star,
  Unlock,
} from 'lucide-react';
import { CAMPAIGN_BOSSES, CAMPAIGN_LEVELS } from '../../shared/campaignData';
import { BOARD_SKINS } from '../../shared/skins';
import type { CampaignLevelDef } from '../../shared/types';
import type { CampaignLevelRecord } from '../services/supabaseClient';

export interface CampaignMapViewProps {
  campaignMap: Record<number, CampaignLevelRecord>;
  highestUnlocked: number;
  onSelectLevel: (level: CampaignLevelDef) => void;
}

const CHAPTER_TABS = [
  { chapter: 1, label: 'Ch.1 Sunlit Sanctum', range: '1–20', biome: 'sanctum' as const },
  { chapter: 2, label: 'Ch.2 Glacial Observatory', range: '21–40', biome: 'glacial' as const },
  { chapter: 3, label: 'Ch.3 Kyoto Clockwork', range: '41–60', biome: 'kyoto' as const },
  { chapter: 4, label: 'Ch.4 Obsidian Forge', range: '61–80', biome: 'obsidian' as const },
  { chapter: 5, label: 'Ch.5 Astral Singularity', range: '81–100', biome: 'astral' as const },
];

export const CampaignMapView: React.FC<CampaignMapViewProps> = ({
  campaignMap,
  highestUnlocked,
  onSelectLevel,
}) => {
  const initialChapter = Math.min(5, Math.max(1, Math.ceil(highestUnlocked / 20)));
  const [activeChapter, setActiveChapter] = useState<number>(initialChapter);
  const [previewAllUnlocked, setPreviewAllUnlocked] = useState<boolean>(false);

  const chapterLevels = CAMPAIGN_LEVELS.filter((l) => l.chapter === activeChapter);
  const totalStars = Object.values(campaignMap).reduce((sum, r) => sum + (r.stars || 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      <div
        className="glass-panel"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="badge">
              <Star size={12} color="#facc15" /> {totalStars} / 300 Stars
            </span>
            <span className="badge">Sawtooth Pacing • 10 Boss Battles</span>
          </div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '0.35rem' }}>
            Dominion Campaign Atlas (Levels 1–100)
          </h1>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Each biome automatically shifts the board’s visual material, ambient harmonics, blockers,
            and chapter Boss mechanics.
          </p>
        </div>

        <button
          type="button"
          className="secondary-btn"
          onClick={() => setPreviewAllUnlocked((v) => !v)}
          title="Toggle free-play access to test any late-game biome level or Boss Encounter immediately"
        >
          {previewAllUnlocked ? <Unlock size={15} color="var(--accent-success)" /> : <Lock size={15} />}
          <span>{previewAllUnlocked ? 'Free-Play All 100: ON' : 'Unlock All 100 Preview'}</span>
        </button>
      </div>

      {/* 5 Chapter Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {CHAPTER_TABS.map((tab) => {
          const isCurrent = tab.chapter === activeChapter;
          const skinInfo = BOARD_SKINS[tab.biome];
          return (
            <button
              key={tab.chapter}
              type="button"
              onClick={() => setActiveChapter(tab.chapter)}
              className={isCurrent ? 'primary-btn' : 'secondary-btn'}
              style={{ padding: '0.55rem 0.9rem', fontSize: '0.83rem' }}
            >
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: skinInfo.previewSwatches[1],
                }}
              />
              <span>{tab.label}</span>
              <span className="tabular-nums" style={{ opacity: 0.78, fontSize: '0.74rem' }}>
                ({tab.range})
              </span>
            </button>
          );
        })}
      </div>

      {/* 20 Levels Grid for Selected Chapter */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))',
          gap: '0.85rem',
        }}
      >
        {chapterLevels.map((lvl) => {
          const rec = campaignMap[lvl.levelNumber];
          const stars = rec?.stars ?? 0;
          const isCompletedPrior = Boolean(campaignMap[lvl.levelNumber - 1]);
          const isUnlocked =
            previewAllUnlocked ||
            lvl.levelNumber === 1 ||
            lvl.levelNumber <= highestUnlocked ||
            isCompletedPrior ||
            Boolean(rec);

          const isBoss = lvl.objectiveType === 'boss_duel';
          const boss = lvl.bossId ? CAMPAIGN_BOSSES[lvl.bossId] : null;

          return (
            <button
              key={lvl.levelNumber}
              type="button"
              disabled={!isUnlocked}
              onClick={() => onSelectLevel(lvl)}
              className="glass-panel"
              style={{
                textAlign: 'left',
                cursor: isUnlocked ? 'pointer' : 'not-allowed',
                opacity: isUnlocked ? 1 : 0.46,
                padding: '1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.55rem',
                border: isBoss
                  ? `2px solid ${boss?.accentColor ?? 'var(--accent-danger)'}`
                  : '1px solid var(--border-subtle)',
                background: isBoss
                  ? 'linear-gradient(155deg, var(--surface-1), color-mix(in srgb, var(--surface-2) 82%, var(--accent-danger) 18%))'
                  : 'var(--surface-1)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="tabular-nums" style={{ fontWeight: 800, fontSize: '0.95rem' }}>
                  LV. {String(lvl.levelNumber).padStart(3, '0')}
                </span>

                <div style={{ display: 'flex', gap: '3px' }}>
                  {[1, 2, 3].map((s) => (
                    <Star
                      key={s}
                      size={14}
                      fill={s <= stars ? '#facc15' : 'transparent'}
                      color={s <= stars ? '#facc15' : 'var(--text-muted)'}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontWeight: 700, fontSize: '1rem' }}>
                  {isBoss && boss ? `BOSS: ${boss.name}` : lvl.title}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  {lvl.objectiveSummary}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: 'auto' }}>
                <span className="badge" style={{ fontSize: '0.65rem' }}>
                  {lvl.difficulty.replace('_', ' ')}
                </span>

                {lvl.objectiveType === 'relic_harvest' && (
                  <span className="badge" style={{ fontSize: '0.65rem', color: 'var(--accent-success)' }}>
                    <Gem size={10} /> {lvl.relicCount} Relics
                  </span>
                )}
                {lvl.objectiveType === 'digit_hunt' && (
                  <span className="badge" style={{ fontSize: '0.65rem', color: 'var(--accent-secondary)' }}>
                    <Hash size={10} /> Hunt [{lvl.targetDigits.join(',')}]
                  </span>
                )}
                {lvl.objectiveType === 'tempo_blitz' && (
                  <span className="badge" style={{ fontSize: '0.65rem', color: '#38bdf8' }}>
                    <Clock size={10} /> Blitz
                  </span>
                )}
                {lvl.frostCount > 0 && (
                  <span className="badge" style={{ fontSize: '0.65rem', color: '#38bdf8' }}>
                    <Snowflake size={10} /> {lvl.frostCount} Frost
                  </span>
                )}
                {isBoss && (
                  <span className="badge" style={{ fontSize: '0.65rem', color: 'var(--accent-danger)' }}>
                    <Flame size={10} /> Boss Encounter
                  </span>
                )}
                {lvl.pacingTag === 'breeze' && (
                  <span className="badge" style={{ fontSize: '0.65rem', color: 'var(--accent-success)' }}>
                    Surge Breeze
                  </span>
                )}
                {lvl.pacingTag === 'pinch_point' && (
                  <span className="badge" style={{ fontSize: '0.65rem', color: '#f59e0b' }}>
                    <Crown size={10} /> Pinch Trial
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
