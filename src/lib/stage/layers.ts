/**
 * 背面に重ねる層のシェーダー（空・星・Hero と 404 の海・花火・船など）と、その並び。
 * 月・地球・雲海は journey.ts、最後の海と街と夜明けの空は dawn.ts にある。
 *
 * どの層も状態を持たない: 粒の番号と時刻、frame.ts の値だけから、その瞬間の位置と色を求める。
 * WGSL で1つだけ書き、shader.ts が GLSL にも直すので、WebGPU でも WebGL2 でも同じ絵になる
 * （書き方の決まりは shader.ts の冒頭）。
 */

import { DAWN, ocean } from './dawn';
import { DROPS, linear, S, SHELLS, TRAIL } from './frame';
import { ABYSS_CORE } from './abyss';
import { GLOBE_CORE } from './journey';
import { ATLAS } from './sprites';

const rgb = (hex: string) => `vec3f(${linear(hex).map((v) => v.toFixed(4)).join(', ')})`;
const list = (colors: string[]) => `array<vec3f, ${colors.length}>(${colors.map(rgb).join(', ')})`;

/* ── 粒の数。花火と線は「1つあたりの粒 × 同時に出せる数」 ── */
const SHELL_STARS = 132;
const SHELL_TRAIL = 22;
const METEOR_DOTS = 220;
const STROKE_DOTS = 72;
const SEA = { wide: { x: 232, y: 88, per: 3 }, small: { x: 120, y: 66, per: 2 } };
const seaOf = (small: boolean) => (small ? SEA.small : SEA.wide);
export const seaCells = (small: boolean) => seaOf(small).x * seaOf(small).y;
/** 1つあたりの粒の数 */
export const PER = { meteor: METEOR_DOTS, shell: SHELL_STARS * SHELL_TRAIL, stroke: STROKE_DOTS };
/** 層ごとの粒の数（横長の画面, スマホ幅）。quality の段階で減らす */
export const COUNT = {
  dust: [41000, 16000],
  band: [22000, 8000],
  aura: [150, 90],
} as const;
/** 海の1マスあたりの粒の数 */
export const seaPer = (small: boolean) => seaOf(small).per;

/* ── 共通の部品 ── */
const ABOVE = /* wgsl */ `
// 水平線より上だけ見せる（水平線が出ていなければ常に 1）
fn aboveSea(y: f32) -> f32 {
  if (S_sea.x <= 0.001) { return 1.0; }
  return smoothstep(S_sea.x - 0.003, S_sea.x + 0.003, y);
}
`;
const COMMON = /* wgsl */ `
${ABOVE}
// 速くスクロールすると、星は進む向きに伸びて流れる
fn streak(z: f32, k: f32) -> f32 { return 1.0 + min(abs(S_bottom.w), 5.0) * k * (0.4 + z); }
// クリックした場所から、近くの星が外へ押されて戻る
fn pushed(p: vec2f) -> vec2f {
  let asp: vec2f = vec2f(S_view.w, 1.0);
  let c: vec2f = (p - S_push.xy) * asp;
  let d: vec2f = (p - S_ptr.xy) * asp;
  let near: f32 = S_ptr.w * exp(-dot(d, d) * 90.0) * 0.03;
  // 長押しの間は、まわりの星がそこへ集まる
  if (S_push.w < 0.0) { return p + c * S_push.w * 0.86 * exp(-dot(c, c) * 9.0) / asp; }
  let wave: f32 = S_push.w * S_push.z * exp(-S_push.z * 3.4) * exp(-dot(c, c) * 14.0) * 0.34;
  return p + (normalize(c + vec2f(0.00001, 0.0)) * wave + normalize(d + vec2f(0.00001, 0.0)) * near) / asp;
}
`;
/** 花火の色。開いた直後の色と、消えぎわの色。並びは play.ts の選び方と合わせる */
const SHELL_COLORS = {
  early: ['#ffd9a0', '#eaf3ff', '#ffb27a', '#ffd9ea', '#f2ffd0'],
  late: ['#ff9a3c', '#6fa8ff', '#ff4a4f', '#b184ff', '#5fdca8'],
};
/** 天の川の明るさ（銀経・銀緯はラジアン。0, 0 が銀河の中心） */
const GALAXY = /* wgsl */ `
fn galaxy(lon: f32, lat: f32, wobble: f32) -> f32 {
  // 中心ほど太く明るく、はくちょう座のあたりにもう1つの山。反対側は淡い
  let wide: f32 = 0.1 + 0.09 * exp(-lon * lon * 5.0);
  let peak: f32 = 0.42 + 0.58 * exp(-lon * lon * 1.1) + 0.24 * exp(-(lon - 1.35) * (lon - 1.35) * 7.0);
  // 中心からはくちょう座まで、手前の塵が帯を2つに割る
  let lane: f32 = lat - 0.03 - 0.022 * sin(lon * 2.6 + 0.5) + wobble;
  let dark: f32 = exp(-lane * lane * 700.0) * smoothstep(-0.7, -0.1, lon) * (1.0 - smoothstep(1.25, 1.75, lon));
  return exp(-lat * lat / (wide * wide)) * peak * (1.0 - 0.82 * dark);
}
`;
const SHELL_LIGHT = /* wgsl */ `
fn shellTint(kind: f32, age: f32) -> vec3f {
  var early: array<vec3f, 5> = ${list(SHELL_COLORS.early)};
  var late: array<vec3f, 5> = ${list(SHELL_COLORS.late)};
  let k: i32 = i32(kind) % 5;
  return mix(early[k], late[k], smoothstep(0.1, 1.1, age));
}
// 開いた花火が、まわりを照らす明るさ
fn shellGlow(age: f32) -> f32 {
  if (age < 0.0) { return 0.0; }
  return smoothstep(0.0, 0.05, age) * exp(-age * 1.9);
}
`;

