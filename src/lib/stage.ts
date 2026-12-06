/**
 * ページ全体の背面に固定する「等高線ステージ」（依存ライブラリなしの生 WebGL2）。
 *
 * サイトの構造は罫線で示しているので、その罫線がノイズ場の等高線としてページ全体に流れる、
 * という発想。1枚の固定キャンバスをフラグメントシェーダーで塗り、ドメインワープした fbm を
 * `fwidth` で 1px の細線に変換する。5本に1本は青の主曲線。
 *
 * 暗い帯（`[data-stage-dark]`）の背景もこのシェーダーが塗る。帯の上下の境目はノイズでゆがんだ
 * 有機的な等高線になり、そこに青の主曲線が1本沿う（DOM の背景色では作れない境界）。
 *   - ポインタ: 場に「くぼみ」を作り、等高線が引き寄せられる
 *   - クリック: 波紋が広がる
 *   - スクロール: 場は本文より遅く流れ（視差）、速く動かすほど線がゆらぐ
 *
 * 初回描画に成功すると <html> に `has-stage` を付ける。CSS はこのクラスのときだけ暗い帯の
 * 背景を透明にするため、WebGL2 が使えない・コンテキストを失った場合は元の DOM 背景に戻る。
 * `prefers-reduced-motion` では時間を止め、スクロールとリサイズのときだけ再描画する。
 */

const VERT = `#version 300 es
void main(){
  // 画面全体を覆う1枚の三角形（頂点バッファ不要）
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;       // canvas のピクセルサイズ（デバイス px）
uniform float uDpr;
uniform float uTime;
uniform float uVh;       // ビューポートの高さ（CSS px）
uniform float uScrollY;  // スクロール量（CSS px）
uniform float uVel;      // スクロール速度（0..1、なめらか化済み）
uniform vec2 uPtr;       // ポインタ位置（CSS px、左上原点）
uniform float uPtrOn;    // ポインタの有効度 0..1
uniform vec3 uClick;     // xy: クリック位置（CSS px） z: 経過秒（負なら無効）
uniform vec2 uDark[4];   // 暗い帯の上端・下端（ビューポート基準の CSS px）。未使用は画面外
uniform vec3 uInk, uBone, uAcc, uAccBright;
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
  // CSS px（左上原点）。vh で割って、画面の大きさによらず同じ密度にする
  vec2 fc = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  float s = uVh;
  float t = uTime * 0.045;

  // 場の座標。スクロールの 0.55 倍だけ動かし、本文より奥にあるように見せる
  vec2 q = vec2(fc.x, fc.y + uScrollY * 0.55) / s * 1.35;
  // 速くスクロールしているときは場をゆらす
  q.y += uVel * 0.22 * (noise(q * 2.2 + t) - 0.5);

  // ドメインワープ: 場そのものを別の場でゆがめて、有機的な流れにする
  vec2 w = vec2(fbm(q + vec2(0.0, t)), fbm(q + vec2(5.2, 1.3) - t));
  float f = fbm(q + 1.7 * w + vec2(t * 0.6, 0.0));

  // ポインタのくぼみ
  vec2 dp = (fc - uPtr) / s;
  f -= 0.30 * uPtrOn * exp(-dot(dp, dp) * 7.0);

  // クリックの波紋
  if (uClick.z >= 0.0){
    float cd = length((fc - uClick.xy) / s);
    float ring = cd - uClick.z * 0.55;
    f += 0.10 * exp(-uClick.z * 1.6) * exp(-ring * ring * 90.0) * cos(ring * 38.0);
  }

  // 等高線: 値を一定間隔で区切り、区切りまでの距離を fwidth で 1px に換算する
  float v = f * 26.0;
  float dist = abs(fract(v - 0.5) - 0.5) / max(fwidth(v), 1e-4);
  float line = 1.0 - smoothstep(0.0, 1.15, dist);
  float major = step(mod(floor(v + 0.5), 5.0), 0.5);

  // 暗い帯の領域。上下の境目をノイズでゆがめて、等高線の1本にする
  float warp = (noise(vec2(fc.x / s * 1.3, t * 3.0)) * 0.65 + noise(vec2(fc.x / s * 3.1 + 9.0, t * 5.0)) * 0.35 - 0.5) * 120.0;
  float yw = fc.y + warp;
  float m = 0.0, edge = 0.0;
  for (int i = 0; i < 4; i++){
    float dy = max(uDark[i].x - yw, yw - uDark[i].y); // 負なら帯の内側
    float aa = max(fwidth(dy), 1e-3);
    m = max(m, clamp(0.5 - dy / aa, 0.0, 1.0));
    edge = max(edge, 1.0 - smoothstep(0.0, 1.3, abs(dy) / aa));
  }

  // 明るい面: 地（骨色）は DOM に任せ、薄いインクの線だけを重ねる
  float aL = line * mix(0.07, 0.22, major);
  vec3 cL = mix(uInk, uAcc, major) * aL;
  // 暗い面: インクの地に骨色の線
  float aD = line * mix(0.13, 0.55, major);
  vec3 cD = mix(uInk, mix(uBone, uAccBright, major), aD);

  vec3 rgb = mix(cL, cD, m);
  float a = mix(aL, 1.0, m);
  // 帯の境目の主曲線
  float ea = edge * 0.9;
  rgb = uAccBright * ea + rgb * (1.0 - ea);
  a = ea + a * (1.0 - ea);
  o = vec4(rgb, a); // premultiplied alpha
}`;

