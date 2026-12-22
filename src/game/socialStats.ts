/**
 * Client-side Social Stats, Simulated Daily Cohort, Build Comparison Codes,
 * Run Identity Badges, Daily Streak & Cozy Bedroom Props, and Morning Share Card.
 * Zero backend calls — persists strictly to localStorage with graceful fallback.
 */
import { CLASS_LIST, ClassId, WeaponId, getClassDef, getWeaponDef } from './classes';
import { DailyDemon, generateDailyDemon } from './demonGen';
import {
  MorningWeather,
  createSeededRng,
  getDayDiff,
  getMorningWeather,
  getTodayDateKey,
} from './dailySeed';
import { formatClockTime } from './rules';
import { BuildSnapshot, createBuildSnapshot } from './stats';

export type MetricKey =
  | 'fastest'
  | 'peak_hit'
  | 'cleanest'
  | 'minimalist'
  | 'discipline';

export type BadgeId =
  | 'early_bird'
  | 'doomscroll_survivor'
  | 'zero_snooze'
  | 'cold_turkey'
  | 'heavyweight'
  | 'lucid_minimalist';

export interface BadgeDef {
  id: BadgeId;
  name: string;
  short: string;
  desc: string;
  color: string;
}

export const BADGE_DEFS: Record<BadgeId, BadgeDef> = {
  early_bird: {
    id: 'early_bird',
    name: 'The Early Bird',
    short: 'EARLY',
    desc: 'Cleared before 8:00 AM morning clock goal.',
    color: '#ffd978',
  },
  doomscroll_survivor: {
    id: 'doomscroll_survivor',
    name: 'Doomscroll Survivor',
    short: 'DODGE',
    desc: '0 expanding shockwave hits taken.',
    color: '#7be0f5',
  },
  zero_snooze: {
    id: 'zero_snooze',
    name: 'Zero Snooze',
    short: 'CLEAN',
    desc: '0 deaths & 0 greed orbs touched.',
    color: '#80e5a8',
  },
  cold_turkey: {
    id: 'cold_turkey',
    name: 'Cold-Turkey',
    short: 'NO BREW',
    desc: 'Cleared with 0 Cold Brew sips.',
    color: '#c9b8f5',
  },
  heavyweight: {
    id: 'heavyweight',
    name: 'Heavyweight',
    short: 'HEAVY',
    desc: 'Dealt a 75+ peak single-hit spike.',
    color: '#ff9966',
  },
  lucid_minimalist: {
    id: 'lucid_minimalist',
    name: 'Lucid Minimalist',
    short: 'LV<=4',
    desc: 'Cleared at Level 4 or lower.',
    color: '#e8a8d8',
  },
};

export interface RunRecord {
  id: string;
  seedKey: string;
  alias: string;
  wakeMinutes: number; // e.g., 430 = 7:10 AM (lower is better)
  wakeTime: string;
  peakHit: number; // higher is better
  damageTaken: number; // lower is better
  deaths: number; // lower is better
  greedOrbs: number;
  shockwaveHits: number;
  flasksSipped: number;
  badges: BadgeId[];
  snapshot: BuildSnapshot;
  createdAt: string;
  isYou?: boolean;
  isFriend?: boolean;
  isSimulated?: boolean;
  cleared?: boolean;
}

export interface LocalProfile {
  alias: string;
  showMyRuns: boolean;
  streak: number;
  lastClearedDate: string | null;
  history: RunRecord[];
  friendRuns: RunRecord[];
}

const SOCIAL_STORAGE_KEY = 'bedborne_social_v1';

const DEFAULT_PROFILE: LocalProfile = {
  alias: 'Sleeper',
  showMyRuns: true,
  streak: 0,
  lastClearedDate: null,
  history: [],
  friendRuns: [],
};

export interface StreakProp {
  day: number;
  id: 'mug' | 'plant' | 'sheet' | 'cat';
  label: string;
}

