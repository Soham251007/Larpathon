/**
 * Procedural Daily Demon Boss Generator.
 * Assembles a distinct daily final boss name, visual tint/crown/eye-glow twist,
 * and threat-budgeted 3-slot fair moveset with locked telegraphs and banned overlaps.
 */
import { createSeededRng } from './dailySeed';

export type DemonPrefix =
  | 'Heavy-Eyed'
  | 'Doomscrolling'
  | 'Overcaffeinated'
  | 'Snooze-Touched'
  | '3AM';

export type DemonArchetype =
  | 'Quilt'
  | 'Bolster'
  | 'Alarm Fiend'
  | 'Pillow Wraith'
  | 'Fog Sovereign';

export type Slot1Move = 'blanket_arc' | 'pillow_lunge' | 'sheet_lash';
export type Slot2Move = 'doomscroll_ring' | 'textbook_drop' | 'greed_orbs';
export type Slot3Move = 'gravity_pull' | 'warm_patch' | 'eyelid_dim';

export interface DemonMoveInfo {
  slot: 1 | 2 | 3;
  id: string;
  name: string;
  checkLabel: string;
  telegraphSec: number;
  recoverySec: number;
  icon: 'arc' | 'ring' | 'eye' | 'lunge' | 'book' | 'orb' | 'gravity' | 'heat' | 'lash';
}

export interface DailyDemon {
  seedKey: string;
  prefix: DemonPrefix;
  archetype: DemonArchetype;
  fullName: string;
  title: string;
  tintColor: string;
  eyeColor: string;
  crownStyle: 'spikes' | 'halo' | 'crescent' | 'bells' | 'horns';
  hpCap: number;
  slot1: DemonMoveInfo;
  slot2: DemonMoveInfo;
  slot3: DemonMoveInfo;
  bannedOverlaps: Array<[string, string]>;
  threatBudget: number;
}

const PREFIXES: Array<{ name: DemonPrefix; tint: string; eye: string; title: string }> = [
  { name: 'Heavy-Eyed', tint: '#5f4b8a', eye: '#f2b8ff', title: 'Warden of Unblinking Hours' },
  { name: 'Doomscrolling', tint: '#2a5f78', eye: '#72f0ff', title: 'Herald of the Pale Feed' },
  { name: 'Overcaffeinated', tint: '#75402e', eye: '#ffcb66', title: 'Shaking Sovereign of Dawn' },
  { name: 'Snooze-Touched', tint: '#634866', eye: '#ff8da1', title: 'Keeper of Five More Minutes' },
  { name: '3AM', tint: '#382a59', eye: '#d9c2ff', title: 'Sovereign of Dead Silence' },
];

const ARCHETYPES: Array<{ name: DemonArchetype; crown: DailyDemon['crownStyle']; baseHp: number }> = [
  { name: 'Quilt', crown: 'crescent', baseHp: 560 },
  { name: 'Bolster', crown: 'horns', baseHp: 590 },
  { name: 'Alarm Fiend', crown: 'bells', baseHp: 540 },
  { name: 'Pillow Wraith', crown: 'halo', baseHp: 520 },
  { name: 'Fog Sovereign', crown: 'spikes', baseHp: 575 },
];

const SLOT1_MOVES: DemonMoveInfo[] = [
  {
    slot: 1,
    id: 'blanket_arc',
    name: 'Sweeping Blanket Arc',
    checkLabel: 'Jump / Pogo',
    telegraphSec: 0.74,
    recoverySec: 0.85,
    icon: 'arc',
  },
  {
    slot: 1,
    id: 'pillow_lunge',
    name: 'Pillow Lunge',
    checkLabel: 'Dash / Pogo',
    telegraphSec: 0.68,
    recoverySec: 0.9,
    icon: 'lunge',
  },
  {
    slot: 1,
    id: 'sheet_lash',
    name: 'Diagonal Sheet Lash',
    checkLabel: 'Spacing / Jump',
    telegraphSec: 0.78,
    recoverySec: 0.82,
    icon: 'lash',
  },
];

