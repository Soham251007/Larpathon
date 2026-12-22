import { CharacterStats, ClassId, WeaponId } from './classes';
import { BuildSnapshot, DerivedStats6 } from './stats';

export const INTERNAL_WIDTH = 480;
export const INTERNAL_HEIGHT = 270;
export const FIXED_DT = 1 / 60;
export const MAX_DT = 0.05;
export const BASE_CLOCK_MINUTES = 6 * 60 + 30; // 6:30 AM

export type GameMode = 'title' | 'class_select' | 'playing' | 'rest' | 'paused' | 'snoozed' | 'victory';

export type RoomId =
  | 'crossroads'
  | 'plump_hollows'
  | 'bolster_chamber'
  | 'draped_folds'
  | 'quilt_loom'
  | 'citadel_ascent'
  | 'summit_arena'
  | 'underbed_steps'
  | 'dust_catacombs'
  | 'laundry_nave'
  | 'alarm_belfry'
  | 'mattress_vault'
  | 'dream_reliquary';

export type Direction = -1 | 1;
export type SlashDir = 'left' | 'right' | 'up' | 'down';

export type StatKey = 'willpower' | 'focus' | 'clarity' | 'caffeine';

export interface UpgradeLevels {
  willpower: number;
  focus: number;
  clarity: number;
  caffeine: number;
}

export interface PlayerDerivedStats {
  maxHp: number;
  maxStamina: number;
  staminaRegen: number;
  slashDamage: number;
  slamDamage: number;
  flaskHeal: number;
  maxFlasks: number;
}

export interface PlatformDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'solid' | 'oneway' | 'pillow' | 'memoryfoam' | 'warmpatch' | 'headboard' | 'duvet' | 'textbook' | 'bridge';
  /** If set, platform only exists when this flag is true */
  requiresFlag?: 'shortcutWest' | 'shortcutEast' | 'curtainSwitch' | 'alarmSwitch' | 'catacombShortcut';
  /** Visual accent color override */
  color?: string;
}

export interface SpringDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vy: number;
}

export interface DoorDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  targetRoom: RoomId;
  spawnX: number;
  spawnY: number;
  side: 'left' | 'right' | 'up' | 'down';
  /** Optional shortcut flag required to pass */
  requiresFlag?: 'shortcutWest' | 'shortcutEast' | 'catacombShortcut';
  /** Gate visuals (citadel shows two switch emblems, non-blocking after climb) */
  isCitadelGate?: boolean;
}

export interface LampDef {
  id: string;
  x: number;
  y: number;
  name: string;
}

export interface SignDef {
  id: string;
  x: number;
  y: number;
  label: string;
  arrow: 'left' | 'right' | 'up' | 'down' | 'none';
}

export interface SwitchDef {
  id: 'shortcutWest' | 'shortcutEast' | 'catacombShortcut';
  x: number;
  y: number;
  label: string;
}

export interface SlumberClusterDef {
  id: string;
  x: number;
  y: number;
  amount: number;
}

export interface WeaponPickupDef {
  id: string;
  weaponId: WeaponId;
  x: number;
  y: number;
}

export interface ChestDef {
  id: string;
  x: number;
  y: number;
  slumber: number;
  label?: string;
}

export type EnemyKind =
  | 'blob'
  | 'wraith'
  | 'imp'
  | 'knot'
  | 'doomscroll'
  | 'snore_beetle'
  | 'moth_lantern'
  | 'tassel_spitter'
  | 'alarm_drone';
export type BossKind = 'bolster' | 'quilt' | 'slumber' | 'bellkeeper' | 'duchess';

export interface EnemySpawnDef {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  patrolMinX?: number;
  patrolMaxX?: number;
}

export interface RoomTheme {
  bgTop: string;
  bgBottom: string;
  midColor: string;
  floorMain: string;
  floorTrim: string;
  stitch: string;
  accent: string;
  fairyLight: string;
  hasWindow: boolean;
  windowSide: 'left' | 'center' | 'right';
  hasClockBackdrop: boolean;
  palette: 'crossroads' | 'pillow' | 'labyrinth' | 'citadel' | 'summit' | 'catacomb' | 'belfry' | 'reliquary';
}