export const STREAK_PROPS: StreakProp[] = [
  { day: 1, id: 'mug', label: 'Steaming Mug' },
  { day: 2, id: 'plant', label: 'Potted Plant' },
  { day: 3, id: 'sheet', label: 'Folded Sheet' },
  { day: 5, id: 'cat', label: 'Sleeping Cat' },
];

export function loadLocalProfile(): LocalProfile {
  try {
    const raw = localStorage.getItem(SOCIAL_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE, history: [], friendRuns: [] };
    const parsed = JSON.parse(raw) as Partial<LocalProfile>;
    return {
      alias:
        typeof parsed.alias === 'string' && parsed.alias.trim()
          ? parsed.alias.trim().slice(0, 18)
          : 'Sleeper',
      showMyRuns: parsed.showMyRuns !== false,
      streak: typeof parsed.streak === 'number' && parsed.streak >= 0 ? Math.floor(parsed.streak) : 0,
      lastClearedDate: typeof parsed.lastClearedDate === 'string' ? parsed.lastClearedDate : null,
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 60) : [],
      friendRuns: Array.isArray(parsed.friendRuns) ? parsed.friendRuns.slice(0, 40) : [],
    };
  } catch {
    return { ...DEFAULT_PROFILE, history: [], friendRuns: [] };
  }
}

