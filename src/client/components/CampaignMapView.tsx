import React, { useMemo, useState } from 'react';
import { m } from 'framer-motion';
import {
  Clock,
  Flame,
  Gem,
  Hash,
  Lock,
  Play,
  Skull,
  Snowflake,
  Star,
  Unlock,
} from 'lucide-react';
import { CAMPAIGN_BOSSES, CAMPAIGN_LEVELS } from '../../shared/campaignData';
import { BOARD_SKINS } from '../../shared/skins';
import type { CampaignLevelDef } from '../../shared/types';
import type { CampaignLevelRecord } from '../services/supabaseClient';
import { ArcadeButton, SpotlightCard } from './ui/ArcadePrimitives';

export interface CampaignMapViewProps {
  campaignMap: Record<number, CampaignLevelRecord>;
  highestUnlocked: number;
  onSelectLevel: (level: CampaignLevelDef) => void;
}

const CHAPTER_TABS = [
  { chapter: 1, label: 'World 1: Sanctum', range: '1–20', biome: 'sanctum' as const },
  { chapter: 2, label: 'World 2: Glacial', range: '21–40', biome: 'glacial' as const },
  { chapter: 3, label: 'World 3: Kyoto', range: '41–60', biome: 'kyoto' as const },
  { chapter: 4, label: 'World 4: Forge', range: '61–80', biome: 'obsidian' as const },
  { chapter: 5, label: 'World 5: Astral', range: '81–100', biome: 'astral' as const },
];