/* ── 空 ── */
const SKY = /* wgsl */ `
${ABOVE}
${SHELL_LIGHT}
${GALAXY}
// 天の川の光。銀河の座標で引いたノイズで濃淡をつけるので、星と一緒に空を巡る（粒は band()）
fn milkyWay(uv: vec2f) -> vec3f {
  let v: vec3f = normalize(vec3f((uv.x - 0.5) * S_view.w / S_right.w, (uv.y - S_up.w) / S_right.w, 1.0));
  let g: vec3f = vec3f(dot(v, S_galX.xyz), dot(v, S_galY.xyz), dot(v, S_galZ.xyz));
  if (abs(g.z) > 0.5) { return vec3f(0.0); }
  let lon: f32 = atan2(g.y, g.x);
  let n: vec3f = noise3(g * 0.62);
  let m: vec3f = noise3(g * 1.9 + 0.37);
  let lat: f32 = g.z + (n.x - 0.5) * 0.16;
  let glow: f32 = galaxy(lon, lat, (m.x - 0.5) * 0.12) * (0.35 + 1.3 * smoothstep(0.34, 0.72, m.x * 0.6 + m.y * 0.25 + n.y * 0.15));
  let core: f32 = exp(-lon * lon * 3.0);
  return mix(vec3f(0.024, 0.042, 0.07), vec3f(0.085, 0.075, 0.075), core * 0.5) * glow * S_light.z * aboveSea(uv.y);
}
// 灯台の光。水平に回る2本の光条が霞に映り、こちらを向いた一瞬だけ強く光る
fn beacon(uv: vec2f) -> vec3f {
  let d: vec2f = (uv - vec2f(S_beam.x, S_beam.w)) * vec2f(S_view.w, 1.0);
  let r: f32 = length(d);
  let across: f32 = sin(S_beam.y);
  let facing: f32 = pow(abs(cos(S_beam.y)), 90.0);
  // 横を向くほど長く細く、こちらを向くほど広がって薄まる
  let x: f32 = abs(d.x);
  let w: f32 = 0.004 + x * mix(0.34, 0.055, abs(across));
  let reach: f32 = 0.05 + 0.5 * abs(across);
  let ray: f32 = exp(-d.y * d.y / (w * w)) * exp(-x / reach) * smoothstep(0.0, 0.012, x) * smoothstep(0.04, 0.3, abs(across));
  let flash: f32 = exp(-r * r * 5200.0) * 1.5 + exp(-r * 26.0) * 0.42 + exp(-d.y * d.y * 9000.0) * exp(-x * 9.0) * 0.3;
  let lamp: f32 = exp(-r * r * 30000.0) * 1.1 + exp(-r * 60.0) * 0.12;
  return vec3f(1.0, 0.86, 0.62) * (ray * 0.075 + flash * facing + lamp) * S_beam.z;
}
fn sky(uv: vec2f) -> vec4f {
  let asp: vec2f = vec2f(S_view.w, 1.0);
  var col: vec3f = mix(S_bottom.xyz, S_top.xyz, smoothstep(0.0, 1.0, uv.y));
  col += S_glow.xyz * pow(1.0 - uv.y, 3.0) * 0.55;
  let g: vec2f = (uv - S_light.xy) * asp;
  col += S_glow.xyz * 0.32 * exp(-dot(g, g) * 3.2);
  // 薄い雲のような濃淡。月夜は青く、ごく薄く
  let q: vec3f = vec3f(uv * asp * 0.26 + vec2f(S_view.z * 0.0012, S_glow.w * 0.2), S_view.z * 0.0016);
  let n: f32 = noise3(q).x * 0.7 + noise3(q * 2.7 + 0.4).x * 0.3;
  col += vec3f(0.006, 0.016, 0.026) * smoothstep(0.46, 0.76, n);
  if (S_light.z > 0.01) { col += milkyWay(uv); }
  if (S_beam.z > 0.003) { col += beacon(uv); }
  // 花火の光が夜空に差す
  for (var k: i32 = 0; k < ${SHELLS}; k++) {
    let a: vec4f = at(${S.shells} + k * 2);
    let b: vec4f = at(${S.shells} + k * 2 + 1);
    if (b.w <= 0.0) { break; }
    let d: vec2f = (uv - a.xy) * asp;
    col += shellTint(b.x, a.z) * shellGlow(a.z) * b.w * a.w * (0.42 * exp(-dot(d, d) * 7.0) + 0.05);
  }
  // 水平線より下は海。夜空より暗い藍にして、小さな文字を読みやすくする（水面の粒は sea()）
  if (S_sea.x > 0.001) { col = mix(col * 0.35 + vec3f(0.004, 0.007, 0.022), col, smoothstep(S_sea.x - 0.004, S_sea.x + 0.004, uv.y)); }
  return vec4f(col, 1.0);
}
`;

/* ── 星屑（画面に散る細かい星） ── */
const DUST = /* wgsl */ `
${COMMON}
fn dust(i: u32) -> vec4f {
  let n: u32 = i * 5u;
  let z: f32 = hash(n);
  let ph: f32 = hash(n + 1u);
  let t: f32 = S_view.z;
  let drift: vec2f = vec2f(sin(t * 0.021 + ph * TAU), cos(t * 0.017 + z * TAU)) * 0.014;
  let p: vec2f = pushed(fract(vec2f(hash(n + 2u), hash(n + 3u)) + vec2f(S_galY.w, S_galZ.w) * (0.3 + z) + drift));
  let tw: f32 = 0.55 + 0.45 * sin(t * (0.7 + ph * 2.2) + ph * 40.0);
  // 実際の空と同じく、暗い星ほど多い。ところどころ明るい星を混ぜる
  let m: f32 = hash(n + 4u);
  let b: f32 = pow(m, 22.0);
  let size: f32 = 0.7 + m * 0.7 + b * 1.5;
  let warm: vec3f = mix(vec3f(0.72, 0.82, 1.0), vec3f(1.0, 0.9, 0.76), step(0.72, ph) * b);
  gCol = vec4f(warm, (0.2 + 0.72 * b) * tw * S_light.z * aboveSea(p.y));
  return vec4f(p, size, size * streak(z, 3.2));
}
`;

/* ── 天の川の星屑（銀河の面に沿って散る細かい粒。光の帯そのものは sky() の milkyWay()） ── */
const BAND = /* wgsl */ `
${COMMON}
${GALAXY}
fn band(i: u32) -> vec4f {
  let n: u32 = i * 7u;
  let z: f32 = hash(n);
  let ph: f32 = hash(n + 1u);
  let t: f32 = S_view.z;
  // 画面の中央の銀経のまわり ±69° だけに粒を置く（空が回ると、画面の外で反対側へ移る）
  let span: f32 = 2.4;
  let lon: f32 = S_galX.w + (fract(hash(n + 2u) - S_galX.w / span) - 0.5) * span;
  let turn: f32 = lon - TAU * floor(lon / TAU + 0.5);
  let lat: f32 = (hash(n + 3u) + hash(n + 4u) + hash(n + 5u) - 1.5) * 0.36;
  let c: vec3f = (S_galX.xyz * cos(lon) + S_galY.xyz * sin(lon)) * cos(lat) + S_galZ.xyz * sin(lat);
  if (c.z < 0.2) { return vec4f(0.0); }
  var p: vec2f = vec2f(0.5 + c.x / c.z * S_right.w / S_view.w, S_up.w + c.y / c.z * S_right.w);
  if (abs(p.x - 0.5) > 0.55 || p.y > 1.05) { return vec4f(0.0); }
  p = pushed(p);
  let glow: f32 = galaxy(turn, lat, 0.03 * sin(lon * 19.0) + 0.018 * sin(lon * 43.0 + 1.0));
  let col: vec3f = mix(vec3f(0.42, 0.56, 0.82), vec3f(0.7, 0.76, 0.86), fract(ph * 7.3));
  let b: f32 = pow(hash(n + 6u), 9.0);
  let tw: f32 = 0.6 + 0.4 * sin(t * (0.6 + ph * 1.9) + ph * 40.0);
  let size: f32 = 0.8 + 0.7 * z + 1.3 * b;
  gCol = vec4f(col, (0.11 + 0.4 * b) * tw * glow * S_light.z * aboveSea(p.y));
  return vec4f(p, size, size * streak(z, 3.2));
}
`;

