/**
 * Reader cover light field (V4.3 art continuity optics).
 * Reuses the shared attach API for SELF/PAIR covers — not HOME DOM wiring.
 * Scene optics follow V4.1 `scene.js` (silk / halo / scatter / pointer / page).
 * HOME `homePosterLightField.ts` remains untouched. Fail-open: cover art stays usable.
 */

export type ReaderLightFieldMode = 'webgl2' | 'canvas2d' | 'css-soft' | 'off';

export type ReaderLightFieldHandle = {
  destroy: () => void;
  getMode: () => ReaderLightFieldMode;
  setPage: (page: number) => void;
};

type Quality = 'high' | 'mid' | 'low';

const TAU = Math.PI * 2;
const LIGHT_DIR: [number, number] = [0.48, -0.74];
const LIGHT_ORIGIN: [number, number] = [0.68, 0.3];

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

/** Adaptive budgets — count alone is not completion; quality + RM gate draw cost. */
function particleBudget(quality: Quality) {
  if (quality === 'high') return 180;
  if (quality === 'mid') return 120;
  return 72;
}

function starBudget(quality: Quality, w: number) {
  if (quality === 'low' || w < 490) return 122;
  if (quality === 'mid') return 168;
  return 215;
}

function dprBudget(w: number, h: number, quality: Quality) {
  const cap = quality === 'high' ? 1.75 : quality === 'mid' ? 1.35 : 1.05;
  const areaCap = Math.sqrt((quality === 'high' ? 1.35e6 : quality === 'mid' ? 9e5 : 5.5e5) / Math.max(1, w * h));
  return Math.min(window.devicePixelRatio || 1, cap, areaCap);
}

type Particle = { u: number; v: number; z: number; phase: number; size: number; cool: number };

function makeParticles(count: number, seed = 42): Particle[] {
  const r = seeded(seed);
  return Array.from({ length: count }, () => ({
    u: r(),
    v: r(),
    z: 0.14 + r() * 0.78,
    phase: r() * TAU,
    size: 0.4 + r() ** 2 * 1.05,
    cool: r() > 0.45 ? 1 : 0,
  }));
}

type Star = [number, number, number, number, boolean, boolean];

function makeStars(count: number, seed: number): Star[] {
  const r = seeded(seed + 17);
  return Array.from({ length: count }, (_, i) => [
    r(),
    r(),
    0.12 + r() * 0.8,
    r() * TAU,
    i % 5 === 0,
    i % 13 === 0,
  ]);
}