export const CampaignMapView: React.FC<CampaignMapViewProps> = ({
  campaignMap,
  highestUnlocked,
  onSelectLevel,
}) => {
  const frontierLevel = useMemo(() => {
    const beaten = Object.keys(campaignMap).map(Number);
    const maxBeaten = beaten.length > 0 ? Math.max(...beaten) + 1 : 1;
    return Math.min(100, Math.max(1, highestUnlocked, maxBeaten));
  }, [campaignMap, highestUnlocked]);

  const initialChapter = Math.min(5, Math.max(1, Math.ceil(frontierLevel / 20)));
  const [activeChapter, setActiveChapter] = useState<number>(initialChapter);
  const [previewAllUnlocked, setPreviewAllUnlocked] = useState<boolean>(false);
  const [selectedLvlNum, setSelectedLvlNum] = useState<number>(frontierLevel);

  const chapterLevels = useMemo(
    () => CAMPAIGN_LEVELS.filter((l) => l.chapter === activeChapter),
    [activeChapter]
  );

  // Split 20 levels into 5 winding serpentine rows of 4 nodes each
  const serpentineRows = useMemo(() => {
    const rows: { levels: CampaignLevelDef[]; reversed: boolean }[] = [];
    for (let r = 0; r < 5; r++) {
      const slice = chapterLevels.slice(r * 4, r * 4 + 4);
      const reversed = r % 2 === 1;
      rows.push({
        levels: reversed ? [...slice].reverse() : slice,
        reversed,
      });
    }
    return rows;
  }, [chapterLevels]);

  const totalStars = Object.values(campaignMap).reduce((sum, r) => sum + (r.stars || 0), 0);
  const selectedLevel =
    CAMPAIGN_LEVELS.find((l) => l.levelNumber === selectedLvlNum) ?? chapterLevels[0];
  const selectedBoss = selectedLevel.bossId ? CAMPAIGN_BOSSES[selectedLevel.bossId] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* World Selector Ribbon */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          {CHAPTER_TABS.map((tab) => {
            const isCurrent = tab.chapter === activeChapter;
            const skinInfo = BOARD_SKINS[tab.biome];
            return (
              <button
                key={tab.chapter}
                type="button"
                onClick={() => {
                  setActiveChapter(tab.chapter);
                  setSelectedLvlNum((tab.chapter - 1) * 20 + 1);
                }}
                className={isCurrent ? 'primary-btn' : 'secondary-btn'}
                style={{ padding: '0.48rem 0.85rem', fontSize: '0.8rem' }}
              >
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: skinInfo.previewSwatches[1],
                  }}
                />
                <span className="arcade-title">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
          <span className="badge tabular-nums">
            <Star size={12} fill="#facc15" color="#facc15" /> {totalStars} / 300
          </span>
          <button
            type="button"
            className="secondary-btn"
            style={{ padding: '0.44rem 0.78rem', fontSize: '0.76rem' }}
            onClick={() => setPreviewAllUnlocked((v) => !v)}
          >
            {previewAllUnlocked ? <Unlock size={14} color="var(--accent-success)" /> : <Lock size={14} />}
            <span>{previewAllUnlocked ? 'All 100 Unlocked' : 'Unlock All 100'}</span>
          </button>
        </div>
      </div>

      {/* Stage Briefing & Instant Launch Card */}
      <SpotlightCard
        accentColor={selectedBoss ? selectedBoss.accentColor : 'var(--accent-primary)'}
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          borderColor: selectedBoss ? selectedBoss.accentColor : 'var(--border-strong)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <span className="badge tabular-nums">STAGE {selectedLevel.levelNumber}</span>
            <span className="badge">{selectedLevel.difficulty.replace('_', ' ')}</span>
            {selectedLevel.objectiveType === 'relic_harvest' && (
              <span className="badge" style={{ color: 'var(--accent-success)' }}>
                <Gem size={11} /> {selectedLevel.relicCount} Relics
              </span>
            )}
            {selectedLevel.objectiveType === 'digit_hunt' && (
              <span className="badge" style={{ color: 'var(--accent-secondary)' }}>
                <Hash size={11} /> Hunt [{selectedLevel.targetDigits.join(', ')}]
              </span>
            )}
            {selectedLevel.objectiveType === 'tempo_blitz' && (
              <span className="badge" style={{ color: '#38bdf8' }}>
                <Clock size={11} /> Time Blitz
              </span>
            )}
            {selectedLevel.frostCount > 0 && (
              <span className="badge" style={{ color: '#38bdf8' }}>
                <Snowflake size={11} /> {selectedLevel.frostCount} Frost
              </span>
            )}
            {selectedBoss && (
              <span className="badge" style={{ color: selectedBoss.accentColor }}>
                <Flame size={11} /> BOSS: {selectedBoss.abilityName}
              </span>
            )}
          </div>

          <h2 className="arcade-title" style={{ fontSize: '1.3rem', fontWeight: 800 }}>
            {selectedBoss ? `${selectedBoss.name} — ${selectedBoss.title}` : selectedLevel.title}
          </h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            {selectedBoss ? `${selectedLevel.objectiveSummary} • ${selectedBoss.counterHint}` : selectedLevel.objectiveSummary}
          </p>
        </div>

        <ArcadeButton
          variant={selectedBoss ? 'crimson' : 'gold'}
          size="lg"
          shimmer
          onClick={() => onSelectLevel(selectedLevel)}
        >
          <Play size={18} fill="currentColor" />{' '}
          {selectedBoss ? 'Fight Boss' : `Play Stage ${selectedLevel.levelNumber}`}
        </ArcadeButton>
      </SpotlightCard>

      {/* Winding Serpentine Saga World Trail */}
      <div className="saga-map-container">
        {serpentineRows.map((row, rowIdx) => (
          <React.Fragment key={rowIdx}>
            <div className="saga-serpentine-row">
              <div className="saga-road-line" />
              {row.levels.map((lvl) => {
                const rec = campaignMap[lvl.levelNumber];
                const stars = rec?.stars ?? 0;
                const isBoss = lvl.objectiveType === 'boss_duel';
                const isCurrent = lvl.levelNumber === frontierLevel;
                const isUnlocked =
                  previewAllUnlocked ||
                  lvl.levelNumber <= frontierLevel ||
                  Boolean(rec) ||
                  Boolean(campaignMap[lvl.levelNumber - 1]);
                const isSelected = lvl.levelNumber === selectedLevel.levelNumber;

                return (
                  <div key={lvl.levelNumber} className="saga-node-wrap">
                    {/* Floating 3-Star Crown */}
                    <div style={{ display: 'flex', gap: '2px', height: 15 }}>
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          size={13}
                          fill={s <= stars ? '#facc15' : 'transparent'}
                          color={s <= stars ? '#facc15' : 'var(--text-muted)'}
                        />
                      ))}
                    </div>

                    <m.button
                      type="button"
                      disabled={!isUnlocked}
                      whileHover={isUnlocked ? { scale: 1.09, y: -3 } : undefined}
                      whileTap={isUnlocked ? { scale: 0.95, y: 2 } : undefined}
                      onClick={() => {
                        if (selectedLevel.levelNumber === lvl.levelNumber) {
                          onSelectLevel(lvl);
                        } else {
                          setSelectedLvlNum(lvl.levelNumber);
                        }
                      }}
                      className={[
                        'saga-node-btn',
                        stars > 0 ? 'is-cleared' : '',
                        isCurrent ? 'is-current' : '',
                        isBoss ? 'is-boss' : '',
                        isSelected ? 'is-selected' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {isCurrent && <span className="saga-here-tag">NEXT</span>}
                      {isBoss ? (
                        <>
                          <Skull size={20} color="var(--accent-danger)" />
                          <span className="tabular-nums" style={{ fontSize: '0.78rem' }}>
                            BOSS {lvl.levelNumber}
                          </span>
                        </>
                      ) : (
                        <span className="tabular-nums" style={{ fontSize: '1.18rem' }}>
                          {lvl.levelNumber}
                        </span>
                      )}
                    </m.button>

                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: isSelected ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        textAlign: 'center',
                        maxWidth: 110,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {isBoss ? 'BOSS CITADEL' : lvl.title}
                    </span>
                  </div>
                );
              })}
            </div>

            {rowIdx < serpentineRows.length - 1 && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: row.reversed ? 'flex-start' : 'flex-end',
                }}
              >
                <div className="saga-turn-connector" />
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
