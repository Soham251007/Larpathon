export type ClassId =
  | 'early_bird'
  | 'bruiser'
  | 'sprinter'
  | 'overcaffeinated'
  | 'all_nighter';

export type WeaponId =
  | 'steel_ruler'
  | 'heavy_textbook'
  | 'drafting_compass'
  | 'cold_brew_thermos'
  | 'ballpoint_pen'
  | 'bookmark_blade'
  | 'brass_bell'
  | 'protract_glaive'
  | 'clapper_mace'
  | 'velvet_scythe';

export type StatKey6 = 'WIL' | 'FOC' | 'SHP' | 'HFT' | 'CAF' | 'LUC';

export type ScalingGrade = 'S' | 'A' | 'B' | 'C' | 'D' | '-';

export interface CharacterStats {
  WIL: number;
  FOC: number;
  SHP: number;
  HFT: number;
  CAF: number;
  LUC: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  baseDamage: number;
  baseHeavyDamage: number;
  staminaCost: number;
  heavyStaminaCost: number;
  slashCooldown: number;
  slashDuration: number;
  arcRadius: number;
  arcColor: string;
  arcInnerColor: string;
  arcWidth: number;
  poiseBreak: number;
  pogoMultiplier: number;
  scaling: Record<'SHP' | 'HFT' | 'CAF' | 'LUC', ScalingGrade>;
  note: string;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  startingLevel: number;
  stats: CharacterStats;
  starterWeapon: WeaponId;
  startingFlasks: number;
  perkName: string;
  perkDesc: string;
  hoodieColor: string;
  hoodieHighlight: string;
  hoodieShadow: string;
  accessoryColor: string;
  startClockMinutes: number;
  slumberBonusMult: number;
  dashCooldownMult: number;
  pogoCritBonus: number;
  heavyPoiseArmor: boolean;
  jitterSurgePerk: boolean;
}

export const STAT_ORDER: StatKey6[] = ['WIL', 'FOC', 'SHP', 'HFT', 'CAF', 'LUC'];

export const STAT_INFO: Record<StatKey6, { name: string; desc: string; color: string }> = {
  WIL: { name: 'Willpower', desc: 'Max HP & pull resist', color: '#e86f7b' },
  FOC: { name: 'Focus', desc: 'Max FP, regen & roll cost', color: '#62c997' },
  SHP: { name: 'Sharpness', desc: 'Fast & pogo dmg', color: '#b7c9e8' },
  HFT: { name: 'Heft', desc: 'Heavy dmg & poise break', color: '#f2a866' },
  CAF: { name: 'Caffeine', desc: 'Brew heal & charges (14/20)', color: '#8fd8e8' },
  LUC: { name: 'Lucidity', desc: 'Eyelids, blur, warm & i-frames', color: '#c9b8f5' },
};