/* ── 本物の星（sky.ts が読み込む星表。datum(0) は件数、以降は赤道座標の向き xyz と「等級と色」） ── */
const PROJECT = /* wgsl */ `
// 赤道座標の向き → 画面の割合。z は正面の度合い（0 以下なら背中側）
fn project(e: vec3f) -> vec3f {
  let c: vec3f = vec3f(dot(e, S_right.xyz), dot(e, S_up.xyz), dot(e, S_ahead.xyz));
  if (c.z < 0.12) { return vec3f(0.0, 0.0, -1.0); }
  return vec3f(0.5 + c.x / c.z * S_right.w / S_view.w, S_up.w + c.y / c.z * S_right.w, c.z);
}
`;
const STARS = /* wgsl */ `
${COMMON}
${PROJECT}
fn stars(i: u32) -> vec4f {
  let s: vec4f = datum(i);
  let q: vec3f = project(s.xyz);
  if (q.z < 0.0 || abs(q.x - 0.5) > 0.52 || abs(q.y - 0.5) > 0.52) { return vec4f(0.0); }
  let p: vec2f = pushed(q.xy);
  let mag: f32 = floor(s.w) * 0.01 - 2.0;
  let tone: f32 = fract(s.w);
  // 1等星を 1 とした明るさ。差が大きすぎるので圧縮して、暗い星も見えるようにする
  let b: f32 = pow(10.0, -0.2 * (mag - 1.0));
  let ph: f32 = hash(i);
  let t: f32 = S_view.z;
  // 水平線に近い星ほど、厚い空気の向こうで激しく瞬く
  let low: f32 = 1.0 - smoothstep(0.0, 0.3, q.y - S_sea.x);
  let tw: f32 = 1.0 - (0.22 + 0.3 * low) * (0.5 + 0.5 * sin(t * (1.4 + ph * 3.4) + ph * 50.0) * sin(t * (0.9 + ph * 2.1) + ph * 23.0));
  var col: vec3f = mix(vec3f(0.66, 0.78, 1.0), vec3f(1.0, 0.96, 0.88), smoothstep(0.1, 0.42, tone));
  col = mix(col, vec3f(1.0, 0.66, 0.4), smoothstep(0.45, 0.85, tone));
  let size: f32 = 1.5 + 2.7 * min(b, 1.9);
  gCol = vec4f(col, (0.2 + 1.1 * min(b, 1.4)) * tw * S_light.z * aboveSea(p.y));
  return vec4f(p, size, size * streak(0.8, 3.2));
}
`;

/* ── 星座線（ポインタで指した星座と、海の章でうっすら浮かぶもの）。1本ずつ細長い板に描く ── */
const FIGURES = /* wgsl */ `
${COMMON}
${PROJECT}
fn figures(id: u32, corner: vec2f) -> vec4f {
  let head: vec4f = datum(0u);
  let base: u32 = 1u + u32(head.x) + id * 2u;
  let ea: vec4f = datum(base);
  let eb: vec4f = datum(base + 1u);
  let qa: vec3f = project(ea.xyz);
  let qb: vec3f = project(eb.xyz);
  let a: vec2f = pushed(qa.xy) * S_view.xy;
  let b: vec2f = pushed(qb.xy) * S_view.xy;
  let len: f32 = length(b - a);
  // 星座ごとに周期の違う出入り。いつも2〜3個だけがうっすら浮かぶ
  let f: f32 = ea.w;
  let ph: f32 = fract(S_view.z / (11.0 + hash(u32(f) + 3u) * 7.0) + f * 0.618);
  let vis: f32 = smoothstep(0.0, 0.22, ph) * smoothstep(0.66, 0.42, ph) * S_ahead.w;
  let picked: f32 = step(abs(f - S_pick.x), 0.5) * S_pick.y;
  gCol = vec4f(0.6, 0.76, 1.0, 1.0 - S_sea.y);
  gFx = vec4f(len, vis, picked, 0.0);
  if (qa.z < 0.0 || qb.z < 0.0 || len > S_view.y * 1.2) { return vec4f(-9.0, -9.0, 0.0, 0.0); }
  // 線のまわりに、星のにじみのぶんの余白をとる
  let dir: vec2f = (b - a) / max(len, 1.0);
  let along: f32 = mix(-16.0, len + 16.0, corner.x);
  let side: f32 = mix(-16.0, 16.0, corner.y);
  return vec4f((a + dir * along + vec2f(-dir.y, dir.x) * side) / S_view.xy, along, side);
}
fn figuresInk(uv: vec4f, col: vec4f, fx: vec4f) -> vec4f {
  let x: f32 = uv.x;
  let y2: f32 = uv.y * uv.y;
  let far: f32 = fx.x - x;
  // 星のまわりは少し空ける
  let gap: f32 = min(8.0, fx.x * 0.28);
  let inside: f32 = smoothstep(gap - 3.0, gap + 3.0, x) * smoothstep(gap - 3.0, gap + 3.0, far);
  let line: f32 = (exp(-y2 * 2.2) + 0.07 * exp(-y2 * 0.06)) * inside;
  // 指した星座は、線が片方の星からもう片方へ伸び、星がにじんで灯る
  let grown: f32 = smoothstep(0.0, 0.12, fx.z * 1.14 - clamp(x / max(fx.x, 1.0), 0.0, 1.0));
  let ends: f32 = exp(-(x * x + y2) * 0.045) + exp(-(far * far + y2) * 0.045);
  let d: vec2f = (uv.zw - S_ptr.xy) * vec2f(S_view.w, 1.0);
  let near: f32 = S_ptr.z * S_pick.z * exp(-dot(d, d) * 26.0) * 0.14;
  let a: f32 = line * max(near, max(fx.y * 0.3, fx.z * grown * 0.5)) + ends * fx.z * 0.2;
  return vec4f(col.xyz * a * col.w * aboveSea(uv.w), 0.0);
}
`;

/* ── 流れ星 ── */
const METEOR = /* wgsl */ `
${COMMON}
fn meteors(i: u32) -> vec4f {
  let m: vec4f = at(${S.meteors} + i32(i / ${METEOR_DOTS}u));
  if (m.w <= 0.0) { return vec4f(0.0); }
  let j: f32 = f32(i % ${METEOR_DOTS}u) / ${METEOR_DOTS}.0;
  let wide: f32 = step(1.0, S_view.w);
  let ang: f32 = 3.9 + m.w * 0.35;
  let dir: vec2f = vec2f(cos(ang) / S_view.w, sin(ang));
  // 頭は白金、尾は散りながら消える。縦長の画面では上の帯の中だけを短く流れる
  let head: vec2f = m.xy + dir * m.z * mix(0.18, 0.6, wide);
  let side: vec2f = vec2f(-dir.y, dir.x) * (hash(i * 7u) - 0.5) * 0.012 * j;
  let p: vec2f = head - dir * j * min(0.2, m.z * mix(0.18, 0.6, wide)) + side;
  let k: f32 = 1.0 - j;
  let size: f32 = 1.2 + k * 2.2;
  gCol = vec4f(mix(vec3f(1.0, 0.62, 0.32), vec3f(1.0, 0.95, 0.85), k * k) * 1.4, k * k * smoothstep(0.0, 0.1, m.z) * smoothstep(0.95, 0.6, m.z) * 1.4 * (1.0 - S_sea.y) * aboveSea(p.y));
  return vec4f(p, size, size);
}
`;

