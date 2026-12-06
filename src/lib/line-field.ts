/**
 * 暗い帯（Tech / Contact）に敷く「等高線フィールド」（依存ライブラリなしの生 WebGL2）。
 *
 * サイトの構造は罫線で示しているので、その罫線がノイズ場の等高線として流れる、という発想。
 * フラグメントシェーダーが画面全体を1枚の三角形で塗り、ドメインワープした fbm の値を
 * `fwidth` で 1px の細線に変換する。5本に1本は青（アクセント）の主曲線。
 *   - ポインタ: 場に「くぼみ」を作り、等高線が引き寄せられる
 *   - クリック: 波紋が広がる
 *   - スクロール: 場全体が流れる
 * 影・グラデーション・面は使わない。線の濃度だけで奥行きを出す。
 *
 * セクションが画面外にあるときは描画を止める。`prefers-reduced-motion` では
 * 静止した1フレームだけ描く。WebGL2 が無い環境では null を返して何も描かない。
 */

const VERT = `#version 300 es
void main(){
  // 画面全体を覆う1枚の三角形（頂点バッファ不要）
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;      // canvas のピクセルサイズ
uniform float uTime;
uniform vec2 uPtr;      // ポインタ位置（0..1、左下原点）
uniform float uPtrOn;   // ポインタがセクション上にある度合い 0..1
uniform vec3 uClick;    // xy: クリック位置（0..1） z: 経過秒（負なら無効）
uniform float uScroll;  // セクション通過量
uniform vec3 uLine;     // 通常の等高線の色
uniform vec3 uAcc;      // 主曲線の色
out vec4 o;

float hash(vec2 p){
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
             mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++){
    v += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    a *= 0.5;
  }
  return v;
}

void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  float t = uTime * 0.045;
  vec2 q = p * 1.35 + vec2(0.0, uScroll * 0.9);

  // ドメインワープ: 場そのものを別の場でゆがめて、有機的な流れにする
  vec2 w = vec2(fbm(q + vec2(0.0, t)), fbm(q + vec2(5.2, 1.3) - t));
  float f = fbm(q + 1.7 * w + vec2(t * 0.6, 0.0));

  // ポインタのくぼみ
  vec2 pp = vec2((uPtr.x - 0.5) * aspect, uPtr.y - 0.5);
  float d = length(p - pp);
  f -= 0.34 * uPtrOn * exp(-d * d * 7.0);

  // クリックの波紋
  if (uClick.z >= 0.0){
    vec2 cp = vec2((uClick.x - 0.5) * aspect, uClick.y - 0.5);
    float cd = length(p - cp);
    float ring = cd - uClick.z * 0.55;
    f += 0.10 * exp(-uClick.z * 1.6) * exp(-ring * ring * 90.0) * cos(ring * 38.0);
  }

  // 等高線: 値を一定間隔で区切り、区切りまでの距離を fwidth で 1px に換算する
  float lines = 26.0;
  float v = f * lines;
  float dist = abs(fract(v - 0.5) - 0.5) / max(fwidth(v), 1e-4);
  float line = 1.0 - smoothstep(0.0, 1.15, dist);

  // 5本に1本を主曲線にする
  float idx = floor(v + 0.5);
  float major = step(mod(idx, 5.0), 0.5);

  // 上下の端は消して、隣のセクションとの境目をなめらかにする
  float edge = smoothstep(0.0, 0.16, uv.y) * smoothstep(1.0, 0.84, uv.y);

  float a = line * mix(0.13, 0.55, major) * edge;
  vec3 col = mix(uLine, uAcc, major);
  o = vec4(col * a, a); // premultiplied alpha
}`;

export interface LineFieldOptions {
  /** 主曲線の色（#rrggbb）。既定 '#7fa9f5' */
  accent?: string;
  /** 通常の等高線の色（#rrggbb）。既定 '#eeece7' */
  line?: string;
}

export interface LineFieldHandle {
  destroy(): void;
}

function hexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn('[line-field]', gl.getShaderInfoLog(s));
    gl.deleteShader(s);
    return null;
  }
  return s;
}

/**
 * canvas を `section` の背面いっぱいに敷いて描画を始める。
 * 失敗時は console.warn を出して null を返す（例外は投げない）。
 */
