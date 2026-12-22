/**
 * Deterministic Daily Ritual Seed & Morning Weather system.
 * Pure client-side PRNG (Mulberry32) keyed by local date (YYYY-MM-DD) or custom seed.
 * Shuffles vetted room modules (never unjumpable holes) so every seed feels fresh.
 */
import { EnemySpawnDef, RoomDef, RoomId } from './types';

export type DailyMode = 'today' | 'yesterday' | 'custom';

export type WeatherId =
  | 'clear'
  | 'rainy'
  | 'all_nighter'
  | 'winter_blankets'
  | 'exam_day';

export interface MorningWeather {
  id: WeatherId;
  name: string;
  shortTag: string;
  description: string;
  accentHex: string;
  gravityPullMult: number;
  slumberMult: number;
  startEyelidBase: number;
  idleStaminaRegenMult: number;
  flaskHealMult: number;
  clockGoalMinutes: number; // 8:00 AM = 480, 7:30 AM = 450
  badgePrestigeMult: number;
}

export const MORNING_WEATHERS: Record<WeatherId, MorningWeather> = {
  clear: {
    id: 'clear',
    name: 'Clear Morning',
    shortTag: 'CLEAR',
    description: 'Standard baseline conditions. Crisp air and steady footing.',
    accentHex: '#8fd8e8',
    gravityPullMult: 1.0,
    slumberMult: 1.0,
    startEyelidBase: 0,
    idleStaminaRegenMult: 1.0,
    flaskHealMult: 1.0,
    clockGoalMinutes: 8 * 60,
    badgePrestigeMult: 1,
  },
  rainy: {
    id: 'rainy',
    name: 'Rainy Morning',
    shortTag: 'RAINY',
    description: 'Stronger Blanket Gravity pull · +15% Slumber gained.',
    accentHex: '#73b3e8',
    gravityPullMult: 1.24,
    slumberMult: 1.15,
    startEyelidBase: 0,
    idleStaminaRegenMult: 1.0,
    flaskHealMult: 1.0,
    clockGoalMinutes: 8 * 60,
    badgePrestigeMult: 1,
  },
  all_nighter: {
    id: 'all_nighter',
    name: 'Post-All-Nighter',
    shortTag: 'ALL-NIGHTER',
    description: 'Subtle starting eyelid vignette · +25% Slumber gained.',
    accentHex: '#b894eb',
    gravityPullMult: 1.0,
    slumberMult: 1.25,
    startEyelidBase: 0.14,
    idleStaminaRegenMult: 1.0,
    flaskHealMult: 1.0,
    clockGoalMinutes: 8 * 60,
    badgePrestigeMult: 1,
  },
  winter_blankets: {
    id: 'winter_blankets',
    name: 'Winter Blankets',
    shortTag: 'WINTER',
    description: 'Slightly slower stamina regen when still · +10% flask heal.',
    accentHex: '#c8dff5',
    gravityPullMult: 1.05,
    slumberMult: 1.0,
    startEyelidBase: 0,
    idleStaminaRegenMult: 0.78,
    flaskHealMult: 1.1,
    clockGoalMinutes: 8 * 60,
    badgePrestigeMult: 1,
  },
  exam_day: {
    id: 'exam_day',
    name: 'Exam Day',
    shortTag: 'EXAM DAY',
    description: 'Tighter 7:30 AM Morning Clock goal · Double badge prestige.',
    accentHex: '#f5b85b',
    gravityPullMult: 1.08,
    slumberMult: 1.1,
    startEyelidBase: 0.05,
    idleStaminaRegenMult: 0.92,
    flaskHealMult: 1.0,
    clockGoalMinutes: 7 * 60 + 30,
    badgePrestigeMult: 2,
  },
};

const WEATHER_ORDER: WeatherId[] = [
  'clear',
  'rainy',
  'all_nighter',
  'winter_blankets',
  'exam_day',
];

export function hashSeedString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Fast deterministic Mulberry32 PRNG returning floats in [0, 1) */
export function createSeededRng(seedKey: string, salt = ''): () => number {
  let a = hashSeedString(salt ? `${seedKey}:${salt}` : seedKey) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateKey(): string {
  return formatLocalDateKey(new Date());
}

export function getYesterdayDateKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return formatLocalDateKey(d);
}