/* ── 花火（打ち上げの尾 → 開いた星が尾を引いて垂れる） ── */
export const SHELL_RISE = 0.95;
const FIREWORKS = /* wgsl */ `
${COMMON}
${SHELL_LIGHT}
fn fireworks(i: u32) -> vec4f {
  let per: u32 = ${SHELL_STARS * SHELL_TRAIL}u;
  let k: i32 = i32(i / per);
  let a: vec4f = at(${S.shells} + k * 2);
  let b: vec4f = at(${S.shells} + k * 2 + 1);
  if (b.w <= 0.0) { return vec4f(0.0); }
  let j: u32 = i % per;
  let seed: u32 = u32(b.z * 8192.0) * 977u;
  let asp: vec2f = vec2f(1.0 / S_view.w, 1.0);
  let px: f32 = S_view.y / 900.0;
  if (a.z < 0.0) {
    // 打ち上げ: 水平線から、金の尾を引いて昇る
    if (j >= 200u) { return vec4f(0.0); }
    let s: f32 = f32(j) / 200.0;
    let q: f32 = 1.0 + a.z / ${SHELL_RISE} - s * 0.2;
    if (q <= 0.0) { return vec4f(0.0); }
    let e: f32 = 1.0 - (1.0 - q) * (1.0 - q);
    let sea: f32 = max(S_sea.x, -0.04);
    let wander: f32 = (hash(j * 3u + seed) - 0.5) * 0.012 * s;
    let p: vec2f = vec2f(a.x + ((b.z - 0.5) * 0.05 * (1.0 - e) + wander) * asp.x, mix(sea, a.y, e) - s * s * 0.012);
    let size: f32 = (1.0 + 1.6 * (1.0 - s)) * px;
    gCol = vec4f(vec3f(1.0, 0.68, 0.34) * 1.3, (1.0 - s) * (1.0 - s) * b.w * aboveSea(p.y));
    return vec4f(p, size, size);
  }
  // 種類: 0 菊（長い尾）/ 1 牡丹（尾のない丸い星）/ 2 柳（金の尾が長く垂れる）
  let willow: f32 = step(1.5, b.y);
  let peony: f32 = step(0.5, b.y) * (1.0 - willow);
  let star: u32 = j / ${SHELL_TRAIL}u;
  let s: f32 = f32(j % ${SHELL_TRAIL}u) / ${SHELL_TRAIL}.0;
  let h: f32 = hash(star * 5u + seed);
  let life: f32 = mix(2.1, 3.7, willow) * (0.8 + 0.35 * h);
  let left: f32 = 1.0 - a.z / life;
  let late: f32 = a.z - s * mix(mix(0.34, 0.07, peony), 0.62, willow);
  if (left <= 0.0 || late <= 0.0) { return vec4f(0.0); }
  // 星は球の表面へ等しく散り、空気に止められて、重さで垂れる
  let cy: f32 = 1.0 - 2.0 * (f32(star) + 0.5) / ${SHELL_STARS}.0;
  let az: f32 = f32(star) * 2.39996 + b.z * TAU;
  let drag: f32 = mix(2.7, 1.7, willow);
  let stop: f32 = 1.0 - exp(-drag * late);
  let reach: f32 = stop * a.w * (0.92 + 0.16 * h);
  let fall: f32 = (late - stop / drag) * mix(0.055, 0.085, willow);
  let p: vec2f = a.xy + vec2f(sqrt(1.0 - cy * cy) * cos(az) * reach, cy * reach - fall) * asp;
  // 消えぎわは、ちりちりと瞬く
  let crackle: f32 = mix(1.0, step(0.45, fract(S_view.z * 11.0 + h * 9.0)), smoothstep(0.45, 0.2, left) * 0.85);
  let head: f32 = 1.0 - s;
  let hot: vec3f = mix(vec3f(1.0, 0.96, 0.88) * 1.8, shellTint(b.x, late) * 1.5, smoothstep(0.0, 0.3, late));
  // 手前と奥の星で明るさを変えて、丸みを出す
  let front: f32 = 0.72 + 0.28 * sin(az) * sqrt(1.0 - cy * cy);
  let size: f32 = mix(1.1 + 1.5 * head, 2.9 * head + 0.5, peony) * px * (1.0 + 0.6 * exp(-a.z * 5.0));
  gCol = vec4f(hot, pow(left, 1.15) * pow(head, mix(1.5, 1.0, willow)) * front * crackle * b.w * aboveSea(p.y));
  return vec4f(p, size, size);
}
`;

/* ── ポインタで描いた線（星屑がほどけながら沈む） ── */
const STROKE = /* wgsl */ `
${COMMON}
fn trail(i: u32) -> vec4f {
  let k: i32 = i32(i / ${STROKE_DOTS}u);
  let a: vec4f = at(${S.trail} + k);
  let age: f32 = S_view.z - a.z;
  if (a.w <= 0.0 || age > 3.6) { return vec4f(0.0); }
  let n: u32 = i * 5u;
  let life: f32 = 1.1 + 2.5 * hash(n) * hash(n + 1u);
  let left: f32 = 1.0 - age / life;
  if (left <= 0.0) { return vec4f(0.0); }
  let before: vec4f = at(${S.trail} + (k + ${TRAIL - 1}) % ${TRAIL});
  var p: vec2f = mix(a.xy, before.xy, hash(n + 2u) * step(1.5, a.w));
  let th: f32 = hash(n + 3u) * TAU;
  let far: f32 = pow(hash(n + 4u), 2.5);
  p += vec2f(cos(th) / S_view.w, sin(th)) * far * 0.045 * (1.0 - exp(-age * 1.5));
  p.y -= 0.006 * age * age * (0.4 + far);
  let tw: f32 = 0.6 + 0.4 * sin(S_view.z * (5.0 + th) + th * 9.0);
  let size: f32 = (1.1 + 1.9 * hash(n + 1u) * left) * S_view.y / 900.0;
  gCol = vec4f(mix(vec3f(1.0, 0.5, 0.2), vec3f(1.0, 0.9, 0.68), left * left) * 1.3, pow(left, 1.4) * tw * 0.62);
  return vec4f(p, size, size);
}
`;

