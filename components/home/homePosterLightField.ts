/**
 * HOME poster light field — V4.1 visual parity (scene.js Canvas2D) on V4.2/V4.4 attach API.
 *
 * Primary path: Canvas2D silk plates + stars + halo + pointer mag (approved V4.1 optics).
 * Y space is CSS top-left throughout (matches DOM pointer / Canvas2D).
 * Luma mask modulates particle/plate life for soft occlusion over the poster (proxy, not metric Z).
 * No stop/play UI. Reduced-motion / hidden / offscreen → off. Fail-open: HOME stays usable.
 */

export type HomeLightFieldMode = 'webgl2' | 'canvas2d' | 'css-soft' | 'off';

export type HomeLightFieldStats = {
  mode: HomeLightFieldMode;
  dpr: number;
  drawW: number;
  drawH: number;
  lastFrameMs: number;
  quality: 'high' | 'mid' | 'low';
  reducedMotion: boolean;
  particleCount: number;
  gpu: string;
  adaptLevel: number;
};

export type HomeLightFieldHandle = {
  destroy: () => void;
  getStats: () => HomeLightFieldStats;
};

type Quality = 'high' | 'mid' | 'low';

const TAU = Math.PI * 2;
const MASK_W = 96;
const MASK_H = 72;
const SILK_SHIFTS = [0, 0.095, -0.045];

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

function seeded(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function pickQuality(w: number, finePointer: boolean): Quality {
  if (w < 430 || !finePointer) return 'low';
  if (w < 900) return 'mid';
  return 'high';
}

function starBudget(quality: Quality, adaptLevel: number) {
  const base = quality === 'high' ? 215 : quality === 'mid' ? 148 : 96;
  if (adaptLevel >= 2) return Math.round(base * 0.48);
  if (adaptLevel >= 1) return Math.round(base * 0.7);
  return base;
}

function dprBudget(w: number, h: number, quality: Quality, adaptLevel: number) {
  const scale = quality === 'high' ? 1 : quality === 'mid' ? 0.88 : 0.72;
  const cap = (quality === 'high' ? 1.75 : quality === 'mid' ? 1.35 : 1.1) * scale;
  const areaCap = Math.sqrt((quality === 'high' ? 1.35e6 : quality === 'mid' ? 9e5 : 6e5) / Math.max(1, w * h));
  const adapt = adaptLevel >= 2 ? 0.7 : adaptLevel >= 1 ? 0.85 : 1;
  return Math.min(window.devicePixelRatio || 1, cap, areaCap) * adapt;
}

function offscreen(w: number, h: number) {
  const a = document.createElement('canvas');
  a.width = Math.max(1, Math.round(w));
  a.height = Math.max(1, Math.round(h));
  return a;
}

function glow(color: string) {
  const a = offscreen(320, 320);
  const k = a.getContext('2d')!;
  const g = k.createRadialGradient(160, 160, 0, 160, 160, 160);
  for (const [p, b] of [
    [0, 1],
    [0.12, 0.74],
    [0.42, 0.27],
    [0.7, 0.066],
    [1, 0],
  ] as const) {
    g.addColorStop(p, `rgba(${color},${b})`);
  }
  k.fillStyle = g;
  k.fillRect(0, 0, 320, 320);
  return a;
}

type PosterMask = { canvas: HTMLCanvasElement; ok: boolean; data: Uint8ClampedArray | null };

function parsePosToken(tok: string, fallback: number) {
  if (tok.endsWith('%')) return clamp(parseFloat(tok) / 100, 0, 1);
  const n = parseFloat(tok);
  return Number.isFinite(n) ? clamp(n, 0, 1) : fallback;
}

function parseOriginAxis(tok: string, size: number) {
  if (tok.endsWith('%')) return (parseFloat(tok) / 100) * size;
  const n = parseFloat(tok);
  return Number.isFinite(n) ? n : size * 0.5;
}

function readTransform(cs: CSSStyleDeclaration) {
  const t = cs.transform;
  if (!t || t === 'none') return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const m = t.match(/matrix\(([^)]+)\)/);
  if (!m) return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const p = m[1]!.split(',').map((x) => parseFloat(x.trim()));
  return { a: p[0] || 1, b: p[1] || 0, c: p[2] || 0, d: p[3] || 1, e: p[4] || 0, f: p[5] || 0 };
}