export interface RoomDef {
  id: RoomId;
  name: string;
  subtitle: string;
  mapX: number;
  mapY: number;
  theme: RoomTheme;
  platforms: PlatformDef[];
  springs: SpringDef[];
  doors: DoorDef[];
  lamp?: LampDef;
  signs: SignDef[];
  switches: SwitchDef[];
  slumberClusters: SlumberClusterDef[];
  weaponPickups?: WeaponPickupDef[];
  chests?: ChestDef[];
  enemies: EnemySpawnDef[];
  boss?: {
    kind: BossKind;
    name: string;
    title: string;
    x: number;
    y: number;
    maxHp: number;
    flagOnDefeat: 'bolsterDefeated' | 'quiltDefeated' | 'slumberDefeated' | 'bellkeeperDefeated' | 'duchessDefeated';
  };
  /** Alarm prop in crossroads */
  hasAlarmProp?: boolean;
}

export interface WorldFlags {
  bolsterDefeated: boolean;
  quiltDefeated: boolean;
  slumberDefeated: boolean;
  bellkeeperDefeated: boolean;
  duchessDefeated: boolean;
  curtainSwitch: boolean;
  alarmSwitch: boolean;
  shortcutWest: boolean;
  shortcutEast: boolean;
  catacombShortcut: boolean;
}

export interface SleepShadeState {
  roomId: RoomId;
  x: number;
  y: number;
  slumber: number;
  hp: number;
  maxHp: number;
}

export interface BossHudSnapshot {
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  ghostHp: number;
  phase: 1 | 2 | 3;
  /** Emblems lit (switches reducing Lord Slumber's armor) */
  weakenedCount?: number;
}

export interface VictoryStats {
  clockTime: string;
  snoozes: number;
  bossesDefeated: number;
  totalSlumberEarned: number;
  clearSwitches: number;
  classId: ClassId;
  className: string;
  weaponId: WeaponId;
  weaponName: string;
  level: number;
  stats: CharacterStats;
  buildTag: string;
  peakSingleHit: number;
  totalDamageTaken: number;
  seedKey?: string;
  demonName?: string;
  weatherName?: string;
  badges?: string[];
  percentile?: number;
  runId?: string;
}

export interface HudSnapshot {
  mode: GameMode;
  roomId: RoomId;
  roomName: string;
  hp: number;
  maxHp: number;
  ghostHp: number;
  stamina: number;
  maxStamina: number;
  flasks: number;
  maxFlasks: number;
  slumber: number;
  clockMinutes: number;
  clockText: string;
  classId: ClassId;
  className: string;
  weaponId: WeaponId;
  unlockedWeapons: WeaponId[];
  stats: CharacterStats;
  level: number;
  levelUpCost: number;
  derivedStats6: DerivedStats6;
  buildTag: string;
  jitterSurgeTimer: number;
  peakSingleHit: number;
  totalDamageTaken: number;
  buildSnapshot: BuildSnapshot;
  upgrades: UpgradeLevels;
  derivedStats: PlayerDerivedStats;
  flags: WorldFlags;
  visitedRooms: RoomId[];
  lastLampRoom: RoomId;
  muted: boolean;
  showMap: boolean;
  showTouch: boolean;
  interactPrompt: string | null;
  toastMessage: string | null;
  boss: BossHudSnapshot | null;
  sleepShadeRoom: RoomId | null;
  sleepShadeSlumber: number;
  snoozes: number;
  victoryStats: VictoryStats | null;
  canPogoHint: boolean;
  hasSave: boolean;
  dailyMode: 'today' | 'yesterday' | 'custom';
  seedKey: string;
  dailyWeatherName: string;
  dailyWeatherTag: string;
  dailyWeatherHex: string;
  dailyDemonName: string;
  dailyStreak: number;
}

