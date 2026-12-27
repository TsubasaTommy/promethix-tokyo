/**
 * 404 ページの場面。ゲーム『APOTHEOSIS』の始まり（夜明け前に、膝をついた騎士）を WebGL2 で動かす。
 *
 * 待っている間は1枚の絵（public/404/scene.webp。手前のものの切り抜きが不透明度に入っている）に、陽の光・風・水面・火の粉を足し、
 * 金文字の「404」（mark.webp）を、尖塔と騎士の後ろに立たせる。金の面には、ポインタの光が滑る。
 * 押すと、目が灯り、文字が燃え尽きて、ゲームの同じ場面の映像（rise.mp4）につながり、騎士が立ち上がったところでゲームへ移る。
 *
 * 外部の部品は使わない。WebGL2 が無いときは何もせず、CSS の背景の絵と、ふつうのリンクだけになる。
 * 動きを減らす設定では、1枚だけ描く（押すと、そのまま移る）。
 */
import { clamp01, reducedMotion } from '@/lib/env';

const DIR = '/404/';
/** 絵の中の場所（左上が 0）。騎士の目・太陽 */
const EYE = [0.6, 0.43];
const SUN = [0.083, 0.165];
/** 映像を進める速さと、終わりの何秒前から暗くするか */
const SPEED = 1, FADE = 0.7;
/** 火の粉の数（横長の画面, スマホ） */
const EMBERS = [240, 110];