const BG_VERT = `#version 300 es
in vec2 a_pos;
void main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const OPTICS = `
const vec2 LIGHT_ORIGIN = vec2(${LIGHT_ORIGIN[0].toFixed(2)}, ${LIGHT_ORIGIN[1].toFixed(2)});
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  float a = hash(i); float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)); float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}
float fbm(vec2 p){
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 3; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.1, 9.7); a *= 0.5; }
  return v;
}
float airDensity(vec2 uv, vec2 view, float t, float quality){
  float dFar = fbm(uv * 1.3 + view * 0.3 + vec2(t * 0.01, t * 0.006));
  float dMid = fbm(uv * 2.5 - view * 0.85 + vec2(-t * 0.018, t * 0.014));
  float dNear = quality > 0.4 ? fbm(uv * 4.0 + view * 1.4 + vec2(t * 0.026, -t * 0.02)) : 0.4;
  return dFar * 0.5 + dMid * 0.32 + dNear * 0.18;
}
float beamField(vec2 uv, vec2 pointer, vec2 lightDir, float density, float t){
  vec2 origin = LIGHT_ORIGIN + pointer * 0.028;
  vec2 dir = normalize(lightDir);
  vec2 toP = uv - origin;
  float along = dot(toP, dir);
  float radial = length(toP - dir * along);
  float width = 0.12 + max(along, 0.0) * 0.22;
  float radialFall = 1.0 - smoothstep(width * 0.3, width, radial);
  float alongFall = smoothstep(-0.1, 0.16, along) * (1.0 - smoothstep(0.58, 1.1, along));
  float scatter = mix(0.18, 1.0, smoothstep(0.28, 0.72, density));
  float drift = 0.88 + 0.12 * noise(uv * 2.2 + vec2(t * 0.024, t * 0.01));
  return clamp(radialFall * alongFall * scatter * drift, 0.0, 1.0);
}
`;

const BG_FRAG = `#version 300 es
precision mediump float;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_view;
uniform float u_quality;
uniform vec2 u_lightDir;
uniform float u_gains;
uniform float u_page;
out vec4 fragColor;
${OPTICS}
void main(){
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 view = u_view * 0.045;
  float density = airDensity(uv, view, u_time, u_quality);
  float beam = beamField(uv, u_view, u_lightDir, density, u_time);
  float shaft = beam;
  vec2 p = uv;
  vec2 dir = normalize(u_lightDir);
  int steps = u_quality > 0.65 ? 4 : 2;
  for (int i = 0; i < 4; i++) {
    if (i >= steps) break;
    p += dir * 0.05;
    float fall = 1.0 - float(i) * 0.18;
    shaft += beamField(p, u_view, u_lightDir, airDensity(p, view, u_time, u_quality), u_time) * fall * 0.55;
  }
  shaft *= 0.2 * mix(0.4, 1.0, smoothstep(0.2, 0.75, density));
  float pageDim = u_page < 0.5 ? 1.0 : mix(0.72, 0.48, clamp(u_page / 4.0, 0.0, 1.0));
  vec3 aqua = vec3(0.47, 0.84, 0.80);
  vec3 gold = vec3(0.80, 0.69, 0.49);
  vec3 ivory = vec3(0.95, 0.92, 0.86);
  vec3 col = aqua * (0.04 + density * 0.12) * u_gains
           + gold * shaft * 0.5 * u_gains
           + ivory * density * shaft * 0.12 * u_gains;
  float copyX = smoothstep(0.05, 0.48, uv.x);
  float copyY = 1.0 - smoothstep(0.4, 0.98, uv.y);
  float copySafe = mix(0.22, 1.0, copyX * copyY);
  float alpha = clamp((0.07 + density * 0.15 + shaft * 0.22) * copySafe * u_gains * pageDim, 0.0, 0.42);
  fragColor = vec4(col * alpha, alpha);
}`;

const PT_VERT = `#version 300 es
in vec4 a_p;
in vec2 a_s;
uniform float u_time;
uniform vec2 u_view;
uniform vec2 u_res;
uniform vec2 u_lightDir;
uniform float u_quality;
uniform float u_page;
out float v_depth;
out float v_cool;
out float v_light;
out float v_copy;
out float v_page;
${OPTICS}
void main(){
  float t = u_time;
  float depth = clamp(a_p.z + 0.05 * sin(t * 0.2 + a_p.w), 0.1, 0.96);
  float k = 1.0 / (1.0 - 0.42 * depth);
  vec2 q;
  q.x = 0.5 + (a_p.x - 0.5) * k * 0.9 + depth * u_view.x * 0.04 + 0.01 * sin(t * 0.26 + a_p.w);
  q.y = fract(a_p.y + 0.006 * cos(t * 0.2 + a_p.w) + t * (0.003 + 0.006 * depth));
  q.y += depth * u_view.y * 0.024;
  float density = airDensity(q, u_view * 0.045, t, u_quality);
  v_light = beamField(q, u_view, u_lightDir, density, t);
  v_depth = depth;
  v_cool = a_s.y;
  v_page = u_page;
  float copyX = smoothstep(0.06, 0.5, q.x);
  float copyY = 1.0 - smoothstep(0.42, 0.98, q.y);
  v_copy = mix(0.2, 1.0, copyX * copyY);
  gl_Position = vec4(q * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = mix(1.4, 4.2, depth) * a_s.x * (u_res.y / 720.0);
}`;

const PT_FRAG = `#version 300 es
precision mediump float;
in float v_depth;
in float v_cool;
in float v_light;
in float v_copy;
in float v_page;
out vec4 fragColor;
void main(){
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float d = dot(c, c);
  if (d > 1.0) discard;
  float soft = exp(-d * mix(2.2, 1.1, v_depth));
  vec3 cool = vec3(0.55, 0.86, 0.84);
  vec3 warm = vec3(0.92, 0.82, 0.62);
  vec3 col = mix(warm, cool, v_cool);
  float pageLife = v_page < 0.5 ? 1.0 : 0.68;
  float a = soft * (0.12 + v_light * 0.42) * mix(0.35, 1.0, v_depth) * v_copy * pageLife;
  fragColor = vec4(col * a, a);
}`;

type WebGlPack = {
  gl: WebGL2RenderingContext;
  bgProg: WebGLProgram;
  ptProg: WebGLProgram;
  quad: WebGLBuffer;
  ptBuf: WebGLBuffer;
  ptCount: number;
  dispose: () => void;
};

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function link(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string) {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function tryWebGl2(canvas: HTMLCanvasElement): WebGlPack | null {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  const bgProg = link(gl, BG_VERT, BG_FRAG);
  const ptProg = link(gl, PT_VERT, PT_FRAG);
  if (!bgProg || !ptProg) {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }
  const quad = gl.createBuffer();
  const ptBuf = gl.createBuffer();
  if (!quad || !ptBuf) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  return {
    gl,
    bgProg,
    ptProg,
    quad,
    ptBuf,
    ptCount: 0,
    dispose() {
      try {
        if (gl.isContextLost()) return;
        gl.deleteBuffer(quad);
        gl.deleteBuffer(ptBuf);
        gl.deleteProgram(bgProg);
        gl.deleteProgram(ptProg);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        /* ignore */
      }
    },
  };
}

function uploadParticles(pack: WebGlPack, particles: Particle[]) {
  const data = new Float32Array(particles.length * 6);
  particles.forEach((p, i) => {
    const o = i * 6;
    data[o] = p.u;
    data[o + 1] = p.v;
    data[o + 2] = p.z;
    data[o + 3] = p.phase;
    data[o + 4] = p.size;
    data[o + 5] = p.cool;
  });
  pack.gl.bindBuffer(pack.gl.ARRAY_BUFFER, pack.ptBuf);
  pack.gl.bufferData(pack.gl.ARRAY_BUFFER, data, pack.gl.DYNAMIC_DRAW);
  pack.ptCount = particles.length;
}

function offscreen(w: number, h: number) {
  const a = document.createElement('canvas');
  a.width = Math.max(1, Math.floor(w));
  a.height = Math.max(1, Math.floor(h));
  return a;
}

function glowPlate(color: string) {
  const a = offscreen(320, 320);
  const k = a.getContext('2d');
  if (!k) return a;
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

export type AttachReaderLightFieldOptions = {
  /** Seed for particle field; keep stable per cover surface. */
  seed?: number;
  /** Soft intensity gain 0..1 (default 0.85). */
  gains?: number;
  /**
   * Prefer V4.1 scene.js canvas optics (silk/halo/scatter) over WebGL beam.
   * Default true for design fidelity; PAIR covers inherit the upgrade safely.
   */
  preferSceneOptics?: boolean;
};

/**
 * Attach a single light-field canvas to a cover host.
 * Call only on meaningful cover / major figure hosts — not body prose.
 * At most one active WebGL context per host; destroy before re-attach.
 */
export function attachReaderLightField(
  host: HTMLElement,
  options: AttachReaderLightFieldOptions = {},
): ReaderLightFieldHandle {
  if (host.dataset.m55ReaderLight === '1') {
    // Stale flag after React remount without destroy — clear and re-attach.
    if (!host.querySelector('canvas')) {
      delete host.dataset.m55ReaderLight;
      delete host.dataset.m55ReaderLightMode;
      delete host.dataset.m55ReaderLightGains;
      delete host.dataset.m55ReaderLightPage;
    } else {
      return {
        destroy() {},
        getMode: () => (host.dataset.m55ReaderLightMode as ReaderLightFieldMode) || 'off',
        setPage(next: number) {
          host.dataset.m55ReaderLightPage = String(next);
        },
      };
    }
  }

  const preferScene = options.preferSceneOptics !== false;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  // V4.1 `#space` uses mix-blend-mode: screen
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;mix-blend-mode:screen;';
  const computed = getComputedStyle(host);
  if (computed.position === 'static') host.style.position = 'relative';
  host.appendChild(canvas);
  host.dataset.m55ReaderLight = '1';
  host.dataset.m55ReaderLightMode = 'css-soft';
  host.dataset.m55ReaderLightGains = String(clamp(options.gains ?? 0.85, 0.35, 1));
  if (!host.dataset.m55ReaderLightPage) host.dataset.m55ReaderLightPage = '0';

  const calmMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fineMq = window.matchMedia('(pointer: fine)');
  let mode: ReaderLightFieldMode = calmMq.matches ? 'off' : 'css-soft';
  let webgl: WebGlPack | null = null;
  if (!calmMq.matches && !preferScene) {
    webgl = tryWebGl2(canvas);
    if (webgl) mode = 'webgl2';
    else mode = 'canvas2d';
  } else if (!calmMq.matches) {
    mode = 'canvas2d';
  }
  host.dataset.m55ReaderLightMode = mode;

  let quality = pickQuality(host.clientWidth || 640, fineMq.matches);
  let adaptLevel = 0;
  let particles = makeParticles(particleBudget(quality), options.seed ?? 42);
  let stars = makeStars(starBudget(quality, host.clientWidth || 640), options.seed ?? 55);
  if (webgl) uploadParticles(webgl, particles);

  const aqua = glowPlate('61,229,242');
  const aurum = glowPlate('255,181,86');
  const snow = glowPlate('233,255,247');
  let plates: HTMLCanvasElement[] = [];
  let cssW = 0;
  let cssH = 0;
  let dpr = 1;
  let page = Number(host.dataset.m55ReaderLightPage) || 0;

  let disposed = false;
  let contextLost = false;
  let visible = true;
  let raf = 0;
  let clock = 0;
  let last = performance.now();
  let vx = 0;
  let vy = 0;
  let driftX = 0;
  let driftY = 0;
  let reflection = 0;
  let tx = 0;
  let ty = 0;
  let mag = 0;
  let aiming = false;
  let silkSeed = 102;
  let framesSeen = 0;
  let slowFrames = 0;
  let fastFrames = 0;
  let intervalEma = 16.7;
  let lastAdaptAt = 0;
  let resizeQuietUntil = 0;

  function liveGains() {
    const raw = Number(host.dataset.m55ReaderLightGains);
    return clamp(Number.isFinite(raw) ? raw : options.gains ?? 0.85, 0.35, 1);
  }

  function livePage() {
    // V4.1 scene page 5 keeps the planes ahead of the halo, silk and stars.
    if (host.dataset.m55LayersOpen === 'true') return 5;
    const raw = Number(host.dataset.m55ReaderLightPage);
    if (Number.isFinite(raw)) page = clamp(Math.round(raw), 0, 5);
    return page;
  }

  function applyMode() {
    host.dataset.m55ReaderLightMode = calmMq.matches ? 'off' : mode;
  }

  function silkPoint(u: number, v: number, j: number, w: number, h: number): [number, number, number] {
    const shift = [0, 0.095, -0.045][j] ?? 0;
    const t = u * 1.12 - 0.06;
    const curve =
      0.861 + 0.04 * Math.sin(3.5 * t + j * 1.7) - 0.38 * Math.pow(t + 0.04, 3) - 0.18 * Math.max(0, t - 0.82);
    const b = v * (0.122 + 0.07 * Math.cos(t * 4 + j * 2.3)) + 0.029 * Math.sin(t * 6.1 + v * 2 + j * 1.2);
    return [u * w, (curve + shift + b) * h, 0.09 + 0.3 * j + 0.18 * Math.sin(t * 6 + v)];
  }

  function buildSilk(j: number, w: number, h: number, d: number) {
    const r = seeded(silkSeed + j * 97);
    const a = offscreen(Math.ceil(w * d * 1.28), Math.ceil(h * d * 1.02));
    const k = a.getContext('2d');
    if (!k) return a;
    k.scale(d, d);
    k.translate(w * 0.14, -h * 0.14);
    const flake = j === 1 ? '255,199,114' : j === 0 ? '73,192,231' : '98,255,241';
    const g = k.createLinearGradient(0, 0, w, h * 0.62);
    g.addColorStop(0, `rgba(${flake},.15)`);
    g.addColorStop(0.42, `rgba(${flake},.97)`);
    g.addColorStop(0.76, `rgba(${flake},.41)`);
    g.addColorStop(1, '#fff3cc');
    k.globalCompositeOperation = 'lighter';
    k.strokeStyle = g;
    const lineSteps = quality === 'low' ? 64 : 128;
    for (let i = 0; i <= lineSteps; i++) {
      const v = i / lineSteps;
      k.beginPath();
      for (let l = -14; l <= 115; l++) {
        const [px, py] = silkPoint(l * 0.01, v, j, w, h);
        k.lineTo(px, py + (r() - 0.5) * 0.95);
      }
      k.globalAlpha = i === 0 ? 0.78 : (0.012 + 0.115 * Math.pow(r(), 3)) * Math.pow(1 - v, 1.4);
      k.lineWidth = i === 0 ? 0.86 : 0.4 + r();
      k.stroke();
    }
    const flakes = quality === 'low' ? 1800 : quality === 'mid' ? 3200 : 5200;
    for (let i = 0; i < flakes; i++) {
      const u = r() * 1.26 - 0.13;
      const v = Math.pow(r(), 3) * (r() < 0.2 ? -1 : 1);
      const [px, py] = silkPoint(u, v, j, w, h);
      const size = 0.18 + r() ** 6 * 1.33;
      k.globalAlpha = r() ** 2 * 0.8 * (1 - Math.abs(v));
      k.fillStyle = r() < 0.22 ? '#ffe5ab' : `rgb(${flake})`;
      k.fillRect(px, py + 4 * r() - 2, size, size);
    }
    return a;
  }

  function effectiveDpr(w: number, h: number) {
    const base = dprBudget(w, h, quality);
    return base * (adaptLevel >= 2 ? 0.7 : adaptLevel >= 1 ? 0.85 : 1);
  }

  function effectiveStarCount(w: number) {
    const base = starBudget(quality, w);
    return adaptLevel >= 2 ? Math.round(base * 0.5) : adaptLevel >= 1 ? Math.round(base * 0.72) : base;
  }

  function resize() {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    quality = pickQuality(w, fineMq.matches);
    const nextCount = particleBudget(quality);
    if (nextCount !== particles.length) {
      particles = makeParticles(nextCount, options.seed ?? 42);
      if (webgl && !contextLost) uploadParticles(webgl, particles);
    }
    const nextStars = effectiveStarCount(w);
    if (nextStars !== stars.length) stars = makeStars(nextStars, options.seed ?? 55);
    const nextDpr = effectiveDpr(w, h);
    const sizeChanged = w !== cssW || h !== cssH || Math.abs(nextDpr - dpr) > 0.01;
    cssW = w;
    cssH = h;
    dpr = nextDpr;
    const pixelWidth = Math.max(1, Math.floor(w * dpr));
    const pixelHeight = Math.max(1, Math.floor(h * dpr));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    if (mode === 'canvas2d' && (sizeChanged || plates.length !== 3)) {
      silkSeed = 102;
      plates = [0, 1, 2].map((j) => buildSilk(j, w, h, dpr * (adaptLevel >= 2 ? 0.75 : 1)));
    }
    resizeQuietUntil = performance.now() + 900;
    canvas.dataset.m55Adapt = String(adaptLevel);
  }

  function maybeAdapt(now: number, interval: number) {
    if (framesSeen < 60) return;
    if (now < resizeQuietUntil) return;
    if (now - lastAdaptAt < 2800) return;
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
      cssW = 0;
      resize();
    } else if (fastFrames >= 96 && adaptLevel > 0) {
      adaptLevel -= 1;
      lastAdaptAt = now;
      fastFrames = 0;
      cssW = 0;
      resize();
    }
  }

  function gleam(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    s: number,
    b: number,
    g: HTMLCanvasElement,
  ) {
    ctx.globalAlpha = b;
    ctx.drawImage(g, px - s, py - s, s * 2, s * 2);
  }

  function spark(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    a: number,
    s: number,
    g: HTMLCanvasElement,
    cross: boolean,
  ) {
    gleam(ctx, px, py, 10 * s, 0.64 * a, g);
    gleam(ctx, px, py, s * 2.1, a, snow);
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

  function drawHalo(ctx: CanvasRenderingContext2D, t: number, w: number, h: number, x: number, y: number) {
    ctx.save();
    const cx = w * 0.62 + x * 6;
    const cy = h * 0.407 + y * 5;
    const radius = Math.min(w * 0.54, h * 0.433);
    ctx.translate(cx, cy);
    ctx.rotate(-0.32 + 0.012 * Math.sin(t * 0.25) + x * 0.036);
    for (let i = 0; i < 3; i++) {
      const rx = radius * (1 + i * 0.027);
      const ry = radius * (0.916 + i * 0.019);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 2.16, 4.48);
      ctx.lineWidth = i === 1 ? 0.78 : 0.51;
      ctx.strokeStyle = '#edd198';
      ctx.globalAlpha = i === 1 ? 0.48 : 0.23;
      ctx.stroke();
      if (i === 1) {
        for (let q = 0; q < 132; q++) {
          const a = 2.375 + q * 0.0147;
          const L = q % 12 === 0 ? 8 : q % 3 === 0 ? 4 : 2;
          ctx.beginPath();
          ctx.moveTo((rx + 2) * Math.cos(a), (ry + 2) * Math.sin(a));
          ctx.lineTo((rx + L + 2) * Math.cos(a), (ry + L + 2) * Math.sin(a));
          ctx.globalAlpha = q % 12 === 0 ? 0.64 : 0.29;
          ctx.stroke();
        }
        for (let q = 0; q < 4; q++) {
          const a = 2.475 + q * 0.47 + 0.065 * Math.sin(t * 0.26 + q);
          spark(ctx, rx * Math.cos(a), ry * Math.sin(a), 0.8 + 0.19 * Math.sin(q + t), q === 2 ? 2.15 : 1.1, aurum, true);
        }
      }
    }
    ctx.restore();
  }

  const materialMapSize = 48;
  const portrait = host.querySelector<HTMLImageElement>(':scope > img');
  let materialMap: Uint8ClampedArray | null = null;
  let materialKey = '';

  function portraitLuma(w: number, h: number, pg: number) {
    if (pg === 5 || !portrait?.complete || !portrait.naturalWidth) return null;
    const key = `${portrait.currentSrc}:${w}:${h}`;
    if (key !== materialKey) {
      materialKey = key;
      materialMap = null;
      const map = document.createElement('canvas');
      map.width = map.height = materialMapSize;
      const context = map.getContext('2d', { willReadFrequently: true });
      if (!context) return null;
      const scale = Math.max(w / portrait.naturalWidth, h / portrait.naturalHeight);
      const cropW = w / scale;
      const cropH = h / scale;
      // Match the existing Reader backdrop crop, including the narrow cover alignment.
      const x = (portrait.naturalWidth - cropW) * (pg ? 0.39 : 0.5);
      const y = (portrait.naturalHeight - cropH) * (pg ? 0.5 : w <= 365 ? 0.47 : 0.45);
      context.drawImage(portrait, x, y, cropW, cropH, 0, 0, materialMapSize, materialMapSize);
      try {
        materialMap = context.getImageData(0, 0, materialMapSize, materialMapSize).data;
      } catch {
        // Retain the unmasked scene if a browser disallows reading the image.
      }
    }
    return materialMap;
  }

  function drawScene(t: number) {
    const ctx = canvas.getContext('2d');
    if (!ctx || !cssW || !cssH) return;
    const w = cssW;
    const h = cssH;
    const pg = livePage();
    const gains = liveGains();
    const material = portraitLuma(w, h, pg);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const x = vx;
    const y = vy;
    let u = w * (0.32 + 0.045 * Math.sin(t * 0.29) + x * 0.07);
    let v = h * (0.377 + 0.058 * Math.cos(t * 0.27) + y * 0.057);
    gleam(ctx, u, v, w * 0.51, (0.32 + 0.1 * Math.sin(t * 0.43)) * gains, aqua);
    gleam(ctx, w * (0.76 + x * 0.03), h * (0.62 + y * 0.04), w * 0.52, 0.25 * gains, aqua);
    if (pg === 0) drawHalo(ctx, t, w, h, x, y);
    if (mag > 0.001) {
      gleam(ctx, w * (0.5 + x * 0.5), h * (0.5 + y * 0.5), Math.min(w, h) * 0.5, 0.38 * mag * gains, aqua);
      gleam(ctx, w * (0.5 + x * 0.5), h * (0.5 + y * 0.5), 85, 0.18 * mag * gains, aurum);
    }
    for (let z = 0; z < 3; z++) {
      const plate = plates[z];
      if (!plate) continue;
      const dx = (x * 0.022 + Math.sin(t * 0.15 + z) * 0.015) * (z + 1);
      const dy = (y * 0.011 + Math.cos(t * 0.25 + z) * 0.009) * (z + 1);
      ctx.save();
      ctx.translate(w * (0.45 + dx), h * (0.71 + dy));
      ctx.rotate((Math.sin(t * 0.21 + z) * 0.024 + x * 0.013) * (z + 1));
      ctx.translate(-w * 0.45, -h * 0.71);
      ctx.globalAlpha = (pg === 5 ? 0.26 : pg ? 0.42 : 0.84) * gains;
      ctx.drawImage(plate, -w * 0.14, h * 0.14, w * 1.28, h * 1.02);
      for (let j = 0; j < 4; j++) {
        const k = (t * 0.034 * (z + 1) * 0.54 + j * 0.242 + z * 0.346) % 1;
        const [a, b] = silkPoint(k, 0, z, w, h);
        const l = Math.sin(k * Math.PI) ** 2 * (pg ? 0.4 : 1);
        gleam(ctx, a, b, w * 0.165, l * 0.24 * gains, z === 1 ? aurum : aqua);
        spark(ctx, a, b, l * gains, 1.35, z === 1 ? aurum : aqua, j === 2);
      }
      ctx.restore();
    }
    for (let i = 0; i < stars.length; i++) {
      const [a, b, z, f, cool, sharp] = stars[i]!;
      const depth = z + 0.075 * Math.sin(t * 0.22 + f);
      const k = 1 / (1 - 0.57 * depth);
      const rise = (((b - (0.0027 + 0.009 * depth) * t) % 1) + 1) % 1;
      const motionX = driftX + (x - driftX) * depth;
      const motionY = driftY + (y - driftY) * depth;
      const px = w * (0.5 + (a - 0.5) * k * 0.92) + k * depth * (motionX * w * 0.067 + Math.sin(t * 0.39 + f) * 12);
      const py = rise * h + k * depth * motionY * h * 0.034;
      if (px < 0 || py < 0 || px >= w || py >= h) continue;
      let life =
        Math.min(1, rise * 9, (1 - rise) * 9) *
        (0.56 + 0.44 * Math.sin(t * (0.46 + z) + f)) *
        Math.min(1, 0.22 + depth) *
        gains;
      if (pg !== 0) life *= 0.68;
      let paper = 0;
      if (material) {
        const index = 4 * (Math.floor(py * materialMapSize / h) * materialMapSize + Math.floor(px * materialMapSize / w));
        const luma = (0.21 * material[index]! + 0.72 * material[index + 1]! + 0.07 * material[index + 2]!) / 255;
        const edge = clamp((luma - 0.14) / 0.41, 0, 1);
        paper = edge * edge * (3 - 2 * edge);
        // Same paper-occlusion cue as HOME: near light transmits, far motes recede.
        life *= 1 - paper * (0.88 - 0.53 * depth);
      }
      const R = 0.29 + depth * depth * 1.68;
      if (depth > 0.64 || sharp) spark(ctx, px, py, life, R, cool ? aqua : aurum, sharp && paper < 0.28 && pg !== 5);
      else {
        ctx.globalAlpha = life;
        ctx.fillStyle = cool ? '#a8fff8' : '#ffe499';
        ctx.fillRect(px, py, R * 1.33, R * 1.33);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawWebgl(t: number) {
    if (!webgl || contextLost) return;
    const { gl, bgProg, ptProg, quad, ptBuf, ptCount } = webgl;
    const pg = livePage();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(bgProg);
    const pos = gl.getAttribLocation(bgProg, 'a_pos');
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(gl.getUniformLocation(bgProg, 'u_res'), canvas.width, canvas.height);
    gl.uniform1f(gl.getUniformLocation(bgProg, 'u_time'), t);
    gl.uniform2f(gl.getUniformLocation(bgProg, 'u_view'), vx, vy);
    gl.uniform1f(gl.getUniformLocation(bgProg, 'u_quality'), quality === 'high' ? 1 : quality === 'mid' ? 0.55 : 0.25);
    gl.uniform2f(gl.getUniformLocation(bgProg, 'u_lightDir'), LIGHT_DIR[0], LIGHT_DIR[1]);
    gl.uniform1f(gl.getUniformLocation(bgProg, 'u_gains'), liveGains());
    gl.uniform1f(gl.getUniformLocation(bgProg, 'u_page'), pg);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.useProgram(ptProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, ptBuf);
    const aP = gl.getAttribLocation(ptProg, 'a_p');
    const aS = gl.getAttribLocation(ptProg, 'a_s');
    gl.enableVertexAttribArray(aP);
    gl.vertexAttribPointer(aP, 4, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(aS);
    gl.vertexAttribPointer(aS, 2, gl.FLOAT, false, 24, 16);
    gl.uniform1f(gl.getUniformLocation(ptProg, 'u_time'), t);
    gl.uniform2f(gl.getUniformLocation(ptProg, 'u_view'), vx, vy);
    gl.uniform2f(gl.getUniformLocation(ptProg, 'u_res'), canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(ptProg, 'u_lightDir'), LIGHT_DIR[0], LIGHT_DIR[1]);
    gl.uniform1f(gl.getUniformLocation(ptProg, 'u_quality'), quality === 'high' ? 1 : quality === 'mid' ? 0.55 : 0.25);
    gl.uniform1f(gl.getUniformLocation(ptProg, 'u_page'), pg);
    gl.drawArrays(gl.POINTS, 0, ptCount);
  }

  function drawCanvas2dFallback(t: number) {
    // Lightweight path when silk plates are unavailable
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const pg = livePage();
    const gains = liveGains();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const gx = (LIGHT_ORIGIN[0] + vx * 0.03) * w;
    const gy = (LIGHT_ORIGIN[1] + vy * 0.03) * h;
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(w, h) * 0.72);
    g.addColorStop(0, `rgba(210, 190, 140, ${0.18 * gains * (pg === 0 ? 1 : 0.7)})`);
    g.addColorStop(0.45, `rgba(120, 190, 180, ${0.08 * gains})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (const p of particles) {
      const x = (0.5 + (p.u - 0.5) * 0.9 + p.z * vx * 0.04) * w;
      const y = ((p.v + t * (0.003 + 0.006 * p.z)) % 1) * h;
      const r = (2 + p.size * 3) * (canvas.height / 720);
      const life = (pg === 0 ? 1 : 0.68) * gains;
      ctx.beginPath();
      ctx.fillStyle = p.cool
        ? `rgba(140, 210, 205, ${(0.12 + p.z * 0.18) * life})`
        : `rgba(230, 205, 150, ${(0.1 + p.z * 0.16) * life})`;
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
  }

  function frame(now: number) {
    if (disposed || calmMq.matches || document.hidden || !visible || contextLost) {
      raf = 0;
      if (!disposed && calmMq.matches) applyMode();
      return;
    }
    const interval = last ? now - last : 16.7;
    const dt = Math.min(0.05, interval / 1000);
    last = now;
    clock += dt;
    framesSeen += 1;
    if (!aiming) {
      tx *= 0.94;
      ty *= 0.94;
    }
    const f = 1 - Math.exp(-5.2 * dt);
    vx += (tx - vx) * f;
    vy += (ty - vy) * f;
    const materialLag = 1 - Math.exp(-2.8 * dt);
    driftX += (vx - driftX) * materialLag;
    driftY += (vy - driftY) * materialLag;
    if (fineMq.matches && livePage() === 5) {
      const next = Math.round(driftX * 14 + driftY * 5);
      if (next !== reflection) {
        reflection = next;
        host.style.setProperty('--reader-paper-reflection', `${reflection}deg`);
      }
    } else if (reflection !== 0) {
      reflection = 0;
      host.style.removeProperty('--reader-paper-reflection');
    }
    mag += ((aiming ? 1 : 0) - mag) * f;
    if (mode === 'webgl2') drawWebgl(clock);
    else if (mode === 'canvas2d') {
      if (plates.length === 3) drawScene(clock);
      else drawCanvas2dFallback(clock);
    }
    maybeAdapt(now, interval);
    raf = requestAnimationFrame(frame);
  }

  function sync() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (disposed || calmMq.matches || document.hidden || !visible || contextLost) return;
    if (mode === 'off') {
      // Initial reduced motion deliberately leaves the canvas context unclaimed.
      if (!preferScene) webgl = tryWebGl2(canvas);
      mode = webgl ? 'webgl2' : 'canvas2d';
      if (webgl) uploadParticles(webgl, particles);
      applyMode();
    }
    resize();
    last = performance.now();
    if (mode === 'webgl2') drawWebgl(clock);
    else if (mode === 'canvas2d') {
      if (plates.length === 3) drawScene(clock);
      else drawCanvas2dFallback(clock);
    }
    if (mode === 'css-soft') return;
    raf = requestAnimationFrame(frame);
  }

  function onMove(e: PointerEvent) {
    if (calmMq.matches || disposed) return;
    const rect = host.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
      aiming = false;
      return;
    }
    const gain = fineMq.matches ? 1 : e.pointerType === 'touch' || e.pointerType === 'pen' ? 0.32 : 0;
    if (!gain) return;
    tx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ty = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    tx *= gain;
    ty *= gain;
    aiming = true;
  }

  function onLeave() {
    aiming = false;
    if (fineMq.matches) {
      tx = 0;
      ty = 0;
    }
  }

  function onHide() {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else sync();
  }

  function onCalm() {
    applyMode();
    if (calmMq.matches) {
      cancelAnimationFrame(raf);
      raf = 0;
      reflection = 0;
      host.style.removeProperty('--reader-paper-reflection');
      return;
    }
    sync();
  }

  function onLost(e: Event) {
    e.preventDefault();
    contextLost = true;
    cancelAnimationFrame(raf);
    raf = 0;
    mode = 'css-soft';
    applyMode();
  }

  function onRestored() {
    contextLost = false;
    webgl = null;
    if (!preferScene) {
      webgl = tryWebGl2(canvas);
      if (webgl) {
        mode = 'webgl2';
        uploadParticles(webgl, particles);
      } else {
        mode = 'canvas2d';
      }
    } else {
      mode = 'canvas2d';
    }
    applyMode();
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

  host.addEventListener('pointermove', onMove, { passive: true });
  host.addEventListener('pointerdown', onMove, { passive: true });
  host.addEventListener('pointerleave', onLeave);
  host.addEventListener('pointercancel', onLeave);
  host.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse') onLeave();
  });
  document.addEventListener('visibilitychange', onHide);
  calmMq.addEventListener('change', onCalm);
  canvas.addEventListener('webglcontextlost', onLost, false);
  canvas.addEventListener('webglcontextrestored', onRestored, false);

  const boot = window.setTimeout(() => {
    if (!disposed) sync();
  }, 0);

  applyMode();

  return {
    destroy() {
      disposed = true;
      window.clearTimeout(boot);
      cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      io.disconnect();
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerdown', onMove);
      host.removeEventListener('pointerleave', onLeave);
      host.removeEventListener('pointercancel', onLeave);
      document.removeEventListener('visibilitychange', onHide);
      calmMq.removeEventListener('change', onCalm);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      webgl?.dispose();
      canvas.remove();
      host.style.removeProperty('--reader-paper-reflection');
      plates = [];
      delete host.dataset.m55ReaderLight;
      delete host.dataset.m55ReaderLightMode;
      delete host.dataset.m55ReaderLightGains;
      delete host.dataset.m55ReaderLightPage;
    },
    getMode() {
      return calmMq.matches ? 'off' : mode;
    },
    setPage(next: number) {
      page = clamp(Math.round(next), 0, 5);
      host.dataset.m55ReaderLightPage = String(page);
    },
  };
}