export const SCALING_FACTOR: Record<ScalingGrade, number> = {
  S: 1.55,
  A: 1.2,
  B: 0.9,
  C: 0.65,
  D: 0.38,
  '-': 0,
};

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  steel_ruler: {
    id: 'steel_ruler',
    name: 'Steel Ruler',
    shortName: 'Ruler',
    baseDamage: 16,
    baseHeavyDamage: 30,
    staminaCost: 10,
    heavyStaminaCost: 26,
    slashCooldown: 0.21,
    slashDuration: 0.12,
    arcRadius: 18,
    arcColor: '#ffffff',
    arcInnerColor: '#c9d4e3',
    arcWidth: 3.8,
    poiseBreak: 14,
    pogoMultiplier: 1.08,
    scaling: { SHP: 'A', HFT: 'D', CAF: '-', LUC: '-' },
    note: 'Balanced reach & crisp pogo.',
  },
  heavy_textbook: {
    id: 'heavy_textbook',
    name: 'Heavy Textbook',
    shortName: 'Textbook',
    baseDamage: 24,
    baseHeavyDamage: 46,
    staminaCost: 16,
    heavyStaminaCost: 32,
    slashCooldown: 0.31,
    slashDuration: 0.15,
    arcRadius: 21,
    arcColor: '#f7dfa3',
    arcInnerColor: '#c97b5b',
    arcWidth: 5.2,
    poiseBreak: 32,
    pogoMultiplier: 1.0,
    scaling: { SHP: '-', HFT: 'S', CAF: '-', LUC: '-' },
    note: 'Crushing stagger; slower roll if HFT<8 & FOC<7.',
  },
  drafting_compass: {
    id: 'drafting_compass',
    name: 'Drafting Compass',
    shortName: 'Compass',
    baseDamage: 15,
    baseHeavyDamage: 27,
    staminaCost: 8,
    heavyStaminaCost: 22,
    slashCooldown: 0.15,
    slashDuration: 0.1,
    arcRadius: 17,
    arcColor: '#e8f5ff',
    arcInnerColor: '#7fb5e0',
    arcWidth: 2.8,
    poiseBreak: 10,
    pogoMultiplier: 1.25,
    scaling: { SHP: 'S', HFT: '-', CAF: '-', LUC: '-' },
    note: 'Razor-fast thrusts & aerial pogo.',
  },
  cold_brew_thermos: {
    id: 'cold_brew_thermos',
    name: 'Cold Brew Thermos',
    shortName: 'Thermos',
    baseDamage: 18,
    baseHeavyDamage: 34,
    staminaCost: 13,
    heavyStaminaCost: 27,
    slashCooldown: 0.25,
    slashDuration: 0.13,
    arcRadius: 19,
    arcColor: '#c7f2fa',
    arcInnerColor: '#8c5d43',
    arcWidth: 4.5,
    poiseBreak: 20,
    pogoMultiplier: 1.02,
    scaling: { SHP: '-', HFT: 'C', CAF: 'S', LUC: '-' },
    note: 'Scales hard with Caffeine.',
  },
  ballpoint_pen: {
    id: 'ballpoint_pen',
    name: 'Chewed Ballpoint Pen',
    shortName: 'Pen',
    baseDamage: 12,
    baseHeavyDamage: 22,
    staminaCost: 7,
    heavyStaminaCost: 20,
    slashCooldown: 0.17,
    slashDuration: 0.1,
    arcRadius: 15,
    arcColor: '#d9d2f5',
    arcInnerColor: '#6d5e99',
    arcWidth: 2.6,
    poiseBreak: 9,
    pogoMultiplier: 1.12,
    scaling: { SHP: 'C', HFT: 'C', CAF: 'C', LUC: 'C' },
    note: 'Scrappy all-rounder scaling with four stats.',
  },
  bookmark_blade: {
    id: 'bookmark_blade',
    name: 'Gilded Bookmark',
    shortName: 'Bookmark',
    baseDamage: 21,
    baseHeavyDamage: 38,
    staminaCost: 9,
    heavyStaminaCost: 24,
    slashCooldown: 0.16,
    slashDuration: 0.13,
    arcRadius: 23,
    arcColor: '#ffe8a3',
    arcInnerColor: '#c9883a',
    arcWidth: 3.4,
    poiseBreak: 18,
    pogoMultiplier: 1.28,
    scaling: { SHP: 'A', HFT: '-', CAF: '-', LUC: 'A' },
    note: 'Secret gilded ribbon blade with long sweeping arcs.',
  },
  brass_bell: {
    id: 'brass_bell',
    name: 'Twin Alarm Bell',
    shortName: 'Bell',
    baseDamage: 26,
    baseHeavyDamage: 52,
    staminaCost: 15,
    heavyStaminaCost: 30,
    slashCooldown: 0.28,
    slashDuration: 0.15,
    arcRadius: 22,
    arcColor: '#ffd166',
    arcInnerColor: '#ff7b54',
    arcWidth: 5.0,
    poiseBreak: 38,
    pogoMultiplier: 1.05,
    scaling: { SHP: '-', HFT: 'A', CAF: 'A', LUC: '-' },
    note: 'Secret ringing hammer that shatters boss poise.',
  },
  protract_glaive: {
    id: 'protract_glaive',
    name: "Architect's Protractor",
    shortName: 'Protractor',
    baseDamage: 23,
    baseHeavyDamage: 44,
    staminaCost: 11,
    heavyStaminaCost: 26,
    slashCooldown: 0.19,
    slashDuration: 0.14,
    arcRadius: 25,
    arcColor: '#9be7f5',
    arcInnerColor: '#ffffff',
    arcWidth: 4.2,
    poiseBreak: 24,
    pogoMultiplier: 1.2,
    scaling: { SHP: 'S', HFT: 'B', CAF: '-', LUC: '-' },
    note: 'Secret wide-arc crescent glaive for aerial mastery.',
  },
  clapper_mace: {
    id: 'clapper_mace',
    name: 'Belfry Clapper',
    shortName: 'Clapper',
    baseDamage: 29,
    baseHeavyDamage: 58,
    staminaCost: 16,
    heavyStaminaCost: 34,
    slashCooldown: 0.3,
    slashDuration: 0.16,
    arcRadius: 24,
    arcColor: '#ffcb77',
    arcInnerColor: '#ff6b4a',
    arcWidth: 5.5,
    poiseBreak: 42,
    pogoMultiplier: 1.06,
    scaling: { SHP: 'C', HFT: 'S', CAF: '-', LUC: '-' },
    note: 'Catacomb relic bell-mace that crushes armor.',
  },
  velvet_scythe: {
    id: 'velvet_scythe',
    name: 'Velvet Seam-Scythe',
    shortName: 'Scythe',
    baseDamage: 25,
    baseHeavyDamage: 48,
    staminaCost: 10,
    heavyStaminaCost: 26,
    slashCooldown: 0.18,
    slashDuration: 0.14,
    arcRadius: 26,
    arcColor: '#ff8fb1',
    arcInnerColor: '#fff0f6',
    arcWidth: 4.0,
    poiseBreak: 22,
    pogoMultiplier: 1.32,
    scaling: { SHP: 'S', HFT: '-', CAF: '-', LUC: 'A' },
    note: 'Huge crimson crescent arc prized by dream-reapers.',
  },
};

