import type { BossDef, CampaignLevelDef, Difficulty, LevelObjectiveType, SkinId } from './types';

export const CAMPAIGN_BOSSES: Record<string, BossDef> = {
  boss_10_solon: {
    id: 'boss_10_solon',
    name: 'Archivist Solon',
    title: 'Warden of the Limestone Vault',
    biome: 'sanctum',
    levelNumber: 10,
    maxIntegrity: 320,
    abilityName: 'Sandstone Seal',
    abilityIntervalSec: 18,
    abilityType: 'frost_seals',
    passiveRule: 'Every 18s telegraphs a Ritual Cell; if uncracked, freezes 2 nearby empty cells.',
    counterHint: 'Solve the glowing Ritual Cell before its ring closes to stun Solon for 8s!',
    quote: 'Order is carved in stone. Prove your deductions can chisel through it.',
    accentColor: '#d97706',
  },
  boss_20_aurelia: {
    id: 'boss_20_aurelia',
    name: 'Aurelia the Gilded',
    title: 'Sovereign of Golden Tributes',
    biome: 'sanctum',
    levelNumber: 20,
    maxIntegrity: 380,
    abilityName: 'Gilded Siphon',
    abilityIntervalSec: 17,
    abilityType: 'gilded_tribute',
    passiveRule: 'Marks Tribute Cells; letting them expire restores 10% Boss Integrity.',
    counterHint: 'Prioritize Ritual Tribute cells and chain Nexus multipliers for burst damage.',
    quote: 'Every unclaimed square in my Sanctum pays tribute to the crown.',
    accentColor: '#f59e0b',
  },
  boss_30_boreas: {
    id: 'boss_30_boreas',
    name: 'Boreas Zero',
    title: 'Permafrost Calibration Engine',
    biome: 'glacial',
    levelNumber: 30,
    maxIntegrity: 440,
    abilityName: 'Glacial Lock',
    abilityIntervalSec: 16,
    abilityType: 'sector_freeze',
    passiveRule: 'Freezes empty cells in a Sector until an orthogonal or Ritual cell shatters the ice.',
    counterHint: 'Solve orthogonal perimeter cells to shatter Permafrost clusters in a chain.',
    quote: 'Thermal noise eliminated. Your candidates are crystallizing.',
    accentColor: '#06b6d4',
  },
  boss_40_astraea: {
    id: 'boss_40_astraea',
    name: 'Astraea Prism',
    title: 'Refraction Weaver',
    biome: 'glacial',
    levelNumber: 40,
    maxIntegrity: 490,
    abilityName: 'Prismatic Glare',
    abilityIntervalSec: 16,
    abilityType: 'prism_blind',
    passiveRule: 'Periodically suppresses same-digit visual highlights across the Observatory.',
    counterHint: 'Interrupt Prismatic Glare by solving her Ritual Cell or rely on positional notes.',
    quote: 'When the light bends, only true logical sight remains.',
    accentColor: '#38bdf8',
  },
  boss_50_chronos: {
    id: 'boss_50_chronos',
    name: 'Chronos Gearwright',
    title: 'Master of the Kyoto Escapement',
    biome: 'kyoto',
    levelNumber: 50,
    maxIntegrity: 550,
    abilityName: 'Pendulum Toll',
    abilityIntervalSec: 15,
    abilityType: 'doomsday_clock',
    passiveRule: 'Every toll drains 10s from the stage timer unless interrupted or rewound by House completions.',
    counterHint: 'Completing any Row, Column, or 3x3 Sector adds +12s and deals massive Breaker damage!',
    quote: 'Tick by tick, hesitation is the sharpest blade.',
    accentColor: '#dc2626',
  },
  boss_60_sylva: {
    id: 'boss_60_sylva',
    name: 'Sylva Bamboo-Thorn',
    title: 'Keeper of the Living Scroll',
    biome: 'kyoto',
    levelNumber: 60,
    maxIntegrity: 600,
    abilityName: 'Brush Overgrowth',
    abilityIntervalSec: 15,
    abilityType: 'vine_notes',
    passiveRule: 'Veils pencil notes for 8s and spawns Frost thorns if her Root Ritual finishes.',
    counterHint: 'Snipe the Root Ritual cell to keep your calligraphy notes crystal clear.',
    quote: 'Ink fades beneath wild roots unless guided by steady discipline.',
    accentColor: '#16a34a',
  },
  boss_70_vulcan: {
    id: 'boss_70_vulcan',
    name: 'Vulcan Ignis',
    title: 'Lord of the Damascus Crucible',
    biome: 'obsidian',
    levelNumber: 70,
    maxIntegrity: 680,
    abilityName: 'Volatile Crucible',
    abilityIntervalSec: 14,
    abilityType: 'volatile_embers',
    passiveRule: 'Ignites Ember Ritual cells: solving them deals 3x Critical Damage; ignoring them burns 1 Shield!',
    counterHint: 'Treat every glowing Ember Ritual cell as top priority for huge 3x crits.',
    quote: 'Strike while the iron screams—or turn to slag!',
    accentColor: '#f97316',
  },
  boss_80_ferrum: {
    id: 'boss_80_ferrum',
    name: 'Ferrum Rex',
    title: 'The Plated Juggernaut',
    biome: 'obsidian',
    levelNumber: 80,
    maxIntegrity: 740,
    abilityName: 'Aegis Plating',
    abilityIntervalSec: 15,
    abilityType: 'iron_armor',
    passiveRule: 'Absorbs 45% of isolated 1x combo hits. Combo streaks (>=3x) and Sector Breakers pierce armor!',
    counterHint: 'Stage 3–4 deductions with Pencil Marks first, then sweep rapidly for armor-piercing combos.',
    quote: 'Single sparks bounce off my hull. Bring me a storm.',
    accentColor: '#fb7185',
  },
  boss_90_nyx: {
    id: 'boss_90_nyx',
    name: 'Nyx Veilwalker',
    title: 'Harbinger of the Twin Eclipse',
    biome: 'astral',
    levelNumber: 90,
    maxIntegrity: 820,
    abilityName: 'Umbral Eclipse',
    abilityIntervalSec: 14,
    abilityType: 'umbral_eclipse',
    passiveRule: 'Shrouds 2 diagonal 3x3 Sectors in cosmic fog until intersecting cells illuminate them.',
    counterHint: 'Deduce outside rows and columns to pierce her Umbral Sectors from afar.',
    quote: 'In the dark between stars, memory is your only lantern.',
    accentColor: '#c084fc',
  },
  boss_100_architect: {
    id: 'boss_100_architect',
    name: 'The Architect Prime',
    title: 'Grand Sovereign of the Ninefold Grid',
    biome: 'astral',
    levelNumber: 100,
    maxIntegrity: 960,
    abilityName: 'Singularity Convergence',
    abilityIntervalSec: 13,
    abilityType: 'architect_singularity',
    passiveRule: 'Phase 1 casts Frost & Tribute Rituals; below 50% Integrity enters Singularity Overdrive with Fog + Crit Rituals.',
    counterHint: 'Use Tactical Glyphs, Nexus surges, and Ritual interrupts together to topple the Architect!',
    quote: 'Ninety-nine trials brought you to the center. Now solve infinity.',
    accentColor: '#facc15',
  },
};

