export type Difficulty = 'easy' | 'medium' | 'hard' | 'very_hard';

export type SkinId = 'obsidian' | 'sanctum' | 'glacial' | 'kyoto' | 'astral';

export type CrestColor = 'cyan' | 'crimson' | 'gold' | 'emerald' | 'violet';

export type CardSlotType = 'tempo' | 'insight' | 'defense' | 'control' | 'disruption';

export type CardId =
  | 'sovereign_surge'
  | 'overclock'
  | 'logic_lens'
  | 'aegis_ward'
  | 'cryo_lock'
  | 'siphon_pulse'
  | 'ink_shroud'
  | 'candidate_static';

export interface TacticalCardDef {
  id: CardId;
  name: string;
  slot: CardSlotType;
  energyCost: number;
  cooldownSec: number;
  durationSec: number;
  tagline: string;
  description: string;
  counterplay: string;
  accentHex: string;
}

export type LevelObjectiveType =
  | 'classic_purge'
  | 'relic_harvest'
  | 'digit_hunt'
  | 'tempo_blitz'
  | 'boss_duel';

export interface BossDef {
  id: string;
  name: string;
  title: string;
  biome: SkinId;
  levelNumber: number;
  maxIntegrity: number;
  abilityName: string;
  abilityIntervalSec: number;
  abilityType:
    | 'frost_seals'
    | 'gilded_tribute'
    | 'sector_freeze'
    | 'prism_blind'
    | 'doomsday_clock'
    | 'vine_notes'
    | 'volatile_embers'
    | 'iron_armor'
    | 'umbral_eclipse'
    | 'architect_singularity';
  passiveRule: string;
  counterHint: string;
  quote: string;
  accentColor: string;
}

export interface CampaignLevelDef {
  levelNumber: number;
  chapter: number;
  chapterName: string;
  title: string;
  biome: SkinId;
  seed: string;
  difficulty: Difficulty;
  pacingTag: 'onboarding' | 'showcase' | 'escalation' | 'pinch_point' | 'breeze' | 'boss';
  objectiveType: LevelObjectiveType;
  objectiveSummary: string;
  relicCount: number;
  frostCount: number;
  fogSectors: number[];
  nexusCount: number;
  targetDigits: number[];
  mistakeLimit: number;
  timeLimitSec: number | null;
  starThresholdsSec: [number, number]; // [3-star max sec, 2-star max sec]
  bossId?: string;
}

export type MultiplayerRulesMode = 'dominion' | 'sprint';
export type QueueType = 'casual' | 'ranked' | 'private';

export interface ActiveCardEffect {
  id: string;
  cardId: CardId;
  casterSlot: 'A' | 'B';
  targetSlot: 'A' | 'B';
  targetSector?: number;
  lockedCells?: number[];
  remainingCharges?: number;
  expiresAt: number;
}

export interface PlayerMatchState {
  slot: 'A' | 'B';
  playerId: string;
  sessionKey?: string;
  handle: string;
  crest: CrestColor;
  mmr: number;
  rankTier: string;
  isBot: boolean;
  connected: boolean;
  score: number;
  cellsSolved: number;
  mistakes: number;
  combo: number;
  comboExpiresAt: number;
  energy: number;
  focusedSector: number | null;
  lockoutUntil: number;
  equippedCards: CardId[];
  cardCooldowns: Partial<Record<CardId, number>>;
  lastCardCastAt: number;
  sprintBoard?: number[]; // Used only in Parallel Sprint mode (81 cells)
}

export interface PublicRoomSnapshot {
  roomCode: string;
  roundNumber?: number;
  queueType: QueueType;
  rulesMode: MultiplayerRulesMode;
  difficulty: Difficulty;
  cardsEnabled: boolean;
  status: 'waiting' | 'countdown' | 'active' | 'finished';
  countdownEndsAt: number | null;
  startedAt: number | null;
  endsAt: number | null;
  serverNow: number;
  givens: number[]; // 81 items (0 = empty)
  board: number[]; // Shared board in Dominion mode (81 items)
  cellOwners: ('given' | 'A' | 'B' | null)[]; // 81 items
  nexusCells: number[]; // Indices of 2x score + energy cells
  sectorOwners: ('A' | 'B' | 'tie' | null)[]; // 9 sectors (0..8)
  triadsClaimed: { slot: 'A' | 'B'; sectors: [number, number, number] }[];
  activeEffects: ActiveCardEffect[];
  telemetryFeed: TelemetryEvent[];
  players: {
    A: PlayerMatchState | null;
    B: PlayerMatchState | null;
  };
  winnerSlot: 'A' | 'B' | 'draw' | null;
  winReason?: string;
  mmrDeltas?: { A: number; B: number };
}

export interface TelemetryEvent {
  id: string;
  timestamp: number;
  kind: 'card' | 'sector' | 'triad' | 'nexus' | 'lockout' | 'system';
  actorSlot?: 'A' | 'B';
  headline: string;
  detail?: string;
}

export type ClientToRoomMessage =
  | {
      type: 'join';
      playerId: string;
      sessionKey?: string;
      handle: string;
      crest: CrestColor;
      mmr: number;
      rankTier: string;
      equippedCards: CardId[];
    }
  | { type: 'add_bot' }
  | { type: 'focus_sector'; sector: number | null }
  | { type: 'place_digit'; cellIndex: number; digit: number; seq?: number }
  | { type: 'cast_card'; cardId: CardId; targetSector?: number }
  | { type: 'emote'; text: string }
  | { type: 'forfeit' }
  | { type: 'rematch' };

export type RoomToClientMessage =
  | { type: 'snapshot'; snapshot: PublicRoomSnapshot; assignedSlot: 'A' | 'B' | 'spectator' }
  | { type: 'focus_update'; slot: 'A' | 'B'; sector: number | null }
  | {
      type: 'move_result';
      slot: 'A' | 'B';
      cellIndex: number;
      digit?: number;
      seq?: number;
      correct: boolean;
      pointsDelta: number;
      sectorCaptured?: number;
      triadCaptured?: [number, number, number];
      snapshot: PublicRoomSnapshot;
    }
  | {
      type: 'card_cast';
      effect: ActiveCardEffect;
      cardName: string;
      casterHandle: string;
      logicHintCell?: number;
      snapshot: PublicRoomSnapshot;
    }
  | { type: 'emote'; slot: 'A' | 'B'; handle: string; text: string }
  | { type: 'error'; message: string };