export const WEAPON_LIST: WeaponDef[] = Object.values(WEAPONS);

export const CLASSES: Record<ClassId, ClassDef> = {
  early_bird: {
    id: 'early_bird',
    name: 'Early Bird',
    startingLevel: 5,
    stats: { WIL: 8, FOC: 8, SHP: 7, HFT: 6, CAF: 6, LUC: 5 },
    starterWeapon: 'steel_ruler',
    startingFlasks: 3,
    perkName: 'Morning Headstart',
    perkDesc: 'Clock starts at 6:25 AM instead of 6:30 AM.',
    hoodieColor: '#c9a96e',
    hoodieHighlight: '#ebcf96',
    hoodieShadow: '#917445',
    accessoryColor: '#fff0bd',
    startClockMinutes: 6 * 60 + 25,
    slumberBonusMult: 1.0,
    dashCooldownMult: 1.0,
    pogoCritBonus: 0,
    heavyPoiseArmor: false,
    jitterSurgePerk: false,
  },
  bruiser: {
    id: 'bruiser',
    name: 'Back-Bench Bruiser',
    startingLevel: 5,
    stats: { WIL: 9, FOC: 6, SHP: 4, HFT: 10, CAF: 6, LUC: 5 },
    starterWeapon: 'heavy_textbook',
    startingFlasks: 3,
    perkName: 'Stubborn Inertia',
    perkDesc: 'Poise armor during heavy swings resists stagger.',
    hoodieColor: '#8c3f4d',
    hoodieHighlight: '#b55c6c',
    hoodieShadow: '#5e2731',
    accessoryColor: '#e8c48e',
    startClockMinutes: 6 * 60 + 30,
    slumberBonusMult: 1.0,
    dashCooldownMult: 1.0,
    pogoCritBonus: 0,
    heavyPoiseArmor: true,
    jitterSurgePerk: false,
  },
  sprinter: {
    id: 'sprinter',
    name: 'Last-Minute Sprinter',
    startingLevel: 5,
    stats: { WIL: 5, FOC: 9, SHP: 10, HFT: 4, CAF: 5, LUC: 7 },
    starterWeapon: 'drafting_compass',
    startingFlasks: 2,
    perkName: 'Panic Reflex',
    perkDesc: 'Shorter dash cooldown and +20% pogo crit dmg.',
    hoodieColor: '#5678a3',
    hoodieHighlight: '#7da1cf',
    hoodieShadow: '#3a5375',
    accessoryColor: '#d9ecff',
    startClockMinutes: 6 * 60 + 30,
    slumberBonusMult: 1.0,
    dashCooldownMult: 0.78,
    pogoCritBonus: 0.2,
    heavyPoiseArmor: false,
    jitterSurgePerk: false,
  },
  overcaffeinated: {
    id: 'overcaffeinated',
    name: 'Overcaffeinated',
    startingLevel: 5,
    stats: { WIL: 6, FOC: 7, SHP: 5, HFT: 5, CAF: 11, LUC: 6 },
    starterWeapon: 'cold_brew_thermos',
    startingFlasks: 4,
    perkName: 'Jitter Surge',
    perkDesc: 'Sipping Cold Brew grants +25% dmg & regen for 6s.',
    hoodieColor: '#6e493a',
    hoodieHighlight: '#966854',
    hoodieShadow: '#472d23',
    accessoryColor: '#8fd8e8',
    startClockMinutes: 6 * 60 + 30,
    slumberBonusMult: 1.0,
    dashCooldownMult: 1.0,
    pogoCritBonus: 0,
    heavyPoiseArmor: false,
    jitterSurgePerk: true,
  },
  all_nighter: {
    id: 'all_nighter',
    name: 'The All-Nighter',
    startingLevel: 1,
    stats: { WIL: 6, FOC: 6, SHP: 6, HFT: 6, CAF: 6, LUC: 6 },
    starterWeapon: 'ballpoint_pen',
    startingFlasks: 2,
    perkName: 'Cramming Grit',
    perkDesc: 'Starts Lv 1 with +25% Slumber gained from all foes.',
    hoodieColor: '#4e4b59',
    hoodieHighlight: '#706c7d',
    hoodieShadow: '#33303b',
    accessoryColor: '#c9b8f5',
    startClockMinutes: 6 * 60 + 30,
    slumberBonusMult: 1.25,
    dashCooldownMult: 1.0,
    pogoCritBonus: 0,
    heavyPoiseArmor: false,
    jitterSurgePerk: false,
  },
};

export const CLASS_LIST: ClassDef[] = Object.values(CLASSES);

export function getWeaponDef(id: WeaponId): WeaponDef {
  return WEAPONS[id] ?? WEAPONS.steel_ruler;
}

export function getClassDef(id: ClassId): ClassDef {
  return CLASSES[id] ?? CLASSES.early_bird;
}