export interface StageHandle {
  destroy(): void;
}

const DARK_SLOTS = 4;

function cssColor(name: string, fallback: [number, number, number]): [number, number, number] {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const m = /^#?([0-9a-f]{6})$/i.exec(raw);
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
    console.warn('[stage]', gl.getShaderInfoLog(s));
    gl.deleteShader(s);
    return null;
  }
  return s;
}

/**
 * `canvas`（position: fixed で全画面）にステージを描き始める。色は CSS のトークン
 * （--ink / --bone / --ac / --ac-bright）から読む。暗い帯は `[data-stage-dark]` で指定する。
 * 失敗時は console.warn を出して null を返す（例外は投げない）。
 */
export function initStage(canvas: HTMLCanvasElement): StageHandle | null {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) {
    console.warn('[stage] WebGL2 context is not available.');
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
    console.warn('[stage]', gl.getProgramInfoLog(prog));
    return null;
  }
  gl.useProgram(prog);

  const u = (name: string) => gl.getUniformLocation(prog, name);
  const uRes = u('uRes'), uDpr = u('uDpr'), uTime = u('uTime'), uVh = u('uVh');
  const uScrollY = u('uScrollY'), uVel = u('uVel'), uPtr = u('uPtr'), uPtrOn = u('uPtrOn');
  const uClick = u('uClick'), uDark = u('uDark');
  gl.uniform3fv(u('uInk'), cssColor('--ink', [0.08, 0.08, 0.1]));
  gl.uniform3fv(u('uBone'), cssColor('--bone', [0.93, 0.92, 0.9]));
  gl.uniform3fv(u('uAcc'), cssColor('--ac', [0.12, 0.44, 0.92]));
  gl.uniform3fv(u('uAccBright'), cssColor('--ac-bright', [0.5, 0.66, 0.96]));
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  // 画面全体を毎フレーム塗るので解像度を抑える（細線は fwidth で補正しているので荒れない）
  const dprCap = coarse || matchMedia('(max-width: 800px)').matches ? 1 : 1.5;

  const darkEls = Array.from(document.querySelectorAll<HTMLElement>('[data-stage-dark]'));
  const dark = new Float32Array(DARK_SLOTS * 2);

  let w = 0, h = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    const cw = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const ch = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (cw === w && ch === h) return;
    w = canvas.width = cw;
    h = canvas.height = ch;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(uRes, w, h);
    gl.uniform1f(uDpr, dpr);
  };

  // 暗い帯の位置を集める。隣り合う帯（Contact とフッター）は1つにつなぎ、継ぎ目に線を出さない
  const collectDark = () => {
    const vh = canvas.clientHeight;
    const rects = darkEls
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.bottom > -200 && r.top < vh + 200)
      .map((r) => [r.top, r.bottom] as [number, number])
      .sort((a, b) => a[0] - b[0]);
    const merged: [number, number][] = [];
    for (const r of rects) {
      const last = merged[merged.length - 1];
      if (last && r[0] - last[1] <= 2) last[1] = Math.max(last[1], r[1]);
      else merged.push([r[0], r[1]]);
    }
    for (let i = 0; i < DARK_SLOTS; i++) {
      dark[i * 2] = merged[i] ? merged[i][0] : -1e5;
      dark[i * 2 + 1] = merged[i] ? merged[i][1] : -1e5;
    }
  };

  // ── 入力 ──
  const ptr = { x: 0, y: 0, tx: 0, ty: 0, on: 0, ton: 0 };
  let click: { x: number; y: number; at: number } | null = null;
  const onMove = (e: PointerEvent) => {
    if (!ptr.ton) { ptr.x = e.clientX; ptr.y = e.clientY; }
    ptr.tx = e.clientX;
    ptr.ty = e.clientY;
    ptr.ton = 1;
  };
  const onLeave = () => { ptr.ton = 0; };
  const onDown = (e: PointerEvent) => { click = { x: e.clientX, y: e.clientY, at: performance.now() }; };

  // ── 描画 ──
  let raf = 0;
  let last = performance.now();
  let clock = 0;
  let lastScrollY = window.scrollY;
  let vel = 0;
  let shown = false;

  const draw = () => {
    resize();
    collectDark();
    gl.uniform1f(uTime, clock);
    gl.uniform1f(uVh, canvas.clientHeight);
    gl.uniform1f(uScrollY, window.scrollY);
    gl.uniform1f(uVel, vel);
    gl.uniform2f(uPtr, ptr.x, ptr.y);
    gl.uniform1f(uPtrOn, ptr.on);
    const age = click ? (performance.now() - click.at) / 1000 : -1;
    if (click && age > 3) click = null;
    gl.uniform3f(uClick, click?.x ?? 0, click?.y ?? 0, click ? age : -1);
    gl.uniform2fv(uDark, dark);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!shown) {
      // 最初の1枚を描いた直後に DOM 側の背景を透明にする（同じフレームで切り替わる）
      shown = true;
      document.documentElement.classList.add('has-stage');
    }
  };

  const frame = (now: number) => {
    const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000));
    last = now;
    clock += dt;
    // スクロール速度（px/秒）を 0..1 にして慣性をつける
    const sy = window.scrollY;
    const target = Math.min(1, Math.abs(sy - lastScrollY) / dt / 3500);
    lastScrollY = sy;
    vel += (target - vel) * (1 - Math.pow(0.0005, dt));
    // ポインタを慣性つきで追わせる
    const k = 1 - Math.pow(0.001, dt);
    ptr.x += (ptr.tx - ptr.x) * k;
    ptr.y += (ptr.ty - ptr.y) * k;
    ptr.on += (ptr.ton - ptr.on) * k;
    draw();
    raf = requestAnimationFrame(frame);
  };

  const onLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(raf);
    raf = 0;
    document.documentElement.classList.remove('has-stage'); // DOM の背景に戻す
  };
  canvas.addEventListener('webglcontextlost', onLost);

  let pending = 0;
  const redraw = () => {
    if (pending) return;
    pending = requestAnimationFrame(() => { pending = 0; draw(); });
  };

  if (reduced) {
    // 静止: 時間を止め、入力も受けない。帯の位置が動くのでスクロールとリサイズでだけ描き直す
    clock = 18;
    draw();
    window.addEventListener('scroll', redraw, { passive: true });
    window.addEventListener('resize', redraw);
  } else {
    raf = requestAnimationFrame(frame);
    if (!coarse) {
      window.addEventListener('pointermove', onMove, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
    }
    window.addEventListener('pointerdown', onDown, { passive: true });
  }

  return {
    destroy() {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(pending);
      window.removeEventListener('scroll', redraw);
      window.removeEventListener('resize', redraw);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('webglcontextlost', onLost);
      document.documentElement.classList.remove('has-stage');
      gl.deleteProgram(prog);
    },
  };
}
