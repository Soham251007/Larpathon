import { CLASSES, ClassId, WEAPONS, WeaponId } from './classes';
import { MAX_STAT_LEVEL } from './stats';
import {
  BASE_CLOCK_MINUTES,
  BossKind,
  PlayerDerivedStats,
  Rect,
  RoomId,
  SaveData,
  SlashDir,
  StatKey,
  UpgradeLevels,
  WorldFlags,
} from './types';

export const SAVE_STORAGE_KEY = 'bedborne_save_v1';

export function formatClockTime(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));
  const dayMinutes = safe % (24 * 60);
  const hours24 = Math.floor(dayMinutes / 60);
  const mins = dayMinutes % 60;
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const mm = mins < 10 ? `0${mins}` : `${mins}`;
  return `${hours12}:${mm} ${suffix}`;
}

export function advanceClockOnSnooze(currentMinutes: number): number {
  return currentMinutes + 10;
}

export function getUpgradeCost(stat: StatKey, currentLevel: number): number {
  const base: Record<StatKey, number> = {
    willpower: 35,
    focus: 30,
    clarity: 40,
    caffeine: 45,
  };
  return Math.round(base[stat] * Math.pow(1.42, Math.max(0, currentLevel)));
}

export function computeDerivedStats(upgrades: UpgradeLevels): PlayerDerivedStats {
  const maxHp = 100 + upgrades.willpower * 25;
  const maxStamina = 100 + upgrades.focus * 20;
  const staminaRegen = 42 + upgrades.focus * 7;
  const slashDamage = 18 + upgrades.clarity * 7;
  const slamDamage = 36 + upgrades.clarity * 14;
  const flaskHeal = 48 + upgrades.caffeine * 16;
  const maxFlasks = 3 + (upgrades.caffeine >= 2 ? 1 : 0) + (upgrades.caffeine >= 5 ? 1 : 0);
  return {
    maxHp,
    maxStamina,
    staminaRegen,
    slashDamage,
    slamDamage,
    flaskHeal,
    maxFlasks,
  };
}

export function canAffordUpgrade(
  slumber: number,
  stat: StatKey,
  upgrades: UpgradeLevels
): boolean {
  if (upgrades[stat] >= 8) return false;
  return slumber >= getUpgradeCost(stat, upgrades[stat]);
}

export function getBossArmorMultiplier(kind: BossKind, flags: WorldFlags): number {
  if (kind !== 'slumber') return 1.0;
  let switchesLit = 0;
  if (flags.curtainSwitch) switchesLit++;
  if (flags.alarmSwitch) switchesLit++;
  if (switchesLit === 2) return 1.35; // Weakened & staggerable
  if (switchesLit === 1) return 1.0;  // Balanced
  return 0.58; // Tough armored early fight
}

export function countSwitchesLit(flags: WorldFlags): number {
  return (flags.curtainSwitch ? 1 : 0) + (flags.alarmSwitch ? 1 : 0);
}