export function initLineField(
  canvas: HTMLCanvasElement,
  section: HTMLElement,
  options: LineFieldOptions = {}
): LineFieldHandle | null {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) {
    console.warn('[line-field] WebGL2 context is not available.');
    return null;
  }

  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn('[line-field]', gl.getProgramInfoLog(prog));
    return null;
  }
  gl.useProgram(prog);

  const u = (name: string) => gl.getUniformLocation(prog, name);
  const uRes = u('uRes'), uTime = u('uTime'), uPtr = u('uPtr'), uPtrOn = u('uPtrOn');
  const uClick = u('uClick'), uScroll = u('uScroll');
  gl.uniform3fv(u('uLine'), hexToRgb(options.line ?? '#eeece7', [0.93, 0.92, 0.9]));
  gl.uniform3fv(u('uAcc'), hexToRgb(options.accent ?? '#7fa9f5', [0.5, 0.66, 0.96]));
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  // フラグメントが重いので解像度を抑える（細線は fwidth で補正しているので荒れない）
  const dprCap = coarse || matchMedia('(max-width: 800px)').matches ? 1 : 1.5;

  let w = 0, h = 0;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const cw = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const ch = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (cw === w && ch === h) return;
    w = canvas.width = cw;
    h = canvas.height = ch;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(uRes, w, h);
  };

  // ── 入力 ──
  const ptr = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, on: 0, ton: 0 };
  let click: { x: number; y: number; at: number } | null = null;
  const toUv = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height };
  };
  const onMove = (e: PointerEvent) => {
    const p = toUv(e);
    ptr.tx = p.x;
    ptr.ty = p.y;
    ptr.ton = p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 ? 1 : 0;
  };
  const onLeave = () => { ptr.ton = 0; };
  const onDown = (e: PointerEvent) => {
    const p = toUv(e);
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return;
    click = { x: p.x, y: p.y, at: performance.now() };
  };

  // ── 描画 ──
  let raf = 0;
  let visible = false;
  let last = performance.now();
  let clock = 0;

  const draw = () => {
    resize();
    const r = section.getBoundingClientRect();
    const vh = window.innerHeight || 1;
    // セクションが画面を通過する量（入ってきたとき 0、出ていくとき 1）
    const scroll = (vh - r.top) / (vh + r.height);
    gl.uniform1f(uTime, clock);
    gl.uniform2f(uPtr, ptr.x, ptr.y);
    gl.uniform1f(uPtrOn, ptr.on);
    gl.uniform1f(uScroll, scroll);
    const age = click ? (performance.now() - click.at) / 1000 : -1;
    if (click && age > 3) click = null;
    gl.uniform3f(uClick, click?.x ?? 0, click?.y ?? 0, click ? age : -1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    // ポインタを慣性つきで追わせる
    const k = 1 - Math.pow(0.001, dt);
    ptr.x += (ptr.tx - ptr.x) * k;
    ptr.y += (ptr.ty - ptr.y) * k;
    ptr.on += (ptr.ton - ptr.on) * k;
    draw();
    raf = visible ? requestAnimationFrame(frame) : 0;
  };

  const start = () => {
    if (reduced || raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  const io = new IntersectionObserver(
    (entries) => {
      visible = entries.some((e) => e.isIntersecting);
      if (visible) start();
    },
    { rootMargin: '80px 0px' }
  );
  io.observe(section);

  const ro = new ResizeObserver(() => { if (reduced || !visible) draw(); });
  ro.observe(canvas);

  const onLost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; visible = false; };
  canvas.addEventListener('webglcontextlost', onLost);

  if (reduced) {
    // 静止画: 時間を進めず、入力も受けない
    clock = 18;
    draw();
  } else if (!coarse) {
    window.addEventListener('pointermove', onMove, { passive: true });
    section.addEventListener('pointerleave', onLeave);
  }
  if (!reduced) section.addEventListener('pointerdown', onDown, { passive: true });

  return {
    destroy() {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      section.removeEventListener('pointerleave', onLeave);
      section.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('webglcontextlost', onLost);
      gl.deleteProgram(prog);
    },
  };
}