/* ── 最初の海（Hero と 404）。版画のような点描で、うねる波の筋と月の道を描く。最後の海（dawn.ts）とは見え方を変えてある ── */
const sea = (small: boolean) => {
  const g = seaOf(small);
  return /* wgsl */ `
${COMMON}
${SHELL_LIGHT}
const SEA_X: u32 = ${g.x}u;
const SEA_Y: u32 = ${g.y}u;
// いちばんぼけた粒の半径（CSS px）
const LENS: f32 = ${small ? '9.0' : '15.0'};
// 寄せる波の筋。v（行の並び）に沿って等間隔に置くので、画面の上では奥ほど細かく、手前ほど広くなる。
// x は遠近をほどいた横の位置。筋は横にうねり、ところどころで途切れる。戻り値: 高さ, 峰の明るさ, 傾き
fn swell(x: f32, v: f32, lines: f32, w: f32, seed: f32) -> vec3f {
  let t: f32 = S_view.z;
  let bend: f32 = 1.25 * sin(x * 0.83 + v * 5.0 + t * 0.16 + seed) + 0.75 * sin(x * 2.1 - v * 11.0 - t * 0.23 + seed * 2.0) + 0.3 * sin(x * 5.3 + v * 17.0 + seed * 3.0);
  let p: f32 = bend - v * lines * TAU + t * w;
  let s: f32 = 0.5 + 0.5 * sin(p);
  let gather: f32 = smoothstep(-0.5, 0.75, sin(x * 1.31 + v * 19.0 - t * 0.21 + seed * 5.0) * 0.6 + sin(x * 3.7 - v * 27.0 + t * 0.17 + seed) * 0.5);
  return vec3f(pow(s, 2.5), pow(s, 4.0) * gather, cos(p));
}
// 海の座標 (u, v) での波紋の高さ。v は水平線 0 から手前 1
fn ripple(u: f32, v: f32) -> f32 {
  var sum: f32 = 0.0;
  for (var k: i32 = 0; k < ${DROPS}; k++) {
    let d: vec4f = at(${S.drops} + k);
    if (d.w <= 0.0) { break; }
    // 奥ほど縮む遠近をほどいて、水面の上での距離にする
    let deep: f32 = 0.14 + 0.86 * d.y;
    let r: f32 = length(vec2f((u - d.x) * S_view.w / deep, (v - d.y) * 2.6 / deep));
    let w: f32 = r - d.z * 0.34;
    sum += d.w * exp(-w * w * 260.0) * cos(w * 52.0) * exp(-d.z * 1.7);
  }
  return sum;
}
// ピントの外れ具合 0〜1。S_boat.w の奥行きにピントを合わせたカメラで見る。奥の側は、手前ほどにはぼけない
fn blurAt(v: f32) -> f32 {
  let f: f32 = S_boat.w;
  return max(smoothstep(0.12, 1.0, (v - f) / max(1.0 - f, 0.05)), smoothstep(0.3, 0.9, f - v) * 0.5);
}
fn sea(i: u32) -> vec4f {
  let h: f32 = S_sea.x;
  if (h < 0.002) { return vec4f(0.0); }
  let cell: u32 = i % (SEA_X * SEA_Y);
  // 横は散らし、縦は行に揃える（行の並びが水面の遠近になる）
  let u: f32 = (f32(cell % SEA_X) + hash(i * 2u + 7u)) / f32(SEA_X);
  let v: f32 = (f32(cell / SEA_X) + 0.5 + (hash(i * 5u + 3u) - 0.5) * 0.3) / f32(SEA_Y);
  let t: f32 = S_view.z;
  let aspect: f32 = S_view.w;
  // 大きなうねりと、その上に乗る細かい波
  let x: f32 = (u - 0.5) * aspect * 2.7 / (0.12 + v * 0.9);
  let big: vec3f = swell(x, v, 9.0, 1.5, 0.7);
  let fine: vec3f = swell(x * 1.7, v, 21.0, 2.3, 4.1);
  let rip: f32 = ripple(u, v);
  let high: f32 = big.x * 0.72 + fine.x * 0.28;
  // 手前ほど行の間隔が広く、波で大きく上下する
  let p: vec2f = vec2f(u, h * (1.0 - pow(v, 1.7)) + ((high - 0.4) * 0.056 * v + rip * 0.05) * h);
  let crest: f32 = min(big.y * 0.7 + fine.y * 0.42, 0.9) * smoothstep(0.0, 0.14, v);
  let slope: f32 = (ripple(u + 0.004, v) - rip) * 14.0 + big.z + fine.z * 0.6;
  let sparkle: f32 = pow(clamp(0.5 + 0.5 * sin(slope * 4.0 + hash(i) * TAU + t * (1.5 + hash(i * 9u) * 2.0)), 0.0, 1.0), 8.0);
  // 空を映した藍。水平線に近いほど明るい
  let near: f32 = 1.0 - v;
  let far2: f32 = near * near;
  var col: vec3f = mix(vec3f(0.03, 0.1, 0.18), vec3f(0.12, 0.26, 0.4), far2);
  // 手前（フッターの文字が乗るあたり）は控えめにして、文字を読みやすくする
  var a: f32 = (0.035 + 0.1 * far2) * (0.3 + high * 0.7) + crest * (0.11 + 0.07 * near) + sparkle * 0.1 * near;
  // 寄せてくる波の峰は、空の光を映して明るい筋になる
  col += vec3f(0.35, 0.36, 0.7) * crest * 1.4;
  a += crest * 0.12;
  // 光の道: 月と、月のないときの空の淡い光。手前ほど広がって淡くなる
  let xc: f32 = (u - S_light.x) * aspect / (0.02 + v * 0.14);
  let skyCol: f32 = exp(-xc * xc) * 0.6 * (1.0 - S_moon.z);
  // 月の道は手前まで長く伸び、帆船の灯は短く落ちる
  // 道の縁は波で崩れ、行ごとに広がったり細ったりする。外れた所にも、きらめきが散る
  let sway: f32 = 0.022 * v * sin(v * 31.0 - t * 0.7);
  let ragged: f32 = 1.0 + 0.3 * sin(v * 43.0 + t * 0.9) + 0.22 * sin(v * 97.0 - t * 1.3);
  let mc: f32 = (u - S_moon.x + sway) * aspect / ((0.022 + v * 0.17 + 0.1 * min(S_top.w, 1.0)) * ragged);
  let moonCol: f32 = (exp(-mc * mc) * (0.5 + 0.7 * high) + exp(-abs(mc) * 1.15) * sparkle * 0.55) * S_moon.z;
  let lc: f32 = (u - S_boat.x) * aspect / (0.008 + v * 0.05);
  // 帆は、船の真下に淡く映る
  let sc: f32 = (u - S_boat.x - 0.004) * aspect / (0.052 * mix(0.62, 1.0, step(1.0, aspect)));
  let sail: f32 = exp(-sc * sc * sc * sc) * exp(-v * 5.5) * S_boat.y * (0.25 + 0.75 * high);
  let lampCol: f32 = exp(-lc * lc) * exp(-v * 5.0) * S_boat.y;
  // 灯台の光は、こちらを向いたときだけ水面に長く落ちる
  let bc: f32 = (u - S_beam.x) * aspect / (0.012 + v * 0.1);
  let beamCol: f32 = exp(-bc * bc) * exp(-v * 2.6) * S_beam.z * (0.12 + pow(abs(cos(S_beam.y)), 40.0));
  let path: f32 = skyCol * exp(-v * 2.0) + moonCol * 0.8 * exp(-v * S_moon.w) + lampCol + beamCol;
  col += S_glow.xyz * 2.4 * skyCol * (0.3 + sparkle * 3.0 + crest) * exp(-v * 2.0);
  // 水平線のそばの月は赤いので、光の道も赤い
  let moonLow: f32 = 1.0 - smoothstep(0.02, 0.36, S_moon.y - h);
  col += (mix(vec3f(0.62, 0.72, 0.82), vec3f(0.95, 0.45, 0.2), moonLow) * moonCol * exp(-v * (S_moon.w - 0.9)) + vec3f(1.0, 0.5, 0.16) * lampCol * 1.6 + vec3f(1.0, 0.82, 0.55) * beamCol * 1.4) * (0.25 + sparkle * 2.3 + crest * 0.4) * (1.0 - 0.3 * v);
  col += vec3f(0.5, 0.47, 0.42) * sail * 0.7;
  a += path * (0.22 + sparkle * 0.8) * (1.0 - 0.4 * crest) + sail * 0.32;
  // 花火は水面にも映る
  for (var k: i32 = 0; k < ${SHELLS}; k++) {
    let c: vec4f = at(${S.shells} + k * 2);
    let d: vec4f = at(${S.shells} + k * 2 + 1);
    if (d.w <= 0.0) { break; }
    let xf: f32 = (u - c.x) * aspect / (c.w * 0.75 + v * 0.2);
    let lit: f32 = exp(-xf * xf) * shellGlow(c.z) * d.w * exp(-v * 1.3) * (c.w * 5.0);
    col += shellTint(d.x, c.z) * lit * (0.5 + sparkle * 3.0 + crest);
    a += lit * (0.12 + sparkle * 0.7 + crest * 0.2);
  }
  // 波紋はうっすら金に光る
  let ring: f32 = clamp(abs(rip) * 5.0, 0.0, 0.8);
  col = mix(col, vec3f(1.0, 0.7, 0.4), ring * 0.35);
  a += ring * 0.35;
  if (S_top.w > 0.5) {
    // 404 の海は色がなく、赤い月が昇ると血の色になる
    let gray: f32 = dot(col, vec3f(0.3, 0.5, 0.2));
    col = gray * mix(vec3f(0.62, 0.74, 0.78), vec3f(1.7, 0.13, 0.08), S_top.w - 1.0) + vec3f(1.0, 0.4, 0.1) * lampCol * 0.6;
    a *= 0.8;
  }
  let size: f32 = 0.75 + v * 1.7 + path * sparkle * 1.8;
  // 粒は横に伸ばし、水面のきらめきの筋にする
  let dot0: vec2f = vec2f(size * (2.1 + crest * 2.6 + v * 1.4), size);
  // ピントの外れた粒は、丸く広がって淡くなる。強いきらめきだけは、縁のある光の玉になって残る
  let b: f32 = blurAt(v);
  let gem: f32 = b * smoothstep(0.3, 0.75, sparkle) * smoothstep(0.1, 0.5, path) * step(hash(i * 11u + 5u), 0.2);
  let wide: f32 = b * (LENS * (0.55 + 0.45 * hash(i * 13u + 1u)));
  let dot1: vec2f = mix(dot0 + vec2f(wide * 1.25, wide * 0.8), vec2f(wide * 1.15 + size), step(0.05, gem));
  let thin: f32 = dot0.x * dot0.y / (dot1.x * dot1.y);
  gDisc = step(0.05, gem) * b;
  a = mix(a * thin * (1.0 + b * 0.7), a * mix(thin, 1.0, 0.2) * 1.5, gDisc);
  // 光の玉は、ひとつずつ少しだけ色と明るさが違う
  col *= mix(vec3f(1.0), mix(vec3f(0.8, 0.95, 1.25), vec3f(1.3, 1.0, 0.72), hash(i * 17u + 3u)) * (0.6 + 1.2 * hash(i * 19u + 9u)), gDisc);
  gCol = vec4f(col, a * smoothstep(0.0, 0.03, v) * S_boat.z);
  return vec4f(p, dot1);
}
`;
};