export function saveLocalProfile(profile: LocalProfile): void {
  try {
    localStorage.setItem(SOCIAL_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Graceful fallback when storage is unavailable
  }
}

export function clearLocalSocialData(): LocalProfile {
  const clean: LocalProfile = { ...DEFAULT_PROFILE, history: [], friendRuns: [] };
  try {
    localStorage.removeItem(SOCIAL_STORAGE_KEY);
  } catch {
    // ignore
  }
  return clean;
}

export function evaluateRunBadges(params: {
  wakeMinutes: number;
  clockGoalMinutes: number;
  shockwaveHits: number;
  deaths: number;
  greedOrbs: number;
  flasksSipped: number;
  peakHit: number;
  level: number;
}): BadgeId[] {
  const out: BadgeId[] = [];
  if (params.wakeMinutes < params.clockGoalMinutes) out.push('early_bird');
  if (params.shockwaveHits === 0) out.push('doomscroll_survivor');
  if (params.deaths === 0 && params.greedOrbs === 0) out.push('zero_snooze');
  if (params.flasksSipped === 0) out.push('cold_turkey');
  if (params.peakHit >= 75) out.push('heavyweight');
  if (params.level <= 4) out.push('lucid_minimalist');
  return out;
}

export function recordPlayerRun(
  run: Omit<RunRecord, 'id' | 'isYou' | 'createdAt'>,
  isRealToday: boolean
): LocalProfile {
  const profile = loadLocalProfile();
  const entry: RunRecord = {
    ...run,
    id: `you_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    alias: profile.alias || 'Sleeper',
    isYou: true,
    createdAt: new Date().toISOString(),
  };
  profile.history = [entry, ...profile.history].slice(0, 60);

  // Only real Today clears update the consecutive daily streak
  if (isRealToday && run.cleared !== false) {
    const today = getTodayDateKey();
    if (!profile.lastClearedDate) {
      profile.streak = 1;
    } else {
      const diff = getDayDiff(profile.lastClearedDate, today);
      if (diff === 1) profile.streak += 1;
      else if (diff > 1) profile.streak = 1;
      // diff === 0 keeps current streak unchanged on repeat clears today
    }
    profile.lastClearedDate = today;
  }

  saveLocalProfile(profile);
  return profile;
}

// -------- Simulated Daily Cohort (~120 peers deterministically seeded) --------
const PEER_PREFIXES = [
  'Sleepy', 'Espresso', 'Blanket', 'Nocturnal', 'Midterm', 'Pillow', 'Cozy', 'Wired',
  'Snooze', 'Drowsy', 'Lantern', 'Margin', 'Velvet', 'Quiet', 'Alarm', 'Fuzzy',
  'Late', 'Amber', 'Hollow', 'Paper',
];
const PEER_NOUNS = [
  'Knight', 'Owl', 'Goblin', 'Scribe', 'Mug', 'Monk', 'Runner', 'Mage',
  'Drifter', 'Fox', 'Moth', 'Scholar', 'Bard', 'Cat', 'Warden', 'Ghost',
  'Finch', 'Beetle', 'Nerd', 'Duke',
];
const WEAPON_POOL: WeaponId[] = [
  'steel_ruler',
  'heavy_textbook',
  'drafting_compass',
  'cold_brew_thermos',
  'ballpoint_pen',
  'bookmark_blade',
  'brass_bell',
  'protract_glaive',
  'clapper_mace',
  'velvet_scythe',
];

export function generateDailyCohort(
  seedKey: string,
  count = 120
): RunRecord[] {
  const rng = createSeededRng(seedKey, 'cohort_v1');
  const weather = getMorningWeather(seedKey);
  const out: RunRecord[] = [];

  for (let i = 0; i < count; i++) {
    const cls = CLASS_LIST[Math.floor(rng() * CLASS_LIST.length)];
    const weaponRoll = rng();
    const weaponId =
      weaponRoll < 0.45
        ? cls.starterWeapon
        : WEAPON_POOL[Math.floor(rng() * WEAPON_POOL.length)];
    const wDef = getWeaponDef(weaponId);

    const extraLevels = Math.floor(rng() * rng() * 9); // bell-skewed around Lv 5-8
    const stats = { ...cls.stats };
    const statKeys = ['WIL', 'FOC', 'SHP', 'HFT', 'CAF', 'LUC'] as const;
    for (let lv = 0; lv < extraLevels; lv++) {
      const k = statKeys[Math.floor(rng() * statKeys.length)];
      stats[k] += 1;
    }

    const switchesPulled = rng() < 0.35 ? 2 : rng() < 0.72 ? 1 : 0;
    const flasksLeft = Math.floor(rng() * (cls.startingFlasks + 1));
    const snapshot = createBuildSnapshot({
      classId: cls.id as ClassId,
      weaponId,
      stats,
      switchesPulled,
      flaskLeft: flasksLeft,
    });

    const deaths = Math.floor(rng() * rng() * 6);
    const wakeMinutes = Math.round(
      cls.startClockMinutes + deaths * 10 + 18 + rng() * 58
    );
    const peakBase = wDef.baseHeavyDamage + stats.HFT * 2.2 + stats.SHP * 1.4;
    const peakHit = Math.max(24, Math.round(peakBase * (0.78 + rng() * 0.65)));
    const damageTaken = Math.max(0, Math.round((rng() * rng()) * 420 + 25));
    const greedOrbs = rng() < 0.65 ? 0 : Math.floor(rng() * 3);
    const shockwaveHits = rng() < 0.42 ? 0 : Math.floor(rng() * 4);
    const flasksSipped = rng() < 0.14 ? 0 : Math.floor(1 + rng() * 4);

    const badges = evaluateRunBadges({
      wakeMinutes,
      clockGoalMinutes: weather.clockGoalMinutes,
      shockwaveHits,
      deaths,
      greedOrbs,
      flasksSipped,
      peakHit,
      level: snapshot.level,
    });

    const alias = `${PEER_PREFIXES[Math.floor(rng() * PEER_PREFIXES.length)]}${
      PEER_NOUNS[Math.floor(rng() * PEER_NOUNS.length)]
    }${Math.floor(10 + rng() * 89)}`;

    out.push({
      id: `sim_${seedKey}_${i}`,
      seedKey,
      alias,
      wakeMinutes,
      wakeTime: formatClockTime(wakeMinutes),
      peakHit,
      damageTaken,
      deaths,
      greedOrbs,
      shockwaveHits,
      flasksSipped,
      badges,
      snapshot,
      createdAt: seedKey,
      isSimulated: true,
      cleared: true,
    });
  }
  return out;
}

export function getMetricValue(run: RunRecord, metric: MetricKey): number {
  switch (metric) {
    case 'fastest':
      return run.wakeMinutes;
    case 'peak_hit':
      return run.peakHit;
    case 'cleanest':
      return run.damageTaken;
    case 'minimalist':
      return run.snapshot.level;
    case 'discipline':
      return run.deaths * 2 + run.greedOrbs;
  }
}

export function isHigherBetter(metric: MetricKey): boolean {
  return metric === 'peak_hit';
}

export function formatMetricValue(run: RunRecord, metric: MetricKey): string {
  switch (metric) {
    case 'fastest':
      return run.wakeTime;
    case 'peak_hit':
      return `${run.peakHit} dmg`;
    case 'cleanest':
      return `${run.damageTaken} taken`;
    case 'minimalist':
      return `Lv ${run.snapshot.level}`;
    case 'discipline':
      return `${run.deaths}d · ${run.greedOrbs}g`;
  }
}

/** Returns percentile 0..100 ("Higher than X% of sleepers today") */
export function computePercentile(
  run: RunRecord,
  cohort: RunRecord[],
  metric: MetricKey
): number {
  if (cohort.length === 0) return 50;
  const val = getMetricValue(run, metric);
  const higher = isHigherBetter(metric);
  let beaten = 0;
  for (const other of cohort) {
    const ov = getMetricValue(other, metric);
    if (higher ? val > ov : val < ov) beaten++;
    else if (val === ov) beaten += 0.5;
  }
  return Math.max(1, Math.min(99, Math.round((beaten / cohort.length) * 100)));
}

export function computeCohortInsights(cohort: RunRecord[]): {
  topWeaponName: string;
  topWeaponPct: number;
  switchesPct: number;
  avgLevel: number;
} {
  if (cohort.length === 0) {
    return { topWeaponName: 'Steel Ruler', topWeaponPct: 0, switchesPct: 0, avgLevel: 5 };
  }
  const counts = new Map<WeaponId, number>();
  let switchUsers = 0;
  let lvlSum = 0;
  for (const r of cohort) {
    counts.set(r.snapshot.weaponId, (counts.get(r.snapshot.weaponId) ?? 0) + 1);
    if (r.snapshot.switchesPulled > 0) switchUsers++;
    lvlSum += r.snapshot.level;
  }
  let topWid: WeaponId = 'steel_ruler';
  let topCnt = 0;
  for (const [wid, cnt] of counts.entries()) {
    if (cnt > topCnt) {
      topCnt = cnt;
      topWid = wid;
    }
  }
  return {
    topWeaponName: getWeaponDef(topWid).shortName,
    topWeaponPct: Math.round((topCnt / cohort.length) * 100),
    switchesPct: Math.round((switchUsers / cohort.length) * 100),
    avgLevel: Math.round(lvlSum / cohort.length),
  };
}

// -------- Zero-Backend Friend Build Comparison Codes (`BB1:` + base64 JSON) --------
function safeBtoa(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function safeAtob(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeRunCode(run: RunRecord): string {
  const payload = {
    v: 1,
    s: run.seedKey,
    a: run.alias.slice(0, 18),
    w: run.wakeMinutes,
    p: run.peakHit,
    d: run.damageTaken,
    x: run.deaths,
    g: run.greedOrbs,
    sw: run.shockwaveHits,
    fs: run.flasksSipped,
    b: run.badges,
    sn: run.snapshot,
  };
  return `BB1:${safeBtoa(JSON.stringify(payload))}`;
}

export function decodeRunCode(code: string): { run?: RunRecord; error?: string } {
  const trimmed = code.trim();
  if (!trimmed.startsWith('BB1:')) {
    return { error: 'Code must start with "BB1:".' };
  }
  try {
    const json = JSON.parse(safeAtob(trimmed.slice(4)));
    if (!json || typeof json.s !== 'string' || !json.sn || typeof json.w !== 'number') {
      return { error: 'Run code is incomplete or corrupted.' };
    }
    const cls = getClassDef(json.sn.classId);
    const wDef = getWeaponDef(json.sn.weaponId);
    if (!cls || !wDef || !json.sn.stats) {
      return { error: 'Unknown class or weapon in code.' };
    }
    const wakeMinutes = Math.max(300, Math.min(900, Math.round(json.w)));
    const snapshot: BuildSnapshot = createBuildSnapshot({
      classId: cls.id,
      weaponId: wDef.id,
      stats: {
        WIL: Number(json.sn.stats.WIL) || 6,
        FOC: Number(json.sn.stats.FOC) || 6,
        SHP: Number(json.sn.stats.SHP) || 6,
        HFT: Number(json.sn.stats.HFT) || 6,
        CAF: Number(json.sn.stats.CAF) || 6,
        LUC: Number(json.sn.stats.LUC) || 6,
      },
      switchesPulled: Number(json.sn.switchesPulled) || 0,
      flaskLeft: Number(json.sn.flaskLeft) || 0,
    });
    const badges: BadgeId[] = Array.isArray(json.b)
      ? json.b.filter((id: string): id is BadgeId => id in BADGE_DEFS)
      : [];
    const run: RunRecord = {
      id: `friend_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      seedKey: json.s.slice(0, 20),
      alias: typeof json.a === 'string' && json.a.trim() ? json.a.trim().slice(0, 18) : 'Friend',
      wakeMinutes,
      wakeTime: formatClockTime(wakeMinutes),
      peakHit: Math.max(0, Math.round(Number(json.p) || 0)),
      damageTaken: Math.max(0, Math.round(Number(json.d) || 0)),
      deaths: Math.max(0, Math.round(Number(json.x) || 0)),
      greedOrbs: Math.max(0, Math.round(Number(json.g) || 0)),
      shockwaveHits: Math.max(0, Math.round(Number(json.sw) || 0)),
      flasksSipped: Math.max(0, Math.round(Number(json.fs) || 0)),
      badges,
      snapshot,
      createdAt: new Date().toISOString(),
      isFriend: true,
      cleared: true,
    };
    return { run };
  } catch {
    return { error: 'Could not decode that run code. Check copy/paste.' };
  }
}