export function countBossesDefeated(flags: WorldFlags): number {
  return (
    (flags.bolsterDefeated ? 1 : 0) +
    (flags.quiltDefeated ? 1 : 0) +
    (flags.slumberDefeated ? 1 : 0) +
    (flags.bellkeeperDefeated ? 1 : 0) +
    (flags.duchessDefeated ? 1 : 0)
  );
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function resolveSlashDirection(
  facing: -1 | 1,
  upHeld: boolean,
  downHeld: boolean,
  grounded: boolean
): SlashDir {
  if (downHeld && !grounded) return 'down';
  if (upHeld) return 'up';
  return facing === 1 ? 'right' : 'left';
}

export function getSlashHitbox(player: Rect, dir: SlashDir): Rect {
  const cx = player.x + player.w / 2;
  const cy = player.y + player.h / 2;
  switch (dir) {
    case 'right':
      return { x: player.x + player.w - 2, y: player.y - 2, w: 24, h: 20 };
    case 'left':
      return { x: player.x - 22, y: player.y - 2, w: 24, h: 20 };
    case 'up':
      return { x: cx - 13, y: player.y - 22, w: 26, h: 22 };
    case 'down':
      return { x: cx - 13, y: player.y + player.h - 2, w: 26, h: 22 };
  }
}

export function getSlamHitbox(player: Rect, facing: -1 | 1): Rect {
  const w = 36;
  const h = 24;
  return {
    x: facing === 1 ? player.x - 4 : player.x + player.w - w + 4,
    y: player.y + player.h - h + 4,
    w,
    h,
  };
}

export function createDefaultFlags(): WorldFlags {
  return {
    bolsterDefeated: false,
    quiltDefeated: false,
    slumberDefeated: false,
    bellkeeperDefeated: false,
    duchessDefeated: false,
    curtainSwitch: false,
    alarmSwitch: false,
    shortcutWest: false,
    shortcutEast: false,
    catacombShortcut: false,
  };
}

export function createDefaultSaveData(): SaveData {
  const starterClass = CLASSES.early_bird;
  return {
    version: 1,
    classId: starterClass.id,
    stats: { ...starterClass.stats },
    equippedWeapon: starterClass.starterWeapon,
    unlockedWeapons: [starterClass.starterWeapon],
    peakSingleHit: 0,
    totalDamageTaken: 0,
    lastLampRoom: 'crossroads',
    slumber: 0,
    totalSlumberEarned: 0,
    clockMinutes: BASE_CLOCK_MINUTES,
    snoozes: 0,
    upgrades: {
      willpower: 0,
      focus: 0,
      clarity: 0,
      caffeine: 0,
    },
    flags: createDefaultFlags(),
    visitedRooms: ['crossroads'],
    collectedClusters: [],
    openedChests: [],
    sleepShade: null,
    muted: false,
  };
}

export function sanitizeSaveData(raw: unknown): SaveData {
  const fallback = createDefaultSaveData();
  if (!raw || typeof raw !== 'object') return fallback;
  const r = raw as Partial<SaveData>;
  const validRooms: RoomId[] = [
    'crossroads',
    'plump_hollows',
    'bolster_chamber',
    'draped_folds',
    'quilt_loom',
    'citadel_ascent',
    'summit_arena',
    'underbed_steps',
    'dust_catacombs',
    'laundry_nave',
    'alarm_belfry',
    'mattress_vault',
    'dream_reliquary',
  ];
  const validClasses = Object.keys(CLASSES) as ClassId[];
  const validWeapons = Object.keys(WEAPONS) as WeaponId[];

  const classId: ClassId = validClasses.includes(r.classId as ClassId)
    ? (r.classId as ClassId)
    : fallback.classId;
  const cDef = CLASSES[classId];

  const unlockedSet = new Set<WeaponId>([cDef.starterWeapon]);
  if (Array.isArray(r.unlockedWeapons)) {
    for (const w of r.unlockedWeapons) {
      if (validWeapons.includes(w as WeaponId)) unlockedSet.add(w as WeaponId);
    }
  }
  const unlockedWeapons = Array.from(unlockedSet);
  const equippedWeapon: WeaponId =
    validWeapons.includes(r.equippedWeapon as WeaponId) && unlockedSet.has(r.equippedWeapon as WeaponId)
      ? (r.equippedWeapon as WeaponId)
      : cDef.starterWeapon;

  const rs = r.stats ?? cDef.stats;
  const clampStat = (v: unknown, def: number) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.max(1, Math.min(MAX_STAT_LEVEL, Math.floor(v)))
      : def;

  const lastLampRoom = validRooms.includes(r.lastLampRoom as RoomId)
    ? (r.lastLampRoom as RoomId)
    : 'crossroads';
  const visitedRooms: RoomId[] = Array.isArray(r.visitedRooms)
    ? r.visitedRooms.filter((x): x is RoomId => validRooms.includes(x as RoomId))
    : ['crossroads'];
  if (!visitedRooms.includes('crossroads')) visitedRooms.push('crossroads');

  const up = r.upgrades ?? fallback.upgrades;
  const clampLvl = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(8, Math.floor(v))) : 0;

  return {
    version: 1,
    classId,
    stats: {
      WIL: clampStat(rs.WIL, cDef.stats.WIL),
      FOC: clampStat(rs.FOC, cDef.stats.FOC),
      SHP: clampStat(rs.SHP, cDef.stats.SHP),
      HFT: clampStat(rs.HFT, cDef.stats.HFT),
      CAF: clampStat(rs.CAF, cDef.stats.CAF),
      LUC: clampStat(rs.LUC, cDef.stats.LUC),
    },
    equippedWeapon,
    unlockedWeapons,
    peakSingleHit:
      typeof r.peakSingleHit === 'number' && Number.isFinite(r.peakSingleHit)
        ? Math.max(0, Math.floor(r.peakSingleHit))
        : 0,
    totalDamageTaken:
      typeof r.totalDamageTaken === 'number' && Number.isFinite(r.totalDamageTaken)
        ? Math.max(0, Math.floor(r.totalDamageTaken))
        : 0,
    lastLampRoom,
    slumber: typeof r.slumber === 'number' && Number.isFinite(r.slumber) ? Math.max(0, Math.floor(r.slumber)) : 0,
    totalSlumberEarned:
      typeof r.totalSlumberEarned === 'number' && Number.isFinite(r.totalSlumberEarned)
        ? Math.max(0, Math.floor(r.totalSlumberEarned))
        : 0,
    clockMinutes:
      typeof r.clockMinutes === 'number' && Number.isFinite(r.clockMinutes)
        ? Math.max(6 * 60 + 25, Math.floor(r.clockMinutes))
        : BASE_CLOCK_MINUTES,
    snoozes: typeof r.snoozes === 'number' && Number.isFinite(r.snoozes) ? Math.max(0, Math.floor(r.snoozes)) : 0,
    upgrades: {
      willpower: clampLvl(up.willpower),
      focus: clampLvl(up.focus),
      clarity: clampLvl(up.clarity),
      caffeine: clampLvl(up.caffeine),
    },
    flags: {
      bolsterDefeated: Boolean(r.flags?.bolsterDefeated),
      quiltDefeated: Boolean(r.flags?.quiltDefeated),
      slumberDefeated: Boolean(r.flags?.slumberDefeated),
      bellkeeperDefeated: Boolean(r.flags?.bellkeeperDefeated),
      duchessDefeated: Boolean(r.flags?.duchessDefeated),
      curtainSwitch: Boolean(r.flags?.curtainSwitch),
      alarmSwitch: Boolean(r.flags?.alarmSwitch),
      shortcutWest: Boolean(r.flags?.shortcutWest),
      shortcutEast: Boolean(r.flags?.shortcutEast),
      catacombShortcut: Boolean(r.flags?.catacombShortcut),
    },
    visitedRooms,
    collectedClusters: Array.isArray(r.collectedClusters)
      ? r.collectedClusters.filter((s): s is string => typeof s === 'string')
      : [],
    openedChests: Array.isArray(r.openedChests)
      ? r.openedChests.filter((s): s is string => typeof s === 'string')
      : [],
    sleepShade:
      r.sleepShade &&
      validRooms.includes(r.sleepShade.roomId) &&
      typeof r.sleepShade.slumber === 'number' &&
      r.sleepShade.slumber > 0
        ? {
            roomId: r.sleepShade.roomId,
            x: Number.isFinite(r.sleepShade.x) ? r.sleepShade.x : 180,
            y: Number.isFinite(r.sleepShade.y) ? r.sleepShade.y : 180,
            slumber: Math.max(0, Math.floor(r.sleepShade.slumber)),
            hp: 40,
            maxHp: 40,
          }
        : null,
    muted: Boolean(r.muted),
  };
}

/** Pure physics helper to confirm platform gap reachability in tests */
export function calculateJumpPeakHeight(jumpVy: number, gravity: number): number {
  if (gravity <= 0) return 0;
  return (jumpVy * jumpVy) / (2 * gravity);
}