/* ── 海辺の出来事（seaside.ts が置く枠。1つ vec4 × 5） ── */
/** 描き方の種類: 絵を貼る / カモメ / 水しぶき / 天灯 / 潮吹き */
export const KIND = { print: 0, gulls: 1, splash: 2, lanterns: 3, spout: 4 };
export const KIND_COUNT: Record<number, number> = { 1: 5 * 40, 2: 48, 3: 16 * 2, 4: 70 };
/** instance の番号に「何番目の枠か」を入れる（上位 16bit） */
export const slotFirst = (slot: number) => slot << 16;
const SPRITES = /* wgsl */ `
${COMMON}
fn sprites(id: u32) -> vec4f {
  let k: i32 = i32(id >> 16u);
  let i: u32 = id & 65535u;
  let a: vec4f = at(${S.slots} + k * 5); //     位置 x, y（画面の割合）, 倍率, 不透明度
  let b: vec4f = at(${S.slots} + k * 5 + 1); // 回転, 左右反転, 種類, 経過秒
  let c: vec4f = at(${S.slots} + k * 5 + 2); // 水面の高さ（これより下は隠す）, 乱数
  let t: f32 = b.w;
  let time: f32 = S_view.z;
  let rise: f32 = S_sea.y;
  let seed: u32 = u32(c.y * 1000.0);
  let kind: i32 = i32(b.z + 0.5);
  var lp: vec2f = vec2f(0.0);
  var col: vec3f = vec3f(1.0);
  var o: f32 = 1.0;
  var size: f32 = 1.5;
  if (kind == ${KIND.gulls}) {
    // カモメの群れ: 5羽が V の字に並び、羽ばたく
    let bird: u32 = i / 40u;
    let s: f32 = f32(i % 40u) / 39.0 * 2.0 - 1.0;
    let fb: f32 = f32(bird);
    let flap: f32 = sin(time * 7.0 + fb * 1.3);
    lp = vec2f(fb * 20.0 + hash(bird + seed) * 8.0, -abs(fb - 2.0) * 9.0 + hash(bird * 7u + seed) * 5.0);
    lp += vec2f(s * 8.0, abs(s) * flap * 4.0 - s * s * 1.5);
    col = vec3f(0.045, 0.03, 0.055);
    o = 0.9 * smoothstep(0.1, 0.4, rise);
    size = 1.7;
  } else if (kind == ${KIND.splash}) {
    // 水しぶき
    let ang: f32 = (hash(i * 3u + seed) - 0.5) * 1.3;
    let sp: f32 = 40.0 + hash(i * 7u + seed) * 55.0;
    lp = vec2f(sin(ang), cos(ang)) * sp * t + vec2f(0.0, -150.0 * t * t);
    col = vec3f(0.8, 0.86, 1.0) * mix(0.45, 1.1, rise);
    o = clamp(1.0 - t / 0.85, 0.0, 1.0);
  } else if (kind == ${KIND.lanterns}) {
    // 天灯: 海から灯りがゆっくり昇り、揺れて瞬きながら消える。1つにつき芯と、にじみ
    let li: u32 = i / 2u;
    let glow: f32 = f32(i % 2u);
    let tl: f32 = t - f32(li) * 0.55;
    if (tl < 0.0) { return vec4f(0.0); }
    let hx: f32 = hash(li * 13u + seed);
    lp = vec2f((hx - 0.5) * 170.0 + sin(tl * 0.8 + hx * 6.0) * 7.0 + tl * 3.0, tl * (12.0 + hash(li * 5u + seed) * 10.0));
    col = vec3f(1.0, 0.52, 0.18) * mix(2.4, 1.2, glow) * (0.8 + 0.2 * sin(time * 9.0 + hx * 30.0));
    o = smoothstep(0.0, 1.0, tl) * (1.0 - smoothstep(10.0, 14.0, tl)) * mix(0.95, 0.22, glow);
    size = mix(3.2, 11.0, glow);
  } else {
    // クジラの潮吹き
    let tt: f32 = t - hash(i * 5u + seed) * 0.7;
    if (tt < 0.0 || tt > 1.0) { return vec4f(0.0); }
    let ang: f32 = (hash(i * 3u + seed) - 0.5) * 0.5;
    let sp: f32 = 70.0 + hash(i * 11u + seed) * 45.0;
    lp = vec2f(sin(ang), cos(ang)) * sp * tt + vec2f(0.0, -85.0 * tt * tt);
    col = vec3f(0.85, 0.9, 1.0) * mix(0.45, 1.1, rise);
    o = (1.0 - tt) * 0.8;
    size = 1.6;
  }
  let q: vec2f = a.xy + lp * a.z / S_view.xy;
  if (q.y < c.x) { return vec4f(0.0); }
  gCol = vec4f(col, o * a.w);
  return vec4f(q, size * a.z, size * a.z);
}
`;
/** 絵を1枚ずつ貼る（帆船・客船・魚・気球など）。絵は sprites.ts の createAtlas() が1枚の画像にまとめたもの */
const PRINTS = /* wgsl */ `
fn prints(id: u32, corner: vec2f) -> vec4f {
  let k: i32 = i32(id & 255u);
  let under: f32 = f32(id >> 8u); // 1 なら水面に映った姿
  let a: vec4f = at(${S.slots} + k * 5);
  let b: vec4f = at(${S.slots} + k * 5 + 1);
  let c: vec4f = at(${S.slots} + k * 5 + 2); // 水面の高さ, 乱数, 下半分の意味, 朝の明るさ
  let box: vec4f = at(${S.slots} + k * 5 + 3); //  幅, 高さ, 原点 x, y（CSS px）
  let rect: vec4f = at(${S.slots} + k * 5 + 4); // 画像の中の左上と大きさ
  // 左右反転 → 回転 → 倍率
  let lp: vec2f = vec2f((corner.x * box.x - box.z) * b.y, box.w - corner.y * box.y);
  var q: vec2f = a.xy + vec2f(lp.x * cos(b.x) - lp.y * sin(b.x), lp.x * sin(b.x) + lp.y * cos(b.x)) * a.z / S_view.xy;
  if (under > 0.5) { q.y = c.x - (q.y - c.x) * 0.72; }
  // 夜は月明かりで少し明るく、朝は金色の光が当たる
  gCol = vec4f(mix(vec3f(0.24, 0.25, 0.27) + vec3f(0.22, 0.23, 0.25) * S_moon.z, vec3f(1.0, 0.86, 0.72) * c.w, S_sea.y) * mix(vec3f(1.0), vec3f(0.42, 0.4, 0.55), S_dawn.x), a.w * (1.0 - 0.45 * under));
  if (S_top.w > 0.5) { gCol = vec4f(mix(vec3f(0.2, 0.23, 0.25), vec3f(0.3, 0.075, 0.06), S_top.w - 1.0), gCol.w); }
  // 画面の1画素に入る絵の画素の数から、読む段を決める
  gFx = vec4f(max(log2(${ATLAS.scale}.0 * S_view.y / max(a.z * J_misc.w, 1.0)), 0.0) + under * 1.2, c.x, c.z + under * 10.0, c.y);
  return vec4f(q, rect.xy + corner * rect.zw);
}
// 画像は sRGB のまま不透明度を掛けてあるので、リニアで掛けた値に直す
fn inked(uv: vec2f, lod: f32) -> vec4f {
  let c: vec4f = atlasTex(uv, lod);
  return vec4f(c.xyz * pow(max(c.w, 0.03), -1.2), c.w);
}
// ピントが手前の海にあるときは、まわりの点をならしてぼかす（部品の外の余白を越えない幅で）
fn lensed(uv: vec2f, lod: f32) -> vec4f {
  if (S_top.w > 0.5) { return inked(uv, lod); } // 404 の小舟は、手前にいるときも輪郭を保つ
  let r: f32 = smoothstep(0.42, 0.9, S_boat.w) * 7.0 / ${ATLAS.size}.0;
  if (r < 0.0004) { return inked(uv, lod); }
  var sum: vec4f = vec4f(0.0);
  for (var i: i32 = 0; i < 16; i++) {
    let w: f32 = f32(i) * 2.39996;
    sum += inked(uv + vec2f(cos(w), sin(w)) * sqrt((f32(i) + 0.5) / 16.0) * r, lod + 0.5);
  }
  return sum / 16.0;
}
fn printsInk(uv0: vec4f, col: vec4f, fx0: vec4f) -> vec4f {
  var uv: vec4f = uv0;
  var fx: vec4f = fx0;
  var keep: f32 = smoothstep(fx.y - 0.0006, fx.y + 0.0006, uv.w);
  if (fx.z > 9.0) {
    // 映った姿は、手前へ離れるほど波で横に千切れて薄れる
    fx.z -= 10.0;
    let far: f32 = max(fx.y - uv.w, 0.0);
    let y: f32 = pow(far, 0.7) * 260.0;
    uv.x += (sin(y + S_view.z * 2.3) + 0.6 * sin(y * 2.3 - S_view.z * 3.1 + uv.z * 90.0)) * min(far * 0.16, 0.007);
    keep = step(uv.w, fx.y) * exp(-far * 13.0) * (0.72 + 0.28 * sin(y * 1.4 + S_view.z * 1.7 + uv.z * 40.0));
  }
  var c: vec4f = lensed(uv.xy, fx.x);
  c = vec4f(c.xyz * col.xyz, c.w);
  let t: f32 = S_view.z;
  if (fx.z > 1.5) {
    // 風になびく（リボン・おさげ）
    let w: vec2f = vec2f(sin(t * 5.0 + uv.y * 180.0), cos(t * 4.3 + uv.x * 200.0)) * ${(1.8 / ATLAS.size).toFixed(6)};
    let f: vec4f = inked(uv.xy + vec2f(0.0, 0.5) + w, fx.x);
    c = vec4f(f.xyz * col.xyz + c.xyz * (1.0 - f.w), f.w + c.w * (1.0 - f.w));
  } else if (fx.z > 0.5) {
    // 灯りは夜も明るく、ひとつずつ瞬く。朝日の中では目立たなくなる
    let l: vec4f = lensed(uv.xy + vec2f(0.0, 0.5), fx.x);
    let id: vec2f = floor(uv.xy * ${(ATLAS.size / 10).toFixed(1)});
    c = vec4f(l.xyz * mix(1.8, 0.7, S_sea.y) * (0.7 + 0.3 * sin(t * 2.0 + id.x * 1.7 + id.y * 2.9 + fx.w * 6.0)) + c.xyz * (1.0 - l.w), l.w + c.w * (1.0 - l.w));
  }
  // 水面より下は隠す
  return c * col.w * keep;
}
`;

