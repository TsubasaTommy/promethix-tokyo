/* 流体。画面に沿った平らな流れを、毎フレーム解く（縮まない流体。運ぶ → 力を足す → 圧力を解いて、湧き出しを消す）。
   速さの単位は、画面の高さを1として1秒に進む量。x は右、y は下が正。
   flow: xy 速さ, z 熱, w 膨らみ（爆発なら正、吸い込みなら負。圧力を解くときに使って、消える） / dye: rgb 光る色, a 煙の濃さ
   画面に居座らせない: 湧き続ける霧は置かない。煙も光も短く消え、動きの止まった煙は映さない（転生の溜めの間だけ、長く残す） */
@group(0) @binding(1) var<storage, read> fxs: array<Fx>;
@group(0) @binding(2) var<storage, read> foes: array<Foe>;
@group(0) @binding(3) var smp: sampler;
@group(0) @binding(4) var tiled: sampler;
@group(0) @binding(5) var noiseTex: texture_2d<f32>;
@group(0) @binding(8) var heroTex: texture_2d<f32>;
@group(1) @binding(0) var ta: texture_2d<f32>;
@group(1) @binding(1) var tb: texture_2d<f32>;
@group(1) @binding(2) var tc: texture_2d<f32>;
struct Mote { p: vec4f, c: vec4f, v: vec4f }; // 場所, 残り, 寿命 / 色, 種 / 速さ, 体の気から出たか, 空き
fn step1() -> f32 { return min(u.view.w, 0.034); }
/** 煙と光の消える速さ。動いていない所ほど早い */
fn fading(sp: f32) -> f32 { return mix(0.8 + 1.0 * u.flow2.x + 3.0 * smoothstep(0.35, 0.03, sp), u.flow2.x, u.flow4.w); }
fn wide() -> vec2f { return vec2f(u.view.x, 1.0); }
/** 世界の点 → 画面（左上が 0,0）と、奥行き */
fn seat(w: vec3f) -> vec3f { let a = project(w); let d = max(a.w, 0.6); return vec3f(a.x / d * 0.5 + 0.5, 0.5 - a.y / d * 0.5, d); }
/** 歩いたぶん、流れごと後ろへずらす */
fn walked() -> vec2f { return vec2f(u.crowd.w * 0.86 * u.view.y * 0.5 / max(u.cam.z, 1.0), -u.crowd.w * 0.5 * 0.12 * u.view.y * 0.5 / max(u.cam.z, 1.0)); }

/** 画面の点 → 主人公の絵の中の場所（gpu.wgsl の heroV の逆） */
fn heroUv(n: vec2f) -> vec2f { let s = u.ex.w; let p = vec3f(0.0, 1.05 * s + u.boss2.z, -0.35); let o = seat(p).xy; let x = (seat(p + vec3f(s, 0.0, 0.0)).xy - o) * wide(); let y = (seat(p + vec3f(0.0, s, 0.0)).xy - o) * wide(); let d = (n - o) * wide(); let z = x.x * y.y - x.y * y.x; let r = vec2f(d.x * y.y - d.y * y.x, x.x * d.y - x.y * d.x) / select(z, 1e-6, abs(z) < 1e-6); let a = u.aura2.w; return vec2f((r.x * cos(a) + r.y * sin(a)) / 6.4 + 0.5, 1.0 - (r.y * cos(a) - r.x * sin(a) + 2.65) / 6.4); }
/** 主人公の姿がそこにあるか */
fn bodyAt(q: vec2f) -> f32 { if (any(q < vec2f(0.0)) || any(q > vec2f(1.0))) { return 0.0; } return textureSampleLevel(heroTex, smp, q, 0.0).a; }
/** 体の気の強さ。u.moons.w は、技の直前などの噴き上がり（0〜1） */
fn aura() -> f32 { return u.flow3.w * step(0.01, u.aura.w) + u.moons.w * 2.6; }

/** 主人公の絵の中の場所（heroUv）も添える。まっすぐな写し方なので、角で求めて間を取っても同じ値になる */
struct Body { @builtin(position) p: vec4f, @location(0) n: vec2f, @location(1) q: vec2f };
@vertex fn bodyV(@builtin(vertex_index) i: u32) -> Body { let f = whole(i); return Body(f.p, f.n, heroUv(f.n)); }
fn px() -> vec2f { return 1.0 / vec2f(textureDimensions(ta)); }

/** 画面の縁を回る嵐（払いの gale）。xy は回る向き、z は縁からの帯の強さ */
fn ring(n: vec2f) -> vec3f { let c = (n - 0.5) * 2.0; let e = length(c * vec2f(1.0, 0.94)); let w = normalize((n - 0.5) * wide() + vec2f(1e-4)); return vec3f(w.y, -w.x, smoothstep(0.70, 1.0, e) * u.ward.z); }

/* ── 流れ ── */
@fragment fn curlF(i: Full) -> @location(0) vec4f { let h = px(); let l = textureSampleLevel(ta, smp, i.n - vec2f(h.x, 0.0), 0.0).y; let r = textureSampleLevel(ta, smp, i.n + vec2f(h.x, 0.0), 0.0).y; let t = textureSampleLevel(ta, smp, i.n - vec2f(0.0, h.y), 0.0).x; let b = textureSampleLevel(ta, smp, i.n + vec2f(0.0, h.y), 0.0).x;
  return vec4f(((r - l) - (b - t)) * 0.5 / h.y, 0.0, 0.0, 1.0); }