function layoutOffsetWithin(el: HTMLElement, ancestor: HTMLElement) {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== ancestor) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  if (node === ancestor) return { x, y };
  const hostRect = ancestor.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  return { x: elRect.left - hostRect.left, y: elRect.top - hostRect.top };
}

/** One-shot low-res luminance of the displayed poster (CSS top-left). */
function capturePosterMask(host: HTMLElement): PosterMask {
  const canvas = document.createElement('canvas');
  const img = host.querySelector<HTMLImageElement>('img');
  canvas.width = MASK_W;
  canvas.height = MASK_H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !img || !img.complete || img.naturalWidth < 2) {
    return { canvas, ok: false, data: null };
  }
  try {
    const cs = getComputedStyle(img);
    const pos = cs.objectPosition.split(/\s+/);
    const px = parsePosToken(pos[0] || '50%', 0.5);
    const py = parsePosToken(pos[1] || pos[0] || '50%', 0.5);
    const hostW = Math.max(1, host.clientWidth);
    const hostH = Math.max(1, host.clientHeight);
    const layoutW = Math.max(1, img.clientWidth || hostW);
    const layoutH = Math.max(1, img.clientHeight || hostH);
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const ir = nw / nh;
    const hr = layoutW / layoutH;
    let dw: number;
    let dh: number;
    if (ir > hr) {
      dh = layoutH;
      dw = layoutH * ir;
    } else {
      dw = layoutW;
      dh = layoutW / ir;
    }
    const ox = (layoutW - dw) * px;
    const oy = (layoutH - dh) * py;
    const originParts = cs.transformOrigin.split(/\s+/);
    const originX = parseOriginAxis(originParts[0] || '50%', layoutW);
    const originY = parseOriginAxis(originParts[1] || originParts[0] || '50%', layoutH);
    const matrix = readTransform(cs);
    const layout = layoutOffsetWithin(img, host);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(canvas.width / hostW, canvas.height / hostH);
    if (
      Math.abs(matrix.a - 1) < 0.001 &&
      Math.abs(matrix.d - 1) < 0.001 &&
      Math.abs(matrix.b) < 0.001 &&
      Math.abs(matrix.c) < 0.001
    ) {
      ctx.translate(layout.x, layout.y);
    } else {
      ctx.translate(layout.x + originX, layout.y + originY);
      ctx.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
      ctx.translate(-originX, -originY);
    }
    ctx.drawImage(img, ox, oy, dw, dh);
    ctx.restore();
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const pxls = image.data;
    for (let i = 0; i < pxls.length; i += 4) {
      const y = 0.2126 * pxls[i]! + 0.7152 * pxls[i + 1]! + 0.0722 * pxls[i + 2]!;
      pxls[i] = pxls[i + 1] = pxls[i + 2] = y;
      pxls[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return { canvas, ok: true, data: pxls };
  } catch {
    return { canvas, ok: false, data: null };
  }
}

function sampleLuma(mask: PosterMask, u: number, v: number) {
  if (!mask.ok || !mask.data) return 0.35;
  const x = clamp(Math.floor(u * (MASK_W - 1)), 0, MASK_W - 1);
  const y = clamp(Math.floor(v * (MASK_H - 1)), 0, MASK_H - 1);
  return mask.data[(y * MASK_W + x) * 4]! / 255;
}

/**
 * Attach V4.1-parity cinematic field to the HOME hero host.
 * Expects `.posterAtmosphere` (or creates a canvas child under host).
 */
export function attachHomePosterLightField(hero: HTMLElement): HomeLightFieldHandle | null {
  if (typeof window === 'undefined') return null;
  // Prefer data attributes — CSS module class names are hashed.
  const visual =
    (hero.querySelector('[data-testid="m55-home-poster-main-visual"]') as HTMLElement | null) || hero;
  const atmosphere =
    (hero.querySelector('[data-m55-home-atmosphere="true"]') as HTMLElement | null) || visual;
  /** Layout + mask + canvas sizing track the poster visual; pointer uses full hero. */
  const host = visual;

  const calmMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fineMq = window.matchMedia('(pointer: fine)');

  const canvas = document.createElement('canvas');
  canvas.setAttribute('data-m55-home-light-field', 'true');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;display:block;';
  atmosphere.appendChild(canvas);

  const ctx = canvas.getContext('2d', { alpha: true });
  let mode: HomeLightFieldMode = ctx ? 'canvas2d' : 'css-soft';

  const aqua = glow('61,229,242');
  const aurum = glow('255,181,86');
  const snow = glow('233,255,247');

  let quality: Quality = pickQuality(host.clientWidth || 390, fineMq.matches);
  let adaptLevel = 0;
  let dpr = 1;
  let w = 0;
  let h = 0;
  let lastFrameMs = 0;
  let clock = 0;
  let last = 0;
  let raf = 0;
  let visible = true;
  let disposed = false;
  let vx = 0;
  let vy = 0;
  let lightX = 0;
  let lightY = 0;
  let tx = 0;
  let ty = 0;
  let mag = 0;
  let aiming = false;
  let framesSeen = 0;
  let slowFrames = 0;
  let fastFrames = 0;
  let intervalEma = 16.7;
  let lastAdaptAt = 0;
  let resizeQuietUntil = 0;
  let mask: PosterMask = { canvas: document.createElement('canvas'), ok: false, data: null };
  let maskKey = '';
  const silkMask = offscreen(MASK_W, MASK_H);
  const silkMaskContext = silkMask.getContext('2d');
  const silkAlpha = silkMaskContext?.createImageData(MASK_W, MASK_H);
  let plates: HTMLCanvasElement[] = [];
  let stars: [number, number, number, number, boolean, boolean][] = [];
  let plateSeed = 102;

  const S = Math.sin;
  const C = Math.cos;

  function applyModeAttr() {
    if (calmMq.matches || mode === 'css-soft') {
      hero.dataset.m55LightField = calmMq.matches ? 'off' : 'css-soft';
      canvas.style.display = calmMq.matches || mode === 'css-soft' ? 'none' : 'block';
      if (mode === 'css-soft' && !calmMq.matches && !fineMq.matches) hero.dataset.luminous = 'soft';
      else hero.removeAttribute('data-luminous');
      return;
    }
    canvas.style.display = 'block';
    hero.dataset.m55LightField = mode;
    canvas.dataset.m55Quality = quality;
    canvas.dataset.m55Adapt = String(adaptLevel);
    canvas.dataset.m55Particles = String(stars.length);
    hero.removeAttribute('data-luminous');
  }

  /** V4.1 scene.js `point` — silk ribbon parametric. */
  function point(u: number, v: number, j: number): [number, number, number] {
    const shift = SILK_SHIFTS[j]!;
    const t = u * 1.12 - 0.06;
    const curve =
      0.861 + 0.04 * S(3.5 * t + j * 1.7) - 0.38 * Math.pow(t + 0.04, 3) - 0.18 * Math.max(0, t - 0.82);
    const b = v * (0.122 + 0.07 * C(t * 4 + j * 2.3)) + 0.029 * S(t * 6.1 + v * 2 + j * 1.2);
    return [u * w, (curve + shift + b) * h, 0.09 + 0.3 * j + 0.18 * S(t * 6 + v)];
  }

  /** V4.1 scene.js `silk` — washi fiber plate. */
  function silk(j: number, rnd: () => number) {
    const dens = adaptLevel >= 2 ? 0.55 : adaptLevel >= 1 ? 0.78 : 1;
    const a = offscreen(Math.ceil(w * dpr * 1.28 * dens), Math.ceil(h * dpr * 1.02 * dens));
    const k = a.getContext('2d')!;
    k.scale((a.width / (w * 1.28)) || 1, (a.height / (h * 1.02)) || 1);
    k.translate(w * 0.14, -h * 0.14);
    const flake = j === 1 ? '255,199,114' : j === 0 ? '73,192,231' : '98,255,241';
    const flakeColor = `rgb(${flake})`;
    const g = k.createLinearGradient(0, 0, w, h * 0.62);
    g.addColorStop(0, `rgba(${flake},.15)`);
    g.addColorStop(0.42, `rgba(${flake},.97)`);
    g.addColorStop(0.76, `rgba(${flake},.41)`);
    g.addColorStop(1, '#fff3cc');
    k.globalCompositeOperation = 'lighter';
    k.strokeStyle = g;
    const lines = quality === 'low' || adaptLevel >= 2 ? 72 : quality === 'mid' || adaptLevel >= 1 ? 100 : 128;
    for (let i = 0; i <= lines; i++) {
      const v = i / lines;
      k.beginPath();
      for (let l = -14; l <= 115; l++) {
        const [ax, by] = point(l * 0.01, v, j);
        k.lineTo(ax, by + (rnd() - 0.5) * 0.95);
      }
      k.globalAlpha = i === 0 ? 0.78 : (0.012 + 0.115 * Math.pow(rnd(), 3)) * Math.pow(1 - v, 1.4);
      k.lineWidth = i === 0 ? 0.86 : 0.4 + rnd();
      k.stroke();
    }
    const flakes = quality === 'low' || adaptLevel >= 2 ? 2200 : quality === 'mid' || adaptLevel >= 1 ? 3600 : 5200;
    for (let i = 0; i < flakes; i++) {
      const u = rnd() * 1.26 - 0.13;
      const v = Math.pow(rnd(), 3) * (rnd() < 0.2 ? -1 : 1);
      const [x, y] = point(u, v, j);
      const size = 0.18 + rnd() ** 6 * 1.33;
      k.globalAlpha = rnd() ** 2 * 0.8 * (1 - Math.abs(v));
      k.fillStyle = rnd() < 0.22 ? '#ffe5ab' : flakeColor;
      k.fillRect(x, y + 4 * rnd() - 2, size, size);
    }
    // Cache per-depth transmission in the existing plate at its resting projection.
    // The mask only rebuilds with the plate; animation still draws one image per depth.
    if (mask.ok && silkMaskContext && silkAlpha) {
      const depth = 0.25 + j * 0.3;
      for (let y = 0; y < MASK_H; y++) {
        const v = 0.14 + (y + 0.5) / MASK_H * 1.02;
        for (let x = 0; x < MASK_W; x++) {
          const u = -0.14 + (x + 0.5) / MASK_W * 1.28;
          const paper = smoothstep(0.14, 0.55, sampleLuma(mask, u, v));
          silkAlpha.data[(y * MASK_W + x) * 4 + 3] = Math.round(255 * (0.97 - paper * (0.48 - 0.33 * depth)));
        }
      }
      silkMaskContext.putImageData(silkAlpha, 0, 0);
      k.setTransform(1, 0, 0, 1, 0, 0);
      k.globalAlpha = 1;
      k.globalCompositeOperation = 'destination-in';
      k.drawImage(silkMask, 0, 0, a.width, a.height);
    }
    return a;
  }

  function rebuildStars() {
    const rnd = seeded(55);
    const n = starBudget(quality, adaptLevel);
    stars = Array.from({ length: n }, (_, i) => [
      rnd(),
      rnd(),
      0.12 + rnd() * 0.8,
      rnd() * TAU,
      i % 5 === 0,
      i % 13 === 0,
    ]);
  }

  function rebuildPlates() {
    const rnd = seeded(plateSeed);
    plates = [0, 1, 2].map((j) => {
      const local = seeded(plateSeed + j * 97);
      // consume shared seed path similar to V4.1 single seed walk for plate 0
      void rnd;
      return silk(j, local);
    });
  }

  function gleam(px: number, py: number, s: number, b: number, g: HTMLCanvasElement) {
    if (!ctx) return;
    ctx.globalAlpha = b;
    ctx.drawImage(g, px - s, py - s, s * 2, s * 2);
  }

  function spark(px: number, py: number, a: number, s: number, g: HTMLCanvasElement, cross: boolean) {
    if (!ctx) return;
    gleam(px, py, 10 * s, 0.64 * a, g);
    gleam(px, py, s * 2.1, a, snow);
    ctx.fillStyle = '#fff7ce';
    ctx.globalAlpha = a;
    if (cross) {
      ctx.beginPath();
      ctx.moveTo(px - s * 5, py);
      ctx.quadraticCurveTo(px, py, px, py - s * 10);
      ctx.quadraticCurveTo(px, py, px + s * 5, py);
      ctx.quadraticCurveTo(px, py, px, py + s * 10);
      ctx.quadraticCurveTo(px, py, px - s * 5, py);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(px, py, 0.79 * s, 0, TAU);
      ctx.fill();
    }
  }

  /** Soft occlusion / transmit from poster luma (CSS UV). Far motes hide on bright paper. */
  function materialGate(u: number, v: number, depth: number) {
    const luma = sampleLuma(mask, u, v);
    // Bright paper: occlude far field harder; near motes transmit along fibers.
    const farHide = 1 - smoothstep(0.14, 0.55, luma) * (1 - depth) * 0.97;
    const nearPass = mix(0.28, 1, depth) * mix(0.48, 1.08, 1 - luma * 0.5);
    return clamp(farHide * nearPass, 0.05, 1.12);
  }

  /** Edge gleam along washi silhouette (luma gradient proxy — not metric normals). */
  function rimBoost(u: number, v: number) {
    if (!mask.ok) return 0;
    const l = sampleLuma(mask, u, v);
    const lR = sampleLuma(mask, clamp(u + 0.012, 0, 1), v);
    const lD = sampleLuma(mask, u, clamp(v + 0.012, 0, 1));
    const edge = Math.hypot(lR - l, lD - l);
    const facing = edge > 0 ? clamp(((lR - l) * (0.9 + lightX * 0.3) + (lD - l) * (0.35 + lightY * 0.3)) / edge, 0, 1) : 0;
    return smoothstep(0.04, 0.22, edge) * mix(0.35, 1, l) * mix(0.45, 1, facing);
  }

  function smoothstep(e0: number, e1: number, x: number) {
    const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function mix(a: number, b: number, t: number) {
    return a + (b - a) * t;
  }

  /** Left copy / CTA stay readable (CSS top-left). */
  function copySafe(px: number, py: number) {
    const u = px / Math.max(1, w);
    const v = py / Math.max(1, h);
    const copyX = smoothstep(0.06, 0.48, u);
    const copyY = 1 - smoothstep(0.55, 0.98, v);
    return mix(0.22, 1, copyX * Math.max(copyY, 0.55));
  }

  function halo(t: number) {
    if (!ctx) return;
    ctx.save();
    // V4.1 cover halo — bias toward poster face (right/upper) in CSS space.
    const cx = w * 0.68 + vx * 6;
    const cy = h * 0.38 + vy * 5;
    const radius = Math.min(w * 0.42, h * 0.4);
    ctx.translate(cx, cy);
    ctx.rotate(-0.32 + 0.012 * S(t * 0.25) + vx * 0.036);
    for (let i = 0; i < 3; i++) {
      const rx = radius * (1 + i * 0.027);
      const ry = radius * (0.916 + i * 0.019);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 2.16, 4.48);
      ctx.lineWidth = i === 1 ? 0.78 : 0.51;
      ctx.strokeStyle = '#edd198';
      ctx.globalAlpha = (i === 1 ? 0.48 : 0.23) * copySafe(cx, cy);
      ctx.stroke();
      if (i === 1) {
        for (let q = 0; q < 132; q++) {
          const a = 2.375 + q * 0.0147;
          const L = q % 12 === 0 ? 8 : q % 3 === 0 ? 4 : 2;
          ctx.beginPath();
          ctx.moveTo((rx + 2) * C(a), (ry + 2) * S(a));
          ctx.lineTo((rx + L + 2) * C(a), (ry + L + 2) * S(a));
          ctx.globalAlpha = (q % 12 === 0 ? 0.64 : 0.29) * 0.85;
          ctx.stroke();
        }
        for (let q = 0; q < 4; q++) {
          const a = 2.475 + q * 0.47 + 0.065 * S(t * 0.26 + q);
          spark(rx * C(a), ry * S(a), 0.8 + 0.19 * S(q + t), q === 2 ? 2.15 : 1.1, aurum, true);
        }
      }
    }
    ctx.restore();
  }

  function resize() {
    if (disposed || !ctx) return;
    const W = host.clientWidth;
    const H = host.clientHeight;
    if (!W || !H) return;
    quality = pickQuality(W, fineMq.matches);
    const next = dprBudget(W, H, quality, adaptLevel);
    const starN = starBudget(quality, adaptLevel);
    const posterKey = `${W}:${H}:${img?.complete ? img.currentSrc : ''}`;
    const maskChanged = posterKey !== maskKey;
    if (!maskChanged && W === w && H === h && Math.abs(next - dpr) < 0.01 && stars.length === starN && plates.length === 3) {
      return;
    }
    w = W;
    h = H;
    dpr = next;
    const pixelWidth = Math.max(1, Math.round(W * dpr));
    const pixelHeight = Math.max(1, Math.round(H * dpr));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    plateSeed = 102;
    if (maskChanged) {
      maskKey = posterKey;
      mask = capturePosterMask(host);
    }
    rebuildPlates();
    if (stars.length !== starN) rebuildStars();
    resizeQuietUntil = performance.now() + 900;
    slowFrames = 0;
    fastFrames = 0;
  }

  function draw() {
    if (!ctx || !w || mode !== 'canvas2d') return;
    const t = clock;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    // Deep teal space fills — V4.1 aqua shafts linked to pointer.
    const beamU = 0.58 + lightX * 0.07;
    const beamV = 0.34 + lightY * 0.057;
    const u = w * (beamU + 0.045 * S(t * 0.29));
    const v = h * (beamV + 0.058 * C(t * 0.27));
    gleam(u, v, w * 0.52, (0.34 + 0.11 * S(t * 0.43)) * copySafe(u, v), aqua);
    gleam(w * (0.78 + vx * 0.03), h * (0.52 + vy * 0.04), w * 0.5, 0.28 * copySafe(w * 0.78, h * 0.52), aqua);
    // Soft gold fill behind face — fiber reflection cue.
    gleam(w * (0.7 + vx * 0.02), h * (0.36 + vy * 0.02), w * 0.22, 0.12 * copySafe(w * 0.7, h * 0.36), aurum);

    halo(t);

    if (mag > 0.001) {
      const mx = w * (0.5 + vx * 0.5);
      const my = h * (0.5 + vy * 0.5);
      gleam(mx, my, Math.min(w, h) * 0.48, 0.4 * mag * copySafe(mx, my), aqua);
      gleam(mx, my, 92, 0.2 * mag * copySafe(mx, my), aurum);
    }

    // Far / mid / near silk plates with parallax (V4.1) — denser washi read.
    for (let z = 0; z < 3; z++) {
      const dx = (vx * 0.022 + S(t * 0.15 + z) * 0.015) * (z + 1);
      const dy = (vy * 0.011 + C(t * 0.25 + z) * 0.009) * (z + 1);
      ctx.save();
      ctx.translate(w * (0.52 + dx), h * (0.62 + dy));
      ctx.rotate((S(t * 0.21 + z) * 0.024 + vx * 0.013) * (z + 1));
      ctx.translate(-w * 0.52, -h * 0.62);
      // Far plate quieter; near plate stronger fiber presence.
      const layerGain = z === 0 ? 0.72 : z === 1 ? 0.9 : 1.0;
      ctx.globalAlpha = 0.88 * layerGain * copySafe(w * 0.7, h * 0.45);
      const plate = plates[z];
      if (plate) ctx.drawImage(plate, -w * 0.14, h * 0.14, w * 1.28, h * 1.02);
      for (let j = 0; j < 4; j++) {
        const k = (t * 0.034 * (z + 1) * 0.54 + j * 0.242 + z * 0.346) % 1;
        const [a, b] = point(k, 0, z);
        const l = S(k * Math.PI) ** 2;
        const uu = clamp(a / w, 0, 1);
        const vv = clamp(b / h, 0, 1);
        const gate = materialGate(uu, vv, 0.35 + z * 0.2);
        const rim = rimBoost(uu, vv);
        const copy = copySafe(a, b);
        gleam(a, b, w * 0.155, l * (0.26 + rim * 0.18) * gate * copy, z === 1 ? aurum : aqua);
        spark(a, b, l * gate * copy * (0.95 + rim * 0.35), 1.35 + rim * 0.4, z === 1 ? aurum : aqua, j === 2);
      }
      ctx.restore();
    }

    // Depth particles — gold / aqua; far behind paper, near in front / along rim.
    for (let i = 0; i < stars.length; i++) {
      const [a, b, z, f, cool, sharp] = stars[i]!;
      const depth = z + 0.075 * S(t * 0.22 + f);
      const k = 1 / (1 - 0.57 * depth);
      const rise = ((b - (0.0027 + 0.009 * depth) * t) % 1 + 1) % 1;
      const px = w * (0.5 + (a - 0.5) * k * 0.92) + k * depth * (vx * w * 0.067 + S(t * 0.39 + f) * 12);
      const py = rise * h + k * depth * vy * h * 0.034;
      const uu = clamp(px / w, 0, 1);
      const vv = clamp(py / h, 0, 1);
      let life =
        Math.min(1, rise * 9, (1 - rise) * 9) *
        (0.62 + 0.38 * S(t * (0.46 + z) + f)) *
        Math.min(1, 0.28 + depth);
      life *= materialGate(uu, vv, depth);
      life *= copySafe(px, py);
      life *= 1 + rimBoost(uu, vv) * (0.35 + depth * 0.45);
      const beamDist = Math.hypot(px / w - beamU, py / h - beamV);
      life *= mix(0.5, 1.22, 1 - smoothstep(0.04, 0.4, beamDist));
      if (mag > 0.05) {
        const md = Math.hypot(px / w - (0.5 + vx * 0.5), py / h - (0.5 + vy * 0.5));
        life *= mix(1, 1.42, mag * (1 - smoothstep(0.02, 0.28, md)));
      }
      const R = 0.34 + depth * depth * 2.05;
      if (life < 0.018) continue;
      if (depth > 0.58 || sharp) spark(px, py, Math.min(1, life * 1.08), R, cool ? aqua : aurum, sharp);
      else {
        ctx.globalAlpha = Math.min(1, life * 1.05);
        ctx.fillStyle = cool ? '#a8fff8' : '#ffe499';
        ctx.fillRect(px, py, R * 1.45, R * 1.45);
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function maybeAdapt(now: number, interval: number) {
    if (framesSeen < 60) return;
    if (now < resizeQuietUntil) return;
    if (now - lastAdaptAt < 2800) return;

    // Severe jank still counts (fixes interval>80 early-return dead zone).
    if (interval > 80) {
      slowFrames += 3;
      fastFrames = 0;
      intervalEma = intervalEma * 0.85 + interval * 0.15;
    } else {
      intervalEma = intervalEma * 0.92 + interval * 0.08;
      if (intervalEma > 22) {
        slowFrames += 1;
        fastFrames = 0;
      } else if (intervalEma < 16.4) {
        fastFrames += 1;
        slowFrames = 0;
      } else {
        slowFrames = Math.max(0, slowFrames - 1);
        fastFrames = Math.max(0, fastFrames - 1);
      }
    }

    if (slowFrames >= 40 && adaptLevel < 2) {
      adaptLevel += 1;
      lastAdaptAt = now;
      slowFrames = 0;
      w = 0;
      resize();
      applyModeAttr();
    } else if (fastFrames >= 96 && adaptLevel > 0) {
      adaptLevel -= 1;
      lastAdaptAt = now;
      fastFrames = 0;
      w = 0;
      resize();
      applyModeAttr();
    }
  }

  function frame(now: number) {
    raf = 0;
    if (disposed || calmMq.matches || document.hidden || !visible) return;
    if (mode !== 'canvas2d') return;
    const interval = last ? now - last : 16.7;
    const dt = Math.min(0.065, Math.max(0, interval / 1000));
    last = now;
    clock += dt;
    framesSeen += 1;

    if (!aiming) {
      if (!fineMq.matches) {
        tx = Math.sin(clock * 0.17) * 0.18;
        ty = Math.cos(clock * 0.13) * 0.12;
      } else {
        tx *= 0.96;
        ty *= 0.96;
      }
    }
    const f = 1 - Math.exp(-6 * dt);
    vx += (tx - vx) * f;
    vy += (ty - vy) * f;
    const lightLag = 1 - Math.exp(-3.2 * dt);
    lightX += (vx - lightX) * lightLag;
    lightY += (vy - lightY) * lightLag;
    mag += ((aiming ? 1 : 0) - mag) * f;

    const t0 = performance.now();
    draw();
    lastFrameMs = performance.now() - t0;
    maybeAdapt(now, interval);
    raf = requestAnimationFrame(frame);
  }

  function sync() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (disposed || calmMq.matches || document.hidden || !visible) {
      applyModeAttr();
      return;
    }
    if (!ctx) {
      mode = 'css-soft';
      applyModeAttr();
      return;
    }
    mode = 'canvas2d';
    resize();
    applyModeAttr();
    last = performance.now();
    draw();
    raf = requestAnimationFrame(frame);
  }

  function onMove(e: PointerEvent) {
    if (calmMq.matches || disposed) return;
    const rect = hero.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
      aiming = false;
      return;
    }
    const gain = fineMq.matches ? 1 : e.pointerType === 'touch' || e.pointerType === 'pen' ? 0.4 : 0;
    if (!gain) return;
    // CSS top-left: -1 top/left … +1 bottom/right — same as V4.1 scene.js
    tx = (((e.clientX - rect.left) / rect.width) * 2 - 1) * gain;
    ty = (((e.clientY - rect.top) / rect.height) * 2 - 1) * gain;
    aiming = true;
  }

  function onLeave() {
    aiming = false;
    if (fineMq.matches) {
      tx = 0;
      ty = 0;
    }
  }

  function onPointerUp(e: PointerEvent) {
    if (e.pointerType !== 'mouse') onLeave();
  }

  function onHide() {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      slowFrames = 0;
      fastFrames = 0;
    } else sync();
  }

  function onCalm() {
    applyModeAttr();
    if (calmMq.matches) {
      cancelAnimationFrame(raf);
      raf = 0;
      if (ctx && w) {
        ctx.clearRect(0, 0, w, h);
      }
      return;
    }
    sync();
  }

  const ro = new ResizeObserver(() => sync());
  ro.observe(host);
  const io = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    if (visible) sync();
    else {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  });
  io.observe(host);

  hero.addEventListener('pointermove', onMove, { passive: true });
  hero.addEventListener('pointerdown', onMove, { passive: true });
  hero.addEventListener('pointerleave', onLeave);
  hero.addEventListener('pointercancel', onLeave);
  hero.addEventListener('pointerup', onPointerUp);
  document.addEventListener('visibilitychange', onHide);
  calmMq.addEventListener('change', onCalm);

  const img = hero.querySelector('img');
  const onImg = () => sync();
  img?.addEventListener('load', onImg);

  applyModeAttr();
  const boot = window.setTimeout(() => {
    if (!disposed) sync();
  }, 0);

  return {
    destroy() {
      disposed = true;
      window.clearTimeout(boot);
      cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      hero.removeEventListener('pointermove', onMove);
      hero.removeEventListener('pointerdown', onMove);
      hero.removeEventListener('pointerleave', onLeave);
      hero.removeEventListener('pointercancel', onLeave);
      hero.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('visibilitychange', onHide);
      calmMq.removeEventListener('change', onCalm);
      img?.removeEventListener('load', onImg);
      canvas.remove();
      delete hero.dataset.m55LightField;
      hero.removeAttribute('data-luminous');
    },
    getStats() {
      return {
        mode: calmMq.matches ? 'off' : mode,
        dpr,
        drawW: canvas.width,
        drawH: canvas.height,
        lastFrameMs,
        quality,
        reducedMotion: calmMq.matches,
        particleCount: stars.length,
        gpu: 'canvas2d-v41',
        adaptLevel,
      };
    },
  };
}
