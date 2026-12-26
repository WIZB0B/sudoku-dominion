import type { CardId, TacticalCardDef } from './types';

export const TACTICAL_CARDS: Record<CardId, TacticalCardDef> = {
  sovereign_surge: {
    id: 'sovereign_surge',
    name: 'Sovereign Surge',
    slot: 'tempo',
    energyCost: 4,
    cooldownSec: 20,
    durationSec: 12,
    tagline: '2x Points on next 3 cells',
    description:
      'Empowers your next 3 valid digit placements within 12 seconds to score double Dominion points.',
    counterplay: 'Prepare a 3-cell sweep with private notes first; rivals can contest your Sector with Siphon Pulse.',
    accentHex: '#f59e0b',
  },
  overclock: {
    id: 'overclock',
    name: 'Overclock',
    slot: 'tempo',
    energyCost: 4,
    cooldownSec: 22,
    durationSec: 14,
    tagline: 'Lock Combo + 25% Sector Bonus',
    description:
      'Freezes your Combo Multiplier decay timer for 14 seconds and boosts 3x3 Sector Capture points by +25%.',
    counterplay: 'Requires clean valid solves to cash in; casting before a mistake wastes the window.',
    accentHex: '#10b981',
  },
  logic_lens: {
    id: 'logic_lens',
    name: 'Logic Lens',
    slot: 'insight',
    energyCost: 4,
    cooldownSec: 20,
    durationSec: 8,
    tagline: 'Highlight Single + Auto-Notes',
    description:
      'Pulses the unclaimed cell with the fewest legal candidates (guaranteed Single) and populates candidate notes in its Sector.',
    counterplay: 'Reveals where to look without auto-typing the digit—you still must deduce and place the answer.',
    accentHex: '#38bdf8',
  },
  aegis_ward: {
    id: 'aegis_ward',
    name: 'Aegis Ward',
    slot: 'defense',
    energyCost: 3,
    cooldownSec: 18,
    durationSec: 12,
    tagline: 'Cleanse & Block Disruptions',
    description:
      'Immediately purges Ink Shroud, Static, or Siphon effects on you and blocks incoming disruptions for 12 seconds.',
    counterplay: 'Low 3-Energy cost lets disciplined solvers hold counter-mana when an opponent reaches 5 Energy.',
    accentHex: '#60a5fa',
  },
  cryo_lock: {
    id: 'cryo_lock',
    name: 'Cryo Lock',
    slot: 'control',
    energyCost: 5,
    cooldownSec: 24,
    durationSec: 9,
    tagline: 'Freeze 2 Cells vs Rival Snipe',
    description:
      'Encases up to 2 unclaimed cells in your targeted 3x3 Sector in ice for 9s so your rival cannot snipe your box finish.',
    counterplay: 'If your rival solves an orthogonally adjacent cell, the ice shatters immediately.',
    accentHex: '#22d3ee',
  },
  siphon_pulse: {
    id: 'siphon_pulse',
    name: 'Siphon Pulse',
    slot: 'control',
    energyCost: 5,
    cooldownSec: 24,
    durationSec: 10,
    tagline: 'Tax Rival Solves in Shared Boxes',
    description:
      'For 10 seconds, whenever your opponent solves a cell in a Sector where you own >=1 cell, you siphon 35% points and +1 Energy.',
    counterplay: 'Opponent sees the Siphon telemetry banner and can pivot to an uncontested Sector for 10s.',
    accentHex: '#a855f7',
  },
  ink_shroud: {
    id: 'ink_shroud',
    name: 'Ink Shroud',
    slot: 'disruption',
    energyCost: 5,
    cooldownSec: 25,
    durationSec: 10,
    tagline: 'Veil Rival Focused Sector',
    description:
      'Dims clues inside your rival’s focused 3x3 Sector and disables their same-digit highlight assist for 10 seconds.',
    counterplay: 'Cleanse with Aegis Ward, pivot to any of the other 8 Sectors, or deduce via cross-row scanning.',
    accentHex: '#f43f5e',
  },
  candidate_static: {
    id: 'candidate_static',
    name: 'Candidate Static',
    slot: 'disruption',
    energyCost: 4,
    cooldownSec: 22,
    durationSec: 8,
    tagline: 'Mask Rival Notes (8s)',
    description:
      'Temporarily scrambles the visual overlay of your opponent’s pencil marks for 8 seconds (all notes return intact).',
    counterplay: 'Never deletes player notes; mental solvers and Aegis Ward holders shrug it off.',
    accentHex: '#ec4899',
  },
};

export const ALL_CARDS: TacticalCardDef[] = Object.values(TACTICAL_CARDS);

export const DEFAULT_DECK: [CardId, CardId, CardId] = [
  'sovereign_surge',
  'logic_lens',
  'aegis_ward',
];

/**
 * Validates a 3-card loadout.
 * Ranked fairness rule: max 3 unique cards, and at most 1 pure Disruption card
 * so matches never degenerate into double-grief lockouts.
 */
export function validateDeck(cards: string[], isRanked = false): CardId[] {
  const valid = cards.filter((c): c is CardId => c in TACTICAL_CARDS);
  const unique = Array.from(new Set(valid));
  const result: CardId[] = [];
  let disruptionCount = 0;

  for (const id of unique) {
    if (result.length >= 3) break;
    const def = TACTICAL_CARDS[id];
    if (isRanked && def.slot === 'disruption') {
      if (disruptionCount >= 1) continue;
      disruptionCount++;
    }
    result.push(id);
  }

  for (const fallback of DEFAULT_DECK) {
    if (result.length >= 3) break;
    if (!result.includes(fallback)) result.push(fallback);
  }

  return result.slice(0, 3);
}