/** 運ぶ・弱まる・浮く・渦を強める・風。ta 流れ, tb 渦, tc 煙 */
@fragment fn advectF(i: Body) -> @location(0) vec4f {
  let dt = step1(); let h = px(); let v0 = textureSampleLevel(ta, smp, i.n, 0.0).xy; let past = i.n - (v0 * dt - walked()) / wide();
  var s = textureSampleLevel(ta, smp, past, 0.0); var v = s.xy * exp(-dt * u.flow.z); let heat = s.z * exp(-dt * 1.7); let d = textureSampleLevel(tc, smp, i.n, 0.0);
  let c = textureSampleLevel(tb, smp, i.n, 0.0).r; let g = vec2f(abs(textureSampleLevel(tb, smp, i.n + vec2f(h.x, 0.0), 0.0).r) - abs(textureSampleLevel(tb, smp, i.n - vec2f(h.x, 0.0), 0.0).r), abs(textureSampleLevel(tb, smp, i.n + vec2f(0.0, h.y), 0.0).r) - abs(textureSampleLevel(tb, smp, i.n - vec2f(0.0, h.y), 0.0).r));
  let n = g / (length(g) + 1e-3); v += vec2f(n.y, -n.x) * clamp(c, -60.0, 60.0) * u.flow.x * h.y * dt * 10.0;
  v.y -= (heat * 2.2 + min(d.a, 1.6) * 0.35 * u.flow.y) * dt * 1.6;
  let lift = bodyAt(i.q); if (lift > 0.01) { v.y -= lift * (3.0 + min(aura(), 4.0) * 5.0) * dt; } // 体の気は、昇る
  // 場所の風。大きさの違う渦が、ゆっくり入れ替わる
  let T = u.view.z; let q = i.n * wide() * 2.6; let e = 0.25; let f = vec2f(q.x + T * 0.11, q.y - T * 0.07); let a = fbm(f + vec2f(0.0, e)) - fbm(f - vec2f(0.0, e)); let b = fbm(f + vec2f(e, 0.0)) - fbm(f - vec2f(e, 0.0)); v += vec2f(a, -b) * u.flow.w * dt * 3.4;
  let g0 = ring(i.n); if (g0.z > 0.0) { let w = vec2f(g0.y, -g0.x); v += (g0.xy * 3.0 - w * 0.25 - v) * min(1.0, dt * 7.0) * g0.z; }
  let edge = smoothstep(0.0, 0.05, min(min(i.n.x, 1.0 - i.n.x), min(i.n.y, 1.0 - i.n.y))); let m = length(v); v *= min(1.0, 4.5 / max(m, 1e-3)) * mix(0.9, 1.0, edge);
  return vec4f(v, min(heat, 4.0), 0.0);
}
@fragment fn divF(i: Full) -> @location(0) vec4f { let h = px(); let l = textureSampleLevel(ta, smp, i.n - vec2f(h.x, 0.0), 0.0).x; let r = textureSampleLevel(ta, smp, i.n + vec2f(h.x, 0.0), 0.0).x; let t = textureSampleLevel(ta, smp, i.n - vec2f(0.0, h.y), 0.0).y; let b = textureSampleLevel(ta, smp, i.n + vec2f(0.0, h.y), 0.0).y;
  return vec4f((r - l + b - t) * 0.5 - textureSampleLevel(ta, smp, i.n, 0.0).w * h.y, 0.0, 0.0, 1.0); }
fn four(p: vec2i) -> vec4f { let m = vec2i(textureDimensions(ta)) - 1; return vec4f(textureLoad(ta, clamp(p - vec2i(1, 0), vec2i(0), m), 0).r, textureLoad(ta, clamp(p + vec2i(1, 0), vec2i(0), m), 0).r, textureLoad(ta, clamp(p - vec2i(0, 1), vec2i(0), m), 0).r, textureLoad(ta, clamp(p + vec2i(0, 1), vec2i(0), m), 0).r); }
/* 圧力をならす。ta 圧力, tb 湧き出し。16 四方ずつ、まわりの4マスも手もとに写し、そこで何回かならしてから書き戻す（1回ごとに画面全体を描くのと、同じ答えになる） */
@group(1) @binding(3) var calm: texture_storage_2d<rgba16float, write>;
/** 1度に手もとでならす回数。偶数で、4 まで */
override TURNS: u32 = 4u;
const RIM = 4; const TILE = 24; const CELLS = 576u;
var<workgroup> held: array<f32, 1152>; var<workgroup> well: array<f32, 576>;
@compute @workgroup_size(16, 16) fn pressC(@builtin(workgroup_id) g: vec3u, @builtin(local_invocation_index) li: u32) {
  let z = vec2i(textureDimensions(ta)); let o = vec2i(g.xy) * 16 - RIM;
  for (var k = li; k < CELLS; k += 256u) { let w = o + vec2i(i32(k) % TILE, i32(k) / TILE); if (all(w >= vec2i(0)) && all(w < z)) { held[k] = textureLoad(ta, w, 0).r; well[k] = textureLoad(tb, w, 0).r; } }
  for (var r = 0u; r < TURNS; r++) { workgroupBarrier(); let a = (r & 1u) * CELLS; let b = CELLS - a; let e = i32(r) + 1;
    for (var k = li; k < CELLS; k += 256u) { let c = vec2i(i32(k) % TILE, i32(k) / TILE); let w = o + c; if (any(c < vec2i(e)) || any(c >= vec2i(TILE - e)) || any(w < vec2i(0)) || any(w >= z)) { continue; }
      let j = a + k; held[b + k] = (held[j - select(0u, 1u, w.x > 0)] + held[j + select(0u, 1u, w.x < z.x - 1)] + held[j - select(0u, 24u, w.y > 0)] + held[j + select(0u, 24u, w.y < z.y - 1)] - well[k]) * 0.25; } }
  workgroupBarrier(); let c = vec2i(i32(li) % 16, i32(li) / 16) + RIM; let w = o + c; if (all(w < z)) { textureStore(calm, w, vec4f(held[c.y * TILE + c.x], 0.0, 0.0, 1.0)); }
}
/** ta 圧力, tb 流れ */
@fragment fn projectF(i: Full) -> @location(0) vec4f { let p = vec2i(i.p.xy); let f = four(p); let v = textureLoad(tb, p, 0); return vec4f(v.xy - vec2f(f.y - f.x, f.w - f.z) * 0.5, v.z, 0.0); }