/* ── 技術のマスコット（mascots.ts が置く）。タグから弧を描いて飛び、形に組み上がり、火の粉になって消える ── */
export const MASCOT_TIME = { fly: 0.75, spread: 0.35, hold: 2.4, holdAny: 0.9, fade: 1.4 };
const MASCOT = /* wgsl */ `
fn mascots(id: u32) -> vec4f {
  let k: i32 = i32(id >> 16u);
  let i: u32 = id & 65535u;
  let a: vec4f = at(${S.mascots} + k * 3); //     出発点 x, y, 到着点 x, y（画面の割合）
  let b: vec4f = at(${S.mascots} + k * 3 + 1); // 倍率, 粒の大きさ, 組み上がりの経過秒, 崩れの経過秒（まだなら -1）
  let c: vec4f = at(${S.mascots} + k * 3 + 2); // 乱数, 到着点のずれ x, y（CSS px）, 絵の先頭の粒
  let d: vec4f = datum((u32(c.w) + i) * 2u);
  let base: vec4f = datum((u32(c.w) + i) * 2u + 1u);
  let css: vec2f = S_view.xy;
  let time: f32 = S_view.z;
  let n: u32 = i * 9u + u32(c.x * 100000.0);
  var lp: vec2f = d.xy;
  if (d.z > 2.5) {
    // 回る軌道（React）
    let r: f32 = time * 0.9;
    lp = vec2f(lp.x * cos(r) - lp.y * sin(r), lp.x * sin(r) + lp.y * cos(r));
  }
  let goal: vec2f = a.zw * css + c.yz + lp * b.x + vec2f(0.0, sin(time * 1.6 + c.x * 6.0) * 3.0);
  let start: vec2f = a.xy * css + (vec2f(hash(n), hash(n + 1u)) - 0.5) * vec2f(36.0, 12.0);
  let dir: vec2f = goal - start;
  let perp: vec2f = normalize(vec2f(-dir.y, dir.x) + vec2f(0.0001, 0.0));
  let ctrl: vec2f = (start + goal) * 0.5 + perp * (hash(n + 2u) - 0.5) * length(dir) * 0.5 + vec2f(0.0, 40.0 + hash(n + 3u) * 80.0);
  let p: f32 = clamp((b.z - hash(n + 4u) * ${MASCOT_TIME.spread}) / ${MASCOT_TIME.fly}, 0.0, 1.0);
  if (p <= 0.0) { return vec4f(0.0); }
  let e: f32 = 1.0 - (1.0 - p) * (1.0 - p) * (1.0 - p);
  var q: vec2f = mix(mix(start, ctrl, e), mix(ctrl, goal, e), e);
  // 飛んでいる間は火の色、着くと形の色。灯りは瞬く
  let ember: vec3f = vec3f(1.4, 0.462, 0.084);
  var col: vec3f = mix(ember, base.xyz * 1.35, smoothstep(0.55, 1.0, p));
  if (d.z > 0.5 && d.z < 1.5) { col *= 1.0 + 0.5 * smoothstep(0.9, 1.0, p) * (0.6 + 0.4 * sin(time * 3.0 + f32(i) * 1.7)); }
  var o: f32 = smoothstep(0.0, 0.1, p);
  var size: f32 = b.y * mix(1.6, 1.0, p);
  if (b.w >= 0.0) {
    // 崩れ: 火の粉になって立ちのぼり消える
    let u: f32 = max(0.0, b.w - hash(n + 5u) * 0.35);
    q += vec2f((hash(n + 6u) - 0.5) * 50.0 * u + sin(time * 3.0 + f32(i)) * 5.0 * u, 70.0 * u + 60.0 * u * u);
    col = mix(col, ember * 0.5, smoothstep(0.0, 0.35, u));
    o *= (1.0 - smoothstep(0.2, 0.9, u)) * mix(1.0, 0.6, smoothstep(0.0, 0.3, u));
    size *= 1.0 - 0.5 * smoothstep(0.0, 1.0, u);
  }
  gCol = vec4f(col, o * base.w);
  return vec4f(q / css, size, size);
}
`;