interface ChapterMeta {
  chapter: number;
  name: string;
  biome: SkinId;
  stageNouns: string[];
}

const CHAPTERS: ChapterMeta[] = [
  {
    chapter: 1,
    name: 'Sunlit Sanctum',
    biome: 'sanctum',
    stageNouns: [
      'Courtyard Steps',
      'Ivory Colonade',
      'Sundial Terrace',
      'Amber Reliquary',
      'Fountain Cascade',
      'Pilgrim Gallery',
      'Brass Astrolabe',
      'Solar Cloister',
      'Vault Threshold',
      'Citadel of Solon',
      'Breeze Pavilion',
      'Mosaic Atrium',
      'Gilded Scriptorium',
      'Crown Alcove',
      'Sunbeam Arcade',
      'Marble Rotunda',
      'Lantern Walk',
      'Treasury Spire',
      'Sovereign Gate',
      'Throne of Aurelia',
    ],
  },
  {
    chapter: 2,
    name: 'Glacial Observatory',
    biome: 'glacial',
    stageNouns: [
      'Frostline Airlock',
      'Rime Walkway',
      'Cryo Lens Array',
      'Icefall Trench',
      'Aurora Glide',
      'Hailstone Dome',
      'Subzero Relay',
      'Glacier Spire',
      'Whiteout Ridge',
      'Core of Boreas',
      'Meltwater Drift',
      'Starlight Telescope',
      'Crystal Equatorial',
      'Refraction Vault',
      'Polar Breeze',
      'Mirror Conduit',
      'Prism Stair',
      'Deep Permafrost',
      'Zenith Aperture',
      'Sanctum of Astraea',
    ],
  },
  {
    chapter: 3,
    name: 'Kyoto Clockwork',
    biome: 'kyoto',
    stageNouns: [
      'Hinoki Torii',
      'Washi Pavilion',
      'Copper Mainspring',
      'Lantern Canal',
      'Bamboo Breeze',
      'Escapement Bridge',
      'Vermilion Pagoda',
      'Scroll Archive',
      'Pendulum Loft',
      'Belfry of Chronos',
      'Koi Courtyard',
      'Sumi Studio',
      'Gearwork Garden',
      'Thorn Trellis',
      'Silk Cascade',
      'Bronze Sundial',
      'Moonlit Veranda',
      'Root Labyrinth',
      'Calligraphy Gate',
      'Grove of Sylva',
    ],
  },
  {
    chapter: 4,
    name: 'Obsidian Forge',
    biome: 'obsidian',
    stageNouns: [
      'Basalt Causeway',
      'Cinder Rampart',
      'Slag Conduit',
      'Crucible Pit',
      'Magma Surge',
      'Anvil Foundry',
      'Damascus Hall',
      'Ember Kiln',
      'Bellows Chasm',
      'Altar of Vulcan',
      'Quench Basin',
      'Carbon Catwalk',
      'Iron Turret',
      'Rivet Bastion',
      'Spark Flume',
      'Tempered Vault',
      'Obsidian Monolith',
      'Armor Smeltery',
      'Dreadnought Lock',
      'Bastion of Ferrum',
    ],
  },
  {
    chapter: 5,
    name: 'Astral Singularity',
    biome: 'astral',
    stageNouns: [
      'Event Horizon',
      'Nebula Causeway',
      'Void Observatory',
      'Quasar Pinch',
      'Comet Tail',
      'Starforge Ring',
      'Celestial Loom',
      'Gravity Well',
      'Umbral Spire',
      'Eclipse of Nyx',
      'Supernova Drift',
      'Parallax Hall',
      'Pulsar Matrix',
      'Dark Matter Vault',
      'Photon Breeze',
      'Aether Crown',
      'Constellation Lock',
      'Omega Corridor',
      'Penultimate Seal',
      'Apex of the Architect',
    ],
  },
];