/* ── 煙と光を運ぶ ── */
/** くっきり運ぶための、なめらかな読み方（Catmull-Rom）。まわりの4点からはみ出さないように抑える */
fn sharp(uv: vec2f) -> vec4f { let z = vec2f(textureDimensions(ta)); let s = uv * z; let c = floor(s - 0.5) + 0.5; let f = s - c; let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f); let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f); let w12 = w1 + w2; let a = (c - 1.0) / z; let b = (c + w2 / w12) / z; let d = (c + 2.0) / z;
  let r = textureSampleLevel(ta, smp, vec2f(b.x, a.y), 0.0) * w12.x * w0.y + textureSampleLevel(ta, smp, vec2f(a.x, b.y), 0.0) * w0.x * w12.y + textureSampleLevel(ta, smp, b, 0.0) * w12.x * w12.y + textureSampleLevel(ta, smp, vec2f(d.x, b.y), 0.0) * w3.x * w12.y + textureSampleLevel(ta, smp, vec2f(b.x, d.y), 0.0) * w12.x * w3.y;
  let k = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y; let p = vec2i(c - 0.5); let m = vec2i(z) - 1; let e = textureLoad(ta, clamp(p, vec2i(0), m), 0); let g = textureLoad(ta, clamp(p + vec2i(1, 0), vec2i(0), m), 0); let h = textureLoad(ta, clamp(p + vec2i(0, 1), vec2i(0), m), 0); let i = textureLoad(ta, clamp(p + 1, vec2i(0), m), 0);
  return clamp(r / k, min(min(e, g), min(h, i)), max(max(e, g), max(h, i))); }
/** ta 煙, tb 流れ */
@fragment fn dyeF(i: Body) -> @location(0) vec4f {
  let dt = step1(); let half0 = textureSampleLevel(tb, smp, i.n, 0.0).xy; let mid = i.n - (half0 * dt * 0.5) / wide(); let v = textureSampleLevel(tb, smp, mid, 0.0).xy; let past = i.n - (v * dt - walked()) / wide();
  var d = sharp(past); let hot0 = max(d.r, max(d.g, d.b)); let gone = fading(length(v)); d /= vec4f(vec3f(1.0 + dt * (gone + u.flow2.x + hot0 * mix(2.4, 5.0, u.flow4.w))), 1.0 + dt * (gone + d.a * mix(4.0, 0.9, u.flow4.w))); // 濃い所ほど早く冷める。技が重なっても、画面が光で埋まらない
  if (any(past < vec2f(0.0)) || any(past > vec2f(1.0))) { d *= 0.6; }
  let T = u.view.z;
  // 体の気。描かれている姿そのものから立ちのぼり、ちぎれて消える
  let q = i.q; let b = bodyAt(q); if (b > 0.01) { let w = smoothstep(0.42, 0.72, fbm(q * vec2f(26.0, 13.0) + vec2f(0.0, T * 2.4))); let hue = u.aura.rgb / max(max(u.aura.r, u.aura.g), max(u.aura.b, 1e-3)); let k = aura(); d += vec4f(hue * (2.5 + k * 13.0), 0.6 + k * 1.6) * min(1.0, k * 8.0) * b * w * dt; }
  return max(d, vec4f(0.0));
}

/* ── 技の光・主人公・倒れた人が、流れに力と色を足す ── */
struct Push { @builtin(position) p: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) ax: vec2f, @location(2) @interpolate(flat) ay: vec2f, @location(3) @interpolate(flat) i: u32 };
fn lay(f: Fx, q: vec2f) -> vec3f { let kind = f.c.y;
  if (kind < 9.5) { let ro = f.b.z; let k = vec2f(q.x * cos(ro) - q.y * sin(ro), q.x * sin(ro) + q.y * cos(ro)); let l = vec3f(k.x, k.y * sin(f.b.y), k.y * cos(f.b.y)) * f.a.w; let y = f.b.x; return f.a.xyz + vec3f(l.x * cos(y) - l.z * sin(y), l.y, l.x * sin(y) + l.z * cos(y)); }
  if (kind > 19.5 && kind < 24.5) { return mix(f.a.xyz, f.b.xyz, q.x * 0.5 + 0.5); }
  if (kind > 39.5) { return f.a.xyz + vec3f(q * f.a.w, 0.0); }
  let ro = f.b.z; let tw = kind > 24.5; let e = vec2f(q.x * f.a.w * select(1.0, abs(f.b.w), tw), q.y * f.a.w * select(f.b.w, 1.0, tw)); return f.a.xyz + vec3f(e.x * cos(ro) - e.y * sin(ro), e.x * sin(ro) + e.y * cos(ro), 0.0); }
