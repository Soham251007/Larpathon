/**
 * Procedural gritty ink, grain, hatching, and Gothic prop helpers
 * for BEDBORNE's hand-inked renderer (`src/game/art/`).
 * All procedural patterns are deterministically seeded and cached so
 * zero external assets are used and 60fps performance stays smooth.
 */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

let cachedGrainCanvas: HTMLCanvasElement | null = null;
let cachedHatchCanvas: HTMLCanvasElement | null = null;

/**
 * Tileable 256x256 parchment / charcoal film-grain + subtle ink-fleck texture.
 * Composited lightly over the painterly frame for a tactile hand-drawn grit.
 */
export function getGrainOverlayCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedGrainCanvas) return cachedGrainCanvas;
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;

  const rand = mulberry32(9021047);
  const img = g.createImageData(w, h);
  const d = img.data;
  for (let i = 0; i < w * h; i++) {
    const r = rand();
    // Contrast-skewed charcoal/paper noise
    const v = r > 0.5 ? 215 + rand() * 40 : 12 + rand() * 34;
    const a = r > 0.92 || r < 0.08 ? 26 : 11;
    d[i * 4] = v;
    d[i * 4 + 1] = v - 3;
    d[i * 4 + 2] = v + 2;
    d[i * 4 + 3] = a;
  }
  g.putImageData(img, 0, 0);

  // Subtle vertical dry-brush scratches & ink specks
  g.strokeStyle = 'rgba(0, 0, 0, 0.24)';
  g.lineWidth = 0.7;
  for (let i = 0; i < 24; i++) {
    const sx = rand() * w;
    const sy = rand() * h;
    const len = 14 + rand() * 42;
    g.beginPath();
    g.moveTo(sx, sy);
    g.lineTo(sx + (rand() - 0.5) * 4, sy + len);
    g.stroke();
  }
  for (let i = 0; i < 75; i++) {
    g.fillStyle = rand() > 0.45 ? 'rgba(6, 4, 10, 0.36)' : 'rgba(235, 224, 200, 0.14)';
    const rx = rand() * w;
    const ry = rand() * h;
    const sz = 0.6 + rand() * 1.4;
    g.fillRect(rx, ry, sz, sz);
  }

  cachedGrainCanvas = c;
  return c;
}

/**
 * Tiny tileable diagonal pen cross-hatch pattern for engraved shadow areas.
 */
export function getHatchCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedHatchCanvas) return cachedHatchCanvas;
  const sz = 16;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const g = c.getContext('2d');
  if (!g) return null;

  g.strokeStyle = 'rgba(6, 4, 12, 0.45)';
  g.lineWidth = 0.85;
  g.beginPath();
  for (let o = -sz; o <= sz * 2; o += 4) {
    g.moveTo(o, 0);
    g.lineTo(o - sz, sz);
  }
  g.stroke();

  g.strokeStyle = 'rgba(6, 4, 12, 0.22)';
  g.lineWidth = 0.6;
  g.beginPath();
  for (let o = -sz; o <= sz * 2; o += 8) {
    g.moveTo(o, 0);
    g.lineTo(o + sz, sz);
  }
  g.stroke();

  cachedHatchCanvas = c;
  return c;
}

/**
 * Hand-drawn uneven diagonal ink hatching inside a rectangular region.
 */
export function drawInkHatch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  spacing: number,
  color: string,
  seed: number,
  cross = false
): void {
  const rand = mulberry32(seed);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let ox = x - h; ox < x + w + h; ox += spacing) {
    const jitter = (rand() - 0.5) * 1.6;
    const lenMul = 0.72 + rand() * 0.35;
    ctx.moveTo(ox + jitter, y + h);
    ctx.lineTo(ox + h * lenMul + jitter, y + h * (1 - lenMul));
  }
  if (cross) {
    for (let ox = x - h; ox < x + w + h; ox += spacing * 1.45) {
      const jitter = (rand() - 0.5) * 1.6;
      const lenMul = 0.6 + rand() * 0.42;
      ctx.moveTo(ox + jitter, y);
      ctx.lineTo(ox + h * lenMul + jitter, y + h * lenMul);
    }
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Jagged branching crack in stone, plaster, wood, or porcelain.
 */
export function drawCrack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  baseAngle: number,
  branches: number,
  seed: number,
  color = 'rgba(8, 5, 14, 0.78)',
  lineWidth = 0.9
): void {
  const rand = mulberry32(seed);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const walk = (sx: number, sy: number, ang: number, segLen: number, steps: number, branchLeft: number) => {
    let cx = sx;
    let cy = sy;
    let a = ang;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let i = 0; i < steps; i++) {
      a += (rand() - 0.5) * 0.78;
      cx += Math.cos(a) * segLen;
      cy += Math.sin(a) * segLen;
      ctx.lineTo(cx, cy);
      if (branchLeft > 0 && i === Math.floor(steps * 0.48)) {
        const bAng = a + (rand() > 0.5 ? 0.65 : -0.65);
        ctx.stroke();
        walk(cx, cy, bAng, segLen * 0.72, Math.max(2, steps - 2), branchLeft - 1);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
      }
    }
    ctx.stroke();
  };

  walk(x, y, baseAngle, len / 4.5, 5, branches);
  ctx.restore();
}

