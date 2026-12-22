/**
 * Gritty Hand-Inked Hollow Knight / Gothic Canvas Renderer for BEDBORNE.
 * Renders directly at 960x540 (2x internal world space) with smooth Bezier linework,
 * weathered masonry textures, ink hatching, volumetric light cones, and dynamic capes.
 */
import { ClassDef, WeaponDef, WeaponId } from '../classes';
import { WeatherId } from '../dailySeed';
import { DailyDemon } from '../demonGen';
import { formatClockTime } from '../rules';
import {
  ActiveBoss,
  ActiveEnemy,
  Afterimage,
  FloatingText,
  GameMode,
  INTERNAL_HEIGHT,
  INTERNAL_WIDTH,
  Particle,
  PlatformDef,
  PlayerState,
  Projectile,
  RoomDef,
  RoomId,
  SleepShadeState,
  SlumberMote,
  WorldFlags,
} from '../types';

export interface RenderState {
  mode: GameMode;
  room: RoomDef;
  player: PlayerState;
  enemies: ActiveEnemy[];
  boss: ActiveBoss | null;
  projectiles: Projectile[];
  motes: SlumberMote[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  afterimages: Afterimage[];
  sleepShade: SleepShadeState | null;
  flags: WorldFlags;
  collectedClusters: Set<string>;
  openedChests: Set<string>;
  lastLampRoom: RoomId;
  clockMinutes: number;
  time: number;
  shakeX: number;
  shakeY: number;
  transitionAlpha: number;
  transitionOffsetX: number;
  springCompress: Record<string, number>;
  pillowCompress: Record<string, number>;
  victoryTimer: number;
  eyelidAmount: number;
  classDef: ClassDef;
  weaponDef: WeaponDef;
  unlockedWeapons: Set<WeaponId>;
  doomscrollBlurAmount: number;
  dailyDemon: DailyDemon | null;
  weatherId: WeatherId;
  accentShiftHue: number;
  bonusCaches: Array<{ id: string; x: number; y: number; value: number }>;
  tempWarmPatch: { x: number; y: number; w: number; life: number } | null;
  dailyStreak: number;
}
import {
  buildDistressedRectPath,
  drawCandleStub,
  drawCobweb,
  drawCrack,
  drawHangingChain,
  drawInkHatch,
  drawTatteredBanner,
  getGrainOverlayCanvas,
  getHatchCanvas,
  hashString,
  mulberry32,
} from './grittyTextures';
import {
  drawDetailedEnemy,
  drawDetailedPlayer,
  drawDetailedSleepingStudent,
} from './entityArt';

export const PAINTERLY_WIDTH = 960;
export const PAINTERLY_HEIGHT = 540;

const SCALE_X = PAINTERLY_WIDTH / INTERNAL_WIDTH;
const SCALE_Y = PAINTERLY_HEIGHT / INTERNAL_HEIGHT;

const INK = '#08050d';

const pVignetteCache = new Map<string, HTMLCanvasElement>();
const glowCache = new Map<string, HTMLCanvasElement>();
const backdropCache = new Map<string, HTMLCanvasElement>();
const platformLayerCache = new Map<string, HTMLCanvasElement>();

let cachedHatchPattern: CanvasPattern | null = null;

function getHatchPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (cachedHatchPattern) return cachedHatchPattern;
  const hc = getHatchCanvas();
  if (!hc) return null;
  cachedHatchPattern = ctx.createPattern(hc, 'repeat');
  return cachedHatchPattern;
}

function getPaintedVignette(key: 'normal' | 'dark' | 'frenzy'): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const hit = pVignetteCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = PAINTERLY_WIDTH;
  c.height = PAINTERLY_HEIGHT;
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(
    PAINTERLY_WIDTH * 0.5,
    PAINTERLY_HEIGHT * 0.46,
    PAINTERLY_WIDTH * 0.2,
    PAINTERLY_WIDTH * 0.5,
    PAINTERLY_HEIGHT * 0.5,
    PAINTERLY_WIDTH * 0.62
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  if (key === 'frenzy') {
    grad.addColorStop(0.62, 'rgba(30, 5, 14, 0.28)');
    grad.addColorStop(1, 'rgba(12, 2, 7, 0.84)');
  } else if (key === 'dark') {
    grad.addColorStop(0.62, 'rgba(7, 5, 14, 0.34)');
    grad.addColorStop(1, 'rgba(4, 2, 9, 0.84)');
  } else {
    grad.addColorStop(0.65, 'rgba(10, 7, 16, 0.22)');
    grad.addColorStop(1, 'rgba(5, 3, 10, 0.72)');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, PAINTERLY_WIDTH, PAINTERLY_HEIGHT);

  // Bake tactile charcoal/parchment grain directly into cached vignette (zero per-frame pattern blit!)
  const gc = getGrainOverlayCanvas();
  if (gc) {
    g.save();
    g.globalAlpha = 0.25;
    for (let gy = 0; gy < PAINTERLY_HEIGHT; gy += gc.height) {
      for (let gx = 0; gx < PAINTERLY_WIDTH; gx += gc.width) {
        g.drawImage(gc, gx, gy);
      }
    }
    g.restore();
  }

  // Subtle gritty ink-splatter frame edge
  const rand = mulberry32(key === 'frenzy' ? 401 : key === 'dark' ? 402 : 403);
  g.fillStyle = 'rgba(5, 3, 9, 0.55)';
  for (let i = 0; i < 60; i++) {
    const edge = Math.floor(rand() * 4);
    const ex = edge === 0 ? rand() * 34 : edge === 1 ? PAINTERLY_WIDTH - rand() * 34 : rand() * PAINTERLY_WIDTH;
    const ey = edge === 2 ? rand() * 28 : edge === 3 ? PAINTERLY_HEIGHT - rand() * 28 : rand() * PAINTERLY_HEIGHT;
    g.beginPath();
    g.arc(ex, ey, 0.8 + rand() * 2.2, 0, Math.PI * 2);
    g.fill();
  }
  pVignetteCache.set(key, c);
  return c;
}