@vertex fn pushV(@builtin(vertex_index) v: u32, @builtin(instance_index) n: u32) -> Push {
  var o: Push; let f = fxs[n]; let q = CORNER[v] * 2.0 - 1.0; let kind = f.c.y; let near = project(f.a.xyz).w; if (near < 1.0 || (kind > 18.5 && kind < 19.5) || f.c.x >= 1.0) { o.p = vec4f(0.0, 0.0, 2.0, 1.0); return o; }
  let c = seat(lay(f, vec2f(0.0))); let a = seat(lay(f, vec2f(1.0, 0.0))); o.ax = (a.xy - c.xy) * wide(); var at = c.xy; var ay = vec2f(0.0);
  if (kind > 19.5 && kind < 24.5) { let l = max(length(o.ax), 1e-4); ay = vec2f(-o.ax.y, o.ax.x) / l * max(f.a.w * u.view.y * 0.5 / c.z * 1.6, 0.012); } else { ay = (seat(lay(f, vec2f(0.0, 1.0))).xy - c.xy) * wide(); }
  let s = q * 1.25; at += (o.ax * s.x + ay * s.y) / wide(); o.ay = ay; o.q = s; o.i = n; o.p = vec4f(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0); return o;
}
/** 刃の跡をほつれさせる、細かい乱れ。xy それぞれ -1〜1 */
fn fray(i: Push) -> vec2f { let q = i.p.xy * 0.085; let T = u.view.z * 1.7; return (vec2f(noise(q + vec2f(T, f32(i.i) * 5.3)), noise(q + vec2f(f32(i.i) * 3.1 + 40.0, T))) - 0.5) * 2.0; }
/** その場所での、押す向き（xy）・熱（z）・膨らみ（w）と、色・煙 */
struct Work { v: vec4f, d: vec4f };
fn work(i: Push) -> Work {
  let f = fxs[i.i]; let t = f.c.x; let kind = u32(f.c.y + 0.5); let q = i.q; let r = length(q); let o = 1.0 - t; let a = atan2(q.y, q.x); let out = q.x * i.ax + q.y * i.ay; let turn = -q.y * i.ax + q.x * i.ay; let g = exp(-r * r * 3.0); let pw = min(f.c.z, 1.6); let size = max(length(i.ax), length(i.ay)); let up = vec2f(0.0, -1.0);
  var v = vec2f(0.0); var heat = 0.0; var grow = 0.0; var c = 0.0; var s = 0.0; var col = f.d.rgb;
  switch kind {
    case 0u: { let head = mix(-2.35, 2.35, 1.0 - pow(1.0 - min(1.0, t * 2.8), 3.0)); let m = exp(-pow((a - head) * 1.7, 2.0)) * smoothstep(0.35, 0.8, r) * smoothstep(1.2, 0.95, r) * step(t, 0.45); v = turn * 9.0 * m; let trail = step(a, head) * smoothstep(1.6, 0.0, head - a) * smoothstep(0.55, 0.85, r) * smoothstep(1.08, 0.96, r); c = trail * 2.6 * step(t, 0.45); s = trail * 0.5 * o; v += (out * 2.6 + fray(i) * 1.5) * trail * o; }
    case 1u: { let R = (1.0 - pow(1.0 - t, 3.0)) * 0.93; let m = exp(-pow((r - R) * 6.0, 2.0)); v = out * 7.0 * m * o + fray(i) * 0.9 * m * o; c = m * 0.9 * o; s = m * 0.5 * o; }
    case 2u, 9u: { let m = exp(-q.y * q.y * 5.0) * smoothstep(1.2, 0.6, abs(q.x)) * step(t, 0.5); v = i.ax * 6.0 * m + fray(i) * 1.4 * m; c = m * 1.8; }
    case 3u: { v = up * size * 1.6 * g * o * o; heat = g * 0.8 * o * o; s = g * 0.5 * o; c = g * 0.35 * o * o; }
    case 4u: { let m = smoothstep(1.1, 0.8, r) * smoothstep(0.2, 0.7, r); v = turn * 2.2 * m * o; c = m * 0.22 * o; }
    case 5u, 13u: { let m = exp(-q.x * q.x * 4.0) * smoothstep(-1.1, -0.4, q.y) * smoothstep(1.0, 0.0, q.y); heat = m * 1.5 * o; v = up * size * 2.0 * m; c = m * 0.9 * o; s = m * 0.5 * select(1.0, 2.0, kind == 13u) * o; }
    case 6u, 15u, 17u: { let m = exp(-r * r * 1.6); let on = smoothstep(0.0, 0.2, t) * smoothstep(1.0, 0.8, t); grow = -26.0 * g * on; v = turn * 7.0 * m * on; c = exp(-pow((r - 0.75) * 5.0, 2.0)) * 0.8 * on; s = m * 0.9 * on; }
    case 7u: { v = out * 3.0 * g * o; c = g * 0.5 * o; }
    case 10u: { let m = exp(-q.x * q.x * 7.0) * smoothstep(1.2, 0.5, abs(q.y)); v = up * size * 6.0 * m * o; heat = m * 1.6 * o; c = m * 1.6 * o; s = m * 0.4; }
    case 11u: { let k = exp(-t * 7.0); let core = exp(-r * r * 5.0); grow = 34.0 * core * k; v = out * 8.0 * g * k; heat = core * 3.0 * k; c = core * 3.4 * k; s = g * 1.5 * o * o; }
    case 12u: { v = up * size * 0.5 * g * o; s = g * 0.25 * o; }
    case 14u: { let k = exp(-t * 6.0); grow = 14.0 * g * k; c = g * 0.8 * k; }
    case 16u, 25u: { s = g * 0.9 * o; v = i.ax * 1.5 * g; c = g * 0.25; }
    case 18u: { s = g * 1.2 * o; v = out * 1.6 * g * o; }
    case 20u, 21u, 22u, 23u: { let m = exp(-q.y * q.y * 5.0) * smoothstep(1.15, 0.9, abs(q.x)); let k = exp(-t * 5.0); v = (i.ax * select(0.8, 5.0, kind == 22u) + fray(i) * 1.8) * m * k; grow = select(6.0, 3.0, kind == 22u) * m * k; c = m * 1.6 * k; heat = m * 0.6 * k; }
    case 24u: { let m = exp(-q.y * q.y * 4.0) * smoothstep(1.2, 0.9, abs(q.x)); v = (i.ax * 5.0 + fray(i) * 1.6) * m * o; c = m * 1.5 * o; heat = m * 0.8 * o; }
    default: { // 主人公や大きな相手が、いつも流しているもの。b は画面に直した速さ・湧き出す強さ・まわる強さ、d.w は熱、c.w は煙
      let w = vec2f(f.b.x, -f.b.y); v = w * g + turn / max(size, 1e-3) * f.b.w * g; heat = f.d.w * g; c = f.c.z * g; s = f.c.w * g; return Work(vec4f(v, heat, f.b.z * g), vec4f(col * c, s)); }
  }
  col = max(col, vec3f(0.0)); let m = max(col.r, max(col.g, max(col.b, 1e-3))); col = pow(col / m, vec3f(1.5)) * min(m, 2.2);
  return Work(vec4f(v, heat, grow) * pw, vec4f(col * c * pw, s * (0.4 + 0.6 * pw)));
}
@fragment fn pushF(i: Push) -> @location(0) vec4f { let w = work(i).v; return w * vec4f(vec3f(step1() * 8.0), 0.8) * vec4f(1.0, 1.0, 0.35, 1.0); }
@fragment fn stainF(i: Push) -> @location(0) vec4f { /* 面で塗らず、筋だけを残す。画面を覆う大きな技ほど、薄く */ let wisp = 1.7 * smoothstep(0.47, 0.70, fbm(i.p.xy * 0.045 + f32(i.i) * 3.1 + u.view.z * 0.7)); let n = mix(wisp * min(1.0, 0.32 / max(max(length(i.ax), length(i.ay)), 1e-3)), 1.0, u.flow4.w); return max(work(i).d, vec4f(0.0)) * step1() * 2.4 * n * vec4f(vec3f(u.flow2.w), 1.0); }

