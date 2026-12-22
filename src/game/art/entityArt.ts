/**
 * Hand-inked Gothic / Hollow Knight inspired hero & creature illustrations
 * inside `src/game/art/`.
 * Uses sleek articulated anatomy, varied ink line weights, layered shading,
 * frayed drapery, and organic posture.
 */
import { ClassDef, WeaponDef, WeaponId } from '../classes';
import { ActiveEnemy, PlayerState } from '../types';

const INK = '#07050c';

export type GlowFn = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colorHex: string,
  alpha?: number
) => void;

export type WeaponGlyphFn = (
  ctx: CanvasRenderingContext2D,
  wid: WeaponId,
  x: number,
  y: number,
  facing: -1 | 1,
  scale?: number
) => void;

function darken(hex: string, factor: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

// ---------- Clamped Verlet Scarf / Shawl ----------
interface CapeNode {
  x: number;
  y: number;
}
interface CapeState {
  nodes: CapeNode[];
  lastX: number;
  lastY: number;
  lastTime: number;
}
const capeStates = new WeakMap<PlayerState, CapeState>();

function updateCapeNodes(
  p: PlayerState,
  anchorX: number,
  anchorY: number,
  time: number
): CapeNode[] {
  const count = 7;
  const segLen = 2.85;
  let state = capeStates.get(p);
  const reset =
    !state ||
    Math.hypot(anchorX - state.lastX, anchorY - state.lastY) > 26 ||
    time < state.lastTime;

  if (reset || !state) {
    const nodes: CapeNode[] = [];
    for (let i = 0; i < count; i++) {
      nodes.push({ x: anchorX - p.facing * i * segLen, y: anchorY + i * 0.9 });
    }
    state = { nodes, lastX: anchorX, lastY: anchorY, lastTime: time };
    capeStates.set(p, state);
    return nodes;
  }

  const dt = Math.min(0.05, Math.max(0.004, time - state.lastTime));
  state.lastX = anchorX;
  state.lastY = anchorY;
  state.lastTime = time;

  const nodes = state.nodes;
  nodes[0].x = anchorX;
  nodes[0].y = anchorY;

  const windX = -p.facing * 16 - p.vx * 0.22;
  const windY = p.grounded ? 22 : Math.max(-14, Math.min(28, -p.vy * 0.14 + 14));

  for (let i = 1; i < count; i++) {
    const n = nodes[i];
    const prev = nodes[i - 1];
    const wave = Math.sin(time * 8.2 - i * 0.95) * (6 + i * 3.6);
    const waveY = Math.cos(time * 6.4 - i * 0.8) * (7 + i * 3.2);
    const tx = prev.x + (windX + wave) * 0.08;
    const ty = prev.y + (windY + waveY) * 0.082;
    const follow = Math.min(1, dt * 15);
    n.x += (tx - n.x) * follow;
    n.y += (ty - n.y) * follow;
    const dx = n.x - prev.x;
    const dy = n.y - prev.y;
    const d = Math.hypot(dx, dy) || 0.001;
    if (d > segLen) {
      n.x = prev.x + (dx / d) * segLen;
      n.y = prev.y + (dy / d) * segLen;
    } else if (d < 1.1) {
      n.x = prev.x - p.facing * 1.1;
    }
  }
  return nodes;
}

/**
 * Sleek, hand-inked gothic sleeping student for title screen.
 */
export function drawDetailedSleepingStudent(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  classDef: ClassDef,
  drawGlow: GlowFn
): void {
  const breathe = Math.sin(time * 1.8) * 1.0;
  drawGlow(ctx, x, y - 9, 32, '#c5b4eb', 0.22);
  ctx.save();

  // Soft tucked linen pillow beneath the sleeper's head
  ctx.fillStyle = '#d8cbbd';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x - 19, y - 0.5);
  ctx.quadraticCurveTo(x - 21, y - 6.5, x - 14.5, y - 7.8);
  ctx.quadraticCurveTo(x - 8, y - 8, x - 4, y - 2.5);
  ctx.lineTo(x - 4, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tucked velvet quilt with draped folds & torn corner hem
  ctx.fillStyle = darken(classDef.hoodieColor, 0.72);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(x - 12, y);
  ctx.quadraticCurveTo(x - 9, y - 11.5 - breathe * 0.5, x + 3, y - 10.8 - breathe * 0.4);
  ctx.quadraticCurveTo(x + 15.5, y - 9.5, x + 19.5, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Soft moonlight rim fold along blanket ridge
  ctx.strokeStyle = 'rgba(245, 236, 224, 0.28)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x - 7, y - 7.8 - breathe * 0.4);
  ctx.quadraticCurveTo(x + 2, y - 10.2 - breathe * 0.4, x + 13.5, y - 6.2);
  ctx.stroke();

  // Layered cloth shadow creases
  ctx.strokeStyle = 'rgba(10, 6, 16, 0.52)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(x - 3, y - 9 - breathe * 0.3);
  ctx.quadraticCurveTo(x + 2.5, y - 4, x + 7, y);
  ctx.moveTo(x + 4.5, y - 8.5);
  ctx.quadraticCurveTo(x + 9, y - 4, x + 13, y);
  ctx.stroke();

  // Draped folded collar / scarf resting beneath chin
  ctx.fillStyle = classDef.accessoryColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(x - 14.5, y - 4.2);
  ctx.quadraticCurveTo(x - 9.5, y - 7.8 - breathe * 0.2, x - 4.5, y - 5.2);
  ctx.lineTo(x - 5.5, y - 1.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pale sleeping profile head with slender jawline
  ctx.fillStyle = '#e6d3c5';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x - 15.2, y - 6.8 - breathe * 0.25);
  ctx.quadraticCurveTo(x - 15.6, y - 12.6 - breathe * 0.25, x - 9.8, y - 13.2 - breathe * 0.25);
  ctx.quadraticCurveTo(x - 5.2, y - 12.0 - breathe * 0.25, x - 5.4, y - 7.0 - breathe * 0.25);
  ctx.quadraticCurveTo(x - 9.8, y - 4.6 - breathe * 0.25, x - 15.2, y - 6.8 - breathe * 0.25);
  ctx.fill();
  ctx.stroke();

  // Closed exhausted eye lash & subtle shadow bag
  ctx.strokeStyle = '#382a38';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(x - 13.8, y - 8.4 - breathe * 0.25);
  ctx.quadraticCurveTo(x - 11.8, y - 7.4 - breathe * 0.25, x - 10.0, y - 8.5 - breathe * 0.25);
  ctx.stroke();

  // Swept messy dark hair strands draping over brow
  ctx.fillStyle = '#181221';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(x - 15.6, y - 8.8 - breathe * 0.25);
  ctx.quadraticCurveTo(x - 14.8, y - 15.6, x - 8.2, y - 15.4);
  ctx.lineTo(x - 5.2, y - 13.6);
  ctx.lineTo(x - 4.0, y - 10.5 - breathe * 0.25);
  ctx.quadraticCurveTo(x - 6.8, y - 12.6, x - 9.6, y - 10.6 - breathe * 0.25);
  ctx.lineTo(x - 12.0, y - 11.8);
  ctx.quadraticCurveTo(x - 13.8, y - 10.5, x - 15.6, y - 8.8 - breathe * 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sleek notched steel ruler resting diagonally against the far right side of the quilt (clear of face!)
  ctx.save();
  ctx.translate(x + 17.5, y - 1.2);
  ctx.rotate(0.62);
  ctx.fillStyle = '#9aa8ba';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-1.1, 0);
  ctx.lineTo(-0.9, -12.5);
  ctx.lineTo(0.2, -14.2);
  ctx.lineTo(1.1, -12.5);
  ctx.lineTo(1.2, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#382a20';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-2.6, -1.8);
  ctx.lineTo(2.6, -1.8);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

/**
 * Sleek, articulated Hollow Knight / Blasphemous inspired student traveler.
 * Taller heroic silhouette, flowing tattered cloak, real stepping legs,
 * narrow hooded face in hair shadow, delicate wire-frame glasses, & weapon arm.
 */
export function drawDetailedPlayer(
  ctx: CanvasRenderingContext2D,
  p: PlayerState,
  time: number,
  classDef: ClassDef,
  weaponDef: WeaponDef,
  drawGlow: GlowFn,
  drawWeapon: WeaponGlyphFn
): void {
  const cx = p.x + p.w * 0.5;
  const by = p.y + p.h;
  const flash = p.hitFlash > 0;
  const moving = p.grounded && Math.abs(p.vx) > 12;
  const airborne = !p.grounded;
  const bob = moving ? Math.abs(Math.sin(p.runCycle * Math.PI)) * 1.4 : Math.sin(time * 2.8) * 0.55;
  const lean = moving ? p.facing * 0.14 : airborne ? p.facing * (p.vy < 0 ? 0.08 : -0.06) : 0;

  ctx.save();
  if (p.invuln > 0 && Math.floor(time * 20) % 2 === 0) ctx.globalAlpha = 0.5;

  // Soft pale aura separating dark cloak from gritty stone
  drawGlow(ctx, cx, p.y + p.h * 0.42, 26, '#ded6f2', 0.19);
  if (p.jitterSurgeTimer > 0) {
    drawGlow(ctx, cx, p.y + p.h * 0.42, 24, '#7ce0f2', 0.36);
  }

  // ---- Flowing clamped swallowtail scarf ribbon behind shoulders ----
  const neckX = cx - p.facing * 1.4;
  const neckY = by - 18.0 + bob;
  const nodes = updateCapeNodes(p, neckX, neckY, time);

  const renderRibbon = (fillCol: string, baseHalfW: number, yShift: number, outline = true) => {
    const up: CapeNode[] = [];
    const lo: CapeNode[] = [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const next = nodes[Math.min(nodes.length - 1, i + 1)];
      const prev = nodes[Math.max(0, i - 1)];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const l = Math.hypot(tx, ty) || 1;
      const nx = -ty / l;
      const ny = tx / l;
      const t = i / (nodes.length - 1);
      const wave = Math.sin(time * 9.0 - i * 0.9) * (0.55 + t * 1.4);
      const hw = baseHalfW * (1 - t * 0.72);
      up.push({ x: n.x + nx * hw, y: n.y + ny * hw + yShift + wave });
      lo.push({ x: n.x - nx * hw, y: n.y - ny * hw + yShift + wave });
    }
    ctx.beginPath();
    ctx.moveTo(up[0].x, up[0].y);
    for (let i = 1; i < up.length; i++) {
      const mx = (up[i - 1].x + up[i].x) * 0.5;
      const my = (up[i - 1].y + up[i].y) * 0.5;
      ctx.quadraticCurveTo(up[i - 1].x, up[i - 1].y, mx, my);
    }
    const tip = nodes[nodes.length - 1];
    const prevTip = nodes[nodes.length - 2];
    ctx.lineTo(up[up.length - 1].x, up[up.length - 1].y);
    ctx.lineTo(tip.x - (tip.x - prevTip.x) * 0.6, tip.y + yShift + Math.sin(time * 9.0 - 5.4) * 1.9);
    ctx.lineTo(lo[lo.length - 1].x, lo[lo.length - 1].y);
    for (let i = lo.length - 2; i >= 0; i--) {
      const mx = (lo[i + 1].x + lo[i].x) * 0.5;
      const my = (lo[i + 1].y + lo[i].y) * 0.5;
      ctx.quadraticCurveTo(lo[i + 1].x, lo[i + 1].y, mx, my);
    }
    ctx.closePath();
    ctx.fillStyle = fillCol;
    ctx.fill();
    if (outline) {
      ctx.strokeStyle = 'rgba(7, 5, 12, 0.72)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
  };

  renderRibbon(flash ? '#ffffff' : darken(classDef.hoodieColor, 0.5), 2.8, 2.2, true);
  renderRibbon(flash ? '#ffffff' : darken(classDef.accessoryColor, 0.92), 1.45, 0.0, true);

  // ---- Transform hero body around feet ----
  ctx.translate(cx, by);
  ctx.rotate(lean);
  ctx.scale(p.facing * p.squashX, p.squashY);

  const stride = moving ? Math.sin(p.runCycle * Math.PI) : 0;
  const liftA = moving ? Math.max(0, Math.cos(p.runCycle * Math.PI)) * 2.2 : airborne ? 1.8 : 0;
  const liftB = moving ? Math.max(0, -Math.cos(p.runCycle * Math.PI)) * 2.2 : airborne ? 3.2 : 0;

  // Back leg & stitched dark pajama cuff + slipper
  ctx.fillStyle = flash ? '#ffffff' : '#1b1626';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-1.8 - stride * 1.4, -7.5 + bob);
  ctx.lineTo(-3.2 - stride * 3.8, -1.8 - liftA);
  ctx.lineTo(-0.8 - stride * 3.8, -1.8 - liftA);
  ctx.lineTo(0.2 - stride * 1.4, -7.5 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = flash ? '#ffffff' : '#9c7884';
  ctx.beginPath();
  ctx.ellipse(-1.4 - stride * 3.8, -1.1 - liftA, 2.7, 1.35, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Front leg & slipper
  ctx.fillStyle = flash ? '#ffffff' : '#251e34';
  ctx.beginPath();
  ctx.moveTo(-0.2 + stride * 1.4, -7.5 + bob);
  ctx.lineTo(0.8 + stride * 4.0, -1.8 - liftB);
  ctx.lineTo(3.2 + stride * 4.0, -1.8 - liftB);
  ctx.lineTo(2.0 + stride * 1.4, -7.5 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = flash ? '#ffffff' : '#c79da6';
  ctx.beginPath();
  ctx.ellipse(2.6 + stride * 4.0, -1.1 - liftB, 2.9, 1.45, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // ---- Long tattered gothic traveler cloak / oversized hoodie (bell-shaped & sleek!) ----
  const cloakFlare = moving ? 4.4 : airborne ? 3.8 : 1.6;
  const flutter = Math.sin(time * 8.5) * 0.85;
  ctx.fillStyle = flash ? '#ffffff' : darken(classDef.hoodieColor, 0.9);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.moveTo(-2.8, -19.2 + bob);
  ctx.quadraticCurveTo(-6.2 - cloakFlare * 0.5, -10.8 + bob, -7.2 - cloakFlare + flutter, -3.2 + bob);
  ctx.lineTo(-4.2 - cloakFlare * 0.55, -5.0 + bob);
  ctx.lineTo(-1.8 - cloakFlare * 0.25, -2.5 + bob);
  ctx.lineTo(1.0, -4.6 + bob);
  ctx.lineTo(3.6, -2.6 + bob);
  ctx.lineTo(5.1, -5.0 + bob);
  ctx.quadraticCurveTo(5.2, -12.0 + bob, 2.9, -19.2 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!flash) {
    // Deep ink inner-shadow fold along back half of cloak
    ctx.fillStyle = 'rgba(8, 5, 14, 0.42)';
    ctx.beginPath();
    ctx.moveTo(-2.8, -19.2 + bob);
    ctx.quadraticCurveTo(-6.2 - cloakFlare * 0.5, -10.8 + bob, -7.2 - cloakFlare + flutter, -3.2 + bob);
    ctx.lineTo(-1.8 - cloakFlare * 0.25, -2.5 + bob);
    ctx.lineTo(-0.4, -19.2 + bob);
    ctx.closePath();
    ctx.fill();

    // Subtle crisp pale front-edge drape highlight
    ctx.strokeStyle = classDef.hoodieHighlight;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(2.7, -18.5 + bob);
    ctx.quadraticCurveTo(4.4, -12 + bob, 4.4, -5.5 + bob);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Fine vertical fabric drape folds
    ctx.strokeStyle = 'rgba(18, 12, 26, 0.58)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(-1.0, -15.5 + bob);
    ctx.quadraticCurveTo(-2.4, -9.8 + bob, -3.0, -4.4 + bob);
    ctx.moveTo(1.5, -15.0 + bob);
    ctx.quadraticCurveTo(1.7, -10 + bob, 1.3, -4.8 + bob);
    ctx.stroke();
  }

  // ---- Folded cloth cowl / scarf collar around neck ----
  ctx.fillStyle = flash ? '#ffffff' : darken(classDef.accessoryColor, 0.94);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-4.0, -18.2 + bob);
  ctx.quadraticCurveTo(0, -15.8 + bob, 3.8, -18.0 + bob);
  ctx.lineTo(3.2, -20.2 + bob);
  ctx.quadraticCurveTo(0, -18.6 + bob, -3.6, -20.2 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // ---- Slender expressive head & layered swept hair ----
  ctx.fillStyle = flash ? '#ffffff' : '#ead5c5';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-3.0, -19.8 + bob);
  ctx.quadraticCurveTo(-4.0, -23.6 + bob, -1.6, -26.4 + bob);
  ctx.quadraticCurveTo(1.8, -27.2 + bob, 3.8, -24.2 + bob);
  ctx.quadraticCurveTo(4.4, -21.2 + bob, 2.3, -19.2 + bob);
  ctx.quadraticCurveTo(0.0, -18.4 + bob, -3.0, -19.8 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tired shaded eye socket & crisp narrow eye + delicate wire-frame glasses
  if (!flash) {
    ctx.fillStyle = 'rgba(72, 48, 96, 0.36)';
    ctx.beginPath();
    ctx.ellipse(1.8, -22.2 + bob, 2.1, 1.15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Small sharp tired eye
    ctx.fillStyle = '#120d1a';
    ctx.fillRect(1.3, -22.7 + bob, 1.65, 1.0);

    // Delicate thin wire-frame round glasses sitting cleanly over the eye
    ctx.strokeStyle = '#d9c5a0';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(2.05, -22.25 + bob, 1.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.3, -22.3 + bob);
    ctx.lineTo(0.2, -22.3 + bob);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(1.0, -23.3 + bob);
    ctx.lineTo(2.0, -22.4 + bob);
    ctx.stroke();
  }

  // Sleek layered swept dark hair curving behind head (no blocky star spikes)
  ctx.fillStyle = flash ? '#ffffff' : '#161020';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-3.2, -19.4 + bob);
  ctx.quadraticCurveTo(-5.8, -21.2 + bob, -5.2, -24.0 + bob);
  ctx.quadraticCurveTo(-4.8, -26.4 + bob, -2.0, -27.4 + bob);
  ctx.quadraticCurveTo(0.8, -28.6 + bob, 3.6, -26.6 + bob);
  ctx.lineTo(4.8, -24.2 + bob);
  ctx.quadraticCurveTo(2.4, -24.8 + bob, 0.6, -23.4 + bob);
  ctx.quadraticCurveTo(-0.8, -22.0 + bob, -1.8, -20.0 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Flowing back lock waving subtly with movement
  ctx.fillStyle = flash ? '#ffffff' : '#1d152a';
  ctx.beginPath();
  ctx.moveTo(-3.8, -22.0 + bob);
  ctx.quadraticCurveTo(-6.6 - (moving ? 1.5 : 0), -20.5 + bob, -6.2 - (moving ? 2.2 : 0), -18.2 + bob + flutter * 0.4);
  ctx.quadraticCurveTo(-4.0, -19.2 + bob, -2.8, -20.2 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle moonlight hair rim strand
  if (!flash) {
    ctx.strokeStyle = 'rgba(186, 198, 240, 0.44)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(-2.6, -26.8 + bob);
    ctx.quadraticCurveTo(0.2, -28.2 + bob, 3.2, -26.2 + bob);
    ctx.stroke();
  }

  // ---- Visible sleeve arm holding weapon cleanly at ready angle ----
  if (p.dashTimer <= 0 && p.sipTimer <= 0) {
    const wepAngle = p.slashTimer > 0 ? 1.25 : moving ? 0.55 + Math.sin(p.runCycle * Math.PI) * 0.14 : 0.42;
    ctx.save();
    ctx.translate(2.0, -14.8 + bob);
    ctx.rotate(wepAngle);
    // Cloak sleeve
    ctx.fillStyle = flash ? '#ffffff' : darken(classDef.hoodieColor, 0.78);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-1, -1.4);
    ctx.lineTo(4.0, -0.5);
    ctx.lineTo(3.6, 2.0);
    ctx.lineTo(-1, 1.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Tiny pale hand
    ctx.fillStyle = flash ? '#ffffff' : '#ead5c5';
    ctx.beginPath();
    ctx.arc(4.2, 0.8, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(5.2, 0.6);
    ctx.rotate(1.15);
    drawWeapon(ctx, weaponDef.id, 0, -2.5, 1, 0.92);
    ctx.restore();
    ctx.restore();
  }

  ctx.restore();

  // ---- Razor-tapered Hollow Knight crescent slash arc (exact meeting needle tips!) ----
  if (p.slashTimer > 0) {
    const t = 1 - p.slashTimer / Math.max(0.06, weaponDef.slashDuration);
    ctx.save();
    ctx.globalAlpha = Math.max(0.2, 1 - t * 0.74);
    const r = weaponDef.arcRadius + 6;
    const tipX = Math.cos(1.18) * r - 1;
    const tipY = Math.sin(1.18) * r;
    ctx.translate(cx, p.y + p.h * 0.44);
    let ang = 0;
    if (p.slashDir === 'left') ang = Math.PI;
    else if (p.slashDir === 'up') ang = -Math.PI * 0.5;
    else if (p.slashDir === 'down') ang = Math.PI * 0.5;
    ctx.rotate(ang);

    // Outer ink sweep shadow
    ctx.fillStyle = 'rgba(7, 5, 12, 0.65)';
    ctx.beginPath();
    ctx.moveTo(tipX, -tipY - 0.5);
    ctx.quadraticCurveTo(r * 1.18, 0, tipX, tipY + 0.5);
    ctx.quadraticCurveTo(r * 0.64, 0, tipX, -tipY - 0.5);
    ctx.closePath();
    ctx.fill();

    // Tinted steel crescent tapering to razor tips
    ctx.fillStyle = weaponDef.arcColor;
    ctx.beginPath();
    ctx.moveTo(tipX, -tipY);
    ctx.quadraticCurveTo(r * 1.12, 0, tipX, tipY);
    ctx.quadraticCurveTo(r * 0.74, 0, tipX, -tipY);
    ctx.closePath();
    ctx.fill();

    // Bright razor core gleam
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath();
    ctx.moveTo(tipX + 1.5, -tipY * 0.86);
    ctx.quadraticCurveTo(r * 1.07, 0, tipX + 1.5, tipY * 0.86);
    ctx.quadraticCurveTo(r * 0.86, 0, tipX + 1.5, -tipY * 0.86);
    ctx.closePath();
    ctx.fill();

    // Fine flying motion droplets
    for (let i = -2; i <= 2; i++) {
      const da = i * 0.36;
      const dist = r * (0.94 + Math.abs(i) * 0.03) + 2.5 + t * 5;
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : weaponDef.arcColor;
      ctx.beginPath();
      ctx.ellipse(Math.cos(da) * dist, Math.sin(da) * dist, 1.4, 0.55, da, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Hand-inked gothic creature illustrations for ALL 9 enemy archetypes.
 */
export function drawDetailedEnemy(
  ctx: CanvasRenderingContext2D,
  e: ActiveEnemy,
  time: number,
  drawGlow: GlowFn
): void {
  const cx = e.x + e.w * 0.5;
  const cy = e.y + e.h * 0.5;
  const by = e.y + e.h;
  const flash = e.hitFlash > 0;
  const tele = e.state === 'telegraph';

  ctx.save();
  if (e.koTimer > 0) ctx.globalAlpha = Math.max(0, e.koTimer / 0.35);

  if (e.kind === 'moth_lantern') {
    // Graceful nocturnal 4-wing gothic lantern-moth with hanging wrought-iron cage
    const hover = Math.sin(time * 4.2 + e.x) * 1.6;
    const flap = Math.sin(time * 17 + e.x * 0.3);
    const wingY = cy - 2 + hover;

    drawGlow(ctx, cx, cy + 5 + hover, 26, '#e8b354', 0.42);

    // Swept upper forewings & notched hindwings
    for (const dir of [-1, 1]) {
      const wLift = flap * 4.2;
      // Lower tattered hindwing
      ctx.fillStyle = flash ? '#ffffff' : '#6b5748';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(cx, wingY + 1);
      ctx.quadraticCurveTo(cx + dir * 9, wingY + 4 + wLift * 0.6, cx + dir * 8.5, wingY + 10 + wLift * 0.7);
      ctx.lineTo(cx + dir * 5.2, wingY + 8 + wLift * 0.5);
      ctx.lineTo(cx + dir * 3.5, wingY + 11.5 + wLift * 0.6);
      ctx.quadraticCurveTo(cx + dir * 1, wingY + 6, cx, wingY + 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Upper graceful scalloped forewing
      ctx.fillStyle = flash ? '#ffffff' : '#cfc0a4';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(cx, wingY);
      ctx.quadraticCurveTo(cx + dir * 9, wingY - 10 + wLift, cx + dir * 15.5, wingY - 5 + wLift * 1.1);
      ctx.quadraticCurveTo(cx + dir * 14, wingY + 1 + wLift * 0.8, cx + dir * 11.5, wingY + 3.5 + wLift * 0.7);
      ctx.quadraticCurveTo(cx + dir * 6, wingY + 2.5 + wLift * 0.3, cx, wingY + 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (!flash) {
        // Dark border scale band + eye-spot filigree
        ctx.strokeStyle = 'rgba(42, 28, 22, 0.58)';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(cx + dir * 2, wingY);
        ctx.quadraticCurveTo(cx + dir * 7.5, wingY - 4.5 + wLift * 0.6, cx + dir * 13, wingY - 3 + wLift * 0.85);
        ctx.stroke();
        ctx.fillStyle = '#291c18';
        ctx.beginPath();
        ctx.ellipse(cx + dir * 9.8, wingY - 2 + wLift * 0.65, 2.0, 1.3, dir * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f2c15c';
        ctx.beginPath();
        ctx.arc(cx + dir * 9.8, wingY - 2 + wLift * 0.65, 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Feathered curved antennae
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.8;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + dir * 1.2, wingY - 3.5);
      ctx.quadraticCurveTo(cx + dir * 4.5, wingY - 8.5, cx + dir * 3.0, wingY - 10.5);
      ctx.stroke();
    }

    // Dark fuzzy hooded moth thorax
    ctx.fillStyle = flash ? '#ffffff' : '#2c2229';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(cx, wingY + 0.5, 3.0, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hanging wrought-iron lantern suspended by a thin wire bail beneath moth
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(cx, wingY + 4.4);
    ctx.lineTo(cx, wingY + 6.5);
    ctx.stroke();
    // Conical dark iron lantern cap
    ctx.fillStyle = '#241a1d';
    ctx.beginPath();
    ctx.moveTo(cx - 3.8, wingY + 7.2);
    ctx.lineTo(cx, wingY + 5.2);
    ctx.lineTo(cx + 3.8, wingY + 7.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Ribbed glowing amber glass lantern orb
    ctx.fillStyle = tele ? '#ff8066' : '#ffd573';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(cx, wingY + 10.2, 2.8, 3.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#1c1414';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(cx - 2.6, wingY + 9.0);
    ctx.lineTo(cx + 2.6, wingY + 9.0);
    ctx.moveTo(cx, wingY + 6.9);
    ctx.lineTo(cx, wingY + 13.5);
    ctx.stroke();
    ctx.fillStyle = '#241a1d';
    ctx.fillRect(cx - 2.2, wingY + 12.8, 4.4, 1.3);
  } else if (e.kind === 'snore_beetle') {
    // Articulated armored stag-beetle sentinel with overlapping carapace plates & 6 jointed legs
    const dir = e.facing;
    const step = Math.sin(time * 13 + e.x * 0.2);

    ctx.save();
    ctx.translate(cx, by);
    ctx.scale(dir, 1);

    // 6 jointed dark chitin legs stepping in alternating gait
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.25;
    for (let i = 0; i < 3; i++) {
      const lx = -5.5 + i * 5.0;
      const lift = (i % 2 === 0 ? step : -step) * 1.5;
      ctx.beginPath();
      ctx.moveTo(lx, -5.2);
      ctx.lineTo(lx + 1.4, -3.2 - Math.max(0, lift * 0.5));
      ctx.lineTo(lx + 2.8, -0.2 - Math.max(0, lift));
      ctx.stroke();
    }

    // Layered overlapping domed carapace plates
    ctx.fillStyle = flash ? '#ffffff' : '#261f33';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-10.5, -3.2);
    ctx.quadraticCurveTo(-8, -14.2, 2.5, -13.0);
    ctx.quadraticCurveTo(9.5, -11.5, 10.5, -4.0);
    ctx.lineTo(8.5, -3.0);
    ctx.lineTo(-9.0, -3.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      // Glossy rim sheen on upper shell ridge
      ctx.strokeStyle = 'rgba(196, 184, 224, 0.36)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-6.5, -9.2);
      ctx.quadraticCurveTo(-1, -12.6, 5.2, -10.8);
      ctx.stroke();

      // Overlapping chitin segment plates & back spines
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-3.5, -12.5);
      ctx.quadraticCurveTo(-4.8, -8, -4.0, -3.2);
      ctx.moveTo(1.8, -12.8);
      ctx.quadraticCurveTo(0.8, -8, 1.5, -3.2);
      ctx.stroke();

      // Tiny worn pale dust cracks
      ctx.strokeStyle = 'rgba(218, 210, 232, 0.22)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(-6, -6);
      ctx.lineTo(-8, -4.2);
      ctx.stroke();
    }

    // Recessed visor dark socket & glowing eye slit
    ctx.fillStyle = '#09060e';
    ctx.beginPath();
    ctx.moveTo(4.0, -8.5);
    ctx.lineTo(9.2, -8.2);
    ctx.lineTo(8.4, -4.6);
    ctx.lineTo(3.8, -5.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = tele ? '#ffe070' : '#ff5266';
    ctx.beginPath();
    ctx.ellipse(6.8, -6.5, 1.9, 0.85, -0.18, 0, Math.PI * 2);
    ctx.fill();

    // Curved serrated brass-tipped stag mandible horn
    ctx.fillStyle = flash ? '#ffffff' : '#b88b46';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(8.2, -7.2);
    ctx.quadraticCurveTo(15.2, -8.8, 16.5, -14.2);
    ctx.quadraticCurveTo(14.5, -10.5, 12.2, -10.0);
    ctx.lineTo(13.2, -8.0);
    ctx.quadraticCurveTo(11.0, -6.4, 8.8, -4.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  } else if (e.kind === 'alarm_drone') {
    // Ornate Gothic clockwork brass bell sentinel with pierced spinning gear ring
    drawGlow(ctx, cx, cy, 22, tele ? '#ff586c' : '#d49d46', 0.36);

    // Slow pierced gear halo behind clock housing
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * (tele ? 6.5 : 1.4));
    ctx.strokeStyle = '#5e4324';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.moveTo(Math.cos(a) * 6.5, Math.sin(a) * 6.5);
      ctx.lineTo(Math.cos(a) * 10.2, Math.sin(a) * 10.2);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 8.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Hanging frayed pendulum chain & tip
    const pSway = Math.sin(time * 9 + e.x) * 3;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 6.5);
    ctx.quadraticCurveTo(cx + pSway * 0.5, cy + 10.5, cx + pSway, cy + 13.5);
    ctx.stroke();
    ctx.fillStyle = '#b88b46';
    ctx.beginPath();
    ctx.moveTo(cx + pSway, cy + 11.5);
    ctx.lineTo(cx + pSway + 2, cy + 14);
    ctx.lineTo(cx + pSway - 2, cy + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Twin riveted bronze bell domes + central striker
    for (const dir of [-1, 1]) {
      const rattle = tele ? Math.sin(time * 48) * 1.2 : 0;
      ctx.fillStyle = flash ? '#ffffff' : '#9c6e2f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(cx + dir * 5.2 + rattle, cy - 5.2, 3.2, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = '#d9b468';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5.5);
    ctx.lineTo(cx, cy - 9.2);
    ctx.stroke();
    ctx.fillStyle = '#ffdf88';
    ctx.beginPath();
    ctx.arc(cx, cy - 9.2, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Ornate tarnished brass clock face
    ctx.fillStyle = flash ? '#ffffff' : '#6e4920';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.arc(cx, cy, 7.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tele ? '#591620' : '#dfd0ad';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tiny filigree tick marks & twitching hands
    const ha = time * (tele ? 22 : 4.2);
    ctx.strokeStyle = tele ? '#ff99a8' : INK;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ha) * 4.0, cy + Math.sin(ha) * 4.0);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ha * 0.28) * 2.6, cy + Math.sin(ha * 0.28) * 2.6);
    ctx.stroke();
  } else if (e.kind === 'wraith') {
    // Tall hunched shrouded burial-veil phantom with slender claws & weeping ivory mask
    const sway = Math.sin(time * 4.5 + e.x) * 2.8;
    const dir = e.facing;
    drawGlow(ctx, cx, cy, 24, '#7d62bd', 0.22);

    ctx.save();
    ctx.translate(cx, e.y + e.h);
    ctx.scale(dir, 1);

    // Multi-tier tattered drifting shroud
    ctx.fillStyle = flash ? '#ffffff' : '#1b1428';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-2, -e.h - 4);
    ctx.quadraticCurveTo(9, -e.h + 4, 8.5 + sway * 0.5, -2);
    ctx.lineTo(4.5 + sway * 0.7, -5.5);
    ctx.lineTo(2 + sway * 0.9, 1);
    ctx.lineTo(-1.5 + sway * 0.6, -4.5);
    ctx.lineTo(-5.5 + sway * 0.9, 1.5);
    ctx.lineTo(-8.5 + sway * 0.6, -4);
    ctx.quadraticCurveTo(-11, -e.h + 6, -2, -e.h - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pale worn rim along shoulder hood
    if (!flash) {
      ctx.strokeStyle = 'rgba(205, 192, 232, 0.34)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-2, -e.h - 3);
      ctx.quadraticCurveTo(7.2, -e.h + 3, 6.2, -10);
      ctx.stroke();
    }

    // Slender reaching skeletal claw
    ctx.strokeStyle = flash ? '#ffffff' : '#cfc2d8';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(4.5, -e.h * 0.52);
    ctx.lineTo(10.5, -e.h * 0.44);
    ctx.lineTo(13.2, -e.h * 0.48);
    ctx.moveTo(10.5, -e.h * 0.44);
    ctx.lineTo(13.0, -e.h * 0.38);
    ctx.stroke();

    // Elongated cracked ivory mask with weeping ink streaks
    ctx.fillStyle = flash ? '#ffffff' : '#e6dde8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(2.5, -e.h - 2);
    ctx.quadraticCurveTo(6.5, -e.h + 2, 5.2, -e.h + 7.5);
    ctx.quadraticCurveTo(2.5, -e.h + 10.5, -0.5, -e.h + 7.0);
    ctx.quadraticCurveTo(-1.2, -e.h + 2, 2.5, -e.h - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      ctx.fillStyle = '#0c0814';
      ctx.beginPath();
      ctx.ellipse(1.5, -e.h + 4.2, 1.0, 2.0, -0.1, 0, Math.PI * 2);
      ctx.ellipse(4.1, -e.h + 4.2, 1.0, 2.0, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tele ? '#ffdf6e' : '#c9b8f5';
      ctx.beginPath();
      ctx.arc(1.5, -e.h + 4.0, 0.6, 0, Math.PI * 2);
      ctx.arc(4.1, -e.h + 4.0, 0.6, 0, Math.PI * 2);
      ctx.fill();
      // Weeping soot tear lines
      ctx.strokeStyle = 'rgba(40, 28, 52, 0.55)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(1.5, -e.h + 6);
      ctx.lineTo(1.3, -e.h + 8.8);
      ctx.moveTo(4.1, -e.h + 6);
      ctx.lineTo(4.3, -e.h + 8.4);
      ctx.stroke();
    }
    ctx.restore();
  } else if (e.kind === 'doomscroll') {
    // Cursed floating cracked glass monolith with orbiting rune shards & frayed cord
    drawGlow(ctx, cx, cy, 26, '#5cc6e0', 0.44);
    const hover = Math.sin(time * 3.8 + e.x) * 1.8;

    // Orbiting jagged glass notification shards
    for (let i = 0; i < 3; i++) {
      const a = time * 2.2 + (i * Math.PI * 2) / 3;
      const sx = cx + Math.cos(a) * 11.5;
      const sy = cy + hover + Math.sin(a) * 5.2;
      ctx.fillStyle = '#bff4ff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 2.4);
      ctx.lineTo(sx + 1.8, sy);
      ctx.lineTo(sx, sy + 2.4);
      ctx.lineTo(sx - 1.8, sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Braided dangling frayed charger cable
    ctx.strokeStyle = '#334254';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(cx, e.y + e.h + hover);
    ctx.bezierCurveTo(
      cx + Math.sin(time * 7) * 5,
      e.y + e.h + 5 + hover,
      cx - Math.cos(time * 6) * 4,
      e.y + e.h + 8 + hover,
      cx + 2,
      e.y + e.h + 12 + hover
    );
    ctx.stroke();

    // Angled obsidian shard monolith frame
    ctx.fillStyle = flash ? '#ffffff' : '#0e1624';
    ctx.strokeStyle = '#7de0f5';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(cx - 5.5, e.y + 1 + hover);
    ctx.lineTo(cx + 5.5, e.y - 1 + hover);
    ctx.lineTo(cx + 6.5, e.y + e.h + hover);
    ctx.lineTo(cx - 6.0, e.y + e.h - 1 + hover);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ghostly vertical glare & jagged crack lines
    if (!flash) {
      ctx.fillStyle = 'rgba(136, 232, 255, 0.85)';
      ctx.fillRect(cx - 4.0, e.y + 2.6 + hover, 8.2, e.h - 6.2);
      ctx.strokeStyle = 'rgba(12, 34, 52, 0.72)';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(cx - 3.5, e.y + 5 + hover);
      ctx.lineTo(cx + 0.5, e.y + 8 + hover);
      ctx.lineTo(cx + 3.8, e.y + 7.2 + hover);
      ctx.moveTo(cx + 0.5, e.y + 8 + hover);
      ctx.lineTo(cx - 1.2, e.y + 12.5 + hover);
      ctx.stroke();
      // Eerie slit eye inside screen
      ctx.fillStyle = '#091421';
      ctx.beginPath();
      ctx.ellipse(cx + 0.2, e.y + 7.8 + hover, 2.2, 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (e.kind === 'knot') {
    // Sinister tangled dark-yarn spider-knot bristling with bent sewing needles
    const step = Math.sin(time * 11 + e.x * 0.4) * 1.4;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    // 4 jointed thread spider legs
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const k = i === 0 ? step : -step;
        ctx.beginPath();
        ctx.moveTo(cx + side * 4.5, cy + 2);
        ctx.lineTo(cx + side * (8 + i * 2), cy + 1 - Math.abs(k));
        ctx.lineTo(cx + side * (9.5 + i * 2.5), by - Math.max(0, k));
        ctx.stroke();
      }
    }
    // Protruding bent sewing needles like spines
    ctx.strokeStyle = '#c8d2de';
    ctx.lineWidth = 0.8;
    for (const ang of [-2.4, -1.8, -1.2, -0.7]) {
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * 4, cy + Math.sin(ang) * 4);
      ctx.lineTo(cx + Math.cos(ang) * 11.5, cy + Math.sin(ang) * 11.5);
      ctx.stroke();
    }
    // Braided overlapping dark yarn loops
    ctx.fillStyle = flash ? '#ffffff' : '#322042';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 0.5, 7.6, 6.4, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      ctx.strokeStyle = 'rgba(170, 140, 200, 0.32)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(cx - 1.5, cy - 0.5, 4.8, 0.4, 3.8);
      ctx.moveTo(cx - 4, cy + 3);
      ctx.quadraticCurveTo(cx + 2, cy - 3, cx + 6, cy + 2);
      ctx.stroke();
    }
    // Crooked gleaming button eye slit
    ctx.fillStyle = tele ? '#ffdf6e' : '#ff6b7a';
    ctx.beginPath();
    ctx.ellipse(cx + e.facing * 2.8, cy + 0.2, 1.8, 0.9, 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.kind === 'tassel_spitter') {
    // Perched ornate velvet tassel-bulb turret with peeling gold-trimmed petals
    const open = tele ? 1.0 : 0.25 + 0.1 * Math.sin(time * 4 + e.x);
    drawGlow(ctx, cx, cy - 2, 18, tele ? '#ff7a6b' : '#b86894', tele ? 0.46 : 0.22);

    // Anchoring knotted root cords
    ctx.strokeStyle = '#38202d';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, by - 4);
    ctx.lineTo(cx - 7, by + 0.5);
    ctx.moveTo(cx, by - 4);
    ctx.lineTo(cx + 7, by + 0.5);
    ctx.stroke();

    // Glowing sac core exposed inside
    ctx.fillStyle = flash ? '#ffffff' : tele ? '#ffcf6e' : '#c94c78';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 1.5, 4.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Outer stitched velvet petals peeling open
    for (const dir of [-1, 1]) {
      ctx.fillStyle = flash ? '#ffffff' : '#4f2840';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(cx, by - 2);
      ctx.quadraticCurveTo(cx + dir * (6 + open * 5), cy + 1, cx + dir * (4 + open * 6.5), cy - 7.5);
      ctx.quadraticCurveTo(cx + dir * 2, cy - 3, cx, by - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(220, 178, 96, 0.45)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
  } else {
    // Dust-husk / frayed lint crawler (`blob` & `imp`) — organic hunched tufts + needle legs!
    const dir = e.facing;
    const scurry = Math.sin(time * 12 + e.x * 0.3) * 1.4;
    ctx.save();
    ctx.translate(cx, by);
    ctx.scale(dir, 1);

    // 4 thin scurrying dark needle legs
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    for (let lx = -5; lx <= 5; lx += 3.3) {
      const k = Math.abs(lx) % 2 > 0.5 ? scurry : -scurry;
      ctx.beginPath();
      ctx.moveTo(lx, -3.5);
      ctx.lineTo(lx + 1.2, -0.2 - Math.max(0, k));
      ctx.stroke();
    }

    // Asymmetric hunched layered dust/cloth carapace (NO circle/oval with 2 dots!)
    ctx.fillStyle = flash ? '#ffffff' : e.kind === 'imp' ? '#4a304d' : '#524461';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(-7.8, -2.5);
    ctx.lineTo(-9.0, -6.2);
    ctx.lineTo(-6.2, -8.5);
    ctx.lineTo(-5.0, -11.8);
    ctx.lineTo(-1.2, -10.5);
    ctx.lineTo(2.0, -12.6);
    ctx.lineTo(5.6, -10.2);
    ctx.lineTo(7.4, -7.2);
    ctx.lineTo(8.2, -3.0);
    ctx.quadraticCurveTo(0, -1.6, -7.8, -2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      // Soft pale cotton rim along back ridge
      ctx.strokeStyle = 'rgba(220, 206, 232, 0.36)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-5.0, -11.4);
      ctx.lineTo(-1.2, -10.2);
      ctx.lineTo(2.0, -12.2);
      ctx.lineTo(5.2, -9.8);
      ctx.stroke();

      // Crooked hand-sewn cross-seam stitch across back
      ctx.strokeStyle = 'rgba(235, 224, 210, 0.42)';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(-3.8, -7.5);
      ctx.lineTo(0.8, -6.5);
      ctx.moveTo(-2.5, -8.5);
      ctx.lineTo(-2.2, -6.0);
      ctx.moveTo(-0.5, -8.0);
      ctx.lineTo(-0.3, -5.8);
      ctx.stroke();
    }

    // Sunken slanted dark shadow brow & fierce narrow glowing slit eyes
    ctx.fillStyle = '#09060e';
    ctx.beginPath();
    ctx.moveTo(0.8, -7.8);
    ctx.lineTo(7.4, -6.2);
    ctx.lineTo(6.6, -4.0);
    ctx.lineTo(1.2, -4.8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = tele ? '#ffe070' : '#f2c4d4';
    ctx.beginPath();
    ctx.ellipse(2.9, -5.9, 1.05, 0.52, 0.25, 0, Math.PI * 2);
    ctx.ellipse(5.5, -5.6, 0.95, 0.48, -0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Minimal sharp inked HP bar
  if (e.hp < e.maxHp && e.hp > 0) {
    ctx.fillStyle = 'rgba(7, 5, 12, 0.9)';
    ctx.fillRect(cx - 9.5, e.y - 6.5, 19, 2.8);
    ctx.fillStyle = '#cf4052';
    ctx.fillRect(cx - 8.5, e.y - 5.9, 17 * (e.hp / e.maxHp), 1.6);
  }
  ctx.restore();
}