function getRadialGlow(colorHex: string, alpha = 0.42): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${colorHex}_${alpha}`;
  const hit = glowCache.get(key);
  if (hit) return hit;
  const sz = 128;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(sz / 2, sz / 2, 2, sz / 2, sz / 2, sz / 2);
  grad.addColorStop(0, hexToRgba(colorHex, alpha));
  grad.addColorStop(0.45, hexToRgba(colorHex, alpha * 0.42));
  grad.addColorStop(1, hexToRgba(colorHex, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, sz, sz);
  glowCache.set(key, c);
  return c;
}

function drawGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colorHex: string,
  alpha = 0.42
): void {
  if (radius <= 6) {
    ctx.save();
    ctx.fillStyle = colorHex;
    ctx.globalAlpha = alpha * 0.6;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  const sprite = getRadialGlow(colorHex, Math.round(alpha * 10) / 10);
  if (!sprite) return;
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
}

function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

export function renderPainterlyFrame(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.scale(SCALE_X, SCALE_Y);
  ctx.translate(rs.shakeX + rs.transitionOffsetX, rs.shakeY);

  drawPaintedBackdrop(ctx, rs);
  drawPaintedFairyLights(ctx, rs.room, rs.time);
  drawPaintedPlatforms(ctx, rs);
  drawPaintedDoorsAndGates(ctx, rs);
  drawPaintedProps(ctx, rs);
  drawPaintedChests(ctx, rs);
  drawPaintedSprings(ctx, rs);
  drawPaintedClusters(ctx, rs);
  drawPaintedBonusCaches(ctx, rs);
  drawPaintedWeaponPickups(ctx, rs);
  drawPaintedTempWarmPatch(ctx, rs);
  drawPaintedSleepShade(ctx, rs);

  // Cozy bedroom streak props beside the sleeping student / lamp in Crossroads
  if (rs.room.id === 'crossroads' && rs.dailyStreak >= 1) {
    drawBedroomStreakProps(ctx, rs.dailyStreak, rs.time);
  }

  // Enemies
  for (const e of rs.enemies) {
    if (e.hp <= 0 && e.koTimer <= 0) continue;
    drawDetailedEnemy(ctx, e, rs.time, (gctx, gx, gy, r, col, a) => drawGlow(gctx, gx, gy, r, col, a));
  }

  // Boss
  if (rs.boss && (rs.boss.hp > 0 || rs.boss.koTimer > 0)) {
    drawPaintedBoss(ctx, rs.boss, rs.time, rs.flags, rs.dailyDemon);
  }

  // Dash afterimages (gritty ink-wash streak silhouettes)
  for (const a of rs.afterimages) {
    if (!a.active) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, (a.life / a.maxLife) * 0.36);
    ctx.fillStyle = '#0c0814';
    ctx.beginPath();
    ctx.moveTo(a.x + 6, a.y + 1);
    ctx.quadraticCurveTo(a.x + 6 + a.facing * 7, a.y + 8, a.x + 6 - a.facing * 8, a.y + 15);
    ctx.quadraticCurveTo(a.x + 6 - a.facing * 10, a.y + 7, a.x + 6, a.y + 1);
    ctx.fill();
    ctx.fillStyle = rs.classDef.hoodieHighlight;
    ctx.globalAlpha = Math.max(0, (a.life / a.maxLife) * 0.28);
    ctx.beginPath();
    ctx.ellipse(a.x + 6, a.y + 7, 4.5, 6, a.facing * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Player (sleeping on title screen, active otherwise)
  if (rs.mode === 'title' || rs.mode === 'class_select') {
    drawDetailedSleepingStudent(ctx, 184, 224, rs.time, rs.classDef, (gctx, gx, gy, r, col, a) => drawGlow(gctx, gx, gy, r, col, a));
  } else {
    drawDetailedPlayer(
      ctx,
      rs.player,
      rs.time,
      rs.classDef,
      rs.weaponDef,
      (gctx, gx, gy, r, col, a) => drawGlow(gctx, gx, gy, r, col, a),
      (wctx, wid, wx, wy, wf, sc) => drawPaintedWeaponGlyph(wctx, wid, wx, wy, wf, sc)
    );
  }

  drawPaintedProjectiles(ctx, rs.projectiles, rs.time);
  drawPaintedMotes(ctx, rs);
  drawAmbientAshMotes(ctx, rs.room, rs.time);
  drawWeatherAtmosphere(ctx, rs.weatherId, rs.time);
  drawPaintedParticles(ctx, rs.particles);
  drawPaintedFloatingTexts(ctx, rs.floatingTexts);
  drawPaintedForeground(ctx, rs.room, rs.time);

  ctx.restore();

  // Subtle gritty desaturated mood tint + seeded biome accent shift
  ctx.save();
  if (Math.abs(rs.accentShiftHue) > 0) {
    const warm = rs.accentShiftHue > 0;
    ctx.fillStyle = warm
      ? `rgba(175, 118, 62, ${Math.min(0.06, Math.abs(rs.accentShiftHue) * 0.004)})`
      : `rgba(74, 118, 178, ${Math.min(0.06, Math.abs(rs.accentShiftHue) * 0.004)})`;
    ctx.fillRect(0, 0, PAINTERLY_WIDTH, PAINTERLY_HEIGHT);
  }
  ctx.fillStyle =
    rs.weatherId === 'exam_day'
      ? 'rgba(42, 22, 6, 0.085)'
      : rs.weatherId === 'all_nighter'
      ? 'rgba(18, 8, 34, 0.11)'
      : rs.room.theme.palette === 'reliquary'
      ? 'rgba(28, 6, 14, 0.08)'
      : rs.room.theme.palette === 'belfry'
      ? 'rgba(26, 18, 8, 0.07)'
      : 'rgba(10, 10, 18, 0.075)';
  ctx.fillRect(0, 0, PAINTERLY_WIDTH, PAINTERLY_HEIGHT);
  ctx.restore();

  // Atmospheric vignette with ink flecks
  const vKey =
    rs.boss?.phase === 3
      ? 'frenzy'
      : rs.room.theme.palette === 'summit' ||
        rs.room.theme.palette === 'citadel' ||
        rs.room.theme.palette === 'catacomb' ||
        rs.room.theme.palette === 'belfry' ||
        rs.room.theme.palette === 'reliquary'
      ? 'dark'
      : 'normal';
  const vc = getPaintedVignette(vKey);
  if (vc) ctx.drawImage(vc, 0, 0);

  // Golden dusty sunbeams in Crossroads after West Curtain Switch is pulled
  if (rs.room.id === 'crossroads' && rs.flags.curtainSwitch) {
    ctx.save();
    ctx.scale(SCALE_X, SCALE_Y);
    drawPaintedSunbeams(ctx, rs.time, 0.14);
    ctx.restore();
  }

  // Doomscroll blur wash
  if (rs.doomscrollBlurAmount > 0.01 && rs.mode === 'playing') {
    ctx.fillStyle = `rgba(92, 200, 224, ${rs.doomscrollBlurAmount * 0.14})`;
    ctx.fillRect(0, 0, PAINTERLY_WIDTH, PAINTERLY_HEIGHT);
  }

  // Eyelid vignette bars
  if (rs.eyelidAmount > 0.01 && rs.mode !== 'victory') {
    const barH = rs.eyelidAmount * 96;
    const gTop = ctx.createLinearGradient(0, 0, 0, barH + 28);
    gTop.addColorStop(0, '#050308');
    gTop.addColorStop(0.76, '#08050d');
    gTop.addColorStop(1, 'rgba(8,5,13,0)');
    ctx.fillStyle = gTop;
    ctx.fillRect(0, 0, PAINTERLY_WIDTH, barH + 28);

    const gBot = ctx.createLinearGradient(0, PAINTERLY_HEIGHT, 0, PAINTERLY_HEIGHT - barH - 28);
    gBot.addColorStop(0, '#050308');
    gBot.addColorStop(0.76, '#08050d');
    gBot.addColorStop(1, 'rgba(8,5,13,0)');
    ctx.fillStyle = gBot;
    ctx.fillRect(0, PAINTERLY_HEIGHT - barH - 28, PAINTERLY_WIDTH, barH + 28);
  }

  // Victory sunrise wash
  if (rs.mode === 'victory') {
    const amt = Math.min(1, rs.victoryTimer / 2.2);
    ctx.fillStyle = `rgba(255, 224, 140, ${0.22 + amt * 0.25})`;
    ctx.fillRect(0, 0, PAINTERLY_WIDTH, PAINTERLY_HEIGHT);
    ctx.save();
    ctx.scale(SCALE_X, SCALE_Y);
    drawPaintedSunbeams(ctx, rs.time, 0.34);
    ctx.restore();
  }

  // Smooth fade on room transitions
  if (rs.transitionAlpha > 0.01) {
    ctx.fillStyle = `rgba(6, 4, 10, ${Math.min(1, rs.transitionAlpha)})`;
    ctx.fillRect(0, 0, PAINTERLY_WIDTH, PAINTERLY_HEIGHT);
  }
}

function getStaticRoomBackdrop(rs: RenderState): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const dawn = rs.room.id === 'crossroads' && rs.flags.curtainSwitch ? 'dawn' : 'night';
  const key = `${rs.room.id}_${dawn}_v2`;
  const hit = backdropCache.get(key);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = PAINTERLY_WIDTH;
  c.height = PAINTERLY_HEIGHT;
  const bctx = c.getContext('2d');
  if (!bctx) return null;

  bctx.save();
  bctx.scale(SCALE_X, SCALE_Y);
  drawStaticBackdropContents(bctx, rs);
  bctx.restore();
  backdropCache.set(key, c);
  return c;
}

function drawPaintedBackdrop(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  const { theme } = rs.room;
  const cached = getStaticRoomBackdrop(rs);
  if (cached) {
    ctx.drawImage(cached, 0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);
  } else {
    drawStaticBackdropContents(ctx, rs);
  }

  // Live animated hanging chains & tattered banners
  const roomSeed = hashString(rs.room.id);
  const rand = mulberry32(roomSeed + 77);
  const chainCount = theme.palette === 'catacomb' || theme.palette === 'belfry' ? 4 : 2;
  for (let i = 0; i < chainCount; i++) {
    const cx = 42 + rand() * 396;
    const len = 32 + rand() * 44;
    const sway = Math.sin(rs.time * (0.95 + i * 0.2) + i * 2.1) * 4.2;
    drawHangingChain(ctx, cx, 0, len, sway, 5.5, '#3b3347');
  }

  // Live swaying tattered banners framing sides
  const bannerXs = [26, 134, 348, 454];
  for (let i = 0; i < bannerXs.length; i++) {
    const bx = bannerXs[i];
    const sway = Math.sin(rs.time * 1.15 + i * 1.7) * 3.8;
    const len = 42 + (i % 2) * 20;
    const baseCol =
      theme.palette === 'reliquary'
        ? '#451426'
        : theme.palette === 'belfry'
        ? '#3b2b1d'
        : '#231b30';
    const trimCol = theme.palette === 'reliquary' ? '#c97b8e' : '#a88958';
    drawTatteredBanner(ctx, bx, 0, 15, len, sway, baseCol, trimCol, roomSeed + i * 31);
  }

  // Animated belfry clockwork gears & swinging scythe-pendulum
  if (theme.palette === 'belfry') {
    drawSpinningGear(ctx, 168, 86, 26, rs.time * 0.25, '#3a2b1d', '#735634');
    drawSpinningGear(ctx, 326, 108, 34, -rs.time * 0.18, '#302318', '#5e4527');
    const pSway = Math.sin(rs.time * 1.9) * 32;
    ctx.strokeStyle = '#634624';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(240, 0);
    ctx.lineTo(240 + pSway, 136);
    ctx.stroke();
    drawGlow(ctx, 240 + pSway, 136, 30, '#f2b85c', 0.3);
    // Crescent notched pendulum blade
    ctx.save();
    ctx.translate(240 + pSway, 136);
    ctx.rotate(-pSway * 0.01);
    const pGrad = ctx.createRadialGradient(-4, -3, 2, 0, 0, 16);
    pGrad.addColorStop(0, '#f5e2b5');
    pGrad.addColorStop(0.55, '#a87734');
    pGrad.addColorStop(1, '#3b2510');
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawCrack(ctx, -6, -4, 12, 0.8, 1, 712, 'rgba(20,12,6,0.75)', 0.8);
    ctx.restore();
  }

  // Animated Summit Clock face
  if (theme.hasClockBackdrop) {
    const p2 = (rs.boss?.phase ?? 1) >= 2;
    drawGlow(ctx, 240, 82, 104, p2 ? '#ff5c72' : '#d9a44c', 0.24);
    ctx.fillStyle = 'rgba(14, 9, 20, 0.92)';
    ctx.beginPath();
    ctx.roundRect(128, 44, 224, 72, 6);
    ctx.fill();
    ctx.strokeStyle = p2 ? '#e05268' : '#a87e3c';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    drawCrack(ctx, 136, 48, 36, 0.65, 2, 913, 'rgba(255,255,255,0.16)', 0.9);
    const label = formatClockTime(rs.clockMinutes).replace(' AM', '').replace(' PM', '');
    const blink = Math.floor(rs.time * 2) % 2 === 0;
    ctx.fillStyle = p2 ? '#ff6b7a' : '#f2c36b';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(blink ? label : label.replace(':', ' '), 226, 82);
    ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText(formatClockTime(rs.clockMinutes).slice(-2), 322, 88);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  // Drifting soot/fog mist ribbons along the floor
  ctx.fillStyle =
    theme.palette === 'reliquary'
      ? 'rgba(180, 62, 96, 0.075)'
      : theme.palette === 'belfry'
      ? 'rgba(176, 136, 78, 0.065)'
      : 'rgba(155, 168, 204, 0.065)';
  for (let i = 0; i < 4; i++) {
    const mx = ((rs.time * (7 + i) + i * 175) % 640) - 90;
    const my = 192 + (i % 2) * 16 + Math.sin(rs.time * 0.6 + i) * 3;
    ctx.beginPath();
    ctx.ellipse(mx, my, 98, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSpinningGear(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  angle: number,
  fill: string,
  rim: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = fill;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  const teeth = 10;
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i * Math.PI) / teeth;
    const rad = i % 2 === 0 ? r : r - 5;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = rim;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.arc(0, 0, r - 9, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#0d0914';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawStaticBackdropContents(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  const { theme } = rs.room;
  const seed = hashString(rs.room.id);
  const rand = mulberry32(seed);

  // Gritty deep sky/cavern gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, INTERNAL_HEIGHT);
  skyGrad.addColorStop(0, darkenHex(theme.bgTop, 0.72));
  skyGrad.addColorStop(0.5, darkenHex(theme.midColor, 0.76));
  skyGrad.addColorStop(1, '#09070f');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);

  // Weathered ashlar stone / heavy linen masonry blocks in the background
  ctx.save();
  for (let row = 0; row < 12; row++) {
    const by = row * 24;
    const offset = (row % 2) * 24;
    for (let col = -1; col < 11; col++) {
      const bx = col * 48 + offset;
      const tone = rand();
      ctx.fillStyle = tone > 0.6 ? 'rgba(255,248,236,0.024)' : tone < 0.3 ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(bx + 1, by + 1, 46, 22);
      ctx.strokeStyle = 'rgba(6, 4, 12, 0.36)';
      ctx.lineWidth = 0.85;
      ctx.strokeRect(bx, by, 48, 24);
      if (rand() < 0.14) {
        drawCrack(ctx, bx + rand() * 38, by + 2, 10 + rand() * 14, 1.2 + (rand() - 0.5), 1, seed + row * 100 + col, 'rgba(5,3,10,0.42)', 0.7);
      }
    }
  }
  ctx.restore();

  // Gritty water/soot seepage streaks dripping down upper walls
  for (let i = 0; i < 10; i++) {
    const sx = rand() * INTERNAL_WIDTH;
    const sl = 40 + rand() * 120;
    const sw = 8 + rand() * 18;
    const sg = ctx.createLinearGradient(sx, 0, sx, sl);
    sg.addColorStop(0, 'rgba(5, 3, 10, 0.42)');
    sg.addColorStop(1, 'rgba(5, 3, 10, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - sw * 0.5, 0, sw, sl);
  }

  // Far atmospheric back-glow
  drawGlow(
    ctx,
    INTERNAL_WIDTH * 0.5,
    84,
    185,
    theme.palette === 'reliquary'
      ? '#a82850'
      : theme.palette === 'belfry'
      ? '#c99640'
      : theme.palette === 'pillow'
      ? '#a86e8c'
      : '#5e649c',
    0.19
  );

  // Crumbling Gothic stone pillars with riveted iron bands, cross-hatching, & cobwebs
  for (let i = 0; i < 5; i++) {
    const x0 = i * 116 + 14;
    const x1 = x0 + 96;
    const mid = (x0 + x1) * 0.5;
    ctx.save();
    const colGrad = ctx.createLinearGradient(x0, 0, x0 + 20, 0);
    colGrad.addColorStop(0, 'rgba(6, 4, 12, 0.78)');
    colGrad.addColorStop(0.6, 'rgba(26, 20, 36, 0.58)');
    colGrad.addColorStop(1, 'rgba(182, 174, 204, 0.11)');
    ctx.fillStyle = colGrad;
    ctx.fillRect(x0, 0, 20, INTERNAL_HEIGHT);

    // Cross-hatch dark side of each pillar
    drawInkHatch(ctx, x0, 0, 12, INTERNAL_HEIGHT, 6, 'rgba(5, 3, 9, 0.45)', seed + i * 71, false);

    // Iron clamp bands + rivets
    for (let ry = 42; ry < 220; ry += 58) {
      ctx.fillStyle = '#1b1624';
      ctx.fillRect(x0 - 1, ry, 22, 4.5);
      ctx.fillStyle = 'rgba(205, 198, 220, 0.25)';
      ctx.fillRect(x0 + 2, ry + 1.5, 1.5, 1.5);
      ctx.fillRect(x0 + 16, ry + 1.5, 1.5, 1.5);
    }

    // Cracked lancet rib arch
    ctx.strokeStyle = 'rgba(8, 5, 14, 0.75)';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(x0 + 18, 134);
    ctx.quadraticCurveTo(x0 + 18, 26, mid, 4);
    ctx.quadraticCurveTo(x1 - 2, 26, x1 - 2, 134);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(205, 196, 224, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Cobwebs nestled inside the Gothic arch spandrels
    drawCobweb(ctx, x0 + 19, 18, 22, 26, 1, 1, 0.22);
    if (i % 2 === 0) {
      drawCobweb(ctx, x1 - 3, 18, 20, 22, -1, 1, 0.18);
    }
    ctx.restore();
  }

  // Under-bed catacomb special colossal coiled bed-springs & heavy timber slats!
  if (theme.palette === 'catacomb') {
    for (let sx = 64; sx <= 416; sx += 112) {
      // Heavy vertical floor slat beam
      ctx.fillStyle = '#140f12';
      ctx.fillRect(sx - 10, 0, 20, INTERNAL_HEIGHT);
      drawInkHatch(ctx, sx - 10, 0, 11, INTERNAL_HEIGHT, 5, 'rgba(0,0,0,0.6)', seed + sx, true);
      // Giant dark oxidized coil rising from bottom
      ctx.strokeStyle = 'rgba(12, 8, 12, 0.85)';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      for (let sy = 24; sy < 236; sy += 24) {
        ctx.moveTo(sx - 17, sy);
        ctx.lineTo(sx + 17, sy + 11);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(92, 66, 56, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let sy = 24; sy < 236; sy += 24) {
        ctx.moveTo(sx - 17, sy - 0.6);
        ctx.lineTo(sx + 17, sy + 10.4);
      }
      ctx.stroke();
    }
  }

  // Detailed weathered Bookshelf with tattered tomes, leather spine bands, cobwebs & spilled scroll
  if (theme.palette !== 'belfry' && theme.palette !== 'reliquary') {
    const sx = theme.windowSide === 'left' ? 344 : 36;
    ctx.fillStyle = '#140f1c';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(sx, 68, 82, 166, [10, 10, 0, 0]);
    ctx.fill();
    ctx.stroke();
    // Wood grain & inner crosshatch
    drawInkHatch(ctx, sx + 4, 72, 74, 158, 7, 'rgba(0,0,0,0.35)', seed + 505, false);
    drawCrack(ctx, sx + 12, 82, 22, 1.3, 1, seed + 506, 'rgba(220,208,190,0.08)', 0.8);
    drawCobweb(ctx, sx + 78, 74, 24, 22, -1, 1, 0.25);

    for (let sy = 100; sy < 214; sy += 28) {
      ctx.fillStyle = '#3b2824';
      ctx.fillRect(sx + 4, sy, 74, 3.5);
      ctx.fillStyle = 'rgba(235, 200, 150, 0.16)';
      ctx.fillRect(sx + 4, sy, 74, 1);

      for (let bx = 8; bx < 68; bx += 7.5) {
        if (rand() < 0.12) continue; // natural gap with cobweb/empty space
        const bh = 12 + Math.floor(rand() * 11);
        const bw = 5 + rand() * 2.2;
        const tilt = rand() < 0.2 ? (rand() - 0.5) * 0.24 : 0;
        ctx.save();
        ctx.translate(sx + bx, sy);
        ctx.rotate(tilt);
        const col =
          rand() < 0.35 ? '#4c323b' : rand() < 0.65 ? '#2f4152' : '#574332';
        ctx.fillStyle = col;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 0.8;
        ctx.fillRect(0, -bh, bw, bh);
        ctx.strokeRect(0, -bh, bw, bh);
        // Gold embossed spine bands
        ctx.fillStyle = 'rgba(218, 178, 102, 0.38)';
        ctx.fillRect(0.6, -bh + 3, bw - 1.2, 1);
        ctx.fillRect(0.6, -3.5, bw - 1.2, 1);
        ctx.restore();
      }
    }
  }

  // Cracked leaded diamond-pane Gothic Moonlight Window
  if (theme.hasWindow) {
    const wx =
      theme.windowSide === 'left'
        ? 54
        : theme.windowSide === 'right'
        ? 330
        : 192;
    const wy = 26;
    const ww = 96;
    const wh = 100;
    const cxW = wx + ww / 2;

    drawGlow(ctx, cxW, wy + 46, 118, rs.flags.curtainSwitch && rs.room.id === 'crossroads' ? '#f2c16b' : '#8aa6db', 0.22);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(wx, wy + wh);
    ctx.lineTo(wx, wy + 44);
    ctx.quadraticCurveTo(wx, wy, cxW, wy - 4);
    ctx.quadraticCurveTo(wx + ww, wy, wx + ww, wy + 44);
    ctx.lineTo(wx + ww, wy + wh);
    ctx.closePath();
    ctx.strokeStyle = '#0c0812';
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.strokeStyle = '#382c45';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.clip();
    const wSky = ctx.createLinearGradient(0, wy, 0, wy + wh);
    if (rs.flags.curtainSwitch && rs.room.id === 'crossroads') {
      wSky.addColorStop(0, '#465480');
      wSky.addColorStop(1, '#c98862');
    } else {
      wSky.addColorStop(0, '#090e1c');
      wSky.addColorStop(1, '#1d2a47');
    }
    ctx.fillStyle = wSky;
    ctx.fillRect(wx - 4, wy - 8, ww + 8, wh + 12);

    // Cratered crescent moon or hazy dawn sun
    if (rs.flags.curtainSwitch && rs.room.id === 'crossroads') {
      drawGlow(ctx, wx + 62, wy + 34, 34, '#ffdc8c', 0.62);
      ctx.fillStyle = '#fff0c4';
      ctx.beginPath();
      ctx.arc(wx + 62, wy + 34, 11, 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawGlow(ctx, wx + 28, wy + 28, 34, '#e8e0bd', 0.42);
      ctx.fillStyle = '#eee6cb';
      ctx.beginPath();
      ctx.arc(wx + 28, wy + 28, 9, 0.62, Math.PI * 2 - 0.95);
      ctx.quadraticCurveTo(wx + 23.5, wy + 28.5, wx + 28 + Math.cos(0.62) * 9, wy + 28 + Math.sin(0.62) * 9);
      ctx.closePath();
      ctx.fill();
    }

    // Diamond lead glass cames
    ctx.strokeStyle = 'rgba(12, 8, 20, 0.52)';
    ctx.lineWidth = 0.85;
    for (let o = -wh; o < ww + wh; o += 14) {
      ctx.beginPath();
      ctx.moveTo(wx + o, wy);
      ctx.lineTo(wx + o - wh * 0.7, wy + wh);
      ctx.moveTo(wx + o, wy);
      ctx.lineTo(wx + o + wh * 0.7, wy + wh);
      ctx.stroke();
    }

    // Hairline glass crack
    drawCrack(ctx, wx + 64, wy + 18, 28, 2.2, 2, seed + 888, 'rgba(220,235,255,0.28)', 0.9);

    // Heavy iron mullions
    ctx.strokeStyle = '#140f1c';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cxW, wy - 4);
    ctx.lineTo(cxW, wy + wh);
    ctx.moveTo(wx, wy + 52);
    ctx.lineTo(wx + ww, wy + 52);
    ctx.moveTo(wx + 18, wy + wh);
    ctx.quadraticCurveTo(wx + 18, wy + 28, cxW, wy + 6);
    ctx.quadraticCurveTo(wx + ww - 18, wy + 28, wx + ww - 18, wy + wh);
    ctx.stroke();
    ctx.restore();

    // Dusty diagonal moonlight shaft
    const shaft = ctx.createLinearGradient(cxW, wy + wh * 0.5, cxW + 24, INTERNAL_HEIGHT);
    shaft.addColorStop(0, 'rgba(168, 192, 232, 0.13)');
    shaft.addColorStop(1, 'rgba(168, 192, 232, 0)');
    ctx.fillStyle = shaft;
    ctx.beginPath();
    ctx.moveTo(wx + 6, wy + wh);
    ctx.lineTo(wx + ww - 6, wy + wh);
    ctx.lineTo(wx + ww + 62, INTERNAL_HEIGHT);
    ctx.lineTo(wx - 40, INTERNAL_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }

  // Belfry hanging oxidized bronze bells & organ pipes
  if (theme.palette === 'belfry') {
    for (let k = 0; k < 6; k++) {
      const pxPipe = 342 + k * 10;
      const hPipe = 66 + k * 12;
      const pg = ctx.createLinearGradient(pxPipe, 0, pxPipe + 6, 0);
      pg.addColorStop(0, '#362412');
      pg.addColorStop(0.5, '#b8904c');
      pg.addColorStop(1, '#26180a');
      ctx.fillStyle = pg;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.roundRect(pxPipe, -4, 6, hPipe, [0, 0, 3, 3]);
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = '#291e14';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(108, 0);
    ctx.lineTo(108, 66);
    ctx.stroke();
    const bg = ctx.createLinearGradient(86, 66, 130, 108);
    bg.addColorStop(0, '#c4964c');
    bg.addColorStop(0.55, '#6b471c');
    bg.addColorStop(1, '#261608');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(96, 66);
    ctx.lineTo(120, 66);
    ctx.bezierCurveTo(122, 86, 132, 98, 136, 108);
    ctx.lineTo(80, 108);
    ctx.bezierCurveTo(84, 98, 94, 86, 96, 66);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Verdigris patina streaks
    ctx.fillStyle = 'rgba(92, 152, 138, 0.25)';
    ctx.fillRect(92, 72, 4, 24);
    ctx.fillRect(114, 78, 3, 20);
  }

  // Reliquary grand cracked crimson stained-glass rose window
  if (theme.palette === 'reliquary') {
    const rx = 240;
    const ry = 104;
    drawGlow(ctx, rx, ry, 145, '#b82a54', 0.34);
    ctx.save();
    ctx.fillStyle = '#12060d';
    ctx.beginPath();
    ctx.arc(rx, ry, 70, 0, Math.PI * 2);
    ctx.fill();
    const rg = ctx.createRadialGradient(rx, ry, 8, rx, ry, 62);
    rg.addColorStop(0, '#e8cfa0');
    rg.addColorStop(0.28, '#c93e66');
    rg.addColorStop(0.68, '#661430');
    rg.addColorStop(1, '#240814');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(rx, ry, 61, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#12060d';
    ctx.lineWidth = 2.6;
    for (let a = 0; a < 12; a++) {
      const ang = (Math.PI * 2 * a) / 12;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + Math.cos(ang) * 61, ry + Math.sin(ang) * 61);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx + Math.cos(ang) * 44, ry + Math.sin(ang) * 44, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawCrack(ctx, rx - 30, ry - 20, 48, 0.85, 2, seed + 999, 'rgba(10, 4, 8, 0.8)', 1.2);
    ctx.restore();
  }

  // Distant jagged quilted cathedrals/hills with ink rim highlight
  for (let i = 0; i < 6; i++) {
    const hx = i * 102 - 20;
    const hy = 200 + (i % 2) * 12;
    ctx.fillStyle = 'rgba(8, 6, 14, 0.62)';
    ctx.beginPath();
    ctx.moveTo(hx - 20, INTERNAL_HEIGHT);
    ctx.quadraticCurveTo(hx + 48, hy - 22, hx + 124, INTERNAL_HEIGHT);
    ctx.fill();
    ctx.strokeStyle = 'rgba(195, 186, 214, 0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hx + 6, hy + 16);
    ctx.quadraticCurveTo(hx + 48, hy - 14, hx + 96, hy + 16);
    ctx.stroke();
  }
}

function drawPaintedFairyLights(ctx: CanvasRenderingContext2D, room: RoomDef, time: number): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(12, 9, 18, 0.85)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let x = 0; x <= INTERNAL_WIDTH; x += 12) {
    const y = 18 + Math.abs(Math.sin((x / 120) * Math.PI) * 12);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  for (let x = 22; x < INTERNAL_WIDTH; x += 34) {
    const y = 18 + Math.abs(Math.sin((x / 120) * Math.PI) * 12) + 2;
    const flicker = 0.55 + 0.45 * Math.sin(time * 3.1 + x * 0.17);
    // Tiny wrought iron lantern cage around each warm bulb
    ctx.strokeStyle = '#0c0812';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x - 1.8, y - 1.8, 3.6, 4.2);
    drawGlow(ctx, x, y + 0.5, 13, room.theme.fairyLight, flicker * 0.34);
    ctx.fillStyle = '#fff5cf';
    ctx.globalAlpha = flicker * 0.92;
    ctx.beginPath();
    ctx.arc(x, y + 0.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawPaintedSunbeams(ctx: CanvasRenderingContext2D, time: number, alpha: number): void {
  for (let i = 0; i < 3; i++) {
    const x0 = 56 + i * 136;
    const g = ctx.createLinearGradient(x0, 0, x0 - 40, INTERNAL_HEIGHT);
    g.addColorStop(0, `rgba(245, 206, 130, ${alpha + Math.sin(time * 1.2 + i) * 0.025})`);
    g.addColorStop(1, 'rgba(245, 206, 130, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + 58, 0);
    ctx.lineTo(x0 - 26, INTERNAL_HEIGHT);
    ctx.lineTo(x0 - 88, INTERNAL_HEIGHT);
    ctx.closePath();
    ctx.fill();
  }
}

function getStaticPlatformLayer(rs: RenderState): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const flagSig = (Object.keys(rs.flags) as Array<keyof WorldFlags>)
    .filter((k) => rs.flags[k])
    .sort()
    .join(',');
  const key = `${rs.room.id}_${flagSig}_v2`;
  const hit = platformLayerCache.get(key);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = PAINTERLY_WIDTH;
  c.height = PAINTERLY_HEIGHT;
  const g = c.getContext('2d');
  if (!g) return null;

  g.save();
  g.scale(SCALE_X, SCALE_Y);
  for (const p of rs.room.platforms) {
    if (p.requiresFlag && !rs.flags[p.requiresFlag]) continue;
    if (p.kind === 'pillow' || p.kind === 'warmpatch') continue;
    drawStaticDistressedPlatform(g, p, rs.room);
  }
  g.restore();

  platformLayerCache.set(key, c);
  return c;
}

function drawPaintedPlatforms(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  const cached = getStaticPlatformLayer(rs);
  if (cached) {
    ctx.drawImage(cached, 0, 0, INTERNAL_WIDTH, INTERNAL_HEIGHT);
  } else {
    for (const p of rs.room.platforms) {
      if (p.requiresFlag && !rs.flags[p.requiresFlag]) continue;
      if (p.kind === 'pillow' || p.kind === 'warmpatch') continue;
      drawStaticDistressedPlatform(ctx, p, rs.room);
    }
  }

  // Dynamic pillows, warmpatches, and subtle live flickering wax candles on select ledges
  for (const p of rs.room.platforms) {
    if (p.requiresFlag && !rs.flags[p.requiresFlag]) continue;
    if (p.kind === 'pillow') {
      drawDynamicPillow(ctx, p, rs.pillowCompress[p.id] ?? 0);
    } else if (p.kind === 'warmpatch') {
      drawDynamicWarmPatch(ctx, p, rs.time);
    } else if (p.kind === 'oneway' && p.w >= 54 && hashString(p.id) % 3 === 0) {
      drawCandleStub(
        ctx,
        p.x + p.w - 11,
        p.y,
        5.5 + (hashString(p.id) % 3),
        rs.time,
        hashString(p.id),
        (fx, fy, r, col, a) => drawGlow(ctx, fx, fy, r, col, a)
      );
    }
  }
}

function drawStaticDistressedPlatform(
  ctx: CanvasRenderingContext2D,
  p: PlatformDef,
  room: RoomDef
): void {
  const { x, y, w, h } = p;
  const seed = hashString(p.id);
  const rand = mulberry32(seed);
  const { theme } = room;

  ctx.save();

  // Iron support brackets underneath floating one-way ledges
  if (p.kind === 'oneway' && w >= 36 && h <= 16) {
    ctx.strokeStyle = '#140f1c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x + 9, y + h - 1);
    ctx.lineTo(x + 5, y + h + 6);
    ctx.moveTo(x + w - 9, y + h - 1);
    ctx.lineTo(x + w - 5, y + h + 6);
    ctx.stroke();
    ctx.strokeStyle = '#4f465e';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Deep shadow wash right beneath ledge
  ctx.fillStyle = 'rgba(4, 2, 8, 0.45)';
  ctx.fillRect(x + 1, y + h - 1, w - 2, p.kind === 'solid' ? 0 : 4);

  // Hand-drawn distressed rough contour path
  buildDistressedRectPath(ctx, x, y, w, h, seed, p.kind === 'oneway' ? 0.85 : 1.25, 16);

  const g = ctx.createLinearGradient(x, y, x, y + h);
  if (p.kind === 'bridge') {
    g.addColorStop(0, '#9bb5cf');
    g.addColorStop(0.32, '#435b78');
    g.addColorStop(1, '#192433');
  } else if (p.kind === 'headboard') {
    g.addColorStop(0, '#a3714d');
    g.addColorStop(0.35, '#4d3020');
    g.addColorStop(1, '#21130c');
  } else if (p.kind === 'duvet') {
    g.addColorStop(0, '#8ba4c4');
    g.addColorStop(0.3, '#364b69');
    g.addColorStop(1, '#151f2e');
  } else if (p.kind === 'memoryfoam') {
    g.addColorStop(0, '#d2bede');
    g.addColorStop(0.38, '#775e8a');
    g.addColorStop(1, '#32243d');
  } else if (p.kind === 'textbook') {
    g.addColorStop(0, '#e3d5ba');
    g.addColorStop(0.24, p.color ?? '#733838');
    g.addColorStop(1, '#291318');
  } else {
    g.addColorStop(0, darkenHex(theme.floorMain, 0.9));
    g.addColorStop(0.26, darkenHex(theme.floorTrim, 0.85));
    g.addColorStop(1, '#0e0a14');
  }
  ctx.fillStyle = g;
  ctx.fill();

  // Clip interior for gritty engraved hatching, masonry joints, rivets, cracks, and stitches
  ctx.save();
  ctx.clip();

  const hPat = getHatchPattern(ctx);
  if (hPat) {
    ctx.fillStyle = hPat;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x, y + Math.min(8, h * 0.45), w, h);
    ctx.globalAlpha = 1;
  }

  // Flagstone/plank seams & cracks on wide solids
  if (w >= 42) {
    ctx.strokeStyle = 'rgba(6, 4, 12, 0.55)';
    ctx.lineWidth = 0.9;
    const step = p.kind === 'textbook' ? 999 : 28;
    for (let sx = x + step; sx < x + w - 12; sx += step + rand() * 14) {
      ctx.beginPath();
      ctx.moveTo(sx, y + 1);
      ctx.lineTo(sx + (rand() - 0.5) * 2, y + Math.min(h, 24));
      ctx.stroke();
      if (rand() < 0.45) {
        drawCrack(ctx, sx, y + 4, 10 + rand() * 10, 1.5, 1, seed + Math.floor(sx), 'rgba(6,4,12,0.68)', 0.8);
      }
    }
  }

  // Textbook page lines & leather bands
  if (p.kind === 'textbook') {
    ctx.fillStyle = '#e8dbc2';
    ctx.fillRect(x + 2, y + 2, w - 4, 4);
    ctx.strokeStyle = '#635340';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 3.5);
    ctx.lineTo(x + w - 2, y + 3.5);
    ctx.stroke();
    ctx.fillStyle = '#d4a652';
    ctx.fillRect(x + 7, y + 5, 3, h);
    ctx.fillRect(x + w - 10, y + 5, 3, h);
  }

  // Distressed stitched cloth hem near top edge
  if (w >= 32 && p.kind !== 'textbook' && p.kind !== 'headboard') {
    ctx.strokeStyle = 'rgba(240, 228, 206, 0.30)';
    ctx.lineWidth = 0.9;
    for (let sx = x + 6; sx < x + w - 8; sx += 9) {
      ctx.beginPath();
      ctx.moveTo(sx, y + 4.5);
      ctx.lineTo(sx + 4.5, y + 4.5 + (rand() - 0.5) * 0.6);
      ctx.stroke();
    }
  }

  // Corner iron rivets on platforms
  ctx.fillStyle = '#241e2e';
  if (w >= 28 && h >= 10) {
    ctx.fillRect(x + 3.5, y + h - 4.5, 2, 2);
    ctx.fillRect(x + w - 5.5, y + h - 4.5, 2, 2);
    ctx.fillStyle = 'rgba(220, 214, 232, 0.4)';
    ctx.fillRect(x + 3.5, y + h - 4.5, 1, 1);
    ctx.fillRect(x + w - 5.5, y + h - 4.5, 1, 1);
  }

  // Underside deep ink-crosshatch band
  if (h >= 12) {
    drawInkHatch(ctx, x, y + h * 0.52, w, h * 0.48, 5, 'rgba(6, 4, 12, 0.55)', seed + 17, false);
  }

  ctx.restore();

  // Crisp thick hand-inked outer border
  buildDistressedRectPath(ctx, x, y, w, h, seed, p.kind === 'oneway' ? 0.85 : 1.25, 16);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.stroke();

  // High-contrast worn bone-pale top rim so playable ground pops against gritty darkness!
  ctx.strokeStyle = 'rgba(248, 240, 228, 0.66)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 0.8);
  ctx.lineTo(x + w - 2, y + 0.8);
  ctx.stroke();

  // Hanging frayed cloth threads & lint tufts dangling off undersides
  if (w >= 40) {
    ctx.strokeStyle = 'rgba(205, 194, 212, 0.34)';
    ctx.lineWidth = 0.7;
    const threads = Math.min(5, Math.floor(w / 32));
    for (let i = 0; i < threads; i++) {
      const tx = x + 12 + rand() * (w - 24);
      const tlen = 4 + rand() * 7;
      ctx.beginPath();
      ctx.moveTo(tx, y + h - 1);
      ctx.quadraticCurveTo(tx + (rand() - 0.5) * 4, y + h + tlen * 0.5, tx + (rand() - 0.5) * 5, y + h + tlen);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawDynamicPillow(ctx: CanvasRenderingContext2D, p: PlatformDef, compress: number): void {
  const ph = Math.max(8, p.h - compress * 3);
  const y = p.y + compress * 3;
  const { x, w } = p;
  ctx.save();
  const pg = ctx.createLinearGradient(x, y, x, y + ph);
  pg.addColorStop(0, '#eee0e2');
  pg.addColorStop(0.48, '#c9aeb4');
  pg.addColorStop(1, '#755666');
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, ph, Math.min(7, ph * 0.46));
  ctx.fill();

  // Diamond tufting & button dimples
  ctx.save();
  ctx.clip();
  const hPat = getHatchPattern(ctx);
  if (hPat) {
    ctx.fillStyle = hPat;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(x, y + ph * 0.5, w, ph * 0.5);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = 'rgba(58, 36, 48, 0.4)';
  ctx.lineWidth = 0.8;
  for (let bx = x + 14; bx < x + w - 10; bx += 18) {
    ctx.fillStyle = '#523442';
    ctx.beginPath();
    ctx.arc(bx, y + ph * 0.52, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(bx - 5, y);
    ctx.lineTo(bx, y + ph * 0.52);
    ctx.lineTo(bx + 5, y);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.roundRect(x, y, w, ph, Math.min(7, ph * 0.46));
  ctx.stroke();

  // Frayed gold corner tassels
  ctx.fillStyle = '#cfa052';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.8;
  for (const tx of [x + 1, x + w - 1]) {
    ctx.beginPath();
    ctx.moveTo(tx, y + ph - 2);
    ctx.lineTo(tx - 2.6, y + ph + 3.8);
    ctx.lineTo(tx + 2.6, y + ph + 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawDynamicWarmPatch(ctx: CanvasRenderingContext2D, p: PlatformDef, time: number): void {
  const glow = 0.55 + 0.25 * Math.sin(time * 4.5 + p.x);
  drawGlow(ctx, p.x + p.w * 0.5, p.y, Math.max(p.w * 0.5, 36), '#e07238', glow * 0.36);
  ctx.save();
  const g = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
  g.addColorStop(0, '#eb7f42');
  g.addColorStop(0.35, '#4c2020');
  g.addColorStop(1, '#1a0c10');
  ctx.fillStyle = g;
  buildDistressedRectPath(ctx, p.x, p.y, p.w, p.h, hashString(p.id), 1.0, 14);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  drawCrack(ctx, p.x + 8, p.y + 3, p.w * 0.5, 0.1, 2, hashString(p.id), '#ffc878', 0.8);
  ctx.restore();
}

function drawPaintedDoorsAndGates(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  const { room, flags, time } = rs;
  for (const d of room.doors) {
    if (d.isCitadelGate) {
      const gx = d.x + d.w / 2;
      const gy = 22;
      drawGlow(ctx, gx - 16, gy, 14, flags.curtainSwitch ? '#f2c16b' : '#322842', flags.curtainSwitch ? 0.65 : 0.15);
      drawGlow(ctx, gx + 16, gy, 14, flags.alarmSwitch ? '#68c8db' : '#322842', flags.alarmSwitch ? 0.65 : 0.15);
      ctx.fillStyle = flags.curtainSwitch ? '#f2c16b' : '#2e243d';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(gx - 16, gy - 7.5);
      ctx.lineTo(gx - 8.5, gy);
      ctx.lineTo(gx - 16, gy + 7.5);
      ctx.lineTo(gx - 23.5, gy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = flags.alarmSwitch ? '#68c8db' : '#2e243d';
      ctx.beginPath();
      ctx.moveTo(gx + 16, gy - 7.5);
      ctx.lineTo(gx + 23.5, gy);
      ctx.lineTo(gx + 16, gy + 7.5);
      ctx.lineTo(gx + 8.5, gy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    const pulse = 0.25 + 0.14 * Math.sin(time * 3);
    if (d.side === 'down') {
      const mx = d.x + d.w * 0.5;
      const my = 236 + Math.sin(time * 4) * 2.5;
      // Dark catacomb shaft + iron ladder rungs below the trapdoor!
      ctx.fillStyle = '#07040b';
      ctx.fillRect(d.x + 2, 230, d.w - 4, 42);
      ctx.strokeStyle = '#3d3345';
      ctx.lineWidth = 1.2;
      for (let ry = 236; ry < 268; ry += 9) {
        ctx.beginPath();
        ctx.moveTo(d.x + 12, ry);
        ctx.lineTo(d.x + d.w - 12, ry);
        ctx.stroke();
      }
      drawGlow(ctx, mx, INTERNAL_HEIGHT - 8, 36, '#76c4d4', pulse + 0.18);
      ctx.strokeStyle = `rgba(160, 224, 240, ${pulse + 0.45})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mx - 8, my);
      ctx.lineTo(mx, my + 7);
      ctx.lineTo(mx + 8, my);
      ctx.stroke();
    } else if (d.side === 'left') {
      drawGlow(ctx, 4, d.y + d.h * 0.5, 22, '#e3b25a', pulse);
    } else if (d.side === 'right') {
      drawGlow(ctx, INTERNAL_WIDTH - 4, d.y + d.h * 0.5, 22, '#e3b25a', pulse);
    } else if (d.side === 'up') {
      drawGlow(ctx, d.x + d.w * 0.5, 4, 24, '#e3b25a', pulse);
    }
  }
}

