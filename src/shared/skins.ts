import type { SkinId } from './types';

export interface BoardSkinDef {
  id: SkinId;
  name: string;
  chapterTitle: string;
  subtitle: string;
  isLight: boolean;
  audioTimbre: 'cyber' | 'sanctum' | 'glacial' | 'kyoto' | 'astral';
  previewSwatches: [string, string, string];
  unlockHint: string;
}

export const BOARD_SKINS: Record<SkinId, BoardSkinDef> = {
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Cyber-Grid',
    chapterTitle: 'Obsidian Forge',
    subtitle: 'Matte volcanic carbon, electric cyan & crimson territory crests',
    isLight: false,
    audioTimbre: 'cyber',
    previewSwatches: ['#0b0f19', '#06b6d4', '#f43f5e'],
    unlockHint: 'Core Competitive Theme',
  },
  sanctum: {
    id: 'sanctum',
    name: 'Sunlit Sanctum',
    chapterTitle: 'Sunlit Sanctum',
    subtitle: 'Warm ivory limestone, brushed brass joinery & deep cobalt numerals',
    isLight: true,
    audioTimbre: 'sanctum',
    previewSwatches: ['#f7f3eb', '#b45309', '#1d4ed8'],
    unlockHint: 'Chapter 1 Biome (Lv 1–20)',
  },
  glacial: {
    id: 'glacial',
    name: 'Glacial Observatory',
    chapterTitle: 'Glacial Observatory',
    subtitle: 'Arctic midnight glass, crystalline dividers & aurora teal shimmer',
    isLight: false,
    audioTimbre: 'glacial',
    previewSwatches: ['#071927', '#2dd4bf', '#818cf8'],
    unlockHint: 'Chapter 2 Biome (Lv 21–40)',
  },
  kyoto: {
    id: 'kyoto',
    name: 'Kyoto Washi & Sumi',
    chapterTitle: 'Kyoto Clockwork',
    subtitle: 'Textured warm washi paper, hinoki cedar borders & sumi-ink calligraphy',
    isLight: true,
    audioTimbre: 'kyoto',
    previewSwatches: ['#efe7d6', '#78350f', '#dc2626'],
    unlockHint: 'Chapter 3 Biome (Lv 41–60)',
  },
  astral: {
    id: 'astral',
    name: 'Astral Singularity',
    chapterTitle: 'Astral Singularity',
    subtitle: 'Deep cosmos velvet, gold filigree sectors & starlight pearl glyphs',
    isLight: false,
    audioTimbre: 'astral',
    previewSwatches: ['#110a24', '#facc15', '#c084fc'],
    unlockHint: 'Chapter 5 Finale Biome (Lv 81–100)',
  },
};

export const SKIN_LIST: BoardSkinDef[] = Object.values(BOARD_SKINS);