function computeDifficulty(level: number, mod10: number): Difficulty {
  // Sawtooth rhythm inspired by Candy Crush:
  // x5 and x1 post-boss are breeze/showcase dips; x4 and x9 are pinch points!
  if (level <= 10) {
    if (mod10 === 9 || mod10 === 0) return 'medium';
    return 'easy';
  }
  if (level <= 30) {
    if (mod10 === 1 || mod10 === 5) return 'easy';
    if (mod10 === 9) return 'hard';
    return 'medium';
  }
  if (level <= 60) {
    if (mod10 === 5) return 'easy';
    if (mod10 === 1 || mod10 === 2) return 'medium';
    if (mod10 === 9 || mod10 === 0) return 'hard';
    return level > 45 ? 'hard' : 'medium';
  }
  if (level <= 85) {
    if (mod10 === 5) return 'medium';
    if (mod10 === 4 || mod10 === 9 || mod10 === 0) return 'very_hard';
    return 'hard';
  }
  if (mod10 === 5) return 'medium';
  if (mod10 === 1 || mod10 === 2) return 'hard';
  return 'very_hard';
}

/**
 * Generates the complete 100-level launch Campaign registry cleanly and deterministically.
 * Easily extensible to Levels 101+ by adding another ChapterMeta entry!
 */