/** 倒れた人は、宙を舞う間に煙へほどける */
struct Fade { @builtin(position) p: vec4f, @location(0) q: vec2f, @location(1) c: vec4f, @location(2) v: vec2f };
@vertex fn fadeV(@builtin(vertex_index) v: u32, @builtin(instance_index) n: u32) -> Fade {
  var o: Fade; let f = foes[order[arrayLength(&order) / 2u + n]];
  let c = seat(f.p.xyz + vec3f(0.0, 0.8, 0.0)); let e = seat(f.p.xyz + vec3f(0.0, 0.8, 0.0) + f.v.xyz * 0.05); let q = CORNER[v] * 2.0 - 1.0; let r = max(sizeOf(f.p.w) * 0.75 * u.view.y * 0.5 / c.z, 0.006); let at = c.xy + q * r / wide();
  o.p = vec4f(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0); o.q = q; o.v = (e.xy - c.xy) * wide() * 20.0; let k = 1.0 / (1.0 + min(u.crowd.x, 1e4) * 0.0009); o.c = vec4f(u.gem.rgb * 0.5 * k, 0.3 * k + 0.03); return o;
}
@fragment fn fadePushF(i: Fade) -> @location(0) vec4f { let g = exp(-dot(i.q, i.q) * 3.0); return vec4f(i.v * 0.5 * g, 0.0, 0.0) * step1() * 9.0; }
@fragment fn fadeStainF(i: Fade) -> @location(0) vec4f { let g = exp(-dot(i.q, i.q) * 3.0); return i.c * g * step1() * 2.6 * vec4f(vec3f(u.flow2.w), 1.0); }