/** 404 の小舟に立つ影から、ほんのわずかに立ちのぼる気配。火の粉と、もやの玉。0・1 番は腰の灯の光、2 番からは体のうしろ（描く順は scene.ts） */
const AURA = /* wgsl */ `
fn aura(i: u32) -> vec4f {
  // 腰の灯のまわりの光。舟が遠くにいるときは小さく
  if (i < 2u) {
    let r: f32 = S_rider.z * S_view.y * mix(0.34, 1.05, f32(i));
    gCol = vec4f(vec3f(1.0, 0.46, 0.15), min(S_rider.w * 2.0, 1.0) * mix(0.34, 0.1, f32(i)) * (0.88 + 0.08 * sin(S_view.z * 5.3) + 0.04 * sin(S_view.z * 12.7)));
    return vec4f(S_rider.x + 0.045 * S_rider.z / S_view.w, S_rider.y + 0.46 * S_rider.z, r, r);
  }
  // 影の輪郭が夜に沈まないように、うしろへ薄いもやを敷く
  if (i == 2u) {
    let r: f32 = S_rider.z * S_view.y * 1.5;
    gCol = vec4f(vec3f(0.4, 0.33, 0.34), 0.17 * S_rider.w);
    return vec4f(S_rider.x - 0.12 * S_rider.z / S_view.w, S_rider.y + 0.6 * S_rider.z, r, r);
  }
  let n: u32 = i * 7u;
  let time: f32 = S_view.z * (0.07 + 0.09 * hash(n)) + hash(n + 1u);
  let u: f32 = fract(time);
  let k: u32 = n + 1013u * (u32(floor(time)) % 64u);
  // 体の輪郭のあたりから生まれ、風下（左）へ巻きながら昇る
  let side: f32 = hash(k + 2u) - 0.5;
  let high: f32 = 0.06 + 0.86 * hash(k + 3u);
  let curl: f32 = sin(u * 5.0 + hash(k + 4u) * TAU) * 0.05 * u;
  let q: vec2f = vec2f(side * (0.46 - 0.2 * high) - (0.05 + 0.3 * hash(k + 5u)) * u * u + curl, high + (0.2 + 0.42 * hash(k + 6u)) * u);
  let big: f32 = clamp(S_rider.z * 5.0, 0.3, 1.2);
  let haze: f32 = step(hash(n + 6u), 0.26);
  let on: f32 = smoothstep(0.0, 0.22, u) * (1.0 - smoothstep(0.4, 1.0, u)) * S_rider.w;
  let tw: f32 = 0.6 + 0.4 * sin(S_view.z * (2.0 + 3.0 * hash(n + 4u)) + hash(n + 5u) * TAU);
  let col: vec3f = mix(vec3f(1.0, 0.4, 0.12), vec3f(0.42, 0.5, 0.56), max(haze * 0.7, smoothstep(0.35, 0.95, u) * 0.8));
  gCol = vec4f(col, on * mix(0.95 * tw, 0.05, haze));
  let size: f32 = mix(1.3 + 1.9 * hash(n + 3u) * (1.0 - 0.5 * u), 16.0 + 26.0 * u, haze) * big;
  return vec4f(S_rider.x + (q.x * S_rider.z) / S_view.w, S_rider.y + q.y * S_rider.z, size, size);
}
`;

/* ── 層の一覧 ── */
export interface Layer {
  core: string;
  /** 画面全体を塗る層（関数は uv を受け取り、乗算済みの色を返す）か、粒の層か */
  full?: boolean;
  /** 上塗りの粒（既定は加算で光る粒） */
  ink?: boolean;
  /** 絵を1枚ずつ貼る層（shader.ts の wgslPrints） */
  print?: boolean;
  /** 読む表（datum()） */
  data?: 'stars' | 'points';
  /** 月・地球・雲・ノイズの画像を読む */
  textures?: boolean;
}
export const layers = (small: boolean) =>
  ({
    sky: { core: SKY, full: true, textures: true },
    abyss: { core: ABYSS_CORE, full: true, textures: true },
    dawn: { core: DAWN, full: true, textures: true },
    dust: { core: DUST },
    band: { core: BAND },
    figures: { core: FIGURES, print: true, data: 'stars' },
    stars: { core: STARS, data: 'stars' },
    meteors: { core: METEOR },
    globes: { core: GLOBE_CORE, full: true, textures: true },
    fireworks: { core: FIREWORKS },
    trail: { core: STROKE },
    sea: { core: sea(small) },
    ocean: { core: SHELL_LIGHT + ocean(small), full: true, textures: true },
    prints: { core: PRINTS, print: true },
    aura: { core: AURA },
    sprites: { core: SPRITES, ink: true },
    mascots: { core: MASCOT, ink: true, data: 'points' },
  }) satisfies Record<string, Layer>;
export type LayerName = keyof ReturnType<typeof layers>;
/** 最初の1枚に要る層。残りは描き始めてから用意する */
const FIRST: LayerName[] = ['sky', 'dust', 'band', 'stars', 'sea', 'prints', 'globes'];
/** 404 の悪夢（abyss.ts）で使う層。ほかのページでは作らない */
const NIGHTMARE: LayerName[] = ['abyss', 'sea', 'prints', 'aura'];
/** 使う層を、先に作るものと、あとから作るものに分ける */
export const plan = (all: Record<LayerName, Layer>, nightmare: boolean): { first: LayerName[]; later: LayerName[] } =>
  nightmare ? { first: NIGHTMARE, later: [] } : { first: FIRST, later: (Object.keys(all) as LayerName[]).filter((name) => name !== 'abyss' && name !== 'aura' && !FIRST.includes(name)) };
