import {
  CLASSES,
  ClassDef,
  ClassId,
  CharacterStats,
  SCALING_FACTOR,
  StatKey6,
  WeaponDef,
  WeaponId,
  getClassDef,
  getWeaponDef,
} from './classes';

export const SOFT_CAP = 15;
export const MAX_STAT_LEVEL = 30;

export interface DerivedStats6 {
  maxHp: number;
  gravityPullResist: number; // 0..0.65 reduction
  maxStamina: number;
  staminaRegen: number;
  dashCost: number;
  dashCooldown: number;
  heavyRollPenalty: boolean;
  slashDamage: number;
  slamDamage: number;
  pogoDamage: number;
  poiseBreak: number;
  flaskHeal: number;
  maxFlasks: number;
  eyelidScale: number; // 0.35..1.0 (lower is better)
  doomscrollBlurScale: number; // 0.3..1.0
  warmPatchDrainScale: number; // 0.25..1.0
  iframeBonusSec: number; // capped at 0.10s (+100ms)
  totalIframeSec: number;
}

export interface BuildSnapshot {
  classId: ClassId;
  weaponId: WeaponId;
  level: number;
  stats: CharacterStats;
  buildTag: string;
  switchesPulled: number;
  flaskLeft: number;
}

/**
 * Classic Souls soft-cap curve:
 * Strong linear scaling up to 15, diminishing returns above 15.
 */
export function softCapValue(statValue: number): number {
  const safe = Math.max(1, statValue);
  if (safe <= SOFT_CAP) return safe;
  return SOFT_CAP + (safe - SOFT_CAP) * 0.42;
}

export function computeLevelUpCost(currentLevel: number): number {
  const lvl = Math.max(1, Math.floor(currentLevel));
  return Math.round(28 + (lvl - 1) * 14 + Math.pow(Math.max(0, lvl - 1), 1.55) * 4.5);
}

export function computeCharacterLevel(stats: CharacterStats, classDef: ClassDef): number {
  const startSum =
    classDef.stats.WIL +
    classDef.stats.FOC +
    classDef.stats.SHP +
    classDef.stats.HFT +
    classDef.stats.CAF +
    classDef.stats.LUC;
  const curSum = stats.WIL + stats.FOC + stats.SHP + stats.HFT + stats.CAF + stats.LUC;
  return Math.max(classDef.startingLevel, classDef.startingLevel + (curSum - startSum));
}

export function computeDerivedStats(
  stats: CharacterStats,
  weapon: WeaponDef,
  classDef: ClassDef
): DerivedStats6 {
  const wil = softCapValue(stats.WIL);
  const foc = softCapValue(stats.FOC);
  const shp = softCapValue(stats.SHP);
  const hft = softCapValue(stats.HFT);
  const caf = softCapValue(stats.CAF);
  const luc = softCapValue(stats.LUC);

  // WIL: Max HP & gravity pull resistance
  const maxHp = Math.round(70 + wil * 8.5);
  const gravityPullResist = Math.min(0.62, Math.max(0, (wil - 4) * 0.035));

  // FOC: Max Stamina, regen, roll cost trim
  const maxStamina = Math.round(72 + foc * 6.5);
  const staminaRegen = Math.round(32 + foc * 2.1);
  const heavyRollPenalty = weapon.id === 'heavy_textbook' && stats.HFT < 8 && stats.FOC < 7;
  const baseDashCost = heavyRollPenalty ? 23 : 18;
  const dashCost = Math.max(10, Math.round(baseDashCost - Math.max(0, foc - 5) * 0.65));
  const dashCooldown = Number(
    ((heavyRollPenalty ? 0.42 : 0.34) * classDef.dashCooldownMult).toFixed(3)
  );

  // Weapon scaling from SHP / HFT / CAF / LUC
  const scalingBonus =
    shp * SCALING_FACTOR[weapon.scaling.SHP] * 1.18 +
    hft * SCALING_FACTOR[weapon.scaling.HFT] * 1.32 +
    caf * SCALING_FACTOR[weapon.scaling.CAF] * 1.25 +
    luc * SCALING_FACTOR[weapon.scaling.LUC] * 1.1;

  const slashDamage = Math.round(weapon.baseDamage + scalingBonus);
  const slamDamage = Math.round(
    weapon.baseHeavyDamage + scalingBonus * 1.45 + hft * 1.15
  );
  const pogoDamage = Math.round(
    slashDamage * (weapon.pogoMultiplier + classDef.pogoCritBonus)
  );
  const poiseBreak = Math.round(weapon.poiseBreak + hft * 1.5);

  // CAF: Cold Brew heal power & bonus max charges at 14 and 20
  const flaskHeal = Math.round(32 + caf * 3.8);
  const bonusFlasks = (stats.CAF >= 14 ? 1 : 0) + (stats.CAF >= 20 ? 1 : 0);
  const maxFlasks = classDef.startingFlasks + bonusFlasks;

  // LUC: Reduces Phase 2 eyelid bars, Doomscroll blur, Warm Patch drain, i-frame bonus capped at +100ms
  const lucOver = Math.max(0, luc - 4);
  const eyelidScale = Math.max(0.36, Number((1 - lucOver * 0.048).toFixed(3)));
  const doomscrollBlurScale = Math.max(0.32, Number((1 - lucOver * 0.05).toFixed(3)));
  const warmPatchDrainScale = Math.max(0.28, Number((1 - lucOver * 0.052).toFixed(3)));
  const iframeBonusSec = Math.min(0.1, Number((lucOver * 0.009).toFixed(3)));
  const totalIframeSec = Number((0.22 + iframeBonusSec).toFixed(3));

  return {
    maxHp,
    gravityPullResist,
    maxStamina,
    staminaRegen,
    dashCost,
    dashCooldown,
    heavyRollPenalty,
    slashDamage,
    slamDamage,
    pogoDamage,
    poiseBreak,
    flaskHeal,
    maxFlasks,
    eyelidScale,
    doomscrollBlurScale,
    warmPatchDrainScale,
    iframeBonusSec,
    totalIframeSec,
  };
}