/* ── 映す ── */
/** 流れの向きに沿って模様をならし、絹糸や砂の筋にする。0〜1 */
fn silk(uv: vec2f, v: vec2f, fine: f32) -> f32 { let sp = length(v); let d = v / max(sp, 1e-3) * (0.0016 + min(sp * 0.004, 0.0026)); let o = vec2f(u.hero.w * 0.05, 0.0); var s = 0.0; for (var k = -5; k < 6; k++) { s += noise((uv * wide() + d * f32(k) + o) * fine); } return smoothstep(0.36, 0.66, s / 11.0); }
/** 見え方: 0 煙 1 水 2 火 3 星雲 4 線画 5 灰と砂 6 水銀 7 白い煙に黒い光 */
@fragment fn showF(i: Full) -> @location(0) vec4f {
  let look = u.flow2.y; let h = px() * 1.5; let warp0 = (vec2f(noise(i.n * wide() * 60.0), noise(i.n * wide() * 60.0 + 31.0)) - 0.5) * h * 1.4; let n = i.n + warp0; let d = textureSampleLevel(ta, smp, n, 0.0); let l = textureSampleLevel(ta, smp, n - vec2f(h.x, 0.0), 0.0).a; let r = textureSampleLevel(ta, smp, n + vec2f(h.x, 0.0), 0.0).a; let t = textureSampleLevel(ta, smp, n - vec2f(0.0, h.y), 0.0).a; let b = textureSampleLevel(ta, smp, n + vec2f(0.0, h.y), 0.0).a;
  let grad = vec2f(r - l, b - t); let f = textureSampleLevel(tb, smp, i.n, 0.0); let sp = length(f.xy); let nor = normalize(vec3f(-grad * 5.0, 0.55)); let lamp = (seat(u.hero.xyz).xy - i.n) * wide(); let near = exp(-dot(lamp, lamp) * 5.0); let moon = normalize(vec3f(u.sky.x * 0.6 + 0.2, -0.75, 0.5)); let face = clamp(dot(nor, moon), 0.0, 1.0); let glow = clamp(dot(nor, normalize(vec3f(lamp, 0.25))), 0.0, 1.0);
  let alive = mix(smoothstep(0.05, 0.45, sp), 1.0, u.flow4.w); // 動いている煙だけを映す
  var a = max(0.0, d.a * alive - 0.16 * (1.0 - u.flow4.w)); /* うすく広がった膜は見せない */ let lum = max(d.r, max(d.g, d.b)); let hue = d.rgb / max(lum, 1e-3); let tint = u.flow3.rgb; let thin = max(0.0, lum - 0.10 * (1.0 - u.flow4.w)); let lit = thin * thin / (0.35 + thin); var c = hue * lit / (1.0 + lit * 0.9); let z0 = a * 5.0 + lum * 2.0; let fz = max(fwidth(z0), 1e-3); if (a <= 0.0 && lum < 0.002) { return vec4f(0.0); } /* 煙も光も無い所は、ここで終わる */ var al = 1.0 - exp(-a * u.flow2.z); var body = tint * (0.25 + 0.95 * face) + vec3f(1.0, 0.55, 0.2) * glow * near * 0.22;
  if (look < 0.5) { let k = silk(i.n, f.xy, 90.0); c *= 0.7 + 0.5 * k; al *= 0.75 + 0.4 * k; }
  else if (look < 1.5) { let k = pow(1.0 - abs(sin(a * 7.0 + lum * 3.0 + u.view.z * 0.7)), 7.0) * smoothstep(0.04, 0.3, a + lum); body *= 0.7; c += tint * k * 1.5 + tint * pow(max(nor.x * moon.x + nor.z * 0.9, 0.0), 24.0) * al * 0.5; }
  else if (look < 2.5) { let e = lum * (1.0 + f.z * 0.5); /* 熱だけの所は光らせない */ c = hue * vec3f(1.0, 0.62, 0.42) * pow(e, 1.35) * 0.75 + vec3f(1.0, 0.75, 0.4) * smoothstep(1.2, 3.0, e) * 1.1; let k = silk(i.n, f.xy, 110.0); c *= 0.45 + 1.0 * k; body *= 0.55; c += vec3f(1.0, 0.28, 0.05) * f.z * 0.16 * a; }
  else if (look < 3.5) { let w = atan2(f.y, f.x); let hs = 0.5 + 0.5 * cos(w + vec3f(0.0, 2.1, 4.2)); c = mix(c, lit * (0.25 + hs) * 0.7, 0.5) * (0.6 + 0.7 * silk(i.n, f.xy, 120.0)); body *= (0.5 + hs); let g = noise(i.n * wide() * 420.0); c += vec3f(1.0) * smoothstep(0.93, 1.0, g) * al * 1.6; }
  else if (look < 4.5) { let e = abs(fract(z0) - 0.5) / fz; let line = smoothstep(1.3, 0.3, abs(e - 0.0)) * step(0.05, a + lum); c = mix(vec3f(0.75), d.rgb, min(1.0, lum)) * line * 0.9; al = line * 0.6; body = vec3f(0.0); }
  else if (look < 5.5) { let k = silk(i.n, f.xy, 150.0); al *= 0.25 + 0.95 * k; body *= 0.35 + 1.25 * k; c *= 0.5 + 1.1 * k; }
  else if (look < 6.5) { let s1 = pow(max(dot(reflect(vec3f(0.0, 0.0, -1.0), nor), moon), 0.0), 18.0); let rim = pow(1.0 - nor.z, 2.0); body = tint * (0.12 + 0.35 * face + rim * 0.9); c += (tint + 0.35) * s1 * 1.9 * al; al = min(1.0, al * 1.35); }
  else { body = tint * (0.7 + 0.5 * face); c = body * al * 0.0 + vec3f(0.0); al = clamp(al + lum * 0.55, 0.0, 0.94); body = mix(body, vec3f(0.02), smoothstep(0.1, 1.1, lum)); }
  c += tint * smoothstep(0.35, 2.4, sp) * a * 0.22; let mute = 1.0 - 0.95 * u.mind.x; al = min(al, mix(select(0.24, 0.32, look > 5.5), select(0.5, 0.8, look > 5.5), u.flow4.w)) * mute; c *= 0.6;
  return vec4f((c * mute + body * al) * u.flow4.z, al * u.flow4.z);
}