const FIT = /* glsl */ `
uniform vec4 uFit;  // 絵の横の倍率, 縦の倍率, 左上の x, y（画面の割合）
uniform vec4 uView; // 幅, 高さ, 秒, 夜明けの度合い 0〜1
uniform vec4 uPtr;  // ポインタ x, y（左上が 0）, 効き 0〜1, 押してからの秒（押す前は -1）
`;
const SCENE_VERT = /* glsl */ `#version 300 es
out vec2 vP;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vP = vec2(p.x, 1.0 - p.y); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const SCENE_FRAG = /* glsl */ `#version 300 es
precision highp float;
${FIT}
uniform sampler2D uScene, uMark, uMarkN, uFilm;
uniform vec4 uAt;   // 金文字の中心 x, y, 幅, 高さ（画面の割合）
uniform vec3 uGo;   // 映像の濃さ, 文字の燃え具合, 暗転
in vec2 vP;
out vec4 oCol;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.03 + 7.1) * 0.29 + noise(p * 4.1 + 3.7) * 0.16; }
// 絵の外（縦長の画面の、空の上と地面の下）は、鏡に映したように折り返して続ける
vec2 fold(vec2 p) { return clamp(vec2(p.x, 1.0 - abs(1.0 - abs(p.y))), 0.001, 0.999); }
float near(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return exp(-dot(d, d)); }
void main() {
  float t = uView.z, dawn = uView.w, asp = uView.x / uView.y;
  // 奥の空はゆっくり、手前は大きく、ポインタと反対へ動く
  vec2 lean = (uPtr.xy - 0.5) * uPtr.z;
  vec2 q = (vP - uFit.zw) / uFit.xy;
  float ground = smoothstep(0.55, 1.0, q.y);
  vec2 uv = q + lean * vec2(0.006, 0.003) * (0.4 + 1.6 * ground);
  // 風: 旗と、マントの裾と、たてがみ
  float gust = 0.6 + 0.4 * sin(t * 0.7) * sin(t * 0.31 + 1.0);
  float cloth = near(uv, vec2(0.10, 0.42), vec2(0.075, 0.045)) + near(uv, vec2(0.05, 0.14), vec2(0.07, 0.05)) * 0.8 + near(uv, vec2(0.05, 0.3), vec2(0.05, 0.06)) * 0.8;
  uv.y += cloth * gust * 0.0050 * sin(t * 3.1 - uv.x * 85.0);
  float hem = near(uv, vec2(0.435, 0.71), vec2(0.03, 0.09)) + near(uv, vec2(0.5, 0.43), vec2(0.035, 0.06)) * 0.6 + near(uv, vec2(0.7, 0.755), vec2(0.03, 0.02)) * 0.7;
  uv += hem * gust * vec2(0.0012, 0.0011) * vec2(sin(t * 2.3 + uv.y * 70.0), cos(t * 2.7 - uv.x * 90.0));
  // 水面: 沖はさざ波、足もとの水たまりは、ごくわずか
  float sea = smoothstep(0.610, 0.625, uv.y) * (1.0 - smoothstep(0.69, 0.76, uv.y)) * smoothstep(0.63, 0.72, uv.x);
  float pool = smoothstep(0.76, 0.79, uv.y) * (1.0 - smoothstep(0.82, 0.86, uv.y)) * near(uv, vec2(0.68, 0.8), vec2(0.2, 0.06));
  uv.x += (sea * 0.0032 + pool * 0.0012) * (noise(vec2(uv.x * 26.0, uv.y * 210.0 - t * 1.1)) - 0.5) * 2.0;

  vec4 s = texture(uScene, fold(uv));
  float front = clamp((s.a - 0.094) / 0.906, 0.0, 1.0);
  vec3 col = s.rgb * s.rgb;
  vec3 film = texture(uFilm, fold(q)).rgb; film *= film;

  // 光の筋: 太陽から放射に、ゆっくり明滅する
  vec2 ray = (uv - vec2(${SUN.join(', ')})) * vec2(16.0 / 9.0, 1.0);
  float turn = atan(ray.y, ray.x), far = length(ray);
  float beams = noise(vec2(turn * 22.0, t * 0.16)) * 0.6 + noise(vec2(turn * 47.0 + 9.0, t * 0.23)) * 0.4;
  float cone = smoothstep(0.18, 0.5, turn) * (1.0 - smoothstep(0.85, 1.25, turn)) * smoothstep(0.1, 0.35, far) * exp(-far * 1.1);
  col += vec3(0.95, 0.62, 0.30) * cone * (beams - 0.42) * 0.42 * (1.0 - 0.55 * front);
  col += vec3(1.0, 0.66, 0.32) * exp(-far * far * 26.0) * 0.16 * (0.9 + 0.1 * sin(t * 0.9));

  // 夜明け前の暗さ。陽の当たる側から明けていく
  float lit = clamp(dawn * 1.25 - far * 0.18, 0.0, 1.0);
  vec3 night = col * vec3(0.20, 0.215, 0.36) + vec3(dot(col, vec3(0.3, 0.5, 0.2))) * vec3(0.015, 0.02, 0.05);
  col = mix(night, col, lit);
  // ポインタの近くは、灯をかざしたように、ほのかに見える
  float torch = near(vP * vec2(asp, 1.0), uPtr.xy * vec2(asp, 1.0), vec2(0.30)) * uPtr.z;
  col += s.rgb * s.rgb * vec3(1.0, 0.66, 0.4) * torch * 0.42 * (1.0 - lit);

  // 金文字。光は太陽から当たり、ポインタの光が面を滑る
  vec2 m = (vP - uAt.xy + lean * vec2(0.004, 0.003)) / uAt.zw + 0.5;
  if (all(greaterThan(m, vec2(0.0))) && all(lessThan(m, vec2(1.0)))) {
    vec4 g = texture(uMark, m);
    vec3 nn = texture(uMarkN, m).xyz;
    vec3 n = vec3(nn.xy * 2.0 - 1.0, 0.0); n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy)));
    vec3 gold = g.rgb * g.rgb;
    float burn = fbm(vec2(m.x * 9.0, m.y * 6.0) + 3.0) * 0.72 + (1.0 - m.y) * 0.28;
    float edge = uGo.y * 1.25 - burn;
    float keep = 1.0 - smoothstep(-0.02, 0.0, edge);
    vec3 toSun = normalize(vec3(-0.75, -0.35, 0.55));
    // ゆっくり通り過ぎる光の帯
    float pass = fract(t * 0.075) * 2.6 - 0.8;
    vec3 toPtr = normalize(vec3((uPtr.xy - vP) * vec2(asp, 1.0), 0.22));
    float shine = pow(max(dot(n, normalize(toPtr + vec3(0, 0, 1))), 0.0), 26.0) * uPtr.z * exp(-length((uPtr.xy - vP) * vec2(asp, 1.0)) * 2.2);
    float band = exp(-pow((m.x + m.y * 0.35 - pass) * 7.0, 2.0)) * (0.25 + 0.75 * max(dot(n, toSun), 0.0));
    gold *= mix(vec3(0.34, 0.31, 0.38), vec3(1.12, 1.0, 0.86), clamp(dawn * 1.1 + 0.12, 0.0, 1.0));
    gold += nn.z * vec3(1.0, 0.74, 0.42) * (shine * 1.5 + band * 0.42);
    gold += nn.z * vec3(3.0, 0.75, 0.12) * smoothstep(-0.16, -0.01, edge) * step(0.001, uGo.y);
    float a = g.a * keep * (1.0 - front);
    // 霞: 下のほうは、空の色に少し溶ける
    gold = mix(gold, col, 0.22 * smoothstep(0.45, 0.95, m.y) * nn.z);
    col = mix(col, gold, a);
  }

  // 目の灯。待っている間は消えかけ、ポインタを重ねるほど息づき、押すと燃え上がる
  vec2 e = (uv - vec2(${EYE.join(', ')})) * vec2(16.0 / 9.0, 1.0);
  float wake = uPtr.w < 0.0 ? 0.0 : smoothstep(0.0, 0.16, uPtr.w) * (1.0 + 1.6 * exp(-uPtr.w * 5.0));
  float will = uPtr.z * near(vP * vec2(asp, 1.0), (vec2(${EYE.join(', ')}) * uFit.xy + uFit.zw) * vec2(asp, 1.0), vec2(9.0)) * (0.10 + 0.10 * torch);
  float eye = (will * (0.75 + 0.25 * sin(t * 2.1)) + wake) * (0.92 + 0.08 * noise(vec2(t * 9.0, 2.0)));
  col += vec3(1.0, 0.045, 0.03) * eye * (exp(-dot(e / vec2(0.011, 0.0055), e / vec2(0.011, 0.0055))) * 2.4 + exp(-length(e) * 46.0) * 0.55 + exp(-length(e) * 11.0) * 0.07);

  col = mix(col, film, uGo.x);
  // 折り返した空は、上へ行くほど夜に沈める。地面の下は、文字を置く暗がりにする
  col = mix(col, col * 0.22 + vec3(0.006, 0.005, 0.016), smoothstep(0.06, -0.30, q.y));
  col *= 1.0 - 0.85 * smoothstep(0.84, 1.02, q.y) * step(0.02, uFit.w);
  // 文字を置く下の隅と、まわりを沈める
  vec2 c = vP - 0.5;
  col *= 1.0 - 0.55 * smoothstep(0.18, 0.75, dot(c, c) * 2.0) - 0.32 * smoothstep(0.72, 1.0, vP.y) * (1.0 - uGo.x);
  col *= 1.0 - uGo.z;
  col = sqrt(max(col, 0.0));
  oCol = vec4(col + (hash(gl_FragCoord.xy + fract(t) * 61.0) - 0.5) / 160.0, 1.0);
}`;

const EMBER_VERT = /* glsl */ `#version 300 es
${FIT}
uniform vec3 uGo;
uniform float uDpr;
out vec4 vCol;
out float vSoft;
float h(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
void main() {
  float i = float(gl_VertexID), t = uView.z, go = max(uPtr.w, 0.0);
  float speed = 0.035 + 0.05 * h(i + 0.3);
  float life = fract(h(i) + t * speed + go * go * 0.05), turn = floor(h(i) + t * speed);
  float seed = i * 1.31 + turn * 17.7, depth = h(seed + 3.0);
  vec2 p = vec2(h(seed + 1.0) * 1.25 - 0.2 + life * 0.22, 1.04 - life * (0.45 + 0.65 * h(seed + 2.0)));
  p.x += sin(life * 9.0 + h(seed + 5.0) * 40.0) * 0.018;
  p -= (uPtr.xy - 0.5) * uPtr.z * 0.03 * depth;
  float big = step(0.93, h(i + 9.0));
  float size = mix(1.4 + 2.2 * depth, 9.0 + 15.0 * depth, big) * uDpr * (uView.y / uDpr / 900.0 + 0.25);
  float fade = smoothstep(0.0, 0.12, life) * pow(1.0 - life, 0.8);
  float glint = 0.6 + 0.4 * sin(t * (2.0 + 5.0 * h(i + 4.0)) + i);
  vCol = vec4(mix(vec3(1.0, 0.50, 0.17), vec3(1.0, 0.30, 0.10), h(i + 6.0)), fade * mix(0.95 * glint, 0.13, big) * (0.35 + 0.65 * uView.w) * (1.0 - uGo.x) * (1.0 - uGo.z));
  vSoft = big;
  gl_PointSize = size * 2.0;
  gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}`;
const EMBER_FRAG = /* glsl */ `#version 300 es
precision mediump float;
in vec4 vCol; in float vSoft; out vec4 oCol;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float spark = exp(-r * r * 9.0) + 0.22 * exp(-r * 3.0) * (1.0 - r), bokeh = (1.0 - smoothstep(0.86, 1.0, r)) * (0.7 + 0.3 * smoothstep(0.5, 0.95, r));
  oCol = vec4(vCol.rgb * vCol.a * max(mix(spark, bokeh, vSoft), 0.0), 0.0);
}`;

const load = (src: string) =>
  fetch(DIR + src).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`${src} ${r.status}`)))).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));

export async function initFallen(root: HTMLElement): Promise<void> {
  const canvas = root.querySelector<HTMLCanvasElement>('canvas')!;
  const link = root.querySelector<HTMLAnchorElement>('[data-rise]')!;
  const film = root.querySelector<HTMLVideoElement>('video')!;
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return;
  const still = reducedMotion();

  const program = (vert: string, frag: string) => {
    const p = gl.createProgram()!;
    for (const [kind, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(p)!.map((s) => gl.getShaderInfoLog(s)).join('\n') || gl.getProgramInfoLog(p)!);
    const where: Record<string, WebGLUniformLocation | null> = {};
    return { p, at: (name: string) => (where[name] ??= gl.getUniformLocation(p, name)) };
  };
  const [images, scene, embers] = [await Promise.all(['scene.webp', 'mark.webp', 'mark-n.webp'].map(load)), program(SCENE_VERT, SCENE_FRAG), program(EMBER_VERT, EMBER_FRAG)];

  const texture = (unit: number, image: TexImageSource | null) => {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, image ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (image) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
    } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  };
  images.forEach((image, k) => { texture(k, image); image.close(); });
  texture(3, null);
  gl.useProgram(scene.p);
  ['uScene', 'uMark', 'uMarkN', 'uFilm'].forEach((name, k) => gl.uniform1i(scene.at(name), k));
  gl.bindVertexArray(gl.createVertexArray());
  gl.blendFunc(gl.ONE, gl.ONE);

  /* 大きさと構図 */
  const fit = [1, 1, 0, 0], mark = [0.5, 0.3, 0.5, 0.5];
  let dpr = 1, tall = false, scale = 1;
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    tall = w / h < 0.9;
    dpr = Math.min(devicePixelRatio || 1, tall ? 2 : 1.5) * scale;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    // 横長: 画面いっぱい。縦長: 絵を下へ寄せて、上の空に金文字、足もとの下に題と案内を置く。騎士（絵の 0.55）が切れない所へ寄せる
    const ih = tall ? Math.max(0.74, (w / h) * (9 / 16)) : Math.max(1, (w / h) * (9 / 16)), iw = (ih * h * (16 / 9)) / w;
    const focus = tall ? 0.555 : 0.5;
    fit[0] = iw;
    fit[1] = ih;
    fit[2] = Math.min(0, Math.max(1 - iw, 0.5 - focus * iw));
    fit[3] = tall ? 0.9 - ih : (1 - ih) * 0.6;
    // 金文字は 16:9 の絵。中心は、尖塔の少し左
    const mw = tall ? 1.06 : Math.min(0.62, (0.62 * h * (16 / 9)) / w), mh = (mw * w * (9 / 16)) / h;
    mark[0] = 0.5;
    mark[1] = tall ? Math.max(0.24, 64 / h + mh * 0.5) : 0.335;
    mark[2] = mw;
    mark[3] = mh;
  };

  /* 状態 */
  const ptr = { x: 0.5, y: 0.5, on: 0, goal: 0, tx: 0.5, ty: 0.5 };
  let dawn = still ? 0.62 : 0, goAt = -1, filmMix = 0, dark = 0, raf = 0, last = 0, slow = 0, began = 0, leaving = false;
  const draw = (now: number) => {
    const time = still ? 6 : (now - began) / 1000, dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    const since = goAt < 0 ? -1 : (now - goAt) / 1000;
    if (!still) {
      const ease = (k: number) => 1 - Math.exp(-k * dt);
      ptr.x += (ptr.tx - ptr.x) * ease(5);
      ptr.y += (ptr.ty - ptr.y) * ease(5);
      ptr.on += (ptr.goal - ptr.on) * ease(3);
      const goal = since >= 0 ? 1 : (root.matches(':has([data-rise]:is(:hover, :focus-visible))') ? 0.66 : 0.5) * clamp01((time - 0.3) / 2);
      dawn += (goal - dawn) * ease(since >= 0 ? 3.2 : 1.1);
    }
    if (since >= 0) {
      if (film.readyState >= 2 && !film.paused) {
        gl.activeTexture(gl.TEXTURE3);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, film);
        filmMix = clamp01(filmMix + dt / 0.45);
      }
      // 映像が使えないときは、目が燃え上がったところで暗くする
      const left = filmMix > 0 ? (film.duration - film.currentTime) / SPEED : 2 - since;
      dark = Math.max(dark, clamp01(1 - left / FADE));
      if (dark >= 1 && !leaving) {
        leaving = true;
        location.assign(link.href);
      }
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    for (const it of [scene, embers]) {
      gl.useProgram(it.p);
      gl.uniform4f(it.at('uFit'), fit[0], fit[1], fit[2], fit[3]);
      gl.uniform4f(it.at('uView'), canvas.width, canvas.height, time, dawn);
      gl.uniform4f(it.at('uPtr'), ptr.x, ptr.y, ptr.on, since);
      gl.uniform3f(it.at('uGo'), filmMix, since < 0 ? 0 : clamp01(since / 0.95), dark);
      if (it === scene) {
        gl.uniform4f(it.at('uAt'), mark[0], mark[1], mark[2], mark[3]);
        gl.disable(gl.BLEND);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else {
        gl.uniform1f(it.at('uDpr'), dpr);
        gl.enable(gl.BLEND);
        gl.drawArrays(gl.POINTS, 0, EMBERS[tall ? 1 : 0]);
      }
    }
    // 重い画面では、細かさを一度だけ落とす
    if (!still && time > 2 && scale === 1) {
      slow = slow * 0.96 + dt * 1000 * 0.04;
      if (time > 5 && slow > 24) { scale = 0.66; resize(); }
    }
  };
  const loop = (now: number) => { draw(now); raf = requestAnimationFrame(loop); };
  const start = () => { cancelAnimationFrame(raf); last = performance.now(); if (!still && !document.hidden) raf = requestAnimationFrame(loop); };

  new ResizeObserver(() => { resize(); if (still) draw(performance.now()); }).observe(canvas);
  resize();
  began = performance.now();
  draw(began);
  root.dataset.ready = '';
  if (still) return;

  addEventListener('pointermove', (e) => {
    const box = canvas.getBoundingClientRect();
    ptr.tx = (e.clientX - box.left) / box.width;
    ptr.ty = (e.clientY - box.top) / box.height;
    ptr.goal = ptr.ty < 1 ? 1 : 0;
  }, { passive: true });
  document.addEventListener('pointerleave', () => (ptr.goal = 0));
  document.addEventListener('visibilitychange', start);
  film.preload = 'auto';
  film.load();
  // 押したら、立ち上がるところを見せてから移る（別のタブで開く操作は、ふつうのリンクのまま）
  link.addEventListener('click', (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (goAt >= 0) return void location.assign(link.href); // 待てない人は、もう一度押せばすぐに移る
    goAt = performance.now();
    root.dataset.rising = '';
    film.currentTime = 0;
    film.playbackRate = SPEED;
    film.play().catch(() => {});
  });
  // ゲームから戻ってきたら、はじめから
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    goAt = -1;
    filmMix = dark = 0;
    leaving = false;
    film.pause();
    delete root.dataset.rising;
    start();
  });
  start();
}