/**
 * Delicate arched Gothic cobweb tucked into a corner.
 */
export function drawCobweb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  dirX: 1 | -1,
  dirY: 1 | -1,
  alpha = 0.24
): void {
  ctx.save();
  ctx.strokeStyle = `rgba(218, 212, 232, ${alpha})`;
  ctx.lineWidth = 0.65;
  const spokes = 5;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < spokes; i++) {
    const t = i / (spokes - 1);
    const ang = t * Math.PI * 0.5;
    const ex = x + Math.cos(ang) * rx * dirX;
    const ey = y + Math.sin(ang) * ry * dirY;
    pts.push({ x: ex, y: ey });
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }
  const rings = 4;
  for (let r = 1; r <= rings; r++) {
    const f = r / rings;
    ctx.beginPath();
    for (let i = 0; i < spokes - 1; i++) {
      const p0x = x + (pts[i].x - x) * f;
      const p0y = y + (pts[i].y - y) * f;
      const p1x = x + (pts[i + 1].x - x) * f;
      const p1y = y + (pts[i + 1].y - y) * f;
      const cpx = x + (p0x + p1x - 2 * x) * 0.36;
      const cpy = y + (p0y + p1y - 2 * y) * 0.36;
      if (i === 0) ctx.moveTo(p0x, p0y);
      ctx.quadraticCurveTo(cpx, cpy, p1x, p1y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Weathered hanging wrought-iron chain links.
 */
export function drawHangingChain(
  ctx: CanvasRenderingContext2D,
  x: number,
  y0: number,
  y1: number,
  sway = 0,
  linkH = 5.5,
  color = '#2c2536'
): void {
  ctx.save();
  const len = Math.max(1, y1 - y0);
  const count = Math.ceil(len / linkH);
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count);
    const lx = x + sway * t * t;
    const ly = y0 + i * linkH;
    const alt = i % 2 === 0;
    ctx.strokeStyle = '#09060f';
    ctx.lineWidth = alt ? 2.6 : 1.9;
    ctx.beginPath();
    if (alt) {
      ctx.ellipse(lx, ly + linkH * 0.5, 1.8, linkH * 0.52, 0, 0, Math.PI * 2);
    } else {
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx, ly + linkH);
    }
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = alt ? 1.1 : 0.9;
    ctx.stroke();
    // Subtle rim highlight on alternating links
    if (alt) {
      ctx.fillStyle = 'rgba(220, 212, 236, 0.25)';
      ctx.fillRect(lx - 1.2, ly + 1.2, 0.8, 1.6);
    }
  }
  ctx.restore();
}

/**
 * Tattered gothic cloth banner / frayed sheet with jagged ripped bottom tails.
 */