export interface SaveData {
  version: 1;
  classId: ClassId;
  stats: CharacterStats;
  equippedWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  peakSingleHit: number;
  totalDamageTaken: number;
  lastLampRoom: RoomId;
  slumber: number;
  totalSlumberEarned: number;
  clockMinutes: number;
  snoozes: number;
  upgrades: UpgradeLevels;
  flags: WorldFlags;
  visitedRooms: RoomId[];
  collectedClusters: string[];
  openedChests: string[];
  sleepShade: SleepShadeState | null;
  muted: boolean;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EntityBase extends Rect {
  vx: number;
  vy: number;
  facing: Direction;
  hp: number;
  maxHp: number;
  hitFlash: number;
  invuln: number;
  koTimer: number;
  squashX: number;
  squashY: number;
}

export interface ActiveEnemy extends EntityBase {
  id: string;
  kind: EnemyKind;
  patrolMinX: number;
  patrolMaxX: number;
  state: 'idle' | 'telegraph' | 'attack' | 'recover' | 'hop' | 'cooldown';
  stateTimer: number;
  animTime: number;
  grounded: boolean;
  attackCooldown: number;
  slumberReward: number;
  touchDamage: number;
  /** Used by knot/wraith/doomscroll */
  dirX: number;
  dirY: number;
}

export interface ActiveBoss extends EntityBase {
  kind: BossKind;
  name: string;
  title: string;
  phase: 1 | 2 | 3;
  state: 'idle' | 'windup' | 'attack' | 'slam' | 'pull' | 'leap' | 'summon' | 'lash' | 'pulse' | 'recover' | 'blink' | 'barrage' | 'dive' | 'beam';
  stateTimer: number;
  patternIndex: number;
  animTime: number;
  grounded: boolean;
  ghostHp: number;
  flagOnDefeat: 'bolsterDefeated' | 'quiltDefeated' | 'slumberDefeated' | 'bellkeeperDefeated' | 'duchessDefeated';
  armorMultiplier: number;
  weakenedCount: number;
  targetX: number;
  targetY: number;
  comboCount: number;
  beamAngle: number;
  showReticle: boolean;
}

export interface Projectile {
  active: boolean;
  kind: 'zzz' | 'ring' | 'snoozeOrb' | 'shockwave' | 'lash' | 'pillow' | 'cottonGlob' | 'dreamMote' | 'laserBeam' | 'textbook';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  damage: number;
  friendly?: boolean;
  angle?: number;
  width?: number;
  gravity?: number;
}

export interface SlumberMote {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  life: number;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  kind: 'pixel' | 'zzz' | 'steam' | 'spark' | 'dust';
}

export interface Afterimage {
  active: boolean;
  x: number;
  y: number;
  facing: Direction;
  life: number;
  maxLife: number;
  color: string;
}

export interface PlayerState extends EntityBase {
  stamina: number;
  ghostHp: number;
  flasks: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dashTimer: number;
  dashCooldown: number;
  airDashAvailable: boolean;
  doubleJumpAvailable: boolean;
  wallSlideDir: -1 | 0 | 1;
  wallJumpLock: number;
  dropThroughTimer: number;
  scarfPoints: Array<{ x: number; y: number }>;
  slashTimer: number;
  slashCooldown: number;
  slashDir: SlashDir;
  slashHitIds: Set<string>;
  slamPhase: 'none' | 'windup' | 'active' | 'recovery';
  slamTimer: number;
  slamCooldown: number;
  slamHitIds: Set<string>;
  sipTimer: number;
  jitterSurgeTimer: number;
  doomscrollBlurTimer: number;
  staminaRegenDelay: number;
  runCycle: number;
  idleTime: number;
  pillowBounceAnim: number;
  inMemoryFoam: boolean;
  inWarmPatch: boolean;
  jumpHeldPrev: boolean;
  downHeld: boolean;
  upHeld: boolean;
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpJust: boolean;
  dashJust: boolean;
  slashJust: boolean;
  slamJust: boolean;
  flaskJust: boolean;
  interactJust: boolean;
  mapJust: boolean;
  pauseJust: boolean;
}