/* ── 散る粒 ──
   何もない所からは出さない。生まれる場所は、描かれているものの上だけ: 刃と技の光・倒れた敵・主人公の輪郭（転生の溜めの間だけ、流れ出る光からも）。
   自分の速さを持って飛び、流れには後から巻かれる */
@group(0) @binding(6) var<storage, read_write> motes: array<Mote>;
@group(0) @binding(7) var<storage, read> seen: array<Mote>;
/** 生きている粒の番号と、それを描くための間接描画の引数 */
struct Alive { corners: u32, n: atomic<u32>, a: u32, b: u32 };
@group(0) @binding(9) var<storage, read_write> alive: Alive;
@group(0) @binding(10) var<storage, read_write> list: array<u32>;
@group(0) @binding(11) var<storage, read> listed: array<u32>;
/** 倒れて煙になる敵の番号は、後半にある（gpu.wgsl の sift） */
@group(0) @binding(12) var<storage, read> order: array<u32>;
fn enlist(i: u32) { list[atomicAdd(&alive.n, 1u)] = i; }
fn hueOf(c: vec3f) -> vec3f { return c / max(max(c.r, c.g), max(c.b, 1e-3)); }
fn spark(at: vec2f, v: vec2f, c: vec3f, life: f32, k: f32, own: f32) -> Mote { return Mote(vec4f(at, life, life), vec4f(c, hash(k + 2.0)), vec4f(v, own, 0.0)); }
const NIL = Mote(vec4f(0.0), vec4f(0.0), vec4f(0.0));
/** 主人公の輪郭から */
fn fromBody(k: f32, dt: f32, way: vec2f) -> Mote {
  let e = aura(); if (hash(k + 5.1) > e * dt * 0.9) { return NIL; }
  for (var i = 0; i < 5; i++) { let q = vec2f(0.12 + 0.76 * hash(k + 20.0 + f32(i)), 0.05 + 0.85 * hash(k + 30.0 + f32(i))); if (bodyAt(q) < 0.4 || bodyAt(q + vec2f(way.x, way.y) * 0.022) > 0.4) { continue; }
    let l = vec2f((q.x - 0.5) * 6.4, (1.0 - q.y) * 6.4 - 2.65); let a = u.aura2.w; let s = u.ex.w; let c = seat(vec3f((l.x * cos(a) - l.y * sin(a)) * s, (l.x * sin(a) + l.y * cos(a) + 1.05) * s + u.boss2.z, -0.35)); let h = hash(k + 8.1);
    return spark(c.xy, way * (0.03 + 0.10 * h + u.moons.w * (0.2 + 0.9 * h * h)) + vec2f(-0.03, -0.10 - 0.22 * hash(k + 4.4)), mix(hueOf(u.aura.rgb), vec3f(1.0, 0.9, 0.75), 0.3 * h) * (0.7 + 0.8 * h), 0.3 + 0.7 * hash(k + 9.0), k, 1.0); }
  return NIL;
}
/** 刃と技の光から。刃は先端、輪は広がる縁、線は線の上、爆発と火花は芯から */
fn fromBlade(k: f32, dt: f32, way: vec2f) -> Mote {
  let n = u.moons.z; if (n < 0.5 || hash(k + 5.1) > n * dt * 0.22) { return NIL; } let f = fxs[u32(min(hash(k + 6.7) * n, n - 1.0))]; let t = f.c.x; let kind = u32(f.c.y + 0.5); if (t > 0.45 || t <= 0.0 || project(f.a.xyz).w < 1.0) { return NIL; }
  let h = hash(k + 21.0); let g = hash(k + 22.0); var q = vec2f(0.0); var to = vec2f(0.0);
  switch kind {
    case 0u: { let head = mix(-2.35, 2.35, 1.0 - pow(1.0 - min(1.0, t * 2.8), 3.0)); let a = max(-2.35, head - h * h * 1.1); q = vec2f(cos(a), sin(a)) * (0.80 + 0.17 * g); to = vec2f(-sin(a), cos(a)) * 0.16 + q * 0.10; }
    case 1u: { q = way * (1.0 - pow(1.0 - t, 3.0)) * 0.93; to = q * 0.2; }
    case 2u, 9u: { q = vec2f(h * 1.6 - 0.8, (g - 0.5) * 0.4); to = vec2f(0.2, (g - 0.5) * 0.2); }
    case 7u, 11u, 14u: { q = way * 0.4 * h; to = way * 0.2; }
    case 10u: { q = vec2f((g - 0.5) * 0.4, h * 1.8 - 0.9); to = vec2f((g - 0.5) * 0.2, 0.2); }
    case 20u, 21u, 22u, 23u, 24u: { q = vec2f(h * 2.0 - 1.0, 0.0); to = vec2f(0.1, 0.0); }
    default: { return NIL; }
  }
  let at = seat(lay(f, q)).xy; let e = (seat(lay(f, q + to)).xy - at) * wide(); let r = hash(k + 8.1);
  return spark(at, e / max(length(e), 1e-4) * (0.12 + 0.95 * r * r) + way * (0.05 + 0.30 * g * g), mix(hueOf(max(f.d.rgb, vec3f(0.0))), vec3f(1.0, 0.93, 0.82), 0.35 * r) * (0.7 + 0.8 * r), 0.18 + 0.62 * hash(k + 9.0), k, 0.0);
}
/** 斬られた敵から、斬られた瞬間だけ */
fn fromFoe(k: f32, dt: f32, way: vec2f) -> Mote {
  let n = u.crowd.x; if (n < 0.5 || u.ward.z > 0.1 || hash(k + 5.1) > n * dt * 0.16) { return NIL; } let f = foes[u32(min(hash(k + 6.7) * n, n - 1.0))]; if (f.s.x < 0.5 || f.s.x > 1.5 || f.s.y > 0.14) { return NIL; }
  let p = f.p.xyz + vec3f(0.0, 0.9 * sizeOf(f.p.w), 0.0); let c = seat(p); let e = (seat(p + f.v.xyz * 0.05).xy - c.xy) * wide() * 20.0; let h = hash(k + 8.1); let r = sizeOf(f.p.w) * 0.35 * u.view.y * 0.5 / c.z;
  return spark(c.xy + way * r * hash(k + 1.3) / wide(), clamp(e * (0.3 + 0.5 * h), vec2f(-0.9), vec2f(0.9)) + way * (0.06 + 0.42 * h * h), mix(hueOf(u.tint.rgb + u.gem.rgb), vec3f(1.0, 0.85, 0.6), 0.4 * h) * (0.8 + 0.8 * h), 0.2 + 0.55 * hash(k + 9.0), k, 0.0);
}
@compute @workgroup_size(64) fn floatC(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&motes)) { return; } let dt = step1(); var m = motes[id.x]; if (dt <= 0.0) { if (m.p.z > 0.0) { enlist(id.x); } return; } let k = f32(id.x) * 0.618 + fract(u.view.z * 7.13) * 91.0; let full = u.flow4.w; let a0 = hash(k + 6.3) * 6.2832; let way = vec2f(cos(a0), sin(a0));
  if (m.p.z <= 0.0) { let kin = id.x % 6u; var b = NIL;
    if (kin == 0u) { b = fromBody(k, dt, way); }
    else if (hash(k + 3.3) < full) { let at = vec2f(hash(k), hash(k + 3.7)); let d = textureSampleLevel(tb, smp, at, 0.0); let e = max(d.r, max(d.g, d.b)); if (hash(k + 5.1) * 3.0 < e * e * 8.0) { b = spark(at, textureSampleLevel(ta, smp, at, 0.0).xy, mix(hueOf(d.rgb), u.gem.rgb * 0.5, 0.2) * (0.35 + 0.6 * min(e, 1.5)), 0.7 + 1.9 * hash(k + 9.0), k, 0.0); } }
    else if (kin < 4u) { b = fromBlade(k, dt, way); } else { b = fromFoe(k, dt, way); }
    if (b.p.z > 0.0) { motes[id.x] = b; enlist(id.x); } return;
  }
  let f = textureSampleLevel(ta, smp, m.p.xy, 0.0).xy; let q = m.p.xy * wide() * 9.0 + vec2f(m.c.w * 3.0, u.view.z * 0.6); let e = 0.3; let eddy = vec2f(noise(q + vec2f(0.0, e)) - noise(q - vec2f(0.0, e)), noise(q - vec2f(e, 0.0)) - noise(q + vec2f(e, 0.0)));
  var v = mix(m.v.xy, f, 1.0 - exp(-dt * mix(2.6, 14.0, full))); v += (eddy * 2.6 + vec2f(0.0, select(0.22, -0.30, m.v.z > 0.5 || u.flow.y > 1.0))) * dt * (1.0 - full);
  v += way * step(1.0 - dt * 5.0, hash(k + 13.0)) * 0.22 * (1.0 - full); // ときどき、ぱちっと向きを変える
  let off = any(m.p.xy < vec2f(-0.02)) || any(m.p.xy > vec2f(1.02));
  let left = m.p.z - dt * select(1.0, 4.0, off); if (left > 0.0) { enlist(id.x); }
  motes[id.x] = Mote(vec4f(m.p.xy + (v * dt - walked()) / wide(), left, m.p.w), m.c, vec4f(v, m.v.zw));
}
struct Dot { @builtin(position) p: vec4f, @location(0) q: vec2f, @location(1) c: vec3f };
@vertex fn moteV(@builtin(vertex_index) v: u32, @builtin(instance_index) n: u32) -> Dot {
  var o: Dot; let m = seen[listed[n]]; let q = CORNER[v] * 2.0 - 1.0; let a = m.p.z / m.p.w; let sp = length(m.v.xy); let d = select(vec2f(1.0, 0.0), m.v.xy / max(sp, 1e-4), sp > 1e-3);
  let r = (0.0009 + 0.0013 * m.c.w * m.c.w) * (1.0 + 1.1 * u.flow4.w) * mix(0.45 + 0.75 * a, 1.0, u.flow4.w); let at = m.p.xy + (d * q.x * (r + min(sp * 0.009, 0.014)) + vec2f(-d.y, d.x) * q.y * r) / wide();
  let wink = 0.35 + 1.5 * step(0.55, hash(floor(u.view.z * 22.0) * 0.37 + m.c.w * 91.0)); let shine = mix(min(1.0, (1.0 - a) * 12.0) * a * wink * 1.3, sin(a * 3.14159) * (0.7 + 0.8 * step(0.8, fract(m.c.w * 7.0 + u.view.z * 2.0))), u.flow4.w); // 生まれてすぐ光り、またたきながら消える
  o.p = vec4f(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0); o.q = q; o.c = m.c.rgb * shine * (1.0 - 0.95 * u.mind.x) * u.flow2.w * u.flow4.z; return o; }
@fragment fn moteF(i: Dot) -> @location(0) vec4f { let k = max(0.0, 1.0 - dot(i.q, i.q)); return vec4f(i.c * k * 1.5, 0.0); }