const SLOT2_MOVES: DemonMoveInfo[] = [
  {
    slot: 2,
    id: 'doomscroll_ring',
    name: 'Doomscroll Ring',
    checkLabel: 'Dash i-Frames',
    telegraphSec: 0.82,
    recoverySec: 0.85,
    icon: 'ring',
  },
  {
    slot: 2,
    id: 'textbook_drop',
    name: 'Falling Textbook',
    checkLabel: 'Side-step',
    telegraphSec: 0.85,
    recoverySec: 0.75,
    icon: 'book',
  },
  {
    slot: 2,
    id: 'greed_orbs',
    name: '+5 MIN Greed Orbs',
    checkLabel: 'Discipline',
    telegraphSec: 0.7,
    recoverySec: 0.9,
    icon: 'orb',
  },
];

const SLOT3_MOVES: DemonMoveInfo[] = [
  {
    slot: 3,
    id: 'gravity_pull',
    name: 'Headboard Gravity Pull',
    checkLabel: 'Counter-move',
    telegraphSec: 0.8,
    recoverySec: 0.95,
    icon: 'gravity',
  },
  {
    slot: 3,
    id: 'warm_patch',
    name: 'Warm Stamina Patch',
    checkLabel: 'Reposition',
    telegraphSec: 0.76,
    recoverySec: 0.92,
    icon: 'heat',
  },
  {
    slot: 3,
    id: 'eyelid_dim',
    name: 'Heavy Eyelid Dim',
    checkLabel: 'Lucidity / Focus',
    telegraphSec: 0.88,
    recoverySec: 0.9,
    icon: 'eye',
  },
];

/**
 * Generates a fair, unique Daily Demon keyed deterministically by seedKey.
 * Guardrails:
 *  - Telegraph strictly locked to [0.65s, 0.90s]
 *  - Recovery strictly >= 0.75s
 *  - Banned overlapping combos prevent unavoidable damage states
 *  - Boss HP capped relative to starter Lv 1-5 DPS (~45-55s fair fight ceiling)
 */
export function generateDailyDemon(seedKey: string): DailyDemon {
  const rng = createSeededRng(seedKey, 'demon');
  const p = PREFIXES[Math.floor(rng() * PREFIXES.length)];
  const a = ARCHETYPES[Math.floor(rng() * ARCHETYPES.length)];

  const s1 = SLOT1_MOVES[Math.floor(rng() * SLOT1_MOVES.length)];
  const s2 = SLOT2_MOVES[Math.floor(rng() * SLOT2_MOVES.length)];
  const s3 = SLOT3_MOVES[Math.floor(rng() * SLOT3_MOVES.length)];

  const clampTele = (m: DemonMoveInfo): DemonMoveInfo => ({
    ...m,
    telegraphSec: Math.max(0.65, Math.min(0.9, Number((m.telegraphSec + (rng() - 0.5) * 0.08).toFixed(2)))),
  });

  // Cap HP cleanly relative to starter weapon DPS (~18 dmg/slash -> ~520..620 HP max)
  const hpCap = Math.min(620, Math.max(480, Math.round(a.baseHp + (rng() - 0.5) * 60)));

  return {
    seedKey,
    prefix: p.name,
    archetype: a.name,
    fullName: `${p.name} ${a.name}`,
    title: p.title,
    tintColor: p.tint,
    eyeColor: p.eye,
    crownStyle: a.crown,
    hpCap,
    slot1: clampTele(s1),
    slot2: clampTele(s2),
    slot3: clampTele(s3),
    bannedOverlaps: [
      ['gravity_pull', 'doomscroll_ring'],
      ['eyelid_dim', 'pillow_lunge'],
      ['warm_patch', 'greed_orbs'],
    ],
    threatBudget: 100,
  };
}

/** Returns true if executing `candidateId` would violate a banned overlap with any currently active move. */
export function isOverlapBanned(
  demon: DailyDemon,
  activeMoveIds: string[],
  candidateId: string
): boolean {
  for (const [a, b] of demon.bannedOverlaps) {
    if (candidateId === a && activeMoveIds.includes(b)) return true;
    if (candidateId === b && activeMoveIds.includes(a)) return true;
  }
  return false;
}
