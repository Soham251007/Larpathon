import { sfx } from './audio';
import {
  CharacterStats,
  ClassId,
  StatKey6,
  WeaponId,
  getClassDef,
  getWeaponDef,
} from './classes';
import {
  PAINTERLY_HEIGHT,
  PAINTERLY_WIDTH,
  renderPainterlyFrame,
} from './art/painterlyRenderer';
import { ROOMS } from './rooms';
import {
  DailyMode,
  getMorningWeather,
  getSeedForMode,
  getSeededRoomTwist,
  getTodayDateKey,
} from './dailySeed';
import { DailyDemon, generateDailyDemon, isOverlapBanned } from './demonGen';
import {
  RunRecord,
  computePercentile,
  evaluateRunBadges,
  generateDailyCohort,
  loadLocalProfile,
  recordPlayerRun,
} from './socialStats';
import {
  SAVE_STORAGE_KEY,
  advanceClockOnSnooze,
  computeDerivedStats as computeLegacyStats,
  countBossesDefeated,
  countSwitchesLit,
  createDefaultSaveData,
  formatClockTime,
  getBossArmorMultiplier,
  getSlamHitbox,
  getSlashHitbox,
  rectsOverlap,
  resolveSlashDirection,
  sanitizeSaveData,
} from './rules';
import {
  MAX_STAT_LEVEL,
  computeCharacterLevel,
  computeDerivedStats as computeDerivedStats6,
  computeLevelUpCost,
  createBuildSnapshot,
  createStarterStats,
  getBuildTag,
} from './stats';
import {
  ActiveBoss,
  ActiveEnemy,
  Afterimage,
  EnemySpawnDef,
  FIXED_DT,
  FloatingText,
  GameMode,
  HudSnapshot,
  INTERNAL_HEIGHT,
  INTERNAL_WIDTH,
  InputState,
  MAX_DT,
  Particle,
  PlayerState,
  Projectile,
  RoomDef,
  RoomId,
  SaveData,
  SleepShadeState,
  SlumberMote,
  StatKey,
  UpgradeLevels,
  VictoryStats,
  WorldFlags,
} from './types';

const GRAVITY = 710;
const MAX_FALL = 340;
const PLAYER_SPEED = 122;
const PLAYER_ACCEL = 1040;
const PLAYER_DECEL = 1140;
const JUMP_VY = -310;
const DOUBLE_JUMP_VY = -285;
const POGO_VY = -290;
const MAX_WALL_SLIDE = 62;
const WALL_JUMP_VX = 175;
const WALL_JUMP_VY = -295;
const DASH_SPEED = 250;
const DASH_DURATION = 0.16;

type HudListener = (snapshot: HudSnapshot) => void;