export function getBuildTag(
  stats: CharacterStats,
  weapon: WeaponDef,
  level: number
): string {
  if (stats.CAF >= 14 && weapon.id === 'cold_brew_thermos') return 'Espresso Berserker';
  if (stats.HFT >= 12 && weapon.id === 'heavy_textbook') return 'Textbook Juggernaut';
  if (stats.SHP >= 12 && weapon.id === 'drafting_compass') return 'Compass Acrobat';
  if (stats.LUC >= 12 && level <= 10) return 'Lucid Minimalist';
  if (stats.WIL >= 14 && stats.FOC >= 12) return 'Unshakable Scholar';
  if (weapon.id === 'ballpoint_pen' && level >= 10) return 'Ink-Stained Savant';
  if (stats.CAF >= 12) return 'Cold Brew Alchemist';
  if (stats.HFT >= 11) return 'Memory-Foam Crusher';
  if (stats.SHP >= 11) return 'Pogo Duelist';
  if (stats.LUC >= 11) return 'Clear-Eyed Dreamer';
  if (stats.FOC >= 11) return 'Deadline Sprinter';
  if (stats.WIL >= 11) return 'Stubborn Early Riser';
  if (weapon.id === 'heavy_textbook') return 'Hardcover Bruiser';
  if (weapon.id === 'drafting_compass') return 'Geometry Skirmisher';
  if (weapon.id === 'cold_brew_thermos') return 'Caffeinated Fighter';
  if (weapon.id === 'ballpoint_pen') return 'Tired All-Nighter';
  return 'Hallway Commuter';
}

export function createBuildSnapshot(params: {
  classId: ClassId;
  weaponId: WeaponId;
  stats: CharacterStats;
  switchesPulled: number;
  flaskLeft: number;
}): BuildSnapshot {
  const classDef = getClassDef(params.classId);
  const weaponDef = getWeaponDef(params.weaponId);
  const level = computeCharacterLevel(params.stats, classDef);
  return {
    classId: params.classId,
    weaponId: params.weaponId,
    level,
    stats: { ...params.stats },
    buildTag: getBuildTag(params.stats, weaponDef, level),
    switchesPulled: params.switchesPulled,
    flaskLeft: params.flaskLeft,
  };
}

export function getStatPreviewDeltas(
  stats: CharacterStats,
  statKey: StatKey6,
  weapon: WeaponDef,
  classDef: ClassDef
): Array<{ label: string; before: string; after: string }> {
  if (stats[statKey] >= MAX_STAT_LEVEL) return [];
  const nextStats: CharacterStats = { ...stats, [statKey]: stats[statKey] + 1 };
  const b = computeDerivedStats(stats, weapon, classDef);
  const a = computeDerivedStats(nextStats, weapon, classDef);
  const rows: Array<{ label: string; before: string; after: string }> = [];

  if (a.maxHp !== b.maxHp) rows.push({ label: 'HP', before: `${b.maxHp}`, after: `${a.maxHp}` });
  if (a.maxStamina !== b.maxStamina) rows.push({ label: 'FP', before: `${b.maxStamina}`, after: `${a.maxStamina}` });
  if (a.staminaRegen !== b.staminaRegen) rows.push({ label: 'Regen', before: `${b.staminaRegen}`, after: `${a.staminaRegen}` });
  if (a.slashDamage !== b.slashDamage) rows.push({ label: 'ATK', before: `${b.slashDamage}`, after: `${a.slashDamage}` });
  if (a.slamDamage !== b.slamDamage) rows.push({ label: 'Heavy', before: `${b.slamDamage}`, after: `${a.slamDamage}` });
  if (a.poiseBreak !== b.poiseBreak) rows.push({ label: 'Poise', before: `${b.poiseBreak}`, after: `${a.poiseBreak}` });
  if (a.flaskHeal !== b.flaskHeal) rows.push({ label: 'Heal', before: `${b.flaskHeal}`, after: `${a.flaskHeal}` });
  if (a.maxFlasks !== b.maxFlasks) rows.push({ label: 'Flasks', before: `${b.maxFlasks}`, after: `${a.maxFlasks}` });
  if (a.iframeBonusSec !== b.iframeBonusSec) {
    rows.push({
      label: 'i-Frm',
      before: `+${Math.round(b.iframeBonusSec * 1000)}ms`,
      after: `+${Math.round(a.iframeBonusSec * 1000)}ms`,
    });
  }
  if (a.warmPatchDrainScale !== b.warmPatchDrainScale) {
    rows.push({
      label: 'HeatR',
      before: `${Math.round((1 - b.warmPatchDrainScale) * 100)}%`,
      after: `${Math.round((1 - a.warmPatchDrainScale) * 100)}%`,
    });
  }
  if (a.gravityPullResist !== b.gravityPullResist) {
    rows.push({
      label: 'PullR',
      before: `${Math.round(b.gravityPullResist * 100)}%`,
      after: `${Math.round(a.gravityPullResist * 100)}%`,
    });
  }
  return rows.slice(0, 3);
}

export function createStarterStats(classId: ClassId): CharacterStats {
  return { ...CLASSES[classId].stats };
}