function drawPaintedProps(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  const { room, flags, lastLampRoom, time } = rs;

  // Weathered splintered wood signs with curled parchment & iron nail
  for (const s of room.signs) {
    const lean = ((hashString(s.id) % 5) - 2) * 0.025;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(lean);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -21);
    ctx.stroke();
    ctx.strokeStyle = '#473022';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#dfd0a2';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-10.5, -26.5, 21, 12.5, 1.5);
    ctx.fill();
    ctx.stroke();
    // Iron nail + woodgrain crease
    ctx.fillStyle = '#241e24';
    ctx.fillRect(-0.8, -25.2, 1.6, 1.6);
    ctx.strokeStyle = 'rgba(72, 52, 32, 0.28)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(-8, -16.5);
    ctx.lineTo(7, -16.5);
    ctx.stroke();

    ctx.strokeStyle = '#1f160e';
    ctx.lineWidth = 1.6;
    if (s.arrow === 'left') {
      ctx.beginPath();
      ctx.moveTo(5, -20.2);
      ctx.lineTo(-5, -20.2);
      ctx.lineTo(-1, -23.4);
      ctx.moveTo(-5, -20.2);
      ctx.lineTo(-1, -17.0);
      ctx.stroke();
    } else if (s.arrow === 'right') {
      ctx.beginPath();
      ctx.moveTo(-5, -20.2);
      ctx.lineTo(5, -20.2);
      ctx.lineTo(1, -23.4);
      ctx.moveTo(5, -20.2);
      ctx.lineTo(1, -17.0);
      ctx.stroke();
    } else if (s.arrow === 'up') {
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(0, -24.2);
      ctx.lineTo(-3.2, -21);
      ctx.moveTo(0, -24.2);
      ctx.lineTo(3.2, -21);
      ctx.stroke();
    } else if (s.arrow === 'down') {
      ctx.beginPath();
      ctx.moveTo(0, -24.2);
      ctx.lineTo(0, -16);
      ctx.lineTo(-3.2, -19.2);
      ctx.moveTo(0, -16);
      ctx.lineTo(3.2, -19.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Riveted iron switches with glass signal bulbs
  for (const sw of room.switches) {
    const active = flags[sw.id];
    ctx.fillStyle = '#2b2022';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(sw.x - 8, sw.y - 6, 16, 6, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = active ? '#ebd08a' : '#7a685e';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(sw.x, sw.y - 5);
    ctx.lineTo(sw.x + (active ? 7 : -7), sw.y - 19);
    ctx.stroke();
    drawGlow(ctx, sw.x + (active ? 7 : -7), sw.y - 19, 13, active ? '#ffd070' : '#c95656', active ? 0.62 : 0.28);
    ctx.fillStyle = active ? '#fff2c2' : '#c95656';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sw.x + (active ? 7 : -7), sw.y - 19, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Ornate wrought-iron Study Lamp (cracked parchment shade, warm filigree, orbiting motes)
  if (room.lamp) {
    const lx = room.lamp.x;
    const ly = room.lamp.y;
    const lit = lastLampRoom === room.id || room.id === 'crossroads';
    if (lit) {
      drawGlow(ctx, lx, ly - 18, 54 + Math.sin(time * 4.1) * 5, '#f2b85c', 0.45);
    }
    // Wrought-iron filigree base
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(lx - 8, ly - 0.5);
    ctx.lineTo(lx + 8, ly - 0.5);
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx, ly - 17);
    ctx.stroke();
    ctx.strokeStyle = '#9e7a44';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Ribbed aged shade
    ctx.fillStyle = lit ? '#f2cc7a' : '#3a3245';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lx - 10, ly - 12);
    ctx.quadraticCurveTo(lx - 5, ly - 24, lx, ly - 24);
    ctx.quadraticCurveTo(lx + 5, ly - 24, lx + 10, ly - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (lit) {
      // Orbiting tiny lamp moth
      const ma = time * 3.8;
      ctx.fillStyle = '#fff5d6';
      ctx.beginPath();
      ctx.arc(lx + Math.cos(ma) * 14, ly - 19 + Math.sin(ma * 2) * 4, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tiny stack of notebooks beside lamp
    ctx.fillStyle = '#4f3538';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9;
    ctx.fillRect(lx - 15, ly - 3.5, 7, 3.5);
    ctx.strokeRect(lx - 15, ly - 3.5, 7, 3.5);
  }

  // Cracked brass bedside alarm clock in Crossroads
  if (room.hasAlarmProp) {
    drawGlow(ctx, 151, 217, 22, '#db6a4a', 0.35 + Math.sin(time * 5) * 0.1);
    ctx.fillStyle = '#4d2020';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(151, 217, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tiny twin bells
    ctx.fillStyle = '#c4964c';
    ctx.beginPath();
    ctx.arc(146.5, 211.5, 2.2, 0, Math.PI * 2);
    ctx.arc(155.5, 211.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ebe0bf';
    ctx.beginPath();
    ctx.arc(151, 217, 4.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1f1215';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(151, 217);
    ctx.lineTo(151, 214);
    ctx.moveTo(151, 217);
    ctx.lineTo(154, 218);
    ctx.stroke();
  }
}

function drawPaintedChests(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  const chests = rs.room.chests;
  if (!chests) return;
  for (const ch of chests) {
    const opened = rs.openedChests.has(ch.id);
    if (!opened) {
      drawGlow(ctx, ch.x, ch.y - 8, 24 + Math.sin(rs.time * 4 + ch.x) * 3, '#e8b85c', 0.44);
    }
    ctx.save();
    ctx.fillStyle = opened ? '#291c18' : '#52321e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(ch.x - 9.5, ch.y - 12.5, 19, 12.5, [4, 4, 1.5, 1.5]);
    ctx.fill();
    ctx.stroke();
    // Iron strap bands
    ctx.fillStyle = '#2d2633';
    ctx.fillRect(ch.x - 6, ch.y - 12, 2, 12);
    ctx.fillRect(ch.x + 4, ch.y - 12, 2, 12);
    // Tarnished brass seam & clasp
    ctx.strokeStyle = '#c99b49';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(ch.x - 8.5, ch.y - 7);
    ctx.lineTo(ch.x + 8.5, ch.y - 7);
    ctx.stroke();
    if (!opened) {
      ctx.fillStyle = '#fff0b8';
      ctx.fillRect(ch.x - 1.5, ch.y - 8.5, 3, 3);
    }
    ctx.restore();
  }
}

function drawPaintedSprings(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  for (const s of rs.room.springs) {
    const comp = rs.springCompress[s.id] ?? 0;
    const h = Math.max(4, s.h - comp * 5);
    const y = s.y + s.h - h;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    for (let cx = s.x + 5; cx < s.x + s.w - 4; cx += 8) {
      ctx.beginPath();
      ctx.moveTo(cx - 2.5, s.y + s.h);
      ctx.lineTo(cx + 2.5, y + h * 0.5);
      ctx.lineTo(cx - 2.5, y + 2);
      ctx.stroke();
    }
    ctx.strokeStyle = '#9aa0b0';
    ctx.lineWidth = 1.2;
    for (let cx = s.x + 5; cx < s.x + s.w - 4; cx += 8) {
      ctx.beginPath();
      ctx.moveTo(cx - 2.5, s.y + s.h);
      ctx.lineTo(cx + 2.5, y + h * 0.5);
      ctx.lineTo(cx - 2.5, y + 2);
      ctx.stroke();
    }
    // Weathered timber top plate with nails
    ctx.fillStyle = '#c48347';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(s.x, y, s.w, 3.8, 1);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff0cc';
    ctx.fillRect(s.x + 2, y + 0.7, s.w - 4, 0.8);
  }
}

function drawPaintedClusters(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  for (const c of rs.room.slumberClusters) {
    if (rs.collectedClusters.has(c.id)) continue;
    const bob = Math.sin(rs.time * 3.8 + c.x) * 2.6;
    drawGlow(ctx, c.x, c.y + bob, 19, '#a694e8', 0.45);
    ctx.save();
    ctx.fillStyle = '#c7b8f0';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 7.5 + bob);
    ctx.lineTo(c.x + 4.8, c.y - 1 + bob);
    ctx.lineTo(c.x, c.y + 7.5 + bob);
    ctx.lineTo(c.x - 4.8, c.y - 1 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Inner faceted crystal sheen
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 5.5 + bob);
    ctx.lineTo(c.x - 2.5, c.y - 1 + bob);
    ctx.lineTo(c.x, c.y + 2 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

export function drawPaintedWeaponGlyph(
  ctx: CanvasRenderingContext2D,
  wid: WeaponId,
  x: number,
  y: number,
  facing: -1 | 1,
  scale = 1
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;

  if (wid === 'velvet_scythe') {
    ctx.strokeStyle = '#c99b49';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-6, 7);
    ctx.lineTo(5, -7);
    ctx.stroke();
    ctx.fillStyle = '#e87ca8';
    ctx.beginPath();
    ctx.moveTo(5, -7);
    ctx.quadraticCurveTo(14, -6, 10, 3);
    ctx.quadraticCurveTo(7, -3, 1.5, -4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (wid === 'clapper_mace') {
    ctx.strokeStyle = '#6e4a2b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-5, 6);
    ctx.lineTo(4, -5);
    ctx.stroke();
    ctx.fillStyle = '#e3b859';
    ctx.beginPath();
    ctx.arc(5, -6, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Iron spikes
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(5 + Math.cos(a) * 4, -6 + Math.sin(a) * 4);
      ctx.lineTo(5 + Math.cos(a) * 6.4, -6 + Math.sin(a) * 6.4);
      ctx.stroke();
    }
  } else if (wid === 'heavy_textbook') {
    ctx.fillStyle = '#753038';
    ctx.beginPath();
    ctx.roundRect(-5, -6, 10, 11, 1.2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e6d7b8';
    ctx.fillRect(-2.5, -4, 6, 7);
    ctx.fillStyle = '#c99b49';
    ctx.fillRect(-5, -3.5, 2, 1.4);
    ctx.fillRect(-5, 1.5, 2, 1.4);
  } else if (wid === 'cold_brew_thermos') {
    ctx.fillStyle = '#6fb8cc';
    ctx.beginPath();
    ctx.roundRect(-3.6, -7, 7.2, 13, 1.8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d4f2f8';
    ctx.fillRect(-2, -4.5, 1.8, 8);
  } else if (wid === 'drafting_compass') {
    ctx.strokeStyle = '#d4e2f0';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2, -8);
    ctx.lineTo(-4.5, 6);
    ctx.moveTo(-2, -8);
    ctx.lineTo(3, 6);
    ctx.stroke();
    ctx.fillStyle = '#c99b49';
    ctx.beginPath();
    ctx.arc(-2, -8, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (wid === 'brass_bell') {
    ctx.fillStyle = '#cfa04c';
    ctx.beginPath();
    ctx.moveTo(-4, 4);
    ctx.quadraticCurveTo(-3, -6, 0, -7);
    ctx.quadraticCurveTo(3, -6, 4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (wid === 'protract_glaive') {
    ctx.strokeStyle = '#8c6943';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-4, 7);
    ctx.lineTo(2, -7);
    ctx.stroke();
    ctx.fillStyle = '#8fd8e8';
    ctx.beginPath();
    ctx.arc(2, -5, 5, -Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (wid === 'ballpoint_pen') {
    ctx.fillStyle = '#5e709e';
    ctx.beginPath();
    ctx.moveTo(-2, 6);
    ctx.lineTo(1, -9);
    ctx.lineTo(3, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dce6f5';
    ctx.fillRect(-0.5, -10.5, 2.2, 2.5);
  } else {
    // Sleek notched Steel Ruler / Bookmark Blade with crossguard hilt
    ctx.fillStyle = wid === 'bookmark_blade' ? '#b8a6e8' : '#b8c6d6';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-1.35, 3.2);
    ctx.lineTo(-1.15, -9.8);
    ctx.lineTo(0.25, -12.6);
    ctx.lineTo(1.35, -9.6);
    ctx.lineTo(1.45, 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Bright beveled steel edge sheen
    ctx.fillStyle = '#f2f7fc';
    ctx.beginPath();
    ctx.moveTo(-0.3, 2.5);
    ctx.lineTo(-0.15, -9.4);
    ctx.lineTo(0.25, -11.4);
    ctx.lineTo(0.55, -9.4);
    ctx.lineTo(0.4, 2.5);
    ctx.closePath();
    ctx.fill();
    // Millimeter hatch marks
    ctx.strokeStyle = '#293040';
    ctx.lineWidth = 0.6;
    for (let ty = -7.5; ty <= 1; ty += 2.6) {
      ctx.beginPath();
      ctx.moveTo(-1.1, ty);
      ctx.lineTo(0.1, ty);
      ctx.stroke();
    }
    // Tarnished brass crossguard & dark wrapped grip
    ctx.fillStyle = '#9c783c';
    ctx.beginPath();
    ctx.roundRect(-3.4, 2.8, 6.8, 1.6, 0.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2a1f24';
    ctx.fillRect(-1.0, 4.4, 2.0, 3.8);
    ctx.strokeRect(-1.0, 4.4, 2.0, 3.8);
  }
  ctx.restore();
}

function drawPaintedWeaponPickups(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  if (!rs.room.weaponPickups) return;
  for (const wp of rs.room.weaponPickups) {
    if (rs.unlockedWeapons.has(wp.weaponId)) continue;
    const bob = Math.sin(rs.time * 3.6 + wp.x) * 3;
    drawGlow(ctx, wp.x, wp.y + bob, 22, '#e8b85c', 0.48);
    drawPaintedWeaponGlyph(ctx, wp.weaponId, wp.x, wp.y + bob, 1, 1.18);
  }
}

function drawPaintedSleepShade(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  const shade = rs.sleepShade;
  if (!shade || shade.roomId !== rs.room.id) return;
  const bob = Math.sin(rs.time * 3.2) * 3;
  drawGlow(ctx, shade.x + 6, shade.y + 8 + bob, 26, '#755cb8', 0.5);
  ctx.save();
  ctx.fillStyle = '#0e0917';
  ctx.strokeStyle = '#b4a2e0';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(shade.x + 6, shade.y - 2 + bob);
  ctx.quadraticCurveTo(shade.x + 15, shade.y + 6 + bob, shade.x + 12, shade.y + 18 + bob);
  ctx.lineTo(shade.x + 8, shade.y + 14 + bob);
  ctx.lineTo(shade.x + 5, shade.y + 19 + bob);
  ctx.lineTo(shade.x + 1, shade.y + 15 + bob);
  ctx.quadraticCurveTo(shade.x - 3, shade.y + 6 + bob, shade.x + 6, shade.y - 2 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f2ecff';
  ctx.beginPath();
  ctx.ellipse(shade.x + 4, shade.y + 6.5 + bob, 1.4, 2.2, 0.2, 0, Math.PI * 2);
  ctx.ellipse(shade.x + 9, shade.y + 6.5 + bob, 1.4, 2.2, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPaintedBonusCaches(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  for (const bc of rs.bonusCaches) {
    if (rs.collectedClusters.has(bc.id)) continue;
    const bob = Math.sin(rs.time * 4.2 + bc.x * 0.2) * 2.8;
    drawGlow(ctx, bc.x, bc.y + bob, 22, '#f2c16b', 0.52);
    ctx.save();
    ctx.translate(bc.x, bc.y + bob);
    // Warm gilded daily seed cache diamond-lantern
    ctx.fillStyle = '#3b2416';
    ctx.strokeStyle = '#ffd978';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6.5, -1);
    ctx.lineTo(0, 8);
    ctx.lineTo(-6.5, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff0b8';
    ctx.beginPath();
    ctx.arc(0, -1, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPaintedTempWarmPatch(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  const wp = rs.tempWarmPatch;
  if (!wp || wp.life <= 0) return;
  const pulse = 0.65 + 0.35 * Math.sin(rs.time * 10);
  const fade = Math.min(1, wp.life / 0.8);
  ctx.save();
  ctx.globalAlpha = fade;
  drawGlow(ctx, wp.x + wp.w * 0.5, 224, wp.w * 0.6, '#ff6d38', 0.48 * pulse);
  const g = ctx.createLinearGradient(wp.x, 214, wp.x, 228);
  g.addColorStop(0, 'rgba(255, 198, 92, 0.92)');
  g.addColorStop(0.5, 'rgba(224, 92, 42, 0.85)');
  g.addColorStop(1, 'rgba(72, 18, 14, 0.2)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(wp.x, 218, wp.w, 10, 4);
  ctx.fill();
  ctx.strokeStyle = '#ffd999';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawBedroomStreakProps(ctx: CanvasRenderingContext2D, streak: number, time: number): void {
  ctx.save();
  // Day 1: Steaming ceramic mug beside the Crossroads study lamp
  if (streak >= 1) {
    const mx = 128;
    const my = 224;
    ctx.fillStyle = '#e8dfd1';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(mx - 4, my - 7, 8, 7, [1, 1, 2, 2]);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(mx + 4.5, my - 3.6, 2, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
    ctx.fillStyle = '#633c26';
    ctx.fillRect(mx - 2.8, my - 6.2, 5.6, 1.5);
    // Animated rising steam wisps
    ctx.strokeStyle = 'rgba(245, 240, 232, 0.45)';
    ctx.lineWidth = 0.9;
    for (let i = 0; i < 2; i++) {
      const p = (time * 0.9 + i * 0.5) % 1;
      const sx = mx - 1.5 + i * 3 + Math.sin(time * 4 + i * 2) * 1.6;
      const sy = my - 8 - p * 12;
      ctx.globalAlpha = (1 - p) * 0.55;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + 2, sy - 2.5, sx, sy - 5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Day 2: Potted plant with swaying leafy sprigs
  if (streak >= 2) {
    const px = 228;
    const py = 224;
    ctx.fillStyle = '#9e563b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px - 5, py - 8);
    ctx.lineTo(px + 5, py - 8);
    ctx.lineTo(px + 3.6, py);
    ctx.lineTo(px - 3.6, py);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#b86848';
    ctx.fillRect(px - 5.6, py - 10, 11.2, 2.5);
    ctx.strokeRect(px - 5.6, py - 10, 11.2, 2.5);
    const sway = Math.sin(time * 1.8) * 1.2;
    for (const dir of [-1, 0, 1]) {
      ctx.fillStyle = dir === 0 ? '#6bb87b' : '#4a8f5b';
      ctx.beginPath();
      ctx.moveTo(px, py - 10);
      ctx.quadraticCurveTo(px + dir * 7 + sway, py - 18, px + dir * 9 + sway, py - 21 + Math.abs(dir) * 3);
      ctx.quadraticCurveTo(px + dir * 2 + sway * 0.5, py - 16, px, py - 10);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Day 3: Neatly folded quilted blanket stack
  if (streak >= 3) {
    const bx = 248;
    const by = 224;
    const colors = ['#4b5f87', '#754861', '#c7b8a8'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = colors[i];
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(bx - 9, by - 4 - i * 3.8, 18, 4.2, 1.5);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#d9a44c';
    ctx.fillRect(bx - 1.5, by - 12, 3, 12);
  }

  // Day 5: Curled-up sleeping cat with gentle breathing & ear twitch
  if (streak >= 5) {
    const cx = 211;
    const cy = 224;
    const breath = Math.sin(time * 2.2) * 0.7;
    ctx.fillStyle = '#292233';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 4.5 + breath * 0.4, 8.5, 4.8 - breath * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tail curled around
    ctx.strokeStyle = '#3b3248';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx + 2, cy - 3.2, 6.2, 0.2, Math.PI * 0.85);
    ctx.stroke();
    // Head + tiny pointed ears
    const twitch = Math.sin(time * 7.5) > 0.94 ? 1.2 : 0;
    ctx.fillStyle = '#2e2638';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx - 5.5, cy - 6.8 + breath * 0.3, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 8.5, cy - 9.4);
    ctx.lineTo(cx - 7.8, cy - 13.2 - twitch);
    ctx.lineTo(cx - 5.4, cy - 10.2);
    ctx.moveTo(cx - 5.2, cy - 10.2);
    ctx.lineTo(cx - 3.2, cy - 13.1);
    ctx.lineTo(cx - 2.2, cy - 9.2);
    ctx.fill();
    ctx.stroke();
    // Closed peaceful eye curve
    ctx.strokeStyle = '#e8d8b8';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(cx - 7.2, cy - 6.5);
    ctx.lineTo(cx - 5.0, cy - 6.5);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWeatherAtmosphere(
  ctx: CanvasRenderingContext2D,
  weatherId: WeatherId,
  time: number
): void {
  if (weatherId === 'clear') return;
  ctx.save();
  if (weatherId === 'rainy') {
    ctx.strokeStyle = 'rgba(130, 190, 240, 0.24)';
    ctx.lineWidth = 1.0;
    for (let i = 0; i < 34; i++) {
      const rx = ((i * 37 + time * 115) % (INTERNAL_WIDTH + 60)) - 30;
      const ry = ((i * 61 + time * 260) % (INTERNAL_HEIGHT + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 13);
      ctx.stroke();
    }
  } else if (weatherId === 'winter_blankets') {
    ctx.fillStyle = 'rgba(225, 240, 255, 0.42)';
    for (let i = 0; i < 24; i++) {
      const fx = ((i * 47 + Math.sin(time * 0.9 + i) * 18 + time * 12) % INTERNAL_WIDTH + INTERNAL_WIDTH) % INTERNAL_WIDTH;
      const fy = ((i * 29 + time * (18 + (i % 4) * 5)) % INTERNAL_HEIGHT);
      ctx.beginPath();
      ctx.arc(fx, fy, i % 3 === 0 ? 1.5 : 0.95, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (weatherId === 'exam_day') {
    ctx.fillStyle = 'rgba(245, 184, 91, 0.24)';
    for (let i = 0; i < 12; i++) {
      const ex = (i * 59 + time * 16) % INTERNAL_WIDTH;
      const ey = (i * 41 - time * 14 + INTERNAL_HEIGHT * 4) % INTERNAL_HEIGHT;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPaintedBoss(
  ctx: CanvasRenderingContext2D,
  b: ActiveBoss,
  time: number,
  flags: WorldFlags,
  dailyDemon: DailyDemon | null
): void {
  const cx = b.x + b.w * 0.5;
  const by = b.y + b.h;
  const flash = b.hitFlash > 0;
  const p2 = b.phase >= 2;
  const p3 = b.phase === 3;

  ctx.save();
  if (b.koTimer > 0) ctx.globalAlpha = Math.max(0, b.koTimer / 0.8);

  if (b.showReticle && b.koTimer <= 0) {
    drawGlow(ctx, b.targetX, 224, 30, '#ff5c72', 0.55);
    const g = ctx.createLinearGradient(0, 20, 0, 224);
    g.addColorStop(0, 'rgba(255, 196, 100, 0)');
    g.addColorStop(1, 'rgba(255, 100, 120, 0.44)');
    ctx.fillStyle = g;
    ctx.fillRect(b.targetX - 3, 20, 6, 204);
  }

  if (b.state === 'beam' && b.koTimer <= 0) {
    const angles = b.kind === 'duchess' ? [b.beamAngle, Math.PI - b.beamAngle] : [b.beamAngle];
    const warn = b.stateTimer > 1.15;
    for (const ang of angles) {
      ctx.save();
      ctx.translate(cx, b.y + b.h * 0.5);
      ctx.rotate(ang);
      if (warn) {
        ctx.fillStyle = 'rgba(255, 224, 140, 0.58)';
        ctx.fillRect(0, -1.6, 360, 3.2);
      } else {
        const bg = ctx.createLinearGradient(0, -14, 0, 14);
        const col = b.kind === 'bellkeeper' ? '255,204,96' : b.kind === 'duchess' ? '255,92,152' : '255,92,110';
        bg.addColorStop(0, `rgba(${col},0)`);
        bg.addColorStop(0.32, `rgba(${col},0.55)`);
        bg.addColorStop(0.5, 'rgba(255,250,240,0.96)');
        bg.addColorStop(0.68, `rgba(${col},0.55)`);
        bg.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = bg;
        ctx.fillRect(0, -14, 380, 28);
      }
      ctx.restore();
    }
  }

  const bob = Math.sin(time * (p3 ? 4.8 : p2 ? 3.4 : 2.6)) * 3.5;

  if (b.kind === 'bolster') {
    const top = by - 60 + bob;
    drawGlow(ctx, cx, top + 28, p2 ? 64 : 52, p2 ? '#ff5e72' : '#c99b49', p2 ? 0.42 : 0.25);
    const sway = Math.sin(time * 4.5) * 6;
    // Tattered jagged Paladin cape
    ctx.fillStyle = flash ? '#ffffff' : p2 ? '#591426' : '#3a2042';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(cx - 26, top + 12);
    ctx.lineTo(cx + 26, top + 12);
    ctx.quadraticCurveTo(cx + 42 + sway, by - 14, cx + 34 + sway, by - 1);
    ctx.lineTo(cx + 18 + sway, by - 9);
    ctx.lineTo(cx + sway * 0.5, by);
    ctx.lineTo(cx - 18 + sway, by - 10);
    ctx.lineTo(cx - 34 + sway, by - 1);
    ctx.quadraticCurveTo(cx - 42 + sway, by - 14, cx - 26, top + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const bg = ctx.createLinearGradient(cx - 22, top + 14, cx + 22, top + 50);
    bg.addColorStop(0, flash ? '#ffffff' : '#ede0e2');
    bg.addColorStop(1, flash ? '#ffffff' : '#9c7886');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(cx - 20, top + 16, 40, 34, 8);
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      drawInkHatch(ctx, cx - 18, top + 30, 36, 18, 5, 'rgba(0,0,0,0.28)', 811, false);
      drawCrack(ctx, cx - 8, top + 20, 16, 1.1, 1, 812, 'rgba(20,10,16,0.55)', 0.9);
    }
    ctx.strokeStyle = '#c4964c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx, top + 17);
    ctx.lineTo(cx, top + 49);
    ctx.moveTo(cx - 19, top + 31);
    ctx.lineTo(cx + 19, top + 31);
    ctx.stroke();

    // Sunburst halo
    ctx.strokeStyle = p2 ? '#ff8b54' : '#d9a44c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, top + 10, 24, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();

    ctx.fillStyle = flash ? '#ffffff' : '#947888';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(cx, top + 7, 13, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (const dir of [-1, 1]) {
      ctx.fillStyle = flash ? '#ffffff' : '#c99b49';
      ctx.beginPath();
      ctx.moveTo(cx + dir * 10, top + 2);
      ctx.quadraticCurveTo(cx + dir * 22, top - 8, cx + dir * 15, top - 19);
      ctx.quadraticCurveTo(cx + dir * 14, top - 8, cx + dir * 6, top - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = b.state === 'windup' || b.state === 'leap' ? '#ffdf6e' : p2 ? '#ff4d63' : '#fff5cf';
    ctx.beginPath();
    ctx.roundRect(cx - 8, top + 6, 16, 3.2, 1.5);
    ctx.fill();

    // Grand notched jousting lance
    const lx = cx + b.facing * 16;
    const tipX = cx + b.facing * 62;
    ctx.fillStyle = flash ? '#ffffff' : p2 ? '#ff9b54' : '#d9a44c';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(lx, top + 24);
    ctx.lineTo(tipX, top + 30);
    ctx.lineTo(lx, top + 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (b.kind === 'quilt') {
    const top = b.y - 6 + bob;
    drawGlow(ctx, cx, top + 28, p2 ? 68 : 54, p2 ? '#68c8db' : '#a694e8', 0.36);

    ctx.strokeStyle = p2 ? '#8ce8f5' : '#cfa052';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, top + 16, 32, Math.PI * 0.9, Math.PI * 2.1);
    ctx.stroke();
    for (let s = 0; s < 4; s++) {
      const a = time * (p2 ? 2.5 : 1.5) + (Math.PI * 2 * s) / 4;
      const ox = cx + Math.cos(a) * 38;
      const oy = top + 20 + Math.sin(a) * 16;
      ctx.fillStyle = p2 ? '#b8faff' : '#e8b85c';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ox, oy - 6);
      ctx.lineTo(ox + 3, oy);
      ctx.lineTo(ox, oy + 6);
      ctx.lineTo(ox - 3, oy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const gg = ctx.createLinearGradient(cx - 32, top, cx + 32, top + 56);
    gg.addColorStop(0, flash ? '#ffffff' : p2 ? '#345285' : '#4a5c8a');
    gg.addColorStop(0.5, flash ? '#ffffff' : p2 ? '#78264e' : '#693c58');
    gg.addColorStop(1, flash ? '#ffffff' : '#1b152b');
    ctx.fillStyle = gg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(cx, top - 8);
    ctx.bezierCurveTo(cx + 28, top + 8, cx + 40, top + 34, cx + 28, top + 55);
    ctx.lineTo(cx + 12, top + 48);
    ctx.lineTo(cx, top + 56);
    ctx.lineTo(cx - 12, top + 48);
    ctx.lineTo(cx - 28, top + 55);
    ctx.bezierCurveTo(cx - 40, top + 34, cx - 28, top + 8, cx, top - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      drawInkHatch(ctx, cx - 24, top + 28, 48, 22, 6, 'rgba(0,0,0,0.3)', 821, false);
    }

    // Cracked porcelain mask + spire crown
    ctx.fillStyle = flash ? '#ffffff' : '#e6dce8';
    ctx.beginPath();
    ctx.ellipse(cx, top + 12, 11, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawCrack(ctx, cx - 4, top + 4, 14, 1.3, 1, 822, 'rgba(20,10,20,0.55)', 0.9);
    ctx.fillStyle = '#c99b49';
    ctx.beginPath();
    ctx.moveTo(cx - 12, top + 2);
    ctx.lineTo(cx, top - 21);
    ctx.lineTo(cx + 12, top + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.state === 'windup' ? '#ffdf6e' : p2 ? '#ff4d63' : '#40b8d4';
    ctx.beginPath();
    ctx.ellipse(cx - 4.5, top + 12, 2.6, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 4.5, top + 12, 2.6, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.kind === 'bellkeeper') {
    const top = by - 64 + bob;
    drawGlow(ctx, cx, top + 30, p3 ? 72 : 56, p3 ? '#ff8b54' : '#d9a44c', p3 ? 0.48 : 0.28);

    for (const dir of [-1, 1]) {
      const bxD = cx + dir * 24 + (p3 ? Math.sin(time * 36) * 1.8 : 0);
      ctx.fillStyle = flash ? '#ffffff' : p3 ? '#ff9b54' : '#b8883c';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(bxD, top + 10, 12, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    const cg = ctx.createRadialGradient(cx - 6, top + 24, 4, cx, top + 30, 26);
    cg.addColorStop(0, flash ? '#ffffff' : '#e8be6a');
    cg.addColorStop(0.7, flash ? '#ffffff' : '#7a4f1f');
    cg.addColorStop(1, '#291808');
    ctx.fillStyle = cg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, top + 30, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p3 ? '#290c12' : '#140f1c';
    ctx.beginPath();
    ctx.arc(cx, top + 30, 18, 0, Math.PI * 2);
    ctx.fill();
    drawCrack(ctx, cx - 10, top + 18, 22, 0.85, 1, 831, 'rgba(255,235,190,0.22)', 0.9);
    const ha = time * (p3 ? 8.5 : p2 ? 4.2 : 1.4);
    ctx.strokeStyle = p3 ? '#ff6b7a' : '#f2cf7e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx, top + 30);
    ctx.lineTo(cx + Math.cos(ha) * 15, top + 30 + Math.sin(ha) * 15);
    ctx.moveTo(cx, top + 30);
    ctx.lineTo(cx + Math.cos(ha * 0.25) * 9, top + 30 + Math.sin(ha * 0.25) * 9);
    ctx.stroke();

    const mx = cx + b.facing * 40;
    const my = top + 38 + Math.sin(time * 5.5) * 8;
    ctx.strokeStyle = '#c4964c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx + b.facing * 18, top + 28);
    ctx.lineTo(mx, my);
    ctx.stroke();
    ctx.fillStyle = p3 ? '#ff6b7a' : '#e8b85c';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(mx, my, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (b.kind === 'duchess') {
    const top = b.y - 6 + bob;
    drawGlow(ctx, cx, top + 28, p3 ? 72 : 56, p3 ? '#ff4d84' : '#a82a54', p3 ? 0.48 : 0.3);

    for (const dir of [-1, 1]) {
      ctx.fillStyle = flash ? '#ffffff' : p3 ? '#ab2252' : '#5e1432';
      ctx.strokeStyle = '#c99b49';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, top + 18);
      ctx.quadraticCurveTo(cx + dir * 24, top - 6, cx + dir * 44, top + 4);
      ctx.quadraticCurveTo(cx + dir * 36, top + 28, cx + dir * 20, top + 36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = flash ? '#ffffff' : p3 ? '#450e24' : '#2c0e1e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(cx - 10, top + 14);
    ctx.lineTo(cx + 10, top + 14);
    ctx.bezierCurveTo(cx + 22, top + 36, cx + 30, top + 52, cx + 22, top + 62);
    ctx.quadraticCurveTo(cx, top + 54, cx - 22, top + 62);
    ctx.bezierCurveTo(cx - 30, top + 52, cx - 22, top + 36, cx - 10, top + 14);
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      drawInkHatch(ctx, cx - 20, top + 32, 40, 26, 6, 'rgba(0,0,0,0.4)', 841, true);
    }

    ctx.fillStyle = flash ? '#ffffff' : '#e8d4de';
    ctx.beginPath();
    ctx.ellipse(cx, top + 9, 9.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c99b49';
    ctx.beginPath();
    ctx.moveTo(cx - 13, top + 2);
    ctx.lineTo(cx - 10, top - 14);
    ctx.lineTo(cx - 3, top - 2);
    ctx.lineTo(cx, top - 20);
    ctx.lineTo(cx + 3, top - 2);
    ctx.lineTo(cx + 10, top - 14);
    ctx.lineTo(cx + 13, top + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p3 ? '#fff5cf' : '#ff4d84';
    ctx.beginPath();
    ctx.ellipse(cx - 3.8, top + 10, 2, 2.8, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 3.8, top + 10, 2, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(cx + dir * 24, top + 28);
      ctx.rotate(dir * (0.42 + Math.sin(time * 4) * 0.14));
      ctx.strokeStyle = '#c99b49';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.lineTo(0, -24);
      ctx.stroke();
      ctx.fillStyle = flash ? '#ffffff' : '#f2dde5';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.quadraticCurveTo(dir * 18, -22, dir * 16, -6);
      ctx.quadraticCurveTo(dir * 10, -16, 0, -16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // Daily Final Demon (Lord Slumber archetype tinted & crowned by dailyDemon!)
    const top = b.y + bob;
    const weakened = (flags.curtainSwitch ? 1 : 0) + (flags.alarmSwitch ? 1 : 0);
    const cloakCol = dailyDemon ? dailyDemon.tintColor : '#1d1430';
    const eyeCol = dailyDemon ? dailyDemon.eyeColor : '#c9b8f5';
    const crownStyle = dailyDemon ? dailyDemon.crownStyle : 'spikes';
    drawGlow(ctx, cx, top + 30, p3 ? 78 : 64, p3 ? '#ff5468' : p2 ? eyeCol : cloakCol, p3 ? 0.52 : 0.42);

    ctx.fillStyle = flash ? '#ffffff' : p3 ? darkenHex(cloakCol, 0.55) : darkenHex(cloakCol, 0.72);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(cx, top - 6);
    ctx.bezierCurveTo(cx + 42, top + 4, cx + 46, top + 42, cx + 28, top + 62);
    ctx.lineTo(cx + 12, top + 52);
    ctx.lineTo(cx, top + 62);
    ctx.lineTo(cx - 12, top + 52);
    ctx.lineTo(cx - 28, top + 62);
    ctx.bezierCurveTo(cx - 46, top + 42, cx - 42, top + 4, cx, top - 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      drawInkHatch(ctx, cx - 28, top + 24, 56, 30, 6, 'rgba(0,0,0,0.42)', 851, true);
    }

    ctx.strokeStyle = p3 ? '#ff8b54' : weakened >= 2 ? '#786c82' : '#c99b49';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, top + 12);
    ctx.lineTo(cx, top + 52);
    ctx.stroke();

    // Distinct Daily Demon crown silhouette
    ctx.fillStyle = flash ? '#ffffff' : '#c99b49';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    if (crownStyle === 'halo') {
      ctx.strokeStyle = flash ? '#ffffff' : eyeCol;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(cx, top - 9, 21, 5.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (crownStyle === 'crescent') {
      ctx.beginPath();
      ctx.arc(cx, top - 8, 12, 0.25, Math.PI * 2 - 0.8);
      ctx.quadraticCurveTo(cx - 4, top - 6, cx + Math.cos(0.25) * 12, top - 8 + Math.sin(0.25) * 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (crownStyle === 'bells') {
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + dir * 15, top - 5, 8.5, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillRect(cx - 10, top - 1, 20, 4);
    } else if (crownStyle === 'horns') {
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + dir * 12, top + 6);
        ctx.quadraticCurveTo(cx + dir * 28, top - 8, cx + dir * 18, top - 24);
        ctx.quadraticCurveTo(cx + dir * 15, top - 8, cx + dir * 5, top + 1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(cx - 18, top + 8);
      ctx.lineTo(cx - 22, top - 12);
      ctx.lineTo(cx - 8, top - 2);
      ctx.lineTo(cx, top - 21);
      ctx.lineTo(cx + 8, top - 2);
      ctx.lineTo(cx + 22, top - 12);
      ctx.lineTo(cx + 18, top + 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Glowing Daily Demon eyes
    ctx.fillStyle = p3
      ? Math.floor(time * 16) % 2 === 0
        ? '#fff5cf'
        : '#ff4d63'
      : p2
      ? '#ff6b7a'
      : eyeCol;
    ctx.beginPath();
    ctx.ellipse(cx - 8, top + 22, 5.5, 2.4, 0.25, 0, Math.PI * 2);
    ctx.ellipse(cx + 8, top + 22, 5.5, 2.4, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPaintedProjectiles(ctx: CanvasRenderingContext2D, projectiles: Projectile[], time: number): void {
  for (const pr of projectiles) {
    if (!pr.active) continue;
    ctx.save();
    if (pr.kind === 'ring') {
      ctx.strokeStyle = '#7ce0f2';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(215, 248, 255, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, Math.max(1, pr.radius - 3.5), 0, Math.PI * 2);
      ctx.stroke();
    } else if (pr.kind === 'dreamMote') {
      drawGlow(ctx, pr.x, pr.y, pr.radius + 9, '#f2c16b', 0.55);
      ctx.fillStyle = '#fff5cf';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === 'zzz') {
      drawGlow(ctx, pr.x, pr.y, 12, '#a694e8', 0.4);
      ctx.fillStyle = '#e8deff';
      ctx.font = 'italic bold 11px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('z', pr.x, pr.y);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    } else if (pr.kind === 'snoozeOrb') {
      drawGlow(ctx, pr.x, pr.y, pr.radius + 10 + Math.sin(time * 8) * 2, '#ebb84d', 0.55);
      ctx.fillStyle = '#d9a438';
      ctx.strokeStyle = '#fff0c4';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (pr.kind === 'shockwave') {
      drawGlow(ctx, pr.x, pr.y - 6, 16, '#f2c16b', 0.45);
      ctx.fillStyle = '#ffebb0';
      ctx.beginPath();
      ctx.moveTo(pr.x - 10, pr.y);
      ctx.quadraticCurveTo(pr.x, pr.y - 18, pr.x + 10, pr.y);
      ctx.closePath();
      ctx.fill();
    } else if (pr.kind === 'lash') {
      drawGlow(ctx, pr.x, pr.y, 14, '#7ce0f2', 0.45);
      ctx.fillStyle = '#dffbff';
      ctx.beginPath();
      ctx.ellipse(pr.x, pr.y, 12, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (pr.kind === 'pillow') {
      ctx.fillStyle = '#dfc8cb';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(pr.x - 7, pr.y - 5, 14, 10, 4);
      ctx.fill();
      ctx.stroke();
    } else if (pr.kind === 'textbook') {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(Math.sin(time * 9 + pr.x) * 0.14);
      ctx.fillStyle = '#752d36';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-9, -7, 18, 14, 1.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e8dcc2';
      ctx.fillRect(-6, -5, 13, 10);
      ctx.fillStyle = '#d4a652';
      ctx.fillRect(-9, -4, 3, 2);
      ctx.fillRect(-9, 2, 3, 2);
      ctx.restore();
    } else {
      drawGlow(ctx, pr.x, pr.y, pr.radius + 6, '#e8d8ed', 0.45);
      ctx.fillStyle = '#f5e8fa';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawPaintedMotes(ctx: CanvasRenderingContext2D, rs: RenderState): void {
  for (const m of rs.motes) {
    if (!m.active) continue;
    drawGlow(ctx, m.x, m.y, 9, '#b5a2e8', 0.55);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(m.x, m.y, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAmbientAshMotes(ctx: CanvasRenderingContext2D, room: RoomDef, time: number): void {
  ctx.save();
  const color =
    room.theme.palette === 'reliquary'
      ? '#f2a8be'
      : room.theme.palette === 'belfry'
      ? '#e8cfa0'
      : '#cfc8de';
  ctx.fillStyle = color;
  for (let i = 0; i < 18; i++) {
    const x = ((i * 53 + time * (6 + (i % 5) * 2) + Math.sin(time * 0.9 + i) * 14) % INTERNAL_WIDTH);
    const y = ((i * 37 + Math.cos(time * 0.7 + i * 1.4) * 10 - time * (3 + (i % 4))) % INTERNAL_HEIGHT + INTERNAL_HEIGHT) % INTERNAL_HEIGHT;
    const r = i % 3 === 0 ? 1.2 : 0.75;
    ctx.globalAlpha = 0.16 + 0.2 * Math.abs(Math.sin(time * 1.8 + i));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPaintedParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (const pt of particles) {
    if (!pt.active) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    if (pt.kind === 'zzz') {
      ctx.font = 'italic bold 9px Georgia, serif';
      ctx.fillText('z', pt.x, pt.y);
    } else {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(0.8, pt.size * 0.65), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawPaintedFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatingText[]): void {
  ctx.font = 'bold 9.5px Georgia, serif';
  ctx.textAlign = 'center';
  for (const ft of texts) {
    if (!ft.active) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / (ft.maxLife * 0.45)));
    ctx.fillStyle = INK;
    ctx.fillText(ft.text, ft.x + 0.8, ft.y + 0.8);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }
  ctx.textAlign = 'left';
}

function drawPaintedForeground(ctx: CanvasRenderingContext2D, room: RoomDef, time: number): void {
  const sway = Math.sin(time * 1.2) * 3;
  const fg = room.theme.palette === 'reliquary' ? '#0e0409' : '#06040a';
  ctx.save();
  ctx.fillStyle = fg;

  // Ragged tattered foreground drapes / Gothic bedpost filigree corners
  ctx.beginPath();
  ctx.moveTo(0, INTERNAL_HEIGHT);
  ctx.lineTo(0, INTERNAL_HEIGHT - 52);
  ctx.lineTo(10 + sway * 0.4, INTERNAL_HEIGHT - 38);
  ctx.lineTo(14 + sway * 0.6, INTERNAL_HEIGHT - 42);
  ctx.lineTo(24 + sway * 0.5, INTERNAL_HEIGHT - 22);
  ctx.lineTo(31 + sway * 0.3, INTERNAL_HEIGHT - 24);
  ctx.lineTo(44, INTERNAL_HEIGHT);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(INTERNAL_WIDTH, INTERNAL_HEIGHT);
  ctx.lineTo(INTERNAL_WIDTH, INTERNAL_HEIGHT - 52);
  ctx.lineTo(INTERNAL_WIDTH - 10 - sway * 0.4, INTERNAL_HEIGHT - 38);
  ctx.lineTo(INTERNAL_WIDTH - 14 - sway * 0.6, INTERNAL_HEIGHT - 42);
  ctx.lineTo(INTERNAL_WIDTH - 24 - sway * 0.5, INTERNAL_HEIGHT - 22);
  ctx.lineTo(INTERNAL_WIDTH - 31 - sway * 0.3, INTERNAL_HEIGHT - 24);
  ctx.lineTo(INTERNAL_WIDTH - 44, INTERNAL_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Top-corner hanging cobwebs in the near foreground for instant gritty depth!
  drawCobweb(ctx, 0, 0, 48, 36, 1, 1, 0.24);
  drawCobweb(ctx, INTERNAL_WIDTH, 0, 48, 36, -1, 1, 0.24);
  ctx.restore();
}

function darkenHex(hex: string, factor: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}