export function generateRandomSeedKey(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SEED-${suffix}`;
}

export function getSeedForMode(mode: DailyMode, customSeed?: string): string {
  if (mode === 'today') return getTodayDateKey();
  if (mode === 'yesterday') return getYesterdayDateKey();
  const clean = (customSeed || '').trim().toUpperCase().slice(0, 16);
  return clean || generateRandomSeedKey();
}

export function getMorningWeather(seedKey: string): MorningWeather {
  const rng = createSeededRng(seedKey, 'weather');
  const idx = Math.floor(rng() * WEATHER_ORDER.length);
  return MORNING_WEATHERS[WEATHER_ORDER[idx]];
}

export function getDayDiff(prevDateKey: string, currDateKey: string): number {
  const parse = (k: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k);
    if (!m) return NaN;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000;
  };
  const a = parse(prevDateKey);
  const b = parse(currDateKey);
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.round(b - a);
}

// Rooms in West (Pillow Lands) & East (Bedsheet Labyrinth) receive vetted seeded swaps
const WEST_SEED_ROOMS = new Set<RoomId>(['plump_hollows', 'bolster_chamber']);
const EAST_SEED_ROOMS = new Set<RoomId>(['draped_folds', 'quilt_loom']);

const ENEMY_SWAP_POOL_WEST: EnemySpawnDef['kind'][] = [
  'blob',
  'snore_beetle',
  'imp',
  'moth_lantern',
];
const ENEMY_SWAP_POOL_EAST: EnemySpawnDef['kind'][] = [
  'wraith',
  'knot',
  'doomscroll',
  'alarm_drone',
  'tassel_spitter',
];

export interface SeededRoomTwist {
  enemies: EnemySpawnDef[];
  bonusCaches: Array<{ id: string; x: number; y: number; value: number }>;
  accentShiftHue: number; // subtle -12..+12 tint shift label/hint
  weatherOverlay: WeatherId;
}

/**
 * Returns deterministically shuffled vetted variants for a room WITHOUT ever altering
 * collision geometry, jump heights, or room exits — guaranteed 100% completable!
 */
export function getSeededRoomTwist(room: RoomDef, seedKey: string): SeededRoomTwist {
  const rng = createSeededRng(seedKey, `room:${room.id}`);
  const weather = getMorningWeather(seedKey);
  const isWest = WEST_SEED_ROOMS.has(room.id);
  const isEast = EAST_SEED_ROOMS.has(room.id);

  // Clone base enemies; deterministically swap non-boss variants in West/East wings
  const enemies: EnemySpawnDef[] = room.enemies.map((e, i) => {
    if (!isWest && !isEast) return { ...e };
    const swapRoll = rng();
    if (swapRoll < 0.55) {
      const pool = isWest ? ENEMY_SWAP_POOL_WEST : ENEMY_SWAP_POOL_EAST;
      const nextKind = pool[Math.floor(rng() * pool.length)];
      return { ...e, id: `${e.id}_s${i}`, kind: nextKind };
    }
    return { ...e };
  });

  // Deterministic bonus Slumber cache placed safely atop an existing wide platform
  const bonusCaches: Array<{ id: string; x: number; y: number; value: number }> = [];
  if ((isWest || isEast) && room.platforms.length > 0) {
    const candidates = room.platforms.filter(
      (pl) => pl.kind !== 'warmpatch' && pl.w >= 44 && pl.y >= 70 && pl.y <= 215
    );
    if (candidates.length > 0) {
      const pick = candidates[Math.floor(rng() * candidates.length)];
      bonusCaches.push({
        id: `daily_cache_${seedKey}_${room.id}`,
        x: Math.round(pick.x + pick.w * (0.35 + rng() * 0.3)),
        y: Math.round(pick.y - 10),
        value: Math.round((30 + Math.floor(rng() * 25)) * weather.slumberMult),
      });
    }
  }

  return {
    enemies,
    bonusCaches,
    accentShiftHue: Math.round((rng() - 0.5) * 20),
    weatherOverlay: weather.id,
  };
}