export function generateShareCard(
  run: RunRecord,
  demon?: DailyDemon,
  weather?: MorningWeather,
  percentile?: number
): string {
  const d = demon || generateDailyDemon(run.seedKey);
  const w = weather || getMorningWeather(run.seedKey);
  const cls = getClassDef(run.snapshot.classId);
  const wpn = getWeaponDef(run.snapshot.weaponId);
  const st = run.snapshot.stats;
  const swIcons =
    (run.snapshot.switchesPulled >= 1 ? '🟨' : '⬛') +
    (run.snapshot.switchesPulled >= 2 ? '⏰' : '⬛');
  const flaskIcons = '☕'.repeat(Math.min(5, run.snapshot.flaskLeft)) || '—';
  const badgeLine =
    run.badges.length > 0
      ? run.badges.map((id) => BADGE_DEFS[id].short).join(' · ')
      : 'NONE';
  const pctStr = percentile !== undefined ? ` (Top ${Math.max(1, 100 - percentile)}%)` : '';
  const result = run.cleared === false ? 'SNOOZED' : 'AWAKE';
  const strip =
    run.cleared === false
      ? '🌙💤⚔️💀'
      : run.deaths === 0
      ? '🌙⚔️👑☀️'
      : '🌙⚔️⏰☀️';

  return [
    `BEDBORNE · ${run.seedKey} · ${result} ${strip}`,
    `Demon: ${d.fullName} | ${w.name}`,
    `Wake: ${run.wakeTime}${pctStr} · Snoozes: ${run.deaths} · Peak Hit: ${run.peakHit}`,
    `${cls.name} · ${wpn.shortName} · "${run.snapshot.buildTag}" (Lv ${run.snapshot.level})`,
    `WIL ${st.WIL} FOC ${st.FOC} SHP ${st.SHP} HFT ${st.HFT} CAF ${st.CAF} LUC ${st.LUC}`,
    `Switches: ${swIcons} · Flasks: ${flaskIcons}`,
    `Badges: ${badgeLine}`,
  ].join('\n');
}