export function drawTatteredBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  sway: number,
  baseColor: string,
  trimColor: string,
  seed: number
): void {
  const rand = mulberry32(seed);
  ctx.save();
  const hw = w * 0.5;
  ctx.fillStyle = baseColor;
  ctx.strokeStyle = '#0a0710';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x - hw, y);
  ctx.lineTo(x + hw, y);
  ctx.quadraticCurveTo(x + hw + sway * 0.35, y + h * 0.55, x + hw - 1 + sway * 0.85, y + h);
  // Jagged torn bottom edge
  const teeth = Math.max(4, Math.floor(w / 4));
  for (let i = teeth; i >= 0; i--) {
    const t = i / teeth;
    const tx = x - hw + t * w + sway * 0.85;
    const rip = i % 2 === 0 ? (rand() * 7 + 1) : -(rand() * 5 + 3);
    ctx.lineTo(tx, y + h + rip);
  }
  ctx.quadraticCurveTo(x - hw + sway * 0.35, y + h * 0.55, x - hw, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Internal shadow fold & tattered diagonal hatching
  ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + hw, y);
  ctx.quadraticCurveTo(x + hw + sway * 0.35, y + h * 0.55, x + hw * 0.8 + sway * 0.8, y + h - 2);
  ctx.lineTo(x + sway * 0.5, y + h * 0.65);
  ctx.closePath();
  ctx.fill();

  // Frayed embroidery stripe
  ctx.strokeStyle = trimColor;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x - hw + 2.5, y + 3);
  ctx.lineTo(x - hw + 2.5 + sway * 0.65, y + h - 6);
  ctx.moveTo(x + hw - 2.5, y + 3);
  ctx.lineTo(x + hw - 2.5 + sway * 0.65, y + h - 8);
  ctx.stroke();

  // Hanging loose threads
  ctx.strokeStyle = trimColor;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 0.6;
  for (let i = 0; i < 3; i++) {
    const lx = x - hw * 0.6 + i * hw * 0.6 + sway * 0.85;
    ctx.beginPath();
    ctx.moveTo(lx, y + h - 2);
    ctx.quadraticCurveTo(lx + sway * 0.35, y + h + 6, lx + sway * 0.5 + (rand() - 0.5) * 4, y + h + 9 + rand() * 5);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Flickering wax candle stub with melted drips & brass saucer.
 */
export function drawCandleStub(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  time: number,
  seed: number,
  drawFlameGlow: (cx: number, cy: number, r: number, color: string, alpha: number) => void
): void {
  const rand = mulberry32(seed);
  ctx.save();
  // Brass saucer
  ctx.fillStyle = '#5c4324';
  ctx.strokeStyle = '#0a0710';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(x, y - 0.8, 4.4, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Melted wax body
  ctx.fillStyle = '#dfd0b8';
  ctx.beginPath();
  ctx.moveTo(x - 2.3, y - 1);
  ctx.lineTo(x - 2.1, y - h);
  ctx.quadraticCurveTo(x, y - h - 1.5, x + 2.1, y - h);
  ctx.lineTo(x + 2.3, y - 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wax drips
  ctx.fillStyle = '#f2e6cf';
  for (let i = 0; i < 2; i++) {
    const dx = x + (i === 0 ? -1.4 : 1.1);
    const dl = 2.2 + rand() * Math.max(1.5, h * 0.55);
    ctx.fillRect(dx, y - h + 0.5, 1.1, dl);
  }

  // Wick & flickering teardrop flame
  const flick = Math.sin(time * 13 + seed) * 0.7;
  ctx.strokeStyle = '#181016';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + flick * 0.25, y - h - 2);
  ctx.stroke();

  const fx = x + flick * 0.4;
  const fy = y - h - 3.6;
  drawFlameGlow(fx, fy, 15 + Math.sin(time * 9 + seed) * 2, '#ffb85c', 0.42);
  ctx.fillStyle = '#ff9842';
  ctx.beginPath();
  ctx.moveTo(fx, fy - 2.8);
  ctx.quadraticCurveTo(fx + 2.1, fy + 0.6, fx, fy + 2.0);
  ctx.quadraticCurveTo(fx - 2.1, fy + 0.6, fx, fy - 2.8);
  ctx.fill();
  ctx.fillStyle = '#fff5cf';
  ctx.beginPath();
  ctx.arc(fx, fy + 0.3, 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Hand-inked rough edge rectangle path (slightly chipped / weathered contour)
 * so platforms feel carved and illustrated instead of clean UI pills.
 */
export function buildDistressedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  jitter = 0.95,
  step = 18
): void {
  const rand = mulberry32(seed);
  ctx.beginPath();
  ctx.moveTo(x + (rand() - 0.5) * jitter, y + (rand() - 0.5) * jitter * 0.4);
  // Top edge (keep walkable top very crisp, tiny wear dips)
  const topSteps = Math.max(2, Math.floor(w / step));
  for (let i = 1; i <= topSteps; i++) {
    const px = x + (i / topSteps) * w;
    const py = y + (i === topSteps ? 0 : (rand() - 0.45) * jitter * 0.55);
    ctx.lineTo(px, py);
  }
  // Right edge (chipped)
  const sideSteps = Math.max(1, Math.floor(h / 14));
  for (let i = 1; i <= sideSteps; i++) {
    const py = y + (i / sideSteps) * h;
    const px = x + w + (i === sideSteps ? -rand() * jitter : (rand() - 0.5) * jitter * 1.4);
    ctx.lineTo(px, py);
  }
  // Bottom edge (more rugged/torn)
  for (let i = topSteps - 1; i >= 0; i--) {
    const px = x + (i / topSteps) * w;
    const py = y + h + (rand() - 0.42) * jitter * 1.7;
    ctx.lineTo(px, py);
  }
  // Left edge
  for (let i = sideSteps - 1; i >= 1; i--) {
    const py = y + (i / sideSteps) * h;
    const px = x + (rand() - 0.5) * jitter * 1.4;
    ctx.lineTo(px, py);
  }
  ctx.closePath();
}