export class BedborneEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudUpdate: HudListener;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private time = 0;
  private hudThrottle = 0;

  private mode: GameMode = 'title';
  private roomId: RoomId = 'crossroads';
  private lastLampRoom: RoomId = 'crossroads';
  private visitedRooms = new Set<RoomId>(['crossroads']);
  private collectedClusters = new Set<string>();
  private openedChests = new Set<string>();
  private flags: WorldFlags = createDefaultSaveData().flags;
  private upgrades: UpgradeLevels = createDefaultSaveData().upgrades;
  private classId: ClassId = 'early_bird';
  private stats: CharacterStats = createStarterStats('early_bird');
  private equippedWeapon: WeaponId = 'steel_ruler';
  private unlockedWeapons = new Set<WeaponId>(['steel_ruler']);
  private peakSingleHit = 0;
  private totalDamageTaken = 0;
  private slumber = 0;
  private totalSlumberEarned = 0;
  private clockMinutes = 6 * 60 + 30;
  private snoozes = 0;
  private sleepShade: SleepShadeState | null = null;
  private showMap = false;
  private showTouch = false;
  private victoryStats: VictoryStats | null = null;
  private hasLoadedSave = false;
  private dailyMode: DailyMode = 'today';
  private seedKey: string = getTodayDateKey();
  private dailyStreak = loadLocalProfile().streak;
  private shockwaveHits = 0;
  private greedOrbsTouched = 0;
  private flasksSipped = 0;
  private lastRunRecord: RunRecord | null = null;
  private activeBonusCaches: Array<{ id: string; x: number; y: number; value: number }> = [];
  private accentShiftHue = 0;
  private activeDailyDemon: DailyDemon | null = null;
  private demonActiveMoveId = '';
  private demonLastMoveId = '';
  private eyelidDimTimer = 0;
  private tempWarmPatch: { x: number; y: number; w: number; life: number } | null = null;

  private player: PlayerState;
  private enemies: ActiveEnemy[] = [];
  private boss: ActiveBoss | null = null;
  private projectiles: Projectile[] = [];
  private motes: SlumberMote[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private afterimages: Afterimage[] = [];
  private particleCursor = 0;
  private textCursor = 0;
  private afterimageCursor = 0;

  private hitstopTimer = 0;
  private trauma = 0;
  private shakeX = 0;
  private shakeY = 0;
  private transitionPhase: 'none' | 'out' | 'in' = 'none';
  private transitionAlpha = 0;
  private transitionOffsetX = 0;
  private pendingTransition: {
    targetRoom: RoomId;
    spawnX: number;
    spawnY: number;
    side: 'left' | 'right' | 'up' | 'down';
  } | null = null;

  private snoozeTimer = 0;
  private victoryTimer = 0;
  private eyelidAmount = 0;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private ambientSpawnTimer = 0;
  private springCompress: Record<string, number> = {};
  private pillowCompress: Record<string, number> = {};

  private input: InputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    jumpHeld: false,
    jumpJust: false,
    dashJust: false,
    slashJust: false,
    slamJust: false,
    flaskJust: false,
    interactJust: false,
    mapJust: false,
    pauseJust: false,
  };

  private keysDown = new Set<string>();
  private touchHeld = new Set<string>();

  constructor(canvas: HTMLCanvasElement, onHudUpdate: HudListener) {
    this.canvas = canvas;
    this.canvas.width = PAINTERLY_WIDTH;
    this.canvas.height = PAINTERLY_HEIGHT;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not initialize 2D canvas context');
    this.ctx = context;
    this.ctx.imageSmoothingEnabled = true;
    this.onHudUpdate = onHudUpdate;

    // Pre-allocate object pools (Zero-GC inside 60fps loop)
    for (let i = 0; i < 180; i++) {
      this.particles.push({
        active: false, x: 0, y: 0, vx: 0, vy: 0, size: 2, color: '#fff', life: 0, maxLife: 1, gravity: 0, kind: 'pixel',
      });
    }
    for (let i = 0; i < 48; i++) {
      this.projectiles.push({
        active: false, kind: 'zzz', x: 0, y: 0, vx: 0, vy: 0, radius: 5, maxRadius: 80, life: 0, maxLife: 1, damage: 10,
      });
    }
    for (let i = 0; i < 40; i++) {
      this.motes.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, value: 5, life: 0 });
    }
    for (let i = 0; i < 28; i++) {
      this.floatingTexts.push({ active: false, x: 0, y: 0, vy: -24, text: '', color: '#fff', life: 0, maxLife: 0.7 });
    }
    for (let i = 0; i < 16; i++) {
      this.afterimages.push({ active: false, x: 0, y: 0, facing: 1, life: 0, maxLife: 0.16, color: '#fff' });
    }

    this.loadSave();
    this.player = this.createPlayer(170, 204);
    this.loadRoom(this.lastLampRoom, 170, 204, false);

    // Enable mobile touch toggle hint automatically on narrow touch devices
    if (window.innerWidth <= 820 && 'ontouchstart' in window) {
      this.showTouch = true;
    }

    this.bindEvents();
    this.syncBodyState();
    this.emitHud();
  }

  private getDerived6() {
    return computeDerivedStats6(
      this.stats,
      getWeaponDef(this.equippedWeapon),
      getClassDef(this.classId)
    );
  }

  private createPlayer(x: number, y: number): PlayerState {
    const d = this.getDerived6();
    return {
      x,
      y,
      w: 12,
      h: 16,
      vx: 0,
      vy: 0,
      facing: 1,
      hp: d.maxHp,
      maxHp: d.maxHp,
      ghostHp: d.maxHp,
      stamina: d.maxStamina,
      flasks: d.maxFlasks,
      hitFlash: 0,
      invuln: 0,
      koTimer: 0,
      squashX: 1,
      squashY: 1,
      grounded: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      airDashAvailable: true,
      doubleJumpAvailable: true,
      wallSlideDir: 0,
      wallJumpLock: 0,
      dropThroughTimer: 0,
      scarfPoints: Array.from({ length: 5 }, (_, i) => ({ x: x + 6 - i * 2, y: y + 8 })),
      slashTimer: 0,
      slashCooldown: 0,
      slashDir: 'right',
      slashHitIds: new Set(),
      slamPhase: 'none',
      slamTimer: 0,
      slamCooldown: 0,
      slamHitIds: new Set(),
      sipTimer: 0,
      jitterSurgeTimer: 0,
      doomscrollBlurTimer: 0,
      staminaRegenDelay: 0,
      runCycle: 0,
      idleTime: 0,
      pillowBounceAnim: 0,
      inMemoryFoam: false,
      inWarmPatch: false,
      jumpHeldPrev: false,
      downHeld: false,
      upHeld: false,
    };
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const clampedDt = Math.min(Math.max(rawDt, 0), MAX_DT);

      this.time += clampedDt;
      this.accumulator += clampedDt;

      while (this.accumulator >= FIXED_DT) {
        this.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }

      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.unbindEvents();
  }

  public openClassSelect(): void {
    sfx.unlock();
    this.mode = 'class_select';
    this.syncBodyState();
    this.emitHud();
  }

  public startGame(): void {
    sfx.unlock();
    sfx.playLamp();
    this.mode = 'playing';
    this.keysDown.clear();
    this.touchHeld.clear();
    this.clearJustInputs();
    this.syncBodyState();
    const d = this.getDerived6();
    this.player.maxHp = d.maxHp;
    this.player.hp = d.maxHp;
    this.player.ghostHp = d.maxHp;
    this.player.stamina = d.maxStamina;
    this.player.flasks = d.maxFlasks;
    this.player.invuln = 0.6;
    this.emitHud();
  }

  public startNewRunWithClass(classId: ClassId): void {
    sfx.unlock();
    sfx.playLamp();
    const cDef = getClassDef(classId);
    const fresh = createDefaultSaveData();
    this.classId = classId;
    this.stats = createStarterStats(classId);
    this.equippedWeapon = cDef.starterWeapon;
    this.unlockedWeapons = new Set<WeaponId>([cDef.starterWeapon]);
    this.peakSingleHit = 0;
    this.totalDamageTaken = 0;
    this.shockwaveHits = 0;
    this.greedOrbsTouched = 0;
    this.flasksSipped = 0;
    this.lastRunRecord = null;
    this.lastLampRoom = fresh.lastLampRoom;
    this.slumber = fresh.slumber;
    this.totalSlumberEarned = fresh.totalSlumberEarned;
    this.clockMinutes = cDef.startClockMinutes;
    this.snoozes = fresh.snoozes;
    this.upgrades = { ...fresh.upgrades };
    this.flags = { ...fresh.flags };
    this.visitedRooms = new Set(fresh.visitedRooms);
    this.collectedClusters = new Set();
    this.openedChests = new Set();
    this.sleepShade = null;
    this.victoryStats = null;
    this.victoryTimer = 0;
    this.eyelidAmount = 0;
    this.showMap = false;
    this.hasLoadedSave = true;
    this.player = this.createPlayer(170, 204);
    this.loadRoom('crossroads', 170, 204, false);
    this.mode = 'playing';
    this.keysDown.clear();
    this.touchHeld.clear();
    this.saveToStorage();
    this.syncBodyState();
    this.showToast(`${cDef.name.toUpperCase()} · ${cDef.perkName.toUpperCase()}`);
    this.emitHud();
  }

  public resetNewRun(): void {
    this.openClassSelect();
  }

  public togglePause(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.keysDown.clear();
      this.touchHeld.clear();
    } else if (this.mode === 'paused') {
      this.mode = 'playing';
    } else if (this.mode === 'rest') {
      this.mode = 'playing';
    }
    this.syncBodyState();
    this.emitHud();
  }

  public returnToTitle(): void {
    this.mode = 'title';
    this.showMap = false;
    this.keysDown.clear();
    this.touchHeld.clear();
    this.loadRoom('crossroads', 152, 208, false);
    this.syncBodyState();
    this.emitHud();
  }

  public toggleMute(): void {
    const next = !sfx.isMuted();
    sfx.setMuted(next);
    if (!next) {
      sfx.unlock();
      sfx.playMote();
    }
    this.saveToStorage();
    this.emitHud();
  }

  public toggleMap(): void {
    if (this.mode === 'title') return;
    this.showMap = !this.showMap;
    this.emitHud();
  }

  public toggleTouchControls(): void {
    this.showTouch = !this.showTouch;
    this.emitHud();
  }

  public setDailySeed(mode: DailyMode, customSeed?: string): void {
    this.dailyMode = mode;
    this.seedKey = getSeedForMode(mode, customSeed);
    this.dailyStreak = loadLocalProfile().streak;
    if (this.mode === 'playing') {
      this.loadRoom(this.roomId, this.player.x, this.player.y, false);
    }
    this.emitHud();
  }

  public refreshDailyProfile(): void {
    this.dailyStreak = loadLocalProfile().streak;
    this.emitHud();
  }

  public getLastRunRecord(): RunRecord | null {
    return this.lastRunRecord;
  }

  public buildCurrentRunSnapshot(cleared: boolean): RunRecord {
    const cDef = getClassDef(this.classId);
    const wDef = getWeaponDef(this.equippedWeapon);
    const level = computeCharacterLevel(this.stats, cDef);
    const weather = getMorningWeather(this.seedKey);
    const profile = loadLocalProfile();
    const badges = cleared
      ? evaluateRunBadges({
          wakeMinutes: this.clockMinutes,
          clockGoalMinutes: weather.clockGoalMinutes,
          shockwaveHits: this.shockwaveHits,
          deaths: this.snoozes,
          greedOrbs: this.greedOrbsTouched,
          flasksSipped: this.flasksSipped,
          peakHit: this.peakSingleHit,
          level,
        })
      : [];
    return {
      id: this.lastRunRecord?.id || `partial_${Date.now()}`,
      seedKey: this.seedKey,
      alias: profile.alias || 'Sleeper',
      wakeMinutes: this.clockMinutes,
      wakeTime: formatClockTime(this.clockMinutes),
      peakHit: this.peakSingleHit,
      damageTaken: this.totalDamageTaken,
      deaths: this.snoozes,
      greedOrbs: this.greedOrbsTouched,
      shockwaveHits: this.shockwaveHits,
      flasksSipped: this.flasksSipped,
      badges,
      snapshot: createBuildSnapshot({
        classId: this.classId,
        weaponId: this.equippedWeapon,
        stats: this.stats,
        switchesPulled: countSwitchesLit(this.flags),
        flaskLeft: this.player.flasks,
      }),
      createdAt: new Date().toISOString(),
      isYou: true,
      cleared,
    };
  }

  public closeRestPanel(): void {
    if (this.mode === 'rest') {
      this.mode = 'playing';
      this.syncBodyState();
      this.emitHud();
    }
  }

  public buyUpgrade(stat: StatKey): void {
    const map: Record<StatKey, StatKey6> = {
      willpower: 'WIL',
      focus: 'FOC',
      clarity: 'SHP',
      caffeine: 'CAF',
    };
    this.upgradeStat6(map[stat]);
  }

  public upgradeStat6(statKey: StatKey6): void {
    if (this.stats[statKey] >= MAX_STAT_LEVEL) return;
    const cDef = getClassDef(this.classId);
    const level = computeCharacterLevel(this.stats, cDef);
    const cost = computeLevelUpCost(level);
    if (this.slumber < cost) return;
    this.slumber -= cost;
    this.stats = { ...this.stats, [statKey]: this.stats[statKey] + 1 };
    const d = this.getDerived6();
    this.player.maxHp = d.maxHp;
    this.player.hp = Math.min(d.maxHp, this.player.hp + (statKey === 'WIL' ? 12 : 0));
    this.player.ghostHp = this.player.hp;
    this.player.stamina = d.maxStamina;
    this.player.flasks = Math.min(d.maxFlasks, this.player.flasks + (statKey === 'CAF' && (this.stats.CAF === 14 || this.stats.CAF === 20) ? 1 : 0));
    sfx.playSwitch();
    this.spawnBurst(this.player.x + 6, this.player.y + 8, '#ffd978', 14);
    this.showToast(`${statKey} +1`);
    this.saveToStorage();
    this.emitHud();
  }

  public equipWeapon(weaponId: WeaponId): void {
    if (!this.unlockedWeapons.has(weaponId)) return;
    this.equippedWeapon = weaponId;
    sfx.playSwitch();
    const w = getWeaponDef(weaponId);
    this.showToast(`EQUIPPED ${w.name.toUpperCase()}`);
    this.saveToStorage();
    this.emitHud();
  }

  public setTouchButton(action: string, pressed: boolean): void {
    sfx.unlock();
    if (pressed) {
      this.touchHeld.add(action);
      if (action === 'jump') this.input.jumpJust = true;
      if (action === 'dash') this.input.dashJust = true;
      if (action === 'slash') this.input.slashJust = true;
      if (action === 'slam') this.input.slamJust = true;
      if (action === 'flask') this.input.flaskJust = true;
      if (action === 'interact') this.input.interactJust = true;
    } else {
      this.touchHeld.delete(action);
    }
  }

  private syncBodyState(): void {
    const mapped =
      this.mode === 'title' || this.mode === 'class_select'
        ? 'title'
        : this.mode === 'paused' || this.mode === 'rest'
        ? 'paused'
        : this.mode === 'victory'
        ? 'gameover'
        : 'playing';
    document.body.dataset.state = mapped;
    document.body.dataset.room = this.roomId;
    this.syncMusicMood();
  }

  private syncMusicMood(): void {
    if (this.mode === 'title' || this.mode === 'class_select') {
      sfx.setMusicMood('title');
      return;
    }
    if (this.mode === 'victory') {
      sfx.setMusicMood('victory');
      return;
    }
    if (this.boss && this.boss.hp > 0) {
      sfx.setMusicMood(this.boss.phase >= 2 ? 'boss_p2' : 'boss');
      return;
    }
    const pal = ROOMS[this.roomId]?.theme.palette;
    if (pal === 'catacomb') sfx.setMusicMood('catacomb');
    else if (pal === 'belfry' || pal === 'reliquary' || pal === 'citadel' || pal === 'summit') {
      sfx.setMusicMood('sacred');
    } else {
      sfx.setMusicMood('cozy');
    }
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastTimer = 2.6;
  }

  private loadSave(): void {
    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return;
      const data = sanitizeSaveData(JSON.parse(raw));
      this.hasLoadedSave = true;
      this.classId = data.classId;
      this.stats = { ...data.stats };
      this.equippedWeapon = data.equippedWeapon;
      this.unlockedWeapons = new Set(data.unlockedWeapons);
      this.peakSingleHit = data.peakSingleHit;
      this.totalDamageTaken = data.totalDamageTaken;
      this.lastLampRoom = data.lastLampRoom;
      this.slumber = data.slumber;
      this.totalSlumberEarned = data.totalSlumberEarned;
      this.clockMinutes = data.clockMinutes;
      this.snoozes = data.snoozes;
      this.upgrades = { ...data.upgrades };
      this.flags = { ...data.flags };
      this.visitedRooms = new Set(data.visitedRooms);
      this.collectedClusters = new Set(data.collectedClusters);
      this.openedChests = new Set(data.openedChests ?? []);
      this.sleepShade = data.sleepShade;
      sfx.setMuted(data.muted);
    } catch {
      // ignore corrupted save
    }
  }

  private saveToStorage(): void {
    try {
      const payload: SaveData = {
        version: 1,
        classId: this.classId,
        stats: { ...this.stats },
        equippedWeapon: this.equippedWeapon,
        unlockedWeapons: Array.from(this.unlockedWeapons),
        peakSingleHit: this.peakSingleHit,
        totalDamageTaken: this.totalDamageTaken,
        lastLampRoom: this.lastLampRoom,
        slumber: this.slumber,
        totalSlumberEarned: this.totalSlumberEarned,
        clockMinutes: this.clockMinutes,
        snoozes: this.snoozes,
        upgrades: { ...this.upgrades },
        flags: { ...this.flags },
        visitedRooms: Array.from(this.visitedRooms),
        collectedClusters: Array.from(this.collectedClusters),
        openedChests: Array.from(this.openedChests),
        sleepShade: this.sleepShade,
        muted: sfx.isMuted(),
      };
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }

  private loadRoom(roomId: RoomId, spawnX: number, spawnY: number, markVisited = true): void {
    this.roomId = roomId;
    if (markVisited) {
      this.visitedRooms.add(roomId);
      this.saveToStorage();
    }
    const room = ROOMS[roomId];
    this.player.x = spawnX;
    this.player.y = spawnY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.slashTimer = 0;
    this.player.slamPhase = 'none';
    this.player.dashTimer = 0;

    // Reset room pools
    for (const pr of this.projectiles) pr.active = false;
    for (const m of this.motes) m.active = false;
    for (const a of this.afterimages) a.active = false;
    this.springCompress = {};
    this.pillowCompress = {};

    // Spawn enemies using vetted deterministic seed variants (keeps clearances safe!)
    const twist = getSeededRoomTwist(room, this.seedKey);
    this.activeBonusCaches = twist.bonusCaches;
    this.accentShiftHue = twist.accentShiftHue;
    this.tempWarmPatch = null;
    this.eyelidDimTimer = 0;
    this.demonActiveMoveId = '';
    this.demonLastMoveId = '';
    this.enemies = twist.enemies.map((def) => this.spawnEnemy(def));

    // Spawn boss if not yet defeated (apply Daily Demon to final boss!)
    this.boss = null;
    this.activeDailyDemon = null;
    if (room.boss && !this.flags[room.boss.flagOnDefeat]) {
      const weakenedCount = countSwitchesLit(this.flags);
      const armorMultiplier = getBossArmorMultiplier(room.boss.kind, this.flags);
      const isFinalDemon = room.boss.kind === 'slumber';
      const demon = isFinalDemon ? generateDailyDemon(this.seedKey) : null;
      this.activeDailyDemon = demon;
      const bossHp = demon ? Math.min(room.boss.maxHp, demon.hpCap) : room.boss.maxHp;
      this.boss = {
        kind: room.boss.kind,
        name: demon ? demon.fullName.toUpperCase() : room.boss.name,
        title: demon ? `${demon.title} · ${getMorningWeather(this.seedKey).shortTag}` : room.boss.title,
        x: room.boss.x,
        y: room.boss.y,
        w:
          room.boss.kind === 'bolster'
            ? 48
            : room.boss.kind === 'quilt'
            ? 52
            : room.boss.kind === 'bellkeeper'
            ? 60
            : room.boss.kind === 'duchess'
            ? 56
            : 64,
        h:
          room.boss.kind === 'bolster'
            ? 48
            : room.boss.kind === 'quilt'
            ? 46
            : room.boss.kind === 'bellkeeper'
            ? 56
            : room.boss.kind === 'duchess'
            ? 58
            : 56,
        vx: 0,
        vy: 0,
        facing: -1,
        hp: bossHp,
        maxHp: bossHp,
        ghostHp: bossHp,
        hitFlash: 0,
        invuln: 0,
        koTimer: 0,
        squashX: 1,
        squashY: 1,
        phase: 1,
        state: 'idle',
        stateTimer: 1.0,
        patternIndex: 0,
        animTime: 0,
        grounded: room.boss.kind === 'bolster' || room.boss.kind === 'bellkeeper',
        flagOnDefeat: room.boss.flagOnDefeat,
        armorMultiplier,
        weakenedCount,
        targetX: room.boss.x,
        targetY: room.boss.y,
        comboCount: 0,
        beamAngle: 0,
        showReticle: false,
      };
    }

    this.eyelidAmount = getMorningWeather(this.seedKey).startEyelidBase;
    this.syncBodyState();
    this.emitHud();
  }

  private spawnEnemy(def: EnemySpawnDef): ActiveEnemy {
    const specs: Record<EnemySpawnDef['kind'], { w: number; h: number; hp: number; dmg: number; reward: number }> = {
      blob: { w: 14, h: 12, hp: 38, dmg: 14, reward: 14 },
      wraith: { w: 16, h: 18, hp: 56, dmg: 18, reward: 22 },
      imp: { w: 14, h: 14, hp: 42, dmg: 12, reward: 20 },
      knot: { w: 14, h: 14, hp: 30, dmg: 16, reward: 18 },
      doomscroll: { w: 16, h: 18, hp: 62, dmg: 16, reward: 26 },
      snore_beetle: { w: 18, h: 13, hp: 68, dmg: 18, reward: 26 },
      moth_lantern: { w: 16, h: 15, hp: 46, dmg: 14, reward: 28 },
      tassel_spitter: { w: 15, h: 15, hp: 48, dmg: 15, reward: 24 },
      alarm_drone: { w: 15, h: 15, hp: 38, dmg: 16, reward: 25 },
    };
    const s = specs[def.kind];
    return {
      id: def.id,
      kind: def.kind,
      x: def.x,
      y: def.y,
      w: s.w,
      h: s.h,
      vx: 0,
      vy: 0,
      facing: -1,
      hp: s.hp,
      maxHp: s.hp,
      hitFlash: 0,
      invuln: 0,
      koTimer: 0,
      squashX: 1,
      squashY: 1,
      patrolMinX: def.patrolMinX ?? 24,
      patrolMaxX: def.patrolMaxX ?? INTERNAL_WIDTH - 40,
      state: 'idle',
      stateTimer: 0.7 + Math.random() * 0.6,
      animTime: Math.random() * 5,
      grounded: false,
      attackCooldown: 0.9,
      slumberReward: s.reward,
      touchDamage: s.dmg,
      dirX: -1,
      dirY: 0,
    };
  }

  private step(dt: number): void {
    // Poll continuous held directions from keys + touch
    this.input.left =
      this.keysDown.has('ArrowLeft') || this.keysDown.has('KeyA') || this.touchHeld.has('left');
    this.input.right =
      this.keysDown.has('ArrowRight') || this.keysDown.has('KeyD') || this.touchHeld.has('right');
    this.input.up =
      this.keysDown.has('ArrowUp') || this.keysDown.has('KeyW') || this.touchHeld.has('up');
    this.input.down =
      this.keysDown.has('ArrowDown') || this.keysDown.has('KeyS') || this.touchHeld.has('down');
    this.input.jumpHeld =
      this.keysDown.has('Space') ||
      this.keysDown.has('ArrowUp') ||
      this.keysDown.has('KeyW') ||
      this.touchHeld.has('jump');

    // Global utility toggles
    if (this.input.mapJust) this.toggleMap();
    if (this.input.pauseJust) this.togglePause();

    // Update ambient dust / Zzz particles in all visual modes
    this.updateAmbientParticles(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateAfterimages(dt);

    // Trauma screen shake decays in real dt even during hitstop
    this.trauma = Math.max(0, this.trauma - dt * 2.8);
    const shakeMag = this.trauma * this.trauma * 3.5;
    this.shakeX = shakeMag > 0.05 ? (Math.random() * 2 - 1) * shakeMag : 0;
    this.shakeY = shakeMag > 0.05 ? (Math.random() * 2 - 1) * shakeMag : 0;

    // Toast fade
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }

    // Spring / pillow compression bounce recovery
    for (const k of Object.keys(this.springCompress)) {
      this.springCompress[k] = Math.max(0, this.springCompress[k] - dt * 5);
    }
    for (const k of Object.keys(this.pillowCompress)) {
      this.pillowCompress[k] = Math.max(0, this.pillowCompress[k] - dt * 4);
    }

    // Transition animation
    if (this.transitionPhase === 'out') {
      this.transitionAlpha += dt * 6;
      if (this.transitionAlpha >= 1) {
        this.transitionAlpha = 1;
        if (this.pendingTransition) {
          const pt = this.pendingTransition;
          this.loadRoom(pt.targetRoom, pt.spawnX, pt.spawnY, true);
          this.pendingTransition = null;
        }
        this.transitionPhase = 'in';
      }
      this.clearJustInputs();
      return;
    } else if (this.transitionPhase === 'in') {
      this.transitionAlpha -= dt * 5;
      if (this.transitionAlpha <= 0) {
        this.transitionAlpha = 0;
        this.transitionPhase = 'none';
      }
    }

    if (this.mode === 'title' || this.mode === 'class_select') {
      this.clearJustInputs();
      return;
    }

    if (this.mode === 'victory') {
      this.victoryTimer += dt;
      this.clearJustInputs();
      this.hudThrottle -= dt;
      if (this.hudThrottle <= 0) {
        this.hudThrottle = 0.1;
        this.emitHud();
      }
      return;
    }

    if (this.mode === 'snoozed') {
      this.snoozeTimer -= dt;
      if (this.snoozeTimer <= 0) {
        const d = this.getDerived6();
        this.player.hp = d.maxHp;
        this.player.ghostHp = d.maxHp;
        this.player.stamina = d.maxStamina;
        this.player.flasks = d.maxFlasks;
        this.player.invuln = 1.0;
        const lamp = ROOMS[this.lastLampRoom].lamp;
        this.loadRoom(this.lastLampRoom, lamp ? lamp.x + 18 : 160, lamp ? lamp.y - 18 : 204, false);
        this.mode = 'playing';
        this.syncBodyState();
        this.emitHud();
      }
      this.clearJustInputs();
      return;
    }

    if (this.mode === 'paused' || this.mode === 'rest') {
      this.clearJustInputs();
      return;
    }

    // Hitstop freeze pauses simulation physics while rendering/shake/flash keep ticking
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.player.hitFlash = Math.max(0, this.player.hitFlash - dt);
      for (const e of this.enemies) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (this.boss) this.boss.hitFlash = Math.max(0, this.boss.hitFlash - dt);
      this.clearJustInputs();
      return;
    }

    const room = ROOMS[this.roomId];
    this.updatePlayer(dt, room);
    this.updateEnemies(dt, room);
    this.updateBoss(dt, room);
    this.updateProjectiles(dt, room);
    this.updateMotes(dt);
    this.updateSleepShadeInteraction();
    this.updateClusters(room);
    this.updateBonusCaches();
    this.updateWeaponPickups(room);
    this.updateChests(room);
    this.updateInteractions(room);
    this.checkDoors(room);

    // Decay temporary Daily Demon warm patch & eyelid dim
    if (this.tempWarmPatch) {
      this.tempWarmPatch.life -= dt;
      if (this.tempWarmPatch.life <= 0) this.tempWarmPatch = null;
    }
    this.eyelidDimTimer = Math.max(0, this.eyelidDimTimer - dt);

    // Phase 2/3 & Daily Demon eyelid dim bars (scaled down by LUC; preserves Weather base!)
    const d6 = this.getDerived6();
    const weatherBase = getMorningWeather(this.seedKey).startEyelidBase;
    const bossEyelid =
      this.boss && this.boss.kind === 'slumber' && this.boss.hp > 0 && (this.boss.phase >= 2 || this.eyelidDimTimer > 0)
        ? d6.eyelidScale * (this.eyelidDimTimer > 0 ? 1.25 : this.boss.phase === 3 ? 1.15 : 1)
        : 0;
    const targetEyelid = Math.max(weatherBase, bossEyelid);
    this.eyelidAmount += (targetEyelid - this.eyelidAmount) * Math.min(1, dt * 3);

    this.clearJustInputs();

    // Throttled HUD snapshot push (~20Hz max or immediate on important events)
    this.hudThrottle -= dt;
    if (this.hudThrottle <= 0) {
      this.hudThrottle = 0.05;
      this.emitHud();
    }
  }

  private clearJustInputs(): void {
    this.input.jumpJust = false;
    this.input.dashJust = false;
    this.input.slashJust = false;
    this.input.slamJust = false;
    this.input.flaskJust = false;
    this.input.interactJust = false;
    this.input.mapJust = false;
    this.input.pauseJust = false;
  }

  private updatePlayer(dt: number, room: RoomDef): void {
    const p = this.player;
    const cDef = getClassDef(this.classId);
    const wDef = getWeaponDef(this.equippedWeapon);
    const d = this.getDerived6();
    p.maxHp = d.maxHp;

    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.slashCooldown = Math.max(0, p.slashCooldown - dt);
    p.slamCooldown = Math.max(0, p.slamCooldown - dt);
    p.staminaRegenDelay = Math.max(0, p.staminaRegenDelay - dt);
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    p.wallJumpLock = Math.max(0, p.wallJumpLock - dt);
    p.dropThroughTimer = Math.max(0, p.dropThroughTimer - dt);
    p.jitterSurgeTimer = Math.max(0, p.jitterSurgeTimer - dt);
    p.doomscrollBlurTimer = Math.max(0, p.doomscrollBlurTimer - dt);
    p.downHeld = this.input.down;
    p.upHeld = this.input.up;

    // Jitter Surge ambient steam/sparks
    if (p.jitterSurgeTimer > 0 && Math.random() < 0.28) {
      this.spawnParticle(
        p.x + 6 + (Math.random() - 0.5) * 8,
        p.y + 4,
        (Math.random() - 0.5) * 14,
        -26,
        2,
        Math.random() < 0.5 ? '#8fd8e8' : '#ffe099',
        0.35,
        -12,
        'steam'
      );
    }

    // Ghost HP trailing drain bar
    if (p.ghostHp > p.hp) {
      p.ghostHp = Math.max(p.hp, p.ghostHp - dt * 55);
    } else {
      p.ghostHp = p.hp;
    }

    // Squash & stretch recovery
    p.squashX += (1 - p.squashX) * Math.min(1, dt * 14);
    p.squashY += (1 - p.squashY) * Math.min(1, dt * 14);

    // Jump buffering
    if (this.input.jumpJust) {
      p.jumpBufferTimer = 0.12;
    }

    // Cold brew flask heal (scaled by Morning Weather)
    const weather = getMorningWeather(this.seedKey);
    if (this.input.flaskJust && p.flasks > 0 && p.sipTimer <= 0 && p.hp < d.maxHp && p.dashTimer <= 0) {
      const healAmt = Math.round(d.flaskHeal * weather.flaskHealMult);
      p.flasks -= 1;
      this.flasksSipped += 1;
      p.sipTimer = 0.48;
      p.hp = Math.min(d.maxHp, p.hp + healAmt);
      if (cDef.jitterSurgePerk) {
        p.jitterSurgeTimer = 6.0;
        this.showToast('JITTER SURGE! +25% DMG');
      }
      sfx.playSip();
      this.spawnText(p.x + p.w / 2, p.y - 4, `+${healAmt}`, '#8fd8e8');
      this.emitHud();
    }

    if (p.sipTimer > 0) {
      p.sipTimer -= dt;
      if (Math.random() < 0.35) {
        this.spawnParticle(p.x + 6 + (Math.random() - 0.5) * 6, p.y + 2, (Math.random() - 0.5) * 8, -24, 2, '#d8f4fc', 0.45, -10, 'steam');
      }
    }

    // Stamina regen (Warm Cozy Patch drain scaled by LUC; Winter Blankets slows idle regen)
    const surgeRegenMult = p.jitterSurgeTimer > 0 ? 1.35 : 1.0;
    const idleMult = Math.abs(p.vx) < 8 ? weather.idleStaminaRegenMult : 1.0;
    if (p.inWarmPatch) {
      p.stamina = Math.max(0, p.stamina - 22 * d.warmPatchDrainScale * dt);
    } else if (p.staminaRegenDelay <= 0 && p.dashTimer <= 0 && p.slamPhase === 'none') {
      p.stamina = Math.min(d.maxStamina, p.stamina + d.staminaRegen * surgeRegenMult * idleMult * dt);
    }

    // Dash / dodge-roll with i-frames (LUC bonus capped +100ms, Heavy Textbook roll penalty if low HFT & FOC)
    if (this.input.dashJust && p.dashCooldown <= 0 && p.stamina >= d.dashCost && (p.grounded || p.airDashAvailable)) {
      if (this.input.left) p.facing = -1;
      else if (this.input.right) p.facing = 1;
      p.dashTimer = d.heavyRollPenalty ? DASH_DURATION * 1.18 : DASH_DURATION;
      p.dashCooldown = d.dashCooldown;
      p.invuln = Math.max(p.invuln, d.totalIframeSec);
      if (!p.grounded) p.airDashAvailable = false;
      p.stamina -= d.dashCost;
      p.staminaRegenDelay = 0.45;
      p.vy = 0;
      p.vx = p.facing * (d.heavyRollPenalty ? DASH_SPEED * 0.8 : DASH_SPEED);
      p.squashX = 1.28;
      p.squashY = 0.78;
      sfx.playDash();
    }

    // Weapon slash (Left/Right, Up, Downward Pogo)
    if (this.input.slashJust && p.slashCooldown <= 0 && p.dashTimer <= 0 && p.slamPhase === 'none' && p.stamina >= wDef.staminaCost) {
      if (this.input.left) p.facing = -1;
      else if (this.input.right) p.facing = 1;
      p.slashDir = resolveSlashDirection(p.facing, this.input.up, this.input.down, p.grounded);
      p.slashTimer = wDef.slashDuration;
      p.slashCooldown = wDef.slashCooldown;
      p.slashHitIds.clear();
      p.stamina -= wDef.staminaCost;
      p.staminaRegenDelay = 0.35;
      sfx.playSlash();
    }

    // Heavy slam (high stagger; Back-Bench Bruiser gains poise armor!)
    if (this.input.slamJust && p.slamCooldown <= 0 && p.slamPhase === 'none' && p.dashTimer <= 0 && p.stamina >= wDef.heavyStaminaCost) {
      p.slamPhase = 'windup';
      p.slamTimer = 0.16;
      p.slamCooldown = 0.55;
      p.slamHitIds.clear();
      p.stamina -= wDef.heavyStaminaCost;
      p.staminaRegenDelay = 0.55;
      p.vx *= 0.2;
      sfx.playTelegraph();
    }

    const dmgBoost = p.jitterSurgeTimer > 0 ? 1.25 : 1.0;

    // Active dash movement
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.facing * (d.heavyRollPenalty ? DASH_SPEED * 0.8 : DASH_SPEED);
      p.vy = 0;
      if (Math.random() < 0.75) {
        this.spawnAfterimage(p.x, p.y, p.facing);
      }
    } else if (p.slamPhase !== 'none') {
      p.slamTimer -= dt;
      if (p.slamPhase === 'windup' && p.slamTimer <= 0) {
        p.slamPhase = 'active';
        p.slamTimer = 0.14;
        sfx.playSlam();
        this.addTrauma(0.45);
        this.spawnBurst(p.x + p.w / 2 + p.facing * 12, p.y + p.h, wDef.arcColor, 10);
      } else if (p.slamPhase === 'active') {
        this.checkSlamHits(Math.round(d.slamDamage * dmgBoost), d.poiseBreak);
        if (p.slamTimer <= 0) {
          p.slamPhase = 'recovery';
          p.slamTimer = 0.14;
        }
      } else if (p.slamPhase === 'recovery' && p.slamTimer <= 0) {
        p.slamPhase = 'none';
      }
      p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
    } else {
      // Standard horizontal run with memory-foam / sipping slow (respects wallJumpLock)
      const moveInput = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
      if (p.wallJumpLock <= 0) {
        if (moveInput !== 0) p.facing = moveInput as -1 | 1;
        const slowFactor = (p.inMemoryFoam ? 0.58 : 1) * (p.sipTimer > 0 ? 0.45 : 1);
        const targetVx = moveInput * PLAYER_SPEED * slowFactor;
        const accel = moveInput !== 0 ? PLAYER_ACCEL : PLAYER_DECEL;
        if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + accel * dt);
        else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - accel * dt);
      }

      // Drop-through one-way / bridge platforms with Down + Jump
      if (p.grounded && this.input.down && this.input.jumpJust) {
        p.dropThroughTimer = 0.22;
        p.grounded = false;
        p.y += 3;
        p.vy = 60;
        p.jumpBufferTimer = 0;
      } else if (p.jumpBufferTimer > 0) {
        if (p.grounded || p.coyoteTimer > 0) {
          p.vy = JUMP_VY;
          p.grounded = false;
          p.coyoteTimer = 0;
          p.jumpBufferTimer = 0;
          p.squashX = 0.82;
          p.squashY = 1.24;
          sfx.playJump();
          this.spawnBurst(p.x + p.w / 2, p.y + p.h, '#e8e2d8', 5);
        } else if (p.wallSlideDir !== 0) {
          // Crisp Wall-Jump! Resets air-dash & double-jump
          p.vx = -p.wallSlideDir * WALL_JUMP_VX;
          p.vy = WALL_JUMP_VY;
          p.facing = (-p.wallSlideDir) as -1 | 1;
          p.wallJumpLock = 0.14;
          p.wallSlideDir = 0;
          p.airDashAvailable = true;
          p.doubleJumpAvailable = true;
          p.jumpBufferTimer = 0;
          p.squashX = 0.82;
          p.squashY = 1.22;
          sfx.playJump();
          this.spawnBurst(p.x + p.w / 2, p.y + p.h / 2, '#d6ccf5', 6);
        } else if (p.doubleJumpAvailable) {
          // Double jump with pillow-puff ring!
          p.vy = DOUBLE_JUMP_VY;
          p.doubleJumpAvailable = false;
          p.jumpBufferTimer = 0;
          p.squashX = 0.8;
          p.squashY = 1.26;
          sfx.playPillowBounce();
          for (let i = 0; i < 8; i++) {
            const ang = (Math.PI * 2 * i) / 8;
            this.spawnParticle(
              p.x + p.w / 2 + Math.cos(ang) * 4,
              p.y + p.h - 2,
              Math.cos(ang) * 48,
              Math.sin(ang) * 16 + 10,
              2,
              '#efe6ff',
              0.28,
              40,
              'dust'
            );
          }
        }
      }

      // Variable jump cut when releasing Jump early
      if (!this.input.jumpHeld && p.jumpHeldPrev && p.vy < -105) {
        p.vy *= 0.52;
      }
      p.jumpHeldPrev = this.input.jumpHeld;

      // Apex hang-time for crisp, forgiving platforming feel
      const gravScale = !p.grounded && Math.abs(p.vy) < 48 ? 0.62 : 1.0;
      p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * gravScale * dt);
      if (p.wallSlideDir !== 0 && p.vy > MAX_WALL_SLIDE) {
        p.vy = MAX_WALL_SLIDE;
        if (Math.random() < 0.25) {
          this.spawnParticle(p.wallSlideDir === 1 ? p.x + p.w : p.x, p.y + 8, 0, -10, 2, '#dcd2f5', 0.25, 0, 'dust');
        }
      }
    }

    // Active slash hit detection
    if (p.slashTimer > 0) {
      p.slashTimer -= dt;
      const baseSlash = p.slashDir === 'down' ? d.pogoDamage : d.slashDamage;
      this.checkSlashHits(Math.round(baseSlash * dmgBoost), room, d.poiseBreak);
    }

    // Move & collide against platforms
    const wasGrounded = p.grounded;
    p.x += p.vx * dt;
    p.x = Math.max(0, Math.min(INTERNAL_WIDTH - p.w, p.x));
    const hitWallDir = this.resolveHorizontalSolid(p, room);

    p.y += p.vy * dt;
    p.grounded = false;
    p.inMemoryFoam = false;
    p.inWarmPatch = false;
    this.resolveVerticalPlatforms(p, room, wasGrounded);

    // Temporary Daily Demon warm stamina-drain patch on the arena floor
    if (
      this.tempWarmPatch &&
      this.tempWarmPatch.life > 0 &&
      p.grounded &&
      p.y + p.h >= 216 &&
      p.x + p.w > this.tempWarmPatch.x &&
      p.x < this.tempWarmPatch.x + this.tempWarmPatch.w
    ) {
      p.inWarmPatch = true;
    }

    // Wall-slide check (touching solid wall mid-air while moving toward it or falling)
    if (!p.grounded && p.vy > -10 && hitWallDir !== 0 && ((hitWallDir === 1 && this.input.right) || (hitWallDir === -1 && this.input.left))) {
      p.wallSlideDir = hitWallDir;
    } else if (!p.grounded && p.vy > 0) {
      // Check 1px probe for continuous slide
      p.wallSlideDir = this.detectAdjacentWall(p, room);
      if (p.wallSlideDir === 1 && !this.input.right) p.wallSlideDir = 0;
      if (p.wallSlideDir === -1 && !this.input.left) p.wallSlideDir = 0;
    } else {
      p.wallSlideDir = 0;
    }

    // Coyote timer refresh
    if (wasGrounded && !p.grounded && p.vy >= 0) {
      p.coyoteTimer = 0.12;
    }
    if (p.grounded) {
      p.airDashAvailable = true;
      p.doubleJumpAvailable = true;
      p.wallSlideDir = 0;
      p.coyoteTimer = 0;
    }

    // Update flowing scarf trail points behind student
    if (p.scarfPoints.length > 0) {
      p.scarfPoints[0].x = p.x + p.w / 2 - p.facing * 3;
      p.scarfPoints[0].y = p.y + 8;
      for (let i = 1; i < p.scarfPoints.length; i++) {
        const prev = p.scarfPoints[i - 1];
        const cur = p.scarfPoints[i];
        const targetX = prev.x - p.facing * 2.6 + Math.sin(this.time * 7 + i) * 0.6;
        const targetY = prev.y + 0.9 + Math.cos(this.time * 5 + i) * 0.4;
        cur.x += (targetX - cur.x) * Math.min(1, dt * 18);
        cur.y += (targetY - cur.y) * Math.min(1, dt * 18);
      }
    }

    // Walk animation synced to distance traveled
    if (p.grounded && Math.abs(p.vx) > 12) {
      p.runCycle += Math.abs(p.vx) * dt * 0.085;
      p.idleTime = 0;
    } else {
      p.idleTime += dt;
    }

    // Mattress coil spring collisions
    for (const s of room.springs) {
      if (rectsOverlap(p, s) && p.vy >= -40) {
        p.vy = s.vy;
        p.grounded = false;
        p.airDashAvailable = true;
        p.squashX = 0.78;
        p.squashY = 1.28;
        this.springCompress[s.id] = 1;
        sfx.playSpring();
        this.spawnBurst(s.x + s.w / 2, s.y, '#ffe0b3', 6);
      }
    }

    // Safety floor clamp
    if (p.y > INTERNAL_HEIGHT + 40) {
      p.y = 180;
      p.x = 240;
      p.vy = 0;
    }
  }

  private resolveHorizontalSolid(ent: { x: number; y: number; w: number; h: number; vx: number }, room: RoomDef): -1 | 0 | 1 {
    let hitDir: -1 | 0 | 1 = 0;
    for (const plat of room.platforms) {
      if (plat.requiresFlag && !this.flags[plat.requiresFlag]) continue;
      if (plat.kind !== 'solid' && plat.kind !== 'headboard' && plat.kind !== 'duvet' && plat.kind !== 'memoryfoam' && plat.kind !== 'warmpatch') continue;
      if (rectsOverlap(ent, plat)) {
        if (ent.vx > 0) {
          ent.x = plat.x - ent.w;
          hitDir = 1;
        } else if (ent.vx < 0) {
          ent.x = plat.x + plat.w;
          hitDir = -1;
        }
        ent.vx = 0;
      }
    }
    return hitDir;
  }

  private detectAdjacentWall(p: PlayerState, room: RoomDef): -1 | 0 | 1 {
    const rightProbe = { x: p.x + p.w, y: p.y + 2, w: 2, h: p.h - 4 };
    const leftProbe = { x: p.x - 2, y: p.y + 2, w: 2, h: p.h - 4 };
    for (const plat of room.platforms) {
      if (plat.requiresFlag && !this.flags[plat.requiresFlag]) continue;
      if (plat.kind !== 'solid' && plat.kind !== 'headboard' && plat.kind !== 'duvet' && plat.kind !== 'memoryfoam' && plat.kind !== 'warmpatch') continue;
      if (plat.h < 22) continue;
      if (rectsOverlap(rightProbe, plat)) return 1;
      if (rectsOverlap(leftProbe, plat)) return -1;
    }
    return 0;
  }

  private resolveVerticalPlatforms(p: PlayerState, room: RoomDef, wasGrounded: boolean): void {
    for (const plat of room.platforms) {
      if (plat.requiresFlag && !this.flags[plat.requiresFlag]) continue;
      if (!rectsOverlap(p, plat)) continue;

      const isSolid = plat.kind === 'solid' || plat.kind === 'headboard' || plat.kind === 'duvet' || plat.kind === 'memoryfoam' || plat.kind === 'warmpatch';
      if (!isSolid && p.dropThroughTimer > 0) continue;
      const prevBottom = p.y + p.h - p.vy * FIXED_DT;

      if (p.vy >= 0 && (isSolid || prevBottom <= plat.y + 8)) {
        p.y = plat.y - p.h;
        if (!wasGrounded && p.vy > 110) {
          if (plat.kind === 'pillow') {
            this.pillowCompress[plat.id] = 1;
            sfx.playPillowBounce();
            if (this.input.jumpHeld) {
              p.vy = -305;
              p.doubleJumpAvailable = true;
              p.squashX = 0.8;
              p.squashY = 1.24;
              continue;
            }
          } else {
            sfx.playLand();
          }
          p.squashX = 1.22;
          p.squashY = 0.78;
        }
        p.vy = 0;
        p.grounded = true;
        if (plat.kind === 'memoryfoam') p.inMemoryFoam = true;
        if (plat.kind === 'warmpatch') p.inWarmPatch = true;
      } else if (isSolid && p.vy < 0 && p.y - p.vy * FIXED_DT >= plat.y + plat.h - 8) {
        p.y = plat.y + plat.h;
        p.vy = 0;
      }
    }
  }

  private checkSlashHits(damage: number, room: RoomDef, poiseBreak = 16): void {
    const p = this.player;
    const hitbox = getSlashHitbox(p, p.slashDir);
    let didPogo = false;

    // Hit enemies
    for (const e of this.enemies) {
      if (e.hp <= 0 || p.slashHitIds.has(e.id)) continue;
      if (rectsOverlap(hitbox, e)) {
        p.slashHitIds.add(e.id);
        this.damageEnemy(e, damage, p.facing * 120, -90, poiseBreak >= 28, poiseBreak);
        if (p.slashDir === 'down') didPogo = true;
      }
    }

    // Hit boss
    if (this.boss && this.boss.hp > 0 && !p.slashHitIds.has('boss')) {
      if (rectsOverlap(hitbox, this.boss)) {
        p.slashHitIds.add('boss');
        this.damageBoss(this.boss, damage, poiseBreak >= 28);
        if (p.slashDir === 'down') didPogo = true;
      }
    }

    // Hit Sleep Shade (reclaim Slumber)
    if (this.sleepShade && this.sleepShade.roomId === room.id && !p.slashHitIds.has('shade')) {
      const shadeRect = { x: this.sleepShade.x, y: this.sleepShade.y, w: 14, h: 18 };
      if (rectsOverlap(hitbox, shadeRect)) {
        p.slashHitIds.add('shade');
        this.reclaimSleepShade();
        if (p.slashDir === 'down') didPogo = true;
      }
    }

    // Pogo off floating Zzz orbs / Snooze orbs
    if (p.slashDir === 'down') {
      for (const pr of this.projectiles) {
        if (!pr.active || (pr.kind !== 'zzz' && pr.kind !== 'snoozeOrb')) continue;
        const r = { x: pr.x - pr.radius, y: pr.y - pr.radius, w: pr.radius * 2, h: pr.radius * 2 };
        if (rectsOverlap(hitbox, r)) {
          pr.active = false;
          this.spawnBurst(pr.x, pr.y, '#d2c2ff', 8);
          didPogo = true;
        }
      }
      // Pogo off mattress coil springs
      for (const s of room.springs) {
        if (rectsOverlap(hitbox, s)) {
          this.springCompress[s.id] = 1;
          didPogo = true;
        }
      }
    }

    // Slash opens unopened secret chests!
    if (room.chests) {
      for (const ch of room.chests) {
        if (this.openedChests.has(ch.id) || p.slashHitIds.has(ch.id)) continue;
        const chRect = { x: ch.x - 10, y: ch.y - 16, w: 20, h: 16 };
        if (rectsOverlap(hitbox, chRect)) {
          p.slashHitIds.add(ch.id);
          this.openChest(ch);
          if (p.slashDir === 'down') didPogo = true;
        }
      }
    }

    if (didPogo) {
      p.vy = POGO_VY;
      p.airDashAvailable = true;
      p.doubleJumpAvailable = true;
      p.grounded = false;
      p.squashX = 0.8;
      p.squashY = 1.24;
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
      sfx.playPogo();
    }
  }

  private checkSlamHits(damage: number, poiseBreak = 24): void {
    const p = this.player;
    const hitbox = getSlamHitbox(p, p.facing);

    for (const e of this.enemies) {
      if (e.hp <= 0 || p.slamHitIds.has(e.id)) continue;
      if (rectsOverlap(hitbox, e)) {
        p.slamHitIds.add(e.id);
        this.damageEnemy(e, damage, p.facing * 200, -160, true, poiseBreak);
      }
    }

    if (this.boss && this.boss.hp > 0 && !p.slamHitIds.has('boss')) {
      if (rectsOverlap(hitbox, this.boss)) {
        p.slamHitIds.add('boss');
        this.damageBoss(this.boss, damage, true);
      }
    }
  }

  private damageEnemy(
    e: ActiveEnemy,
    rawDmg: number,
    kbX: number,
    kbY: number,
    heavy: boolean,
    poiseBreak = 16
  ): void {
    if (rawDmg > this.peakSingleHit) this.peakSingleHit = rawDmg;
    e.hp -= rawDmg;
    e.hitFlash = 0.1;
    e.vx = kbX;
    e.vy = kbY;
    e.squashX = 1.28;
    e.squashY = 0.72;
    this.spawnText(e.x + e.w / 2, e.y - 4, `${rawDmg}`, heavy ? '#ffd978' : '#ffffff');
    this.spawnBurst(e.x + e.w / 2, e.y + e.h / 2, '#d2c2ff', heavy ? 14 : 7);

    if (e.hp <= 0) {
      e.koTimer = 0.35;
      this.hitstopTimer = 0.06;
      this.addTrauma(0.45);
      sfx.playKill();
      this.spawnSlumberMotes(e.x + e.w / 2, e.y + e.h / 2, e.slumberReward);
    } else {
      if (heavy) {
        this.hitstopTimer = 0.055;
        this.addTrauma(0.38);
      } else {
        this.hitstopTimer = 0.03;
        this.addTrauma(0.18);
      }
      if (heavy || poiseBreak >= 30) {
        e.state = 'recover';
        e.stateTimer = Math.min(1.1, 0.48 + poiseBreak * 0.01);
      }
      sfx.playHit();
    }
  }

  private damageBoss(b: ActiveBoss, rawDmg: number, heavy: boolean): void {
    const finalDmg = Math.max(4, Math.round(rawDmg * b.armorMultiplier));
    if (finalDmg > this.peakSingleHit) this.peakSingleHit = finalDmg;
    b.hp = Math.max(0, b.hp - finalDmg);
    b.hitFlash = 0.1;
    this.spawnText(b.x + b.w / 2 + (Math.random() - 0.5) * 14, b.y + 4, `${finalDmg}`, heavy ? '#ffd978' : '#ffffff');
    this.spawnBurst(b.x + b.w / 2, b.y + b.h / 2, heavy ? '#ffd978' : '#d2c2ff', heavy ? 14 : 7);
    this.hitstopTimer = heavy ? 0.06 : 0.04;
    this.addTrauma(heavy ? 0.42 : 0.2);

    // Multi-phase triggers
    if (b.kind === 'bolster' && b.phase === 1 && b.hp > 0 && b.hp <= b.maxHp * 0.55) {
      b.phase = 2;
      this.hitstopTimer = 0.07;
      this.addTrauma(0.6);
      sfx.playAlarm();
      this.spawnBurst(b.x + b.w / 2, b.y + b.h / 2, '#ff8b54', 18);
      this.showToast('SIR BOLSTER ENRAGED — PHASE 2');
    } else if (b.kind === 'quilt' && b.phase === 1 && b.hp > 0 && b.hp <= b.maxHp * 0.55) {
      b.phase = 2;
      this.hitstopTimer = 0.07;
      this.addTrauma(0.6);
      sfx.playAlarm();
      this.spawnBurst(b.x + b.w / 2, b.y + b.h / 2, '#7ce0f2', 18);
      this.showToast('LADY QUILT UNRAVELS — PHASE 2');
    } else if (b.kind === 'bellkeeper') {
      if (b.phase === 1 && b.hp > 0 && b.hp <= b.maxHp * 0.65) {
        b.phase = 2;
        this.hitstopTimer = 0.08;
        this.addTrauma(0.65);
        sfx.playAlarm();
        this.spawnBurst(b.x + b.w / 2, b.y + b.h / 2, '#ffd978', 20);
        this.showToast('MIDNIGHT BELLKEEPER — PHASE 2');
      } else if (b.phase === 2 && b.hp > 0 && b.hp <= b.maxHp * 0.3) {
        b.phase = 3;
        this.hitstopTimer = 0.1;
        this.addTrauma(0.85);
        sfx.playAlarm();
        this.spawnBurst(b.x + b.w / 2, b.y + b.h / 2, '#ff8b54', 24);
        this.showToast('SEVENTH CHIME — PHASE 3');
      }
    } else if (b.kind === 'duchess') {
      if (b.phase === 1 && b.hp > 0 && b.hp <= b.maxHp * 0.65) {
        b.phase = 2;
        this.hitstopTimer = 0.08;
        this.addTrauma(0.65);
        sfx.playAlarm();
        this.spawnBurst(b.x + b.w / 2, b.y + b.h / 2, '#ff5e95', 20);
        this.showToast('DUCHESS VELVET — PHASE 2');
      } else if (b.phase === 2 && b.hp > 0 && b.hp <= b.maxHp * 0.3) {
        b.phase = 3;
        this.hitstopTimer = 0.1;
        this.addTrauma(0.85);
        sfx.playAlarm();
        this.spawnBurst(b.x + b.w / 2, b.y + b.h / 2, '#ff94bd', 24);
        this.showToast('ECLIPSE OVERDRIVE — PHASE 3');
      }
    } else if (b.kind === 'slumber') {
      if (b.phase === 1 && b.hp > 0 && b.hp <= b.maxHp * 0.65) {
        b.phase = 2;
        this.hitstopTimer = 0.08;
        this.addTrauma(0.65);
        sfx.playAlarm();
        this.showToast('SECOND SNOOZE — PHASE 2');
      } else if (b.phase === 2 && b.hp > 0 && b.hp <= b.maxHp * 0.3) {
        b.phase = 3;
        this.hitstopTimer = 0.1;
        this.addTrauma(0.85);
        sfx.playAlarm();
        this.spawnBurst(b.x + b.w / 2, b.y + b.h / 2, '#ff5468', 24);
        this.showToast('REM OVERDRIVE — PHASE 3');
      }
    }

    if (b.hp <= 0) {
      this.handleBossDefeat(b);
    } else {
      sfx.playHit();
    }
    this.emitHud();
  }

  private handleBossDefeat(b: ActiveBoss): void {
    b.koTimer = 0.85;
    this.flags[b.flagOnDefeat] = true;
    this.hitstopTimer = 0.08;
    this.addTrauma(0.8);
    for (const pr of this.projectiles) pr.active = false;
    this.spawnBurst(b.x + b.w / 2, b.y + b.h / 2, '#ffd978', 28);

    if (b.kind === 'bolster') {
      this.flags.curtainSwitch = true;
      this.spawnSlumberMotes(b.x + b.w / 2, b.y + b.h / 2, 120);
      sfx.playBossDefeat();
      this.showToast('SIR BOLSTER FELLED · CURTAIN SWITCH LIT');
    } else if (b.kind === 'quilt') {
      this.flags.alarmSwitch = true;
      this.spawnSlumberMotes(b.x + b.w / 2, b.y + b.h / 2, 140);
      sfx.playBossDefeat();
      this.showToast('LADY QUILT FELLED · ALARM SWITCH LIT');
    } else if (b.kind === 'bellkeeper') {
      this.flags.catacombShortcut = true;
      this.spawnSlumberMotes(b.x + b.w / 2, b.y + b.h / 2, 220);
      sfx.playBossDefeat();
      this.showToast('MIDNIGHT BELLKEEPER FELLED · +220 SLUMBER');
    } else if (b.kind === 'duchess') {
      this.spawnSlumberMotes(b.x + b.w / 2, b.y + b.h / 2, 240);
      sfx.playBossDefeat();
      this.showToast('DUCHESS VELVET FELLED · +240 SLUMBER');
    } else if (b.kind === 'slumber') {
      const cDef = getClassDef(this.classId);
      const wDef = getWeaponDef(this.equippedWeapon);
      const level = computeCharacterLevel(this.stats, cDef);
      const weather = getMorningWeather(this.seedKey);
      const demon = generateDailyDemon(this.seedKey);
      this.addSlumber(300);
      sfx.playVictory();
      this.mode = 'victory';
      this.victoryTimer = 0;

      const snapshot = createBuildSnapshot({
        classId: this.classId,
        weaponId: this.equippedWeapon,
        stats: this.stats,
        switchesPulled: countSwitchesLit(this.flags),
        flaskLeft: this.player.flasks,
      });
      const badges = evaluateRunBadges({
        wakeMinutes: this.clockMinutes,
        clockGoalMinutes: weather.clockGoalMinutes,
        shockwaveHits: this.shockwaveHits,
        deaths: this.snoozes,
        greedOrbs: this.greedOrbsTouched,
        flasksSipped: this.flasksSipped,
        peakHit: this.peakSingleHit,
        level,
      });
      const updatedProfile = recordPlayerRun(
        {
          seedKey: this.seedKey,
          alias: loadLocalProfile().alias || 'Sleeper',
          wakeMinutes: this.clockMinutes,
          wakeTime: formatClockTime(this.clockMinutes),
          peakHit: this.peakSingleHit,
          damageTaken: this.totalDamageTaken,
          deaths: this.snoozes,
          greedOrbs: this.greedOrbsTouched,
          shockwaveHits: this.shockwaveHits,
          flasksSipped: this.flasksSipped,
          badges,
          snapshot,
          cleared: true,
        },
        this.dailyMode === 'today' && this.seedKey === getTodayDateKey()
      );
      this.dailyStreak = updatedProfile.streak;
      const savedRun = updatedProfile.history[0] ?? null;
      this.lastRunRecord = savedRun;
      const cohort = generateDailyCohort(this.seedKey, 120);
      const pct = savedRun ? computePercentile(savedRun, cohort, 'fastest') : undefined;

      this.victoryStats = {
        clockTime: formatClockTime(this.clockMinutes),
        snoozes: this.snoozes,
        bossesDefeated: countBossesDefeated(this.flags),
        totalSlumberEarned: this.totalSlumberEarned,
        clearSwitches: countSwitchesLit(this.flags),
        classId: this.classId,
        className: cDef.name,
        weaponId: this.equippedWeapon,
        weaponName: wDef.name,
        level,
        stats: { ...this.stats },
        buildTag: getBuildTag(this.stats, wDef, level),
        peakSingleHit: this.peakSingleHit,
        totalDamageTaken: this.totalDamageTaken,
        seedKey: this.seedKey,
        demonName: demon.fullName,
        weatherName: weather.name,
        badges,
        percentile: pct,
        runId: savedRun?.id,
      };
      this.syncBodyState();
    }
    this.saveToStorage();
    this.emitHud();
  }

  private damagePlayer(dmg: number, sourceX: number): void {
    const p = this.player;
    if (p.invuln > 0 || this.mode !== 'playing') return;
    const cDef = getClassDef(this.classId);
    const hasPoiseArmor = cDef.heavyPoiseArmor && p.slamPhase !== 'none';
    const appliedDmg = hasPoiseArmor ? Math.max(1, Math.round(dmg * 0.65)) : dmg;
    p.hp = Math.max(0, p.hp - appliedDmg);
    this.totalDamageTaken += appliedDmg;
    p.hitFlash = 0.14;
    p.invuln = 0.85;
    if (!hasPoiseArmor) {
      p.dashTimer = 0;
      p.slamPhase = 'none';
      const dir = p.x + p.w / 2 >= sourceX ? 1 : -1;
      p.vx = dir * 135;
      p.vy = -120;
    }
    this.hitstopTimer = 0.055;
    this.addTrauma(0.55);
    sfx.playHurt();
    this.spawnText(p.x + p.w / 2, p.y - 4, `-${appliedDmg}`, '#ff8a95');
    this.spawnBurst(p.x + p.w / 2, p.y + p.h / 2, '#ff8a95', 10);

    if (p.hp <= 0) {
      this.triggerSnoozeDeath();
    }
    this.emitHud();
  }

  private triggerSnoozeDeath(): void {
    sfx.playSnooze();
    this.snoozes += 1;
    this.clockMinutes = advanceClockOnSnooze(this.clockMinutes);
    if (this.slumber > 0) {
      this.sleepShade = {
        roomId: this.roomId,
        x: Math.max(30, Math.min(INTERNAL_WIDTH - 40, this.player.x)),
        y: Math.max(40, Math.min(200, this.player.y)),
        slumber: this.slumber,
        hp: 40,
        maxHp: 40,
      };
      this.slumber = 0;
    }
    this.mode = 'snoozed';
    this.snoozeTimer = 1.9;
    this.saveToStorage();
    this.emitHud();
  }

  private reclaimSleepShade(): void {
    if (!this.sleepShade) return;
    const recovered = this.sleepShade.slumber;
    this.slumber += recovered;
    this.spawnBurst(this.sleepShade.x + 6, this.sleepShade.y + 8, '#c9b8f5', 18);
    this.spawnText(this.sleepShade.x + 6, this.sleepShade.y - 4, `+${recovered} SLUMBER`, '#c9b8f5');
    this.sleepShade = null;
    sfx.playSwitch();
    this.showToast(`RECLAIMED ${recovered} SLUMBER`);
    this.saveToStorage();
    this.emitHud();
  }

  private updateSleepShadeInteraction(): void {
    if (!this.sleepShade || this.sleepShade.roomId !== this.roomId) return;
    const shadeRect = { x: this.sleepShade.x, y: this.sleepShade.y, w: 14, h: 18 };
    if (rectsOverlap(this.player, shadeRect)) {
      this.reclaimSleepShade();
    }
  }

  private updateEnemies(dt: number, room: RoomDef): void {
    const p = this.player;
    const px = p.x + p.w / 2;
    const py = p.y + p.h / 2;

    for (const e of this.enemies) {
      e.animTime += dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.squashX += (1 - e.squashX) * Math.min(1, dt * 10);
      e.squashY += (1 - e.squashY) * Math.min(1, dt * 10);

      if (e.hp <= 0) {
        e.koTimer = Math.max(0, e.koTimer - dt);
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vy += GRAVITY * dt;
        continue;
      }

      const ex = e.x + e.w / 2;
      const ey = e.y + e.h / 2;
      const dx = px - ex;
      const dy = py - ey;
      const dist = Math.hypot(dx, dy);

      if (e.kind === 'blob') {
        e.stateTimer -= dt;
        e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
        if (e.state === 'idle' && e.stateTimer <= 0 && dist < 170) {
          e.facing = dx >= 0 ? 1 : -1;
          e.state = 'telegraph';
          e.stateTimer = 0.42;
          e.vx = 0;
          e.squashX = 1.25;
          e.squashY = 0.72;
        } else if (e.state === 'telegraph' && e.stateTimer <= 0) {
          e.state = 'hop';
          e.vx = e.facing * 82;
          e.vy = -180;
          e.stateTimer = 0.8;
          e.squashX = 0.8;
          e.squashY = 1.22;
        } else if (e.state === 'hop' && e.grounded) {
          e.vx *= 0.8;
          e.state = 'idle';
          e.stateTimer = 0.9;
        } else if (e.state === 'recover' && e.stateTimer <= 0) {
          e.state = 'idle';
          e.stateTimer = 0.5;
        } else if (e.state === 'idle') {
          e.vx *= 0.85;
        }
      } else if (e.kind === 'wraith') {
        e.stateTimer -= dt;
        e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
        if (e.state === 'idle' && e.stateTimer <= 0 && dist < 155) {
          e.facing = dx >= 0 ? 1 : -1;
          e.state = 'telegraph';
          e.stateTimer = 0.48;
          e.vx = 0;
          sfx.playTelegraph();
        } else if (e.state === 'telegraph' && e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.34;
          e.vx = e.facing * 175;
        } else if (e.state === 'attack' && e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.7;
          e.vx = 0;
        } else if (e.state === 'recover' && e.stateTimer <= 0) {
          e.state = 'idle';
          e.stateTimer = 0.6;
        }
      } else if (e.kind === 'imp') {
        // Floating ranged Zzz shooter
        e.stateTimer -= dt;
        e.y += Math.sin(e.animTime * 2.8) * 16 * dt;
        e.x += Math.cos(e.animTime * 1.4) * 20 * dt;
        e.facing = dx >= 0 ? 1 : -1;
        if (e.stateTimer <= 0 && dist < 210) {
          e.stateTimer = 2.1;
          const speed = 78;
          const len = Math.max(1, Math.hypot(dx, dy));
          this.spawnProjectile('zzz', ex, ey, (dx / len) * speed, (dy / len) * speed, 6, 3.6, e.touchDamage);
        }
      } else if (e.kind === 'knot') {
        // Jittery erratic quick lunge ball
        e.stateTimer -= dt;
        e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
        if (e.state === 'idle' && e.stateTimer <= 0) {
          e.facing = dx >= 0 ? 1 : -1;
          e.state = 'telegraph';
          e.stateTimer = 0.28;
          e.vx = 0;
        } else if (e.state === 'telegraph' && e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.26;
          e.vx = e.facing * 165;
          e.vy = -125;
        } else if ((e.state === 'attack' || e.state === 'recover') && e.stateTimer <= 0) {
          e.state = 'idle';
          e.stateTimer = 0.5 + Math.random() * 0.4;
          e.vx *= 0.5;
        }
      } else if (e.kind === 'doomscroll') {
        // Floating cyan phone ring pulser
        e.stateTimer -= dt;
        e.y += Math.sin(e.animTime * 2.1) * 10 * dt;
        e.facing = dx >= 0 ? 1 : -1;
        if (e.state === 'idle' && e.stateTimer <= 0 && dist < 190) {
          e.state = 'telegraph';
          e.stateTimer = 0.45;
          sfx.playTelegraph();
        } else if (e.state === 'telegraph' && e.stateTimer <= 0) {
          this.spawnProjectile('ring', ex + e.facing * 6, ey, 0, 0, 8, 1.35, e.touchDamage, 95);
          e.state = 'idle';
          e.stateTimer = 2.0;
        }
      } else if (e.kind === 'snore_beetle') {
        // Armored charging beetle (Hollow Knight Husk/Beetle inspired)
        e.stateTimer -= dt;
        e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
        if (e.state === 'idle' && e.stateTimer <= 0) {
          e.facing = dx >= 0 ? 1 : -1;
          if (dist < 165 && Math.abs(dy) < 48) {
            e.state = 'telegraph';
            e.stateTimer = 0.48;
            e.vx = 0;
            e.squashX = 1.28;
            e.squashY = 0.72;
            sfx.playTelegraph();
          } else {
            e.vx = e.facing * 24;
            e.stateTimer = 0.8;
          }
        } else if (e.state === 'telegraph' && e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.52;
          e.vx = e.facing * 188;
        } else if (e.state === 'attack' && e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.7;
          e.vx = 0;
        } else if (e.state === 'recover' && e.stateTimer <= 0) {
          e.state = 'idle';
          e.stateTimer = 0.75;
        }
      } else if (e.kind === 'moth_lantern') {
        // Flying luminous lantern moth firing 3-way fanned dreamMotes
        e.stateTimer -= dt;
        e.y += Math.sin(e.animTime * 3.1) * 20 * dt;
        e.x += Math.cos(e.animTime * 1.6) * 24 * dt;
        e.facing = dx >= 0 ? 1 : -1;
        if (e.state === 'idle' && e.stateTimer <= 0 && dist < 210) {
          e.state = 'telegraph';
          e.stateTimer = 0.42;
          sfx.playTelegraph();
        } else if (e.state === 'telegraph' && e.stateTimer <= 0) {
          const baseAng = Math.atan2(dy, dx);
          for (const spread of [-0.34, 0, 0.34]) {
            const ang = baseAng + spread;
            this.spawnProjectile('dreamMote', ex, ey, Math.cos(ang) * 98, Math.sin(ang) * 98, 4, 2.8, e.touchDamage);
          }
          e.state = 'idle';
          e.stateTimer = 2.15;
        }
      } else if (e.kind === 'tassel_spitter') {
        // Ground turret lobbing arcing cotton globs with gravity
        e.stateTimer -= dt;
        e.vy = Math.min(MAX_FALL, e.vy + GRAVITY * dt);
        e.facing = dx >= 0 ? 1 : -1;
        if (e.state === 'idle' && e.stateTimer <= 0 && dist < 220) {
          e.state = 'telegraph';
          e.stateTimer = 0.4;
          e.squashX = 1.24;
          e.squashY = 0.76;
          sfx.playTelegraph();
        } else if (e.state === 'telegraph' && e.stateTimer <= 0) {
          const lobVx = Math.max(-130, Math.min(130, dx * 0.95));
          this.spawnProjectile('cottonGlob', ex, ey - 4, lobVx, -175, 5, 3.0, e.touchDamage, 0, 320);
          e.state = 'idle';
          e.stateTimer = 1.95;
        }
      } else if (e.kind === 'alarm_drone') {
        // Flying chime-dasher drone
        e.stateTimer -= dt;
        if (e.state === 'idle') {
          e.y += Math.sin(e.animTime * 4) * 18 * dt;
          e.x += Math.cos(e.animTime * 2) * 16 * dt;
          e.facing = dx >= 0 ? 1 : -1;
          if (e.stateTimer <= 0 && dist < 190) {
            e.state = 'telegraph';
            e.stateTimer = 0.42;
            const len = Math.max(1, Math.hypot(dx, dy));
            e.dirX = dx / len;
            e.dirY = dy / len;
            sfx.playAlarm();
          }
        } else if (e.state === 'telegraph' && e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.38;
          e.vx = e.dirX * 195;
          e.vy = e.dirY * 195;
        } else if (e.state === 'attack') {
          e.y += e.vy * dt;
          if (e.stateTimer <= 0) {
            e.state = 'recover';
            e.stateTimer = 0.7;
            e.vx *= 0.25;
            e.vy = 0;
          }
        } else if (e.state === 'recover' && e.stateTimer <= 0) {
          e.state = 'idle';
          e.stateTimer = 0.95;
        }
      }

      // Enemy movement & floor clamping
      e.x += e.vx * dt;
      e.x = Math.max(e.patrolMinX, Math.min(e.patrolMaxX, e.x));
      if (e.kind !== 'imp' && e.kind !== 'doomscroll' && e.kind !== 'moth_lantern' && e.kind !== 'alarm_drone') {
        e.y += e.vy * dt;
        e.grounded = false;
        for (const plat of room.platforms) {
          if (plat.requiresFlag && !this.flags[plat.requiresFlag]) continue;
          if (!rectsOverlap(e, plat)) continue;
          if (e.vy >= 0 && e.y + e.h - e.vy * dt <= plat.y + 10) {
            e.y = plat.y - e.h;
            e.vy = 0;
            e.grounded = true;
          }
        }
      } else {
        e.y = Math.max(28, Math.min(208, e.y));
      }

      // Touch damage
      if (rectsOverlap(p, e)) {
        this.damagePlayer(e.touchDamage, ex);
      }
    }
  }

  private updateBoss(dt: number, room: RoomDef): void {
    const b = this.boss;
    if (!b) return;
    b.animTime += dt;
    b.hitFlash = Math.max(0, b.hitFlash - dt);
    if (b.ghostHp > b.hp) b.ghostHp = Math.max(b.hp, b.ghostHp - dt * 60);

    if (b.hp <= 0) {
      b.koTimer = Math.max(0, b.koTimer - dt);
      b.showReticle = false;
      return;
    }

    const p = this.player;
    const px = p.x + p.w / 2;
    const py = p.y + p.h / 2;
    const bx = b.x + b.w / 2;
    const by = b.y + b.h / 2;
    const cadence = b.phase === 3 ? 0.58 : b.phase === 2 ? 0.74 : 1.0;

    b.stateTimer -= dt;

    if (b.kind === 'bolster') {
      b.vy = Math.min(MAX_FALL, b.vy + GRAVITY * dt);
      if (b.state === 'idle' && b.stateTimer <= 0) {
        b.showReticle = false;
        b.facing = px >= bx ? 1 : -1;
        b.patternIndex = (b.patternIndex + 1) % 4;
        if (b.patternIndex === 0) {
          // Lance Charge
          b.state = 'windup';
          b.stateTimer = 0.44 * cadence;
          b.targetX = px;
          sfx.playTelegraph();
        } else if (b.patternIndex === 1) {
          // Vacuum Vortex + shockwave
          b.state = 'pull';
          b.stateTimer = 0.85 * cadence;
          sfx.playTelegraph();
        } else if (b.patternIndex === 2) {
          // Meteor Body-Slam with ground target reticle!
          b.state = 'leap';
          b.stateTimer = 1.05;
          b.comboCount = b.phase >= 2 ? 3 : 1;
          b.targetX = Math.max(54, Math.min(INTERNAL_WIDTH - 54, px));
          b.showReticle = true;
          b.vx = Math.max(-240, Math.min(240, (b.targetX - bx) * 2.1));
          b.vy = -345;
          sfx.playSpring();
        } else {
          // Arcing Pillow Barrage!
          b.state = 'barrage';
          b.stateTimer = 0.35;
          const count = b.phase >= 2 ? 5 : 3;
          for (let i = 0; i < count; i++) {
            const spread = (i - (count - 1) / 2) * 58;
            this.spawnProjectile('pillow', bx, by - 14, spread + (px - bx) * 0.4, -220 - Math.abs(spread) * 0.25, 7, 3.2, 15, 0, 390);
          }
          sfx.playPillowBounce();
        }
      } else if (b.state === 'windup' && b.stateTimer <= 0) {
        b.state = 'attack';
        b.stateTimer = 0.38;
        b.vx = b.facing * (b.phase >= 2 ? 275 : 225);
        sfx.playSlam();
      } else if (b.state === 'attack' && b.stateTimer <= 0) {
        b.vx = 0;
        b.state = 'idle';
        b.stateTimer = 0.72 * cadence;
      } else if (b.state === 'pull') {
        const pullDir = bx >= px ? 1 : -1;
        const resist = this.getDerived6().gravityPullResist;
        const weatherPull = getMorningWeather(this.seedKey).gravityPullMult;
        p.x += pullDir * (b.phase >= 2 ? 82 : 64) * weatherPull * (1 - resist) * dt;
        if (Math.random() < 0.38) this.spawnParticle(px, py, pullDir * 45, (Math.random() - 0.5) * 14, 2, '#f5d6e0', 0.3, 0, 'dust');
        if (b.stateTimer <= 0) {
          this.spawnProjectile('shockwave', bx - 22, 224, -185, 0, 8, 1.5, 16);
          this.spawnProjectile('shockwave', bx + 22, 224, 185, 0, 8, 1.5, 16);
          sfx.playSlam();
          b.state = 'idle';
          b.stateTimer = 0.65 * cadence;
        }
      } else if (b.state === 'leap' && b.grounded && b.vy >= 0 && b.stateTimer < 0.85) {
        b.vx = 0;
        b.showReticle = false;
        this.addTrauma(0.55);
        sfx.playSlam();
        this.spawnProjectile('shockwave', bx - 20, 224, b.phase >= 2 ? -215 : -165, 0, 8, 1.6, 17);
        this.spawnProjectile('shockwave', bx + 20, 224, b.phase >= 2 ? 215 : 165, 0, 8, 1.6, 17);
        b.comboCount -= 1;
        if (b.comboCount > 0) {
          b.stateTimer = 1.05;
          b.targetX = Math.max(54, Math.min(INTERNAL_WIDTH - 54, px));
          b.showReticle = true;
          b.vx = Math.max(-250, Math.min(250, (b.targetX - bx) * 2.2));
          b.vy = -315;
          sfx.playSpring();
        } else {
          b.state = 'idle';
          b.stateTimer = 0.88 * cadence;
        }
      } else if (b.state === 'barrage' && b.stateTimer <= 0) {
        b.state = 'idle';
        b.stateTimer = 0.82 * cadence;
      }

      b.x += b.vx * dt;
      b.x = Math.max(24, Math.min(INTERNAL_WIDTH - b.w - 24, b.x));
      b.y += b.vy * dt;
      if (b.y + b.h >= 224) {
        b.y = 224 - b.h;
        b.vy = 0;
        b.grounded = true;
      } else {
        b.grounded = false;
      }
    } else if (b.kind === 'quilt') {
      // Lady Quilt: weaving blinks, cross-stitch lashes, triple cyan rings & summons
      if (b.state !== 'blink' && b.state !== 'dive') {
        b.y = 84 + Math.sin(b.animTime * (b.phase >= 2 ? 2.8 : 1.9)) * 20;
        b.x += Math.cos(b.animTime * (b.phase >= 2 ? 1.8 : 1.1)) * (b.phase >= 2 ? 52 : 34) * dt;
        b.x = Math.max(44, Math.min(INTERNAL_WIDTH - b.w - 44, b.x));
      }

      if (b.state === 'idle' && b.stateTimer <= 0) {
        b.showReticle = false;
        b.patternIndex = (b.patternIndex + 1) % 4;
        b.state = 'windup';
        b.stateTimer = 0.42 * cadence;
        sfx.playTelegraph();
      } else if (b.state === 'windup' && b.stateTimer <= 0) {
        if (b.patternIndex === 0) {
          // Cross-stitch diagonal + horizontal lash storm
          const spd = b.phase >= 2 ? 175 : 145;
          this.spawnProjectile('lash', bx, by, -spd, 95, 10, 2.2, 16);
          this.spawnProjectile('lash', bx, by, spd, 95, 10, 2.2, 16);
          this.spawnProjectile('lash', bx, by, 0, spd + 10, 10, 2.2, 16);
          if (b.phase >= 2) {
            this.spawnProjectile('lash', bx, by, -spd * 1.1, 0, 10, 2.2, 16);
            this.spawnProjectile('lash', bx, by, spd * 1.1, 0, 10, 2.2, 16);
          }
          sfx.playSlash();
          b.state = 'idle';
          b.stateTimer = 1.05 * cadence;
        } else if (b.patternIndex === 1) {
          // Staggered triple Doomscroll cyan rings!
          this.spawnProjectile('ring', bx, by, 0, 0, 10, 1.5, 16, 130);
          if (b.phase >= 2) {
            this.spawnProjectile('ring', bx, by, 0, 0, 10, 2.0, 16, 175);
            this.spawnProjectile('ring', bx, by, 0, 0, 10, 2.5, 16, 220);
          }
          sfx.playAlarm();
          b.state = 'idle';
          b.stateTimer = 1.25 * cadence;
        } else if (b.patternIndex === 2) {
          // Loom Blink teleport directly above player + dive slam!
          b.x = Math.max(40, Math.min(INTERNAL_WIDTH - b.w - 40, px - b.w / 2));
          b.y = 42;
          b.targetX = b.x + b.w / 2;
          b.showReticle = true;
          b.state = 'blink';
          b.stateTimer = 0.42 * cadence;
          this.spawnBurst(bx, by, '#7ce0f2', 12);
          sfx.playDash();
        } else {
          // Summon Anxiety Knot (+ Moth Lantern in Phase 2)
          if (this.enemies.filter((en) => en.hp > 0).length < (b.phase >= 2 ? 3 : 2)) {
            this.enemies.push(this.spawnEnemy({ id: `sum_${Date.now()}_k`, kind: 'knot', x: bx - 7, y: by + 24, patrolMinX: 30, patrolMaxX: 430 }));
            if (b.phase >= 2) {
              this.enemies.push(this.spawnEnemy({ id: `sum_${Date.now()}_m`, kind: 'moth_lantern', x: Math.max(40, bx - 40), y: 74 }));
            }
            sfx.playTelegraph();
          }
          b.state = 'idle';
          b.stateTimer = 1.15 * cadence;
        }
      } else if (b.state === 'blink' && b.stateTimer <= 0) {
        b.state = 'dive';
        b.stateTimer = 0.55;
        b.vy = 320;
        sfx.playSlam();
      } else if (b.state === 'dive') {
        b.y += b.vy * dt;
        if (b.y + b.h >= 224 || b.stateTimer <= 0) {
          b.y = Math.min(b.y, 224 - b.h);
          b.vy = 0;
          b.showReticle = false;
          this.addTrauma(0.5);
          this.spawnProjectile('shockwave', bx - 18, 224, -180, 0, 8, 1.5, 16);
          this.spawnProjectile('shockwave', bx + 18, 224, 180, 0, 8, 1.5, 16);
          b.state = 'idle';
          b.stateTimer = 0.85 * cadence;
        }
      }
    } else if (b.kind === 'bellkeeper') {
      // Midnight Bellkeeper: 3-phase clockwork titan with chime rings, barrage, bell-drop slam & sweeping laser!
      if (b.state !== 'dive' && b.state !== 'beam') {
        b.vy = Math.min(MAX_FALL, b.vy + GRAVITY * dt);
      }
      if (b.state === 'idle' && b.stateTimer <= 0) {
        b.showReticle = false;
        b.facing = px >= bx ? 1 : -1;
        const maxPatterns = b.phase === 3 ? 5 : 4;
        b.patternIndex = (b.patternIndex + 1) % maxPatterns;
        b.state = 'windup';
        b.stateTimer = 0.42 * cadence;
        sfx.playTelegraph();
      } else if (b.state === 'windup' && b.stateTimer <= 0) {
        if (b.patternIndex === 0) {
          // Swinging chime shockwaves + charging rush!
          b.state = 'attack';
          b.stateTimer = 0.36;
          b.vx = b.facing * (b.phase >= 2 ? 250 : 205);
          this.spawnProjectile('shockwave', bx - 22, 224, -195, 0, 8, 1.5, 17);
          this.spawnProjectile('shockwave', bx + 22, 224, 195, 0, 8, 1.5, 17);
          sfx.playSlam();
        } else if (b.patternIndex === 1) {
          // Triple brass sonic chime rings!
          this.spawnProjectile('ring', bx, by, 0, 0, 10, 1.5, 16, 145);
          if (b.phase >= 2) {
            this.spawnProjectile('ring', bx, by, 0, 0, 10, 2.0, 16, 190);
            this.spawnProjectile('ring', bx, by, 0, 0, 10, 2.5, 16, 235);
          }
          sfx.playAlarm();
          b.state = 'idle';
          b.stateTimer = 1.15 * cadence;
        } else if (b.patternIndex === 2) {
          // Teleport Bell-Drop Slam with ground reticle!
          b.x = Math.max(40, Math.min(INTERNAL_WIDTH - b.w - 40, px - b.w / 2));
          b.y = 30;
          b.targetX = b.x + b.w / 2;
          b.showReticle = true;
          b.state = 'dive';
          b.stateTimer = 0.72;
          b.vy = 345;
          sfx.playDash();
        } else if (b.patternIndex === 3) {
          // Golden chime-mote barrage
          const count = b.phase === 3 ? 9 : b.phase === 2 ? 7 : 5;
          for (let i = 0; i < count; i++) {
            const ang = (Math.PI * 2 * i) / count + b.animTime;
            this.spawnProjectile('dreamMote', bx, by, Math.cos(ang) * 116, Math.sin(ang) * 116, 4, 3.2, 16);
          }
          sfx.playAlarm();
          b.state = 'idle';
          b.stateTimer = 1.05 * cadence;
        } else {
          // Phase 3 SEVENTH CHIME: sweeping brass laser beam!
          b.x = 240 - b.w / 2;
          b.y = 58;
          b.beamAngle = Math.PI * 0.14;
          b.state = 'beam';
          b.stateTimer = 1.75;
          sfx.playAlarm();
        }
      } else if (b.state === 'attack' && b.stateTimer <= 0) {
        b.vx = 0;
        b.state = 'idle';
        b.stateTimer = 0.7 * cadence;
      } else if (b.state === 'dive') {
        if (b.stateTimer < 0.44) b.y += b.vy * dt;
        if (b.y + b.h >= 224 || b.stateTimer <= 0) {
          b.y = 224 - b.h;
          b.showReticle = false;
          this.addTrauma(0.68);
          sfx.playSlam();
          this.spawnProjectile('shockwave', bx - 20, 224, -235, 0, 8, 1.8, 18);
          this.spawnProjectile('shockwave', bx + 20, 224, 235, 0, 8, 1.8, 18);
          this.spawnProjectile('ring', bx, by, 0, 0, 10, 1.4, 15, 130);
          b.state = 'idle';
          b.stateTimer = 0.85 * cadence;
        }
      } else if (b.state === 'beam') {
        if (b.stateTimer <= 1.15) {
          b.beamAngle += 1.52 * dt;
          const dxB = Math.cos(b.beamAngle);
          const dyB = Math.sin(b.beamAngle);
          const rx = px - bx;
          const ry = py - by;
          const proj = rx * dxB + ry * dyB;
          if (proj > 0 && proj < 350 && Math.abs(rx * -dyB + ry * dxB) < 11) {
            this.damagePlayer(22, bx);
          }
        }
        if (b.stateTimer <= 0) {
          b.state = 'idle';
          b.stateTimer = 0.85 * cadence;
        }
      }

      if (b.state !== 'dive' && b.state !== 'beam') {
        b.x += b.vx * dt;
        b.x = Math.max(24, Math.min(INTERNAL_WIDTH - b.w - 24, b.x));
        b.y += b.vy * dt;
        if (b.y + b.h >= 224) {
          b.y = 224 - b.h;
          b.vy = 0;
          b.grounded = true;
        }
      }
    } else if (b.kind === 'duchess') {
      // Duchess Velvet: 3-phase gothic queen with crescent lash fans, dream-mote spirals, dive slams & TWIN cross-beams!
      if (b.state !== 'dive' && b.state !== 'beam') {
        b.y = 82 + Math.sin(b.animTime * (b.phase === 3 ? 3.6 : b.phase === 2 ? 2.6 : 1.8)) * 22;
        b.x = 240 - b.w / 2 + Math.cos(b.animTime * (b.phase === 3 ? 1.7 : 1.15)) * 120;
      }

      if (b.state === 'idle' && b.stateTimer <= 0) {
        b.showReticle = false;
        const maxPatterns = b.phase === 3 ? 5 : 4;
        b.patternIndex = (b.patternIndex + 1) % maxPatterns;
        b.state = 'windup';
        b.stateTimer = 0.38 * cadence;
        sfx.playTelegraph();
      } else if (b.state === 'windup' && b.stateTimer <= 0) {
        if (b.patternIndex === 0) {
          // Crescent velvet lash fan
          const spd = b.phase >= 2 ? 190 : 155;
          for (const a of b.phase >= 2 ? [-0.7, -0.35, 0, 0.35, 0.7] : [-0.45, 0, 0.45]) {
            const ang = Math.atan2(py - by, px - bx) + a;
            this.spawnProjectile('lash', bx, by, Math.cos(ang) * spd, Math.sin(ang) * spd, 10, 2.2, 16);
          }
          sfx.playSlash();
          b.state = 'idle';
          b.stateTimer = 0.95 * cadence;
        } else if (b.patternIndex === 1) {
          // Rose-gold dream-mote spiral
          const count = b.phase === 3 ? 12 : 8;
          for (let i = 0; i < count; i++) {
            const ang = (Math.PI * 2 * i) / count + b.animTime * 1.4;
            this.spawnProjectile('dreamMote', bx, by, Math.cos(ang) * 120, Math.sin(ang) * 120, 4, 3.2, 16);
          }
          sfx.playAlarm();
          b.state = 'idle';
          b.stateTimer = 1.05 * cadence;
        } else if (b.patternIndex === 2) {
          // Teleport dive slam with reticle
          b.x = Math.max(40, Math.min(INTERNAL_WIDTH - b.w - 40, px - b.w / 2));
          b.y = 32;
          b.targetX = b.x + b.w / 2;
          b.showReticle = true;
          b.state = 'dive';
          b.stateTimer = 0.68;
          b.vy = 355;
          sfx.playDash();
        } else if (b.patternIndex === 3) {
          // Summon Moth Lanterns if room is quiet
          if (this.enemies.filter((en) => en.hp > 0).length < 2) {
            this.enemies.push(this.spawnEnemy({ id: `duch_${Date.now()}_1`, kind: 'moth_lantern', x: Math.max(44, bx - 44), y: 74 }));
            if (b.phase >= 2) {
              this.enemies.push(this.spawnEnemy({ id: `duch_${Date.now()}_2`, kind: 'alarm_drone', x: Math.min(420, bx + 44), y: 78 }));
            }
          }
          b.state = 'idle';
          b.stateTimer = 1.0 * cadence;
        } else {
          // Phase 3 ECLIPSE OVERDRIVE: Twin sweeping cross-beams!
          b.x = 240 - b.w / 2;
          b.y = 56;
          b.beamAngle = Math.PI * 0.12;
          b.state = 'beam';
          b.stateTimer = 1.85;
          sfx.playAlarm();
        }
      } else if (b.state === 'dive') {
        if (b.stateTimer < 0.4) b.y += b.vy * dt;
        if (b.y + b.h >= 224 || b.stateTimer <= 0) {
          b.y = 224 - b.h;
          b.showReticle = false;
          this.addTrauma(0.65);
          sfx.playSlam();
          this.spawnProjectile('shockwave', bx - 18, 224, -225, 0, 8, 1.8, 18);
          this.spawnProjectile('shockwave', bx + 18, 224, 225, 0, 8, 1.8, 18);
          b.state = 'idle';
          b.stateTimer = 0.85 * cadence;
        }
      } else if (b.state === 'beam') {
        if (b.stateTimer <= 1.15) {
          b.beamAngle += 1.38 * dt;
          for (const ang of [b.beamAngle, Math.PI - b.beamAngle]) {
            const dxB = Math.cos(ang);
            const dyB = Math.sin(ang);
            const rx = px - bx;
            const ry = py - by;
            const proj = rx * dxB + ry * dyB;
            if (proj > 0 && proj < 350 && Math.abs(rx * -dyB + ry * dxB) < 11) {
              this.damagePlayer(22, bx);
            }
          }
        }
        if (b.stateTimer <= 0) {
          b.state = 'idle';
          b.stateTimer = 0.85 * cadence;
        }
      }
    } else if (b.kind === 'slumber') {
      // Procedural Daily Final Demon — runs its real generated 3-slot fair moveset!
      const demon = this.activeDailyDemon || generateDailyDemon(this.seedKey);
      const weather = getMorningWeather(this.seedKey);
      if (b.state !== 'dive' && b.state !== 'beam' && b.state !== 'attack') {
        b.y = 92 + Math.sin(b.animTime * (b.phase === 3 ? 3.5 : b.phase === 2 ? 2.4 : 1.6)) * 22;
        b.x = 240 - b.w / 2 + Math.sin(b.animTime * (b.phase === 3 ? 1.55 : b.phase === 2 ? 1.1 : 0.7)) * 116;
      }

      const activeMoves: string[] = [];
      if (this.projectiles.some((pr) => pr.active && pr.kind === 'ring')) activeMoves.push('doomscroll_ring');
      if (this.projectiles.some((pr) => pr.active && pr.kind === 'snoozeOrb')) activeMoves.push('greed_orbs');
      if (this.tempWarmPatch && this.tempWarmPatch.life > 0) activeMoves.push('warm_patch');
      if (this.eyelidDimTimer > 0) activeMoves.push('eyelid_dim');
      if (this.demonLastMoveId) activeMoves.push(this.demonLastMoveId);

      if (b.state === 'idle' && b.stateTimer <= 0) {
        b.showReticle = false;
        b.vx = 0;
        const maxPatterns = b.phase === 3 ? 6 : b.phase === 2 ? 5 : 3;
        b.patternIndex = (b.patternIndex + 1) % maxPatterns;
        let nextTelegraph = 0.72;
        if (b.patternIndex === 0) {
          this.demonActiveMoveId = demon.slot1.id;
          nextTelegraph = demon.slot1.telegraphSec;
        } else if (b.patternIndex === 1) {
          this.demonActiveMoveId = demon.slot2.id;
          nextTelegraph = demon.slot2.telegraphSec;
        } else if (b.patternIndex === 2) {
          this.demonActiveMoveId = demon.slot3.id;
          nextTelegraph = demon.slot3.telegraphSec;
        } else if (b.patternIndex === 3) {
          this.demonActiveMoveId = 'dream_spiral';
          nextTelegraph = 0.65;
        } else if (b.patternIndex === 4) {
          this.demonActiveMoveId = 'dive_slam';
          nextTelegraph = 0.68;
        } else {
          this.demonActiveMoveId = 'rem_beam';
          nextTelegraph = 0.65;
        }
        // Strictly enforce banned overlaps for fair play!
        if (isOverlapBanned(demon, activeMoves, this.demonActiveMoveId)) {
          this.demonActiveMoveId = 'dream_spiral';
          nextTelegraph = 0.65;
        }
        b.state = 'windup';
        // Clamp telegraphs inside [0.65s, 0.90s] guardrail regardless of phase
        b.stateTimer = Math.max(0.65, Math.min(0.9, nextTelegraph));
        if (this.demonActiveMoveId === 'pillow_lunge') {
          b.facing = px >= bx ? 1 : -1;
          b.showReticle = true;
          b.targetX = px;
        }
        sfx.playTelegraph();
      } else if (b.state === 'windup' && b.stateTimer <= 0) {
        b.showReticle = false;
        const mv = this.demonActiveMoveId;
        this.demonLastMoveId = mv;

        if (mv === 'blanket_arc') {
          this.spawnProjectile('shockwave', bx - 16, 226, -165, 0, 8, 1.9, 18);
          this.spawnProjectile('shockwave', bx + 16, 226, 165, 0, 8, 1.9, 18);
          if (b.phase >= 2) {
            this.spawnProjectile('shockwave', 240, 226, -230, 0, 8, 1.9, 18);
            this.spawnProjectile('shockwave', 240, 226, 230, 0, 8, 1.9, 18);
          }
          sfx.playSlam();
          this.addTrauma(0.42);
          b.state = 'idle';
          b.stateTimer = Math.max(0.75, demon.slot1.recoverySec * cadence);
        } else if (mv === 'pillow_lunge') {
          b.state = 'attack';
          b.stateTimer = 0.36;
          b.vx = (px >= bx ? 1 : -1) * (b.phase >= 2 ? 270 : 230);
          b.y = Math.min(182, Math.max(120, py - b.h * 0.5));
          sfx.playDash();
        } else if (mv === 'sheet_lash') {
          const spd = b.phase >= 2 ? 185 : 150;
          const angles = b.phase >= 2 ? [-0.65, -0.32, 0, 0.32, 0.65] : [-0.48, 0, 0.48];
          for (const a of angles) {
            const ang = Math.atan2(py - by, px - bx) + a;
            this.spawnProjectile('lash', bx, by, Math.cos(ang) * spd, Math.sin(ang) * spd, 10, 2.2, 16);
          }
          sfx.playSlash();
          b.state = 'idle';
          b.stateTimer = Math.max(0.75, demon.slot1.recoverySec * cadence);
        } else if (mv === 'doomscroll_ring') {
          this.spawnProjectile('ring', bx, by, 0, 0, 10, 1.55, 16, b.phase >= 2 ? 165 : 132);
          if (b.phase >= 2) {
            this.spawnProjectile('ring', bx, by, 0, 0, 10, 2.15, 16, 205);
          }
          sfx.playAlarm();
          b.state = 'idle';
          b.stateTimer = Math.max(0.75, demon.slot2.recoverySec * cadence);
        } else if (mv === 'textbook_drop') {
          const count = b.phase >= 2 ? 3 : 2;
          for (let i = 0; i < count; i++) {
            const offset = (i - (count - 1) / 2) * 86;
            const dropX = Math.max(48, Math.min(INTERNAL_WIDTH - 48, px + offset));
            this.spawnProjectile('textbook', dropX, 18, 0, 28, 9, 2.6, 17, 0, 310);
          }
          sfx.playSlam();
          b.state = 'idle';
          b.stateTimer = Math.max(0.75, demon.slot2.recoverySec * cadence);
        } else if (mv === 'greed_orbs') {
          const count = b.phase >= 2 ? 2 : 1;
          for (let i = 0; i < count; i++) {
            const ox = 80 + Math.random() * 320;
            this.spawnProjectile('snoozeOrb', ox, 86, (Math.random() - 0.5) * 34, 40, 9, 5.5, 0);
          }
          sfx.playMote();
          b.state = 'idle';
          b.stateTimer = Math.max(0.75, demon.slot2.recoverySec * cadence);
        } else if (mv === 'gravity_pull') {
          const dir = bx >= px ? 1 : -1;
          const resist = this.getDerived6().gravityPullResist;
          p.x += dir * 36 * weather.gravityPullMult * (1 - resist);
          const angles = b.phase >= 2 ? [-0.9, -0.45, 0, 0.45, 0.9] : [-0.6, 0, 0.6];
          for (const a of angles) {
            this.spawnProjectile('zzz', bx, by, Math.sin(a) * 145, Math.cos(a) * 120, 6, 3.2, 15);
          }
          sfx.playAlarm();
          b.state = 'idle';
          b.stateTimer = Math.max(0.75, demon.slot3.recoverySec * cadence);
        } else if (mv === 'warm_patch') {
          const w = b.phase >= 2 ? 124 : 96;
          this.tempWarmPatch = {
            x: Math.max(32, Math.min(INTERNAL_WIDTH - w - 32, px - w * 0.5)),
            y: 218,
            w,
            life: 6.0,
          };
          sfx.playTelegraph();
          this.showToast('WARM PATCH — REPOSITION!');
          b.state = 'idle';
          b.stateTimer = Math.max(0.75, demon.slot3.recoverySec * cadence);
        } else if (mv === 'eyelid_dim') {
          this.eyelidDimTimer = 4.2;
          sfx.playAlarm();
          this.showToast('HEAVY EYELIDS!');
          b.state = 'idle';
          b.stateTimer = Math.max(0.75, demon.slot3.recoverySec * cadence);
        } else if (mv === 'dream_spiral') {
          const count = b.phase === 3 ? 10 : 7;
          for (let i = 0; i < count; i++) {
            const ang = (Math.PI * 2 * i) / count + b.animTime;
            this.spawnProjectile('dreamMote', bx, by, Math.cos(ang) * 112, Math.sin(ang) * 112, 4, 3.4, 15);
          }
          sfx.playSlash();
          b.state = 'idle';
          b.stateTimer = 0.85 * cadence;
        } else if (mv === 'dive_slam') {
          b.x = Math.max(36, Math.min(INTERNAL_WIDTH - b.w - 36, px - b.w / 2));
          b.y = 32;
          b.targetX = b.x + b.w / 2;
          b.showReticle = true;
          b.state = 'dive';
          b.stateTimer = 0.72;
          b.vy = 340;
          this.spawnBurst(bx, by, demon.eyeColor, 14);
          sfx.playDash();
        } else {
          // Phase 3 REM OVERDRIVE: Sweeping Alarm Laser Beam!
          b.x = 240 - b.w / 2;
          b.y = 58;
          b.beamAngle = Math.PI * 0.16;
          b.state = 'beam';
          b.stateTimer = 1.75;
          sfx.playAlarm();
        }
      } else if (b.state === 'attack') {
        b.x = Math.max(24, Math.min(INTERNAL_WIDTH - b.w - 24, b.x + b.vx * dt));
        if (b.stateTimer <= 0) {
          b.vx = 0;
          this.spawnProjectile('shockwave', bx - 16, 226, -155, 0, 8, 1.4, 16);
          this.spawnProjectile('shockwave', bx + 16, 226, 155, 0, 8, 1.4, 16);
          sfx.playSlam();
          b.state = 'idle';
          b.stateTimer = Math.max(0.75, demon.slot1.recoverySec * cadence);
        }
      } else if (b.state === 'dive') {
        if (b.stateTimer < 0.45) b.y += b.vy * dt;
        if (b.y + b.h >= 226 || b.stateTimer <= 0) {
          b.y = 226 - b.h;
          b.showReticle = false;
          this.addTrauma(0.68);
          sfx.playSlam();
          this.spawnProjectile('shockwave', bx - 20, 226, -240, 0, 8, 1.8, 19);
          this.spawnProjectile('shockwave', bx + 20, 226, 240, 0, 8, 1.8, 19);
          this.spawnProjectile('pillow', bx, 200, -110, -230, 7, 3.0, 16, 0, 380);
          this.spawnProjectile('pillow', bx, 200, 110, -230, 7, 3.0, 16, 0, 380);
          b.state = 'idle';
          b.stateTimer = Math.max(0.75, 0.9 * cadence);
        }
      } else if (b.state === 'beam') {
        if (b.stateTimer <= 1.15) {
          b.beamAngle += 1.48 * dt;
          const dxB = Math.cos(b.beamAngle);
          const dyB = Math.sin(b.beamAngle);
          const rx = px - bx;
          const ry = py - by;
          const proj = rx * dxB + ry * dyB;
          if (proj > 0 && proj < 330) {
            const perp = Math.abs(rx * -dyB + ry * dxB);
            if (perp < 11) {
              this.damagePlayer(22, bx);
            }
          }
        }
        if (b.stateTimer <= 0) {
          b.state = 'idle';
          b.stateTimer = Math.max(0.75, 0.85 * cadence);
        }
      }
    }

    if (rectsOverlap(p, b)) {
      this.damagePlayer(b.kind === 'slumber' ? 20 : 16, bx);
    }
    void room;
  }

  private spawnProjectile(
    kind: Projectile['kind'],
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    life: number,
    damage: number,
    maxRadius = 110,
    gravity = 0
  ): void {
    const slot = this.projectiles.find((pr) => !pr.active);
    if (!slot) return;
    slot.active = true;
    slot.kind = kind;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.radius = radius;
    slot.maxRadius = maxRadius;
    slot.life = life;
    slot.maxLife = life;
    slot.damage = damage;
    slot.gravity = gravity;
  }

  private updateProjectiles(dt: number, room: RoomDef): void {
    const p = this.player;
    const px = p.x + p.w / 2;
    const py = p.y + p.h / 2;
    const d = this.getDerived6();

    for (const pr of this.projectiles) {
      if (!pr.active) continue;
      pr.life -= dt;
      if (pr.life <= 0) {
        pr.active = false;
        continue;
      }
      if (pr.gravity) pr.vy += pr.gravity * dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (pr.kind === 'ring') {
        pr.radius = 8 + (1 - pr.life / pr.maxLife) * pr.maxRadius;
        const dist = Math.hypot(px - pr.x, py - pr.y);
        if (Math.abs(dist - pr.radius) < 6) {
          p.doomscrollBlurTimer = 1.6 * d.doomscrollBlurScale;
          if (p.invuln <= 0) this.shockwaveHits += 1;
          this.damagePlayer(pr.damage, pr.x);
        }
      } else if (pr.kind === 'snoozeOrb') {
        const dist = Math.hypot(px - pr.x, py - pr.y);
        if (dist < pr.radius + 9) {
          p.stamina = Math.min(d.maxStamina, p.stamina + 40);
          this.greedOrbsTouched += 1;
          this.clockMinutes = advanceClockOnSnooze(this.clockMinutes);
          sfx.playAlarm();
          this.spawnText(pr.x, pr.y - 6, '+10 MIN!', '#ffcf6e');
          this.showToast('SNOOZE ORB! CLOCK +10 MIN');
          pr.active = false;
          this.emitHud();
        }
      } else {
        const r = { x: pr.x - pr.radius, y: pr.y - pr.radius, w: pr.radius * 2, h: pr.radius * 2 };
        if (rectsOverlap(p, r)) {
          this.damagePlayer(pr.damage, pr.x);
          pr.active = false;
        }
      }
      if (pr.x < -40 || pr.x > INTERNAL_WIDTH + 40 || pr.y > INTERNAL_HEIGHT + 40) {
        pr.active = false;
      }
    }
    void room;
  }

  private spawnSlumberMotes(x: number, y: number, total: number): void {
    const count = Math.min(8, Math.max(3, Math.floor(total / 8)));
    const each = Math.ceil(total / count);
    let spawned = 0;
    for (const m of this.motes) {
      if (m.active) continue;
      m.active = true;
      m.x = x;
      m.y = y;
      m.vx = (Math.random() - 0.5) * 110;
      m.vy = -80 - Math.random() * 80;
      m.value = spawned === count - 1 ? Math.max(1, total - each * (count - 1)) : each;
      m.life = 10;
      spawned++;
      if (spawned >= count) break;
    }
  }

  private updateMotes(dt: number): void {
    const p = this.player;
    const px = p.x + p.w / 2;
    const py = p.y + p.h / 2;

    for (const m of this.motes) {
      if (!m.active) continue;
      m.life -= dt;
      if (m.life <= 0) {
        m.active = false;
        continue;
      }
      const dx = px - m.x;
      const dy = py - m.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      if (dist < 110) {
        m.vx += (dx / dist) * 520 * dt;
        m.vy += (dy / dist) * 520 * dt;
      } else {
        m.vy += 320 * dt;
        if (m.y > 220) {
          m.y = 220;
          m.vy *= -0.45;
          m.vx *= 0.8;
        }
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (dist < 12) {
        this.addSlumber(m.value);
        m.active = false;
        sfx.playMote();
      }
    }
  }

  private addSlumber(val: number): void {
    const weatherMult = getMorningWeather(this.seedKey).slumberMult;
    const bonus = Math.round(val * getClassDef(this.classId).slumberBonusMult * weatherMult);
    this.slumber += bonus;
    this.totalSlumberEarned += bonus;
    this.emitHud();
  }

  private updateWeaponPickups(room: RoomDef): void {
    if (!room.weaponPickups) return;
    for (const wp of room.weaponPickups) {
      if (this.unlockedWeapons.has(wp.weaponId)) continue;
      const rect = { x: wp.x - 10, y: wp.y - 10, w: 20, h: 20 };
      if (rectsOverlap(this.player, rect)) {
        this.unlockedWeapons.add(wp.weaponId);
        const w = getWeaponDef(wp.weaponId);
        sfx.playSwitch();
        this.spawnBurst(wp.x, wp.y, '#ffd978', 14);
        this.spawnText(wp.x, wp.y - 10, w.shortName.toUpperCase(), '#ffd978');
        this.showToast(`FOUND ${w.name.toUpperCase()} — EQUIP AT LAMP`);
        this.saveToStorage();
        this.emitHud();
      }
    }
  }

  private updateClusters(room: RoomDef): void {
    for (const c of room.slumberClusters) {
      if (this.collectedClusters.has(c.id)) continue;
      const rect = { x: c.x - 10, y: c.y - 10, w: 20, h: 20 };
      if (rectsOverlap(this.player, rect)) {
        this.collectedClusters.add(c.id);
        this.spawnSlumberMotes(c.x, c.y, c.amount);
        this.spawnText(c.x, c.y - 8, `+${c.amount}`, '#c9b8f5');
        sfx.playSwitch();
        this.saveToStorage();
      }
    }
  }

  private updateBonusCaches(): void {
    for (const bc of this.activeBonusCaches) {
      if (this.collectedClusters.has(bc.id)) continue;
      const rect = { x: bc.x - 10, y: bc.y - 10, w: 20, h: 20 };
      if (rectsOverlap(this.player, rect)) {
        this.collectedClusters.add(bc.id);
        this.spawnSlumberMotes(bc.x, bc.y, bc.value);
        this.spawnBurst(bc.x, bc.y, '#ffd978', 14);
        this.spawnText(bc.x, bc.y - 10, `+${bc.value} CACHE`, '#ffd978');
        this.showToast(`DAILY CACHE · +${bc.value} SLUMBER`);
        sfx.playSwitch();
        this.saveToStorage();
      }
    }
  }

  private openChest(ch: { id: string; x: number; y: number; slumber: number; label?: string }): void {
    if (this.openedChests.has(ch.id)) return;
    this.openedChests.add(ch.id);
    this.spawnSlumberMotes(ch.x, ch.y - 8, ch.slumber);
    this.spawnBurst(ch.x, ch.y - 8, '#ffd978', 18);
    this.spawnText(ch.x, ch.y - 18, `+${ch.slumber}`, '#ffd978');
    sfx.playSwitch();
    this.showToast(`OPENED ${ch.label ? ch.label.toUpperCase() : 'CHEST'} · +${ch.slumber} SLUMBER`);
    this.saveToStorage();
    this.emitHud();
  }

  private updateChests(room: RoomDef): void {
    if (!room.chests) return;
    for (const ch of room.chests) {
      if (this.openedChests.has(ch.id)) continue;
      const rect = { x: ch.x - 10, y: ch.y - 14, w: 20, h: 14 };
      if (rectsOverlap(this.player, rect)) {
        this.openChest(ch);
      }
    }
  }

  private getInteractPrompt(room: RoomDef): string | null {
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;
    if (room.lamp && Math.hypot(px - room.lamp.x, py - (room.lamp.y - 12)) < 28) {
      return '[F] Rest at Study Lamp';
    }
    if (room.chests) {
      for (const ch of room.chests) {
        if (!this.openedChests.has(ch.id) && Math.hypot(px - ch.x, py - (ch.y - 8)) < 28) {
          return '[F] Open Chest';
        }
      }
    }
    for (const sw of room.switches) {
      if (!this.flags[sw.id] && Math.hypot(px - sw.x, py - (sw.y - 10)) < 28) {
        return `[F] ${sw.label}`;
      }
    }
    for (const s of room.signs) {
      if (Math.hypot(px - s.x, py - (s.y - 12)) < 26) {
        return s.label;
      }
    }
    return null;
  }

  private updateInteractions(room: RoomDef): void {
    if (!this.input.interactJust) return;
    const px = this.player.x + this.player.w / 2;
    const py = this.player.y + this.player.h / 2;

    if (room.chests) {
      for (const ch of room.chests) {
        if (!this.openedChests.has(ch.id) && Math.hypot(px - ch.x, py - (ch.y - 8)) < 32) {
          this.openChest(ch);
          return;
        }
      }
    }

    if (room.lamp && Math.hypot(px - room.lamp.x, py - (room.lamp.y - 12)) < 30) {
      this.lastLampRoom = room.id;
      const d = this.getDerived6();
      this.player.hp = d.maxHp;
      this.player.ghostHp = d.maxHp;
      this.player.stamina = d.maxStamina;
      this.player.flasks = d.maxFlasks;
      // Respawn normal enemies preserving the active daily seed twist
      this.enemies = getSeededRoomTwist(room, this.seedKey).enemies.map((eDef) => this.spawnEnemy(eDef));
      sfx.playLamp();
      this.spawnBurst(room.lamp.x, room.lamp.y - 14, '#ffd978', 16);
      this.mode = 'rest';
      this.saveToStorage();
      this.syncBodyState();
      this.emitHud();
      return;
    }

    for (const sw of room.switches) {
      if (!this.flags[sw.id] && Math.hypot(px - sw.x, py - (sw.y - 10)) < 30) {
        this.flags[sw.id] = true;
        sfx.playSwitch();
        this.spawnBurst(sw.x, sw.y - 12, '#ffd978', 14);
        this.showToast(`${sw.label} UNLOCKED`);
        this.saveToStorage();
        this.emitHud();
      }
    }
  }

  private checkDoors(room: RoomDef): void {
    if (this.transitionPhase !== 'none') return;
    for (const d of room.doors) {
      if (d.requiresFlag && !this.flags[d.requiresFlag]) continue;
      if (rectsOverlap(this.player, d)) {
        this.pendingTransition = {
          targetRoom: d.targetRoom,
          spawnX: d.spawnX,
          spawnY: d.spawnY,
          side: d.side,
        };
        this.transitionPhase = 'out';
        return;
      }
    }
  }

  private addTrauma(amt: number): void {
    this.trauma = Math.min(1, this.trauma + amt);
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    maxLife: number,
    gravity = 0,
    kind: Particle['kind'] = 'pixel'
  ): void {
    const pt = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    pt.active = true;
    pt.x = x;
    pt.y = y;
    pt.vx = vx;
    pt.vy = vy;
    pt.size = size;
    pt.color = color;
    pt.life = maxLife;
    pt.maxLife = maxLife;
    pt.gravity = gravity;
    pt.kind = kind;
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 35 + Math.random() * 90;
      this.spawnParticle(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd - 20, Math.random() < 0.5 ? 2 : 3, color, 0.32 + Math.random() * 0.2, 220, 'pixel');
    }
  }

  private spawnText(x: number, y: number, text: string, color: string): void {
    const ft = this.floatingTexts[this.textCursor];
    this.textCursor = (this.textCursor + 1) % this.floatingTexts.length;
    ft.active = true;
    ft.x = x;
    ft.y = y;
    ft.vy = -26;
    ft.text = text;
    ft.color = color;
    ft.life = 0.72;
    ft.maxLife = 0.72;
  }

  private spawnAfterimage(x: number, y: number, facing: -1 | 1): void {
    const a = this.afterimages[this.afterimageCursor];
    this.afterimageCursor = (this.afterimageCursor + 1) % this.afterimages.length;
    a.active = true;
    a.x = x;
    a.y = y;
    a.facing = facing;
    a.life = 0.16;
    a.maxLife = 0.16;
  }

  private updateAmbientParticles(dt: number): void {
    this.ambientSpawnTimer -= dt;
    if (this.ambientSpawnTimer <= 0) {
      this.ambientSpawnTimer = this.mode === 'title' ? 0.38 : 0.65;
      if (this.mode === 'title') {
        this.spawnParticle(190 + (Math.random() - 0.5) * 6, 204, 6, -16, 2, '#c9b8f5', 2.4, 0, 'zzz');
      }
      this.spawnParticle(Math.random() * INTERNAL_WIDTH, 30 + Math.random() * 170, 4, -6, 1, 'rgba(255,240,210,0.45)', 3.2, 0, 'dust');
    }
  }

  private updateParticles(dt: number): void {
    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (const ft of this.floatingTexts) {
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
    }
  }

  private updateAfterimages(dt: number): void {
    for (const a of this.afterimages) {
      if (!a.active) continue;
      a.life -= dt;
      if (a.life <= 0) a.active = false;
    }
  }

  private render(): void {
    renderPainterlyFrame(this.ctx, {
      mode: this.mode,
      room: ROOMS[this.roomId],
      player: this.player,
      enemies: this.enemies,
      boss: this.boss,
      projectiles: this.projectiles,
      motes: this.motes,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      afterimages: this.afterimages,
      sleepShade: this.sleepShade,
      flags: this.flags,
      collectedClusters: this.collectedClusters,
      openedChests: this.openedChests,
      lastLampRoom: this.lastLampRoom,
      clockMinutes: this.clockMinutes,
      time: this.time,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      transitionAlpha: this.transitionAlpha,
      transitionOffsetX: this.transitionOffsetX,
      springCompress: this.springCompress,
      pillowCompress: this.pillowCompress,
      victoryTimer: this.victoryTimer,
      eyelidAmount: this.eyelidAmount,
      classDef: getClassDef(this.classId),
      weaponDef: getWeaponDef(this.equippedWeapon),
      unlockedWeapons: this.unlockedWeapons,
      doomscrollBlurAmount: Math.min(1, this.player.doomscrollBlurTimer / 1.0),
      dailyDemon: this.activeDailyDemon,
      weatherId: getMorningWeather(this.seedKey).id,
      accentShiftHue: this.accentShiftHue,
      bonusCaches: this.activeBonusCaches,
      tempWarmPatch: this.tempWarmPatch,
      dailyStreak: this.dailyStreak,
    });
  }

  private emitHud(): void {
    this.syncMusicMood();
    const room = ROOMS[this.roomId];
    const legacyStats = computeLegacyStats(this.upgrades);
    const cDef = getClassDef(this.classId);
    const wDef = getWeaponDef(this.equippedWeapon);
    const d6 = computeDerivedStats6(this.stats, wDef, cDef);
    const level = computeCharacterLevel(this.stats, cDef);
    const buildTag = getBuildTag(this.stats, wDef, level);
    const buildSnapshot = createBuildSnapshot({
      classId: this.classId,
      weaponId: this.equippedWeapon,
      stats: this.stats,
      switchesPulled: countSwitchesLit(this.flags),
      flaskLeft: this.player.flasks,
    });
    this.onHudUpdate({
      mode: this.mode,
      roomId: this.roomId,
      roomName: room.name,
      hp: Math.round(this.player.hp),
      maxHp: d6.maxHp,
      ghostHp: Math.round(this.player.ghostHp),
      stamina: Math.round(this.player.stamina),
      maxStamina: d6.maxStamina,
      flasks: this.player.flasks,
      maxFlasks: d6.maxFlasks,
      slumber: this.slumber,
      clockMinutes: this.clockMinutes,
      clockText: formatClockTime(this.clockMinutes),
      classId: this.classId,
      className: cDef.name,
      weaponId: this.equippedWeapon,
      unlockedWeapons: Array.from(this.unlockedWeapons),
      stats: { ...this.stats },
      level,
      levelUpCost: computeLevelUpCost(level),
      derivedStats6: d6,
      buildTag,
      jitterSurgeTimer: this.player.jitterSurgeTimer,
      peakSingleHit: this.peakSingleHit,
      totalDamageTaken: this.totalDamageTaken,
      buildSnapshot,
      upgrades: { ...this.upgrades },
      derivedStats: legacyStats,
      flags: { ...this.flags },
      visitedRooms: Array.from(this.visitedRooms),
      lastLampRoom: this.lastLampRoom,
      muted: sfx.isMuted(),
      showMap: this.showMap,
      showTouch: this.showTouch,
      interactPrompt: this.mode === 'playing' ? this.getInteractPrompt(room) : null,
      toastMessage: this.toastMessage,
      boss:
        this.boss && this.boss.hp > 0
          ? {
              name: this.boss.name,
              title: this.boss.title,
              hp: Math.round(this.boss.hp),
              maxHp: this.boss.maxHp,
              ghostHp: Math.round(this.boss.ghostHp),
              phase: this.boss.phase,
              weakenedCount: this.boss.kind === 'slumber' ? countSwitchesLit(this.flags) : undefined,
            }
          : null,
      sleepShadeRoom: this.sleepShade?.roomId ?? null,
      sleepShadeSlumber: this.sleepShade?.slumber ?? 0,
      snoozes: this.snoozes,
      victoryStats: this.victoryStats,
      canPogoHint: !this.player.grounded && this.player.vy > 0,
      hasSave: this.hasLoadedSave,
      dailyMode: this.dailyMode,
      seedKey: this.seedKey,
      dailyWeatherName: getMorningWeather(this.seedKey).name,
      dailyWeatherTag: getMorningWeather(this.seedKey).shortTag,
      dailyWeatherHex: getMorningWeather(this.seedKey).accentHex,
      dailyDemonName: generateDailyDemon(this.seedKey).fullName,
      dailyStreak: this.dailyStreak,
    });
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const prevented = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
    if (prevented.includes(e.code)) e.preventDefault();

    sfx.unlock();
    const isRepeat = e.repeat;
    this.keysDown.add(e.code);

    if (this.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      if (this.hasLoadedSave) this.startGame();
      else this.openClassSelect();
      return;
    }

    if (this.mode === 'class_select') {
      return;
    }

    if (isRepeat) return;

    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') this.input.jumpJust = true;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL') this.input.dashJust = true;
    if (e.code === 'KeyJ' || e.code === 'KeyZ') this.input.slashJust = true;
    if (e.code === 'KeyK' || e.code === 'KeyX') this.input.slamJust = true;
    if (e.code === 'KeyE') this.input.flaskJust = true;
    if (e.code === 'KeyF') this.input.interactJust = true;
    if (e.code === 'KeyM') this.input.mapJust = true;
    if (e.code === 'Escape' || e.code === 'KeyP') this.input.pauseJust = true;
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.mode !== 'playing') return;
    if ((e.target as HTMLElement)?.closest('button')) return;
    sfx.unlock();
    if (e.button === 0) this.input.slashJust = true;
    if (e.button === 2) this.input.slamJust = true;
  };

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.mode === 'playing') e.preventDefault();
  };

  private handleBlur = (): void => {
    this.keysDown.clear();
    this.touchHeld.clear();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleBlur);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleBlur);
  }
}