export const CAMPAIGN_LEVELS: CampaignLevelDef[] = Array.from({ length: 100 }, (_, idx) => {
  const levelNumber = idx + 1;
  const chapterIndex = Math.floor(idx / 20);
  const withinChapter = idx % 20;
  const mod10 = levelNumber % 10;
  const meta = CHAPTERS[chapterIndex];
  const difficulty = computeDifficulty(levelNumber, mod10);

  let pacingTag: CampaignLevelDef['pacingTag'] = 'escalation';
  if (levelNumber <= 3) pacingTag = 'onboarding';
  else if (mod10 === 0) pacingTag = 'boss';
  else if (mod10 === 5 || (mod10 === 1 && levelNumber > 10)) pacingTag = 'breeze';
  else if (mod10 === 4 || mod10 === 9) pacingTag = 'pinch_point';
  else if (mod10 === 2) pacingTag = 'showcase';

  const bossEntry = Object.values(CAMPAIGN_BOSSES).find((b) => b.levelNumber === levelNumber);

  // Rotate meaningful level objectives so consecutive levels never feel repetitive
  let objectiveType: LevelObjectiveType = 'classic_purge';
  if (bossEntry) {
    objectiveType = 'boss_duel';
  } else if (levelNumber >= 4 && (mod10 === 4 || mod10 === 7)) {
    objectiveType = 'relic_harvest';
  } else if (levelNumber >= 13 && (mod10 === 3 || mod10 === 8)) {
    objectiveType = 'digit_hunt';
  } else if (levelNumber >= 22 && (mod10 === 2 || mod10 === 6) && levelNumber > 35) {
    objectiveType = 'tempo_blitz';
  }

  const relicCount =
    objectiveType === 'relic_harvest' ? Math.min(16, 8 + chapterIndex * 2) : 0;

  const frostCount =
    levelNumber < 21
      ? 0
      : pacingTag === 'breeze'
      ? 3
      : Math.min(12, 4 + chapterIndex * 2 + (pacingTag === 'pinch_point' ? 2 : 0));

  const fogSectors: number[] =
    levelNumber >= 81 && !bossEntry
      ? mod10 % 2 === 1
        ? [4]
        : [0, 8]
      : levelNumber >= 65 && pacingTag === 'pinch_point'
      ? [4]
      : [];

  const targetDigits: number[] =
    objectiveType === 'digit_hunt'
      ? [((levelNumber * 2) % 9) + 1, ((levelNumber * 5) % 9) + 1, ((levelNumber * 7) % 9) + 1]
          .filter((v, i, a) => a.indexOf(v) === i)
      : [];
  if (objectiveType === 'digit_hunt' && targetDigits.length < 3) {
    for (let d = 1; d <= 9 && targetDigits.length < 3; d++) {
      if (!targetDigits.includes(d)) targetDigits.push(d);
    }
  }

  const timeLimitSec =
    objectiveType === 'tempo_blitz'
      ? 240 + chapterIndex * 30
      : objectiveType === 'boss_duel'
      ? 360
      : null;

  const base3Star =
    difficulty === 'easy'
      ? 150
      : difficulty === 'medium'
      ? 240
      : difficulty === 'hard'
      ? 340
      : 450;

  let objectiveSummary = 'Clear the entire 9x9 grid with clean logical deductions.';
  if (objectiveType === 'relic_harvest') {
    objectiveSummary = `Crack and solve all ${relicCount} crystalline Relic Cells to win immediately!`;
  } else if (objectiveType === 'digit_hunt') {
    objectiveSummary = `Complete all 9 placements of target digits [${targetDigits.join(', ')}]!`;
  } else if (objectiveType === 'tempo_blitz') {
    objectiveSummary = `Beat the ${Math.round((timeLimitSec ?? 240) / 60)}m clock! House completions grant +15s.`;
  } else if (bossEntry) {
    objectiveSummary = `Shatter ${bossEntry.name}'s ${bossEntry.maxIntegrity} Integrity & interrupt ${bossEntry.abilityName}!`;
  }

  return {
    levelNumber,
    chapter: meta.chapter,
    chapterName: meta.name,
    title: meta.stageNouns[withinChapter],
    biome: meta.biome,
    seed: `dominion-campaign-v1-lv-${levelNumber}`,
    difficulty,
    pacingTag,
    objectiveType,
    objectiveSummary,
    relicCount,
    frostCount,
    fogSectors,
    nexusCount: levelNumber >= 7 ? 6 : 3,
    targetDigits,
    mistakeLimit: pacingTag === 'pinch_point' ? 3 : levelNumber <= 10 ? 5 : 4,
    timeLimitSec,
    starThresholdsSec: [base3Star, Math.round(base3Star * 1.55)],
    bossId: bossEntry?.id,
  };
});

export function getCampaignLevel(levelNumber: number): CampaignLevelDef {
  return CAMPAIGN_LEVELS[Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, levelNumber - 1))];
}
