/**
 * 旅の終わり。雲を抜けた先の海と、その向こうに見えてくる東京の街明かり、夜明けの空と日の出。
 *
 *   - dawnSky() … 夜明けの空。太陽の光が大気（空気・もや・オゾン）で散る様子を、視線に沿って足し合わせる。
 *     青い薄明から茜色、日の出の金色までの移り変わりは、太陽の高さ（S_dawn.z）だけで決まる。
 *     うろこ雲は、その高さに届いた太陽の光で下から染まる。なめらかな絵なので、雲海と同じ半分の解像度で描く
 *   - ocean() … 海と街。波を立体として追い、反射した向きの空の色を dawnSky() の絵から拾う。
 *     街（city()）も同じ式で水面に映る
 *
 * 書き方の決まりは shader.ts の冒頭。長さの単位は、空が km、海が m。
 */

import { DROPS, S, SHELLS } from './frame';

const SUN = /* wgsl */ `
fn viewRay(uv: vec2f) -> vec3f {
  return normalize(vec3f((uv.x - 0.5) * S_view.w / S_right.w, (uv.y - S_sea.x) / S_right.w, 1.0));
}
fn sunRay() -> vec3f {
  return vec3f(sin(S_dawn.y) * cos(S_dawn.z), sin(S_dawn.z), cos(S_dawn.y) * cos(S_dawn.z));
}
`;

export const DAWN_CORE = /* wgsl */ `
${SUN}
const GROUND: f32 = 6371.0;
// 高さ r（地球の中心から）から向き mu（天頂 = 1）へ抜けるまでに通る空気の量。big はその空気の厚みの目安
fn airAlong(big: f32, r: f32, mu: f32) -> f32 {
  let x: f32 = r / big;
  let c: f32 = sqrt(x * 1.5708);
  let here: f32 = exp((GROUND - r) / big);
  let near: f32 = here * c / ((c - 1.0) * abs(mu) + 1.0);
  if (mu >= 0.0) { return big * near; }
  let low: f32 = r * sqrt(max(1.0 - mu * mu, 0.0));
  return big * (2.0 * sqrt(low / big * 1.5708) * exp(min((GROUND - low) / big, 12.0)) - near);
}
// 高さ r の場所に届く太陽の色。地球の影の中では 0 に近づく
fn sunlight(r: f32, mu: f32) -> vec3f {
  let low: f32 = r * sqrt(max(1.0 - mu * mu, 0.0));
  let shell: f32 = GROUND + 25.0;
  let slant: f32 = 15.0 / sqrt(max(1.0 - low * low / (shell * shell), 0.006));
  var ozone: f32 = slant * smoothstep(-0.02, 0.02, mu);
  if (mu < 0.02) { ozone += 2.0 * slant * (1.0 - smoothstep(-0.02, 0.02, mu)); }
  let tau: vec3f = vec3f(0.0058, 0.0135, 0.0331) * airAlong(8.0, r, mu)
    + vec3f(0.0052) * airAlong(1.2, r, mu) + vec3f(0.00065, 0.00188, 0.000085) * ozone;
  return exp(-min(tau, vec3f(40.0)));
}
fn sheet(p: vec2f) -> f32 {
  let wide: vec3f = noise3(vec3f(p.x * 0.0042, 0.13, p.y * 0.0068));
  let mid: vec3f = noise3(vec3f(p.x * 0.017 + wide.y * 0.2, 0.4, p.y * 0.029));
  let fine: vec3f = noise3(vec3f(p.x * 0.052, 0.7, p.y * 0.085 + wide.x * 0.3));
  return smoothstep(0.02, 0.5, wide.x * 1.0 + mid.y * 0.4 + fine.y * 0.44 + fine.z * 0.16 - 0.9);
}
fn dawnSky(uv: vec2f, dither: f32) -> vec4f {
  if (uv.y < S_sea.x - 0.03) { return vec4f(0.0); }
  var d: vec3f = viewRay(uv);
  d = normalize(vec3f(d.x, max(d.y, 0.0015), d.z));
  let s: vec3f = sunRay();
  let c: f32 = dot(d, s);
  let r0: f32 = GROUND + 0.02;
  let b: f32 = r0 * d.y;
  let far: f32 = sqrt(b * b + 2.0 * r0 * 70.0 + 4900.0) - b;
  let rayleigh: f32 = 0.0597 * (1.0 + c * c);
  let haze: f32 = 0.0796 * 0.42 / pow(1.58 - 1.52 * c, 1.5);
  // 2度目の散乱ぶん。影に入った低い空にも、上の明るい空から青い光が回り込む
  let around: vec3f = vec3f(0.0032, 0.0069, 0.0126) * exp(min(S_dawn.z, 0.035) * 35.5);
  var clear: vec3f = vec3f(1.0);
  var sum: vec3f = vec3f(0.0);
  for (var i: i32 = 0; i < 16; i++) {
    let k: f32 = (f32(i) + 0.46 + 0.08 * dither) / 16.0;
    let t: f32 = far * k * k;
    let dt: f32 = far * 2.0 * k / 16.0;
    let r: f32 = sqrt(r0 * r0 + t * t + 2.0 * r0 * t * d.y);
    let mu: f32 = (r0 * s.y + t * c) / r;
    let air: vec3f = vec3f(0.0058, 0.0135, 0.0331) * exp((GROUND - r) / 8.0);
    let dust: f32 = 0.0047 * exp((GROUND - r) / 1.2);
    let here: vec3f = sunlight(r, mu);
    sum += clear * (here * (air * rayleigh + dust * haze) + around * (air + vec3f(dust))) * dt;
    clear *= exp(-(air + vec3f(dust * 1.1)) * dt);
  }
  let gain: f32 = S_dawn.w;
  var light: vec3f = sum * gain;
  // うろこ雲（高さ 7.5km）。地平線の近くは細かすぎるので、霞に溶かす
  let up: f32 = GROUND + 7.5;
  let tc: f32 = sqrt(b * b + up * up - r0 * r0) - b;
  let show: f32 = smoothstep(0.02, 0.12, d.y);
  if (show > 0.0) {
    let p: vec2f = d.xz * tc + vec2f(S_view.z * 0.05, S_view.z * 0.03);
    let a: f32 = sheet(p);
    if (a > 0.004) {
      let mu: f32 = (r0 * s.y + tc * c) / up;
      let edge: f32 = clamp(a - sheet(p + normalize(s.xz) * 2.6) + 0.35, 0.0, 1.0);
      let glow: f32 = 0.35 + 2.4 * pow(max(c, 0.0), 9.0);
      let lit: vec3f = sunlight(up, mu) * (0.016 + 0.07 * edge) * glow * gain;
      light = mix(light, light * 0.5 + lit, a * show * 0.9);
    }
  }
  // 水平線のそばの、横に長い雲の帯。影の側は夜の紫、縁だけが朝日を受ける
  let el: f32 = d.y / max(d.z, 0.2);
  let across: f32 = d.x / max(d.z, 0.2);
  let bar: vec3f = noise3(vec3f(across * 0.21 + S_view.z * 0.0006, el * 4.6, 0.62));
  let rag: vec3f = noise3(vec3f(across * 0.9, el * 13.0, 0.2));
  let shred: vec3f = noise3(vec3f(across * 2.6, el * 21.0, 0.9));
  let bank: f32 = smoothstep(0.5, 0.74, bar.x * 0.62 + rag.y * 0.3 + shred.y * 0.24 - abs(el - 0.085) * 1.5) * smoothstep(0.012, 0.03, el);
  let rim: f32 = bank * (1.0 - bank) * 4.0;
  light = light * (1.0 - bank * 0.46) + sunlight(GROUND + 2.5, s.y + 0.02) * rim * 0.05 * gain * pow(max(c, 0.0), 14.0);
  var tone: vec3f = 1.0 - exp(-light);
  tone = max(mix(vec3f(dot(tone, vec3f(0.3, 0.5, 0.2))), tone, 1.42), vec3f(0.0));
  tone = tone * (0.55 + 0.45 * tone);
  let over: f32 = smoothstep(0.0, 0.16, dot(tone, vec3f(0.3, 0.5, 0.2)));
  return vec4f(tone, over) * S_dawn.x;
}
`;

/** 夜明けの空を、夜空の上に重ねる。太陽の円盤だけは細かいので、ここで描く */
export const DAWN = /* wgsl */ `
${SUN}
fn dawn(uv: vec2f) -> vec4f {
  if (uv.y < S_sea.x - 0.004) { return vec4f(0.0); }
  let c: vec4f = cloudTex(uv);
  var col: vec3f = c.xyz;
  if (S_sea.y > 0.001) {
    let at0: vec2f = vec2f(S_sea.z, S_sea.w);
    let d: vec2f = (uv - at0) * vec2f(S_view.w, 1.08);
    let r: f32 = length(d);
    let disc: f32 = 1.0 - smoothstep(0.0265, 0.0285, r);
    let low: f32 = 1.0 - smoothstep(0.0, 0.07, uv.y - S_sea.x);
    col += mix(vec3f(3.0, 1.9, 0.8), vec3f(2.6, 0.95, 0.24), low) * disc;
    // 目を細めたときの、横に走る光
    let y: f32 = uv.y - max(S_sea.w, S_sea.x + 0.002);
    col += vec3f(1.0, 0.46, 0.14) * (exp(-y * y * 26000.0) * exp(-abs(d.x) * 4.2) * 0.35 + exp(-r * 9.0) * 0.5) * S_sea.y;
  }
  return vec4f(col * smoothstep(S_sea.x - 0.002, S_sea.x + 0.001, uv.y), c.w);
}
`;

const CITY = /* wgsl */ `
fn bump(x: f32, at0: f32, w: f32) -> f32 { let d: f32 = (x - at0) / w; return exp(-d * d); }
// 塔の太さの半分。y は 0（根元）〜1（先）
fn spire(y: f32) -> f32 {
  let shaft: f32 = mix(0.062, 0.028, smoothstep(0.0, 0.62, y));
  let decks: f32 = 0.028 * bump(y, 0.56, 0.022) + 0.018 * bump(y, 0.71, 0.016);
  return (shaft + decks) * (1.0 - smoothstep(0.76, 0.8, y)) + 0.009 * step(y, 1.0);
}
fn lattice(y: f32) -> f32 {
  let r: f32 = max(1.0 - y, 0.0);
  return 0.012 + 0.2 * r * r * r + 0.035 * bump(y, 0.46, 0.03);
}
fn cut(reach: f32, x: f32, px: f32) -> f32 { return clamp((reach - abs(x)) / px + 0.5, 0.0, 1.0); }
// 東京湾の岸。q は街の中心からの距離（画面の高さの割合）。戻り値は色と、奥の空を隠す度合い
fn city(q0: vec2f, soft: f32, fog: vec3f) -> vec4f {
  let z: f32 = S_city.y;
  let q: vec2f = q0 / z;
  let px: f32 = max(1.0 / J_misc.w, soft) / z;
  if (q.y > 0.09 || q.y < 0.0) { return vec4f(0.0); }
  let lamp: f32 = S_city.z;
  var glow: vec3f = vec3f(0.0);
  // 岸はどこまでも続く。東（右）は房総の低い丘
  let hill: f32 = 0.0022 + 0.007 * smoothstep(0.3, 0.9, q.x) * (0.5 + noise3(vec3f(q.x * 0.35, 0.2, 0.5)).x);
  var body: f32 = clamp((hill - q.y) / px + 0.5, 0.0, 1.0);
  for (var k: i32 = 0; k < 3; k++) {
    let f: f32 = f32(k);
    let w: f32 = 0.0052 + 0.0017 * f;
    let x: f32 = q.x + f * 0.0021;
    let id: f32 = floor(x / w);
    let n: u32 = u32(id + 4000.0) * 3u + u32(k) * 9176u;
    // 新宿・丸の内・湾岸の3つの山
    let tall: f32 = 0.0045 * exp(-x * x * 26.0) + 0.03 * bump(x, -0.115, 0.03) + 0.034 * bump(x, 0.0, 0.042) + 0.02 * bump(x, 0.13, 0.05);
    let r: f32 = hash(n);
    let high: f32 = tall * (0.3 + 0.75 * r * r) * (1.0 - 0.16 * f) * (1.0 - smoothstep(0.32, 0.52, abs(x)) * 0.75);
    let u: f32 = fract(x / w);
    let side: f32 = 0.5 - 0.09 - 0.16 * hash(n + 1u);
    let b: f32 = cut(side * w, (u - 0.5) * w, px) * clamp((high - q.y) / px + 0.5, 0.0, 1.0);
    body = max(body, b);
    if (high < 0.002) { continue; }
    // 窓の明かり。細かすぎるときは平らな明るさにする
    let cell: vec2f = vec2f(0.00125, 0.0017);
    let g: vec2f = floor(vec2f(x, q.y) / cell);
    let m: vec2f = fract(vec2f(x, q.y) / cell);
    let h: f32 = hash(u32(g.x + 4000.0) * 7919u + u32(g.y) * 104729u + u32(k) * 31u);
    let pane: f32 = smoothstep(0.08, 0.3, m.x) * smoothstep(0.95, 0.7, m.x) * smoothstep(0.1, 0.3, m.y) * smoothstep(0.95, 0.65, m.y);
    let crisp: f32 = smoothstep(0.0011, 0.0004, px);
    let on: f32 = mix(0.16, step(0.7, h) * pane, crisp);
    let warm: vec3f = mix(vec3f(1.0, 0.62, 0.3), vec3f(0.78, 0.88, 1.0), step(0.9, h) * crisp);
    glow += warm * on * b * (0.55 + 0.9 * hash(n + 2u)) * step(q.y, high - 0.0012);
    // 高い建物の、赤くゆっくり明滅する灯
    if (high > 0.021) {
      let t: vec2f = vec2f((u - 0.5) * w, q.y - high);
      let beat: f32 = pow(0.5 + 0.5 * sin(S_view.z * 2.1 + f * 0.4), 3.0);
      glow += vec3f(1.6, 0.1, 0.06) * exp(-dot(t, t) / (px * px * 1.3 + 0.0000004)) * (0.25 + beat) * min(1.0, 0.0016 / px);
    }
  }
  // 岸ぞいの街灯。中心を離れるほど、まばらになる
  let spot: f32 = floor(q.x * 420.0);
  let lone: f32 = hash(u32(spot + 9000.0));
  let far: f32 = smoothstep(0.08, 0.34, abs(q.x));
  let gap: vec2f = vec2f((fract(q.x * 420.0) - 0.5) / 420.0, q.y - 0.0014 - 0.0008 * hash(u32(spot + 700.0)));
  let wick: f32 = max(px * 0.8, 0.00045);
  glow += vec3f(1.0, 0.6, 0.28) * exp(-dot(gap, gap) / (wick * wick)) * step(mix(0.3, 0.86, far), lone) * mix(1.1, 0.5, far) * min(1.0, 0.0012 / px) * (1.0 - far * step(0.001, soft));
  let sx: f32 = q.x - 0.083;
  let sy: f32 = q.y / 0.082;
  let tree: f32 = cut(spire(sy) * 0.082 * 0.5, sx, px) * step(sy, 1.0);
  let tx: f32 = q.x + 0.052;
  let ty: f32 = q.y / 0.046;
  let tower: f32 = cut(lattice(ty) * 0.046 * 0.62, tx, px) * step(ty, 1.0);
  body = max(body, max(tree, tower));
  glow += vec3f(0.5, 0.75, 1.0) * tree * (0.16 + 0.8 * bump(sy, 0.56, 0.02) + 0.6 * bump(sy, 0.71, 0.014));
  glow += vec3f(1.0, 0.42, 0.12) * tower * (0.55 + 0.5 * bump(ty, 0.46, 0.04));
  // 根元は朝もやに沈む。遠いので、影も空の色に近づく
  let mist: f32 = 0.34 + 0.5 * exp(-q.y * 130.0);
  let shade: vec3f = mix(fog * vec3f(0.2, 0.22, 0.32) + vec3f(0.0015, 0.0025, 0.006), fog, mist * S_dawn.x);
  // 街の光が、低い空気をぼんやり染める
  let dome: f32 = exp(-q.y * 38.0) * exp(-q.x * q.x * 11.0) * 0.05;
  return vec4f(shade * body + (glow * 0.66 + vec3f(1.0, 0.56, 0.28) * dome) * lamp, body);
}
`;

/** 海。画面の小さい端末では、波を追う歩数と細かさを減らす */
export const ocean = (small: boolean) => /* wgsl */ `
${SUN}
${CITY}
const EYE: f32 = 2.7;
const DEEP: f32 = 0.95;
fn nightAt(y: f32) -> vec3f {
  return mix(S_bottom.xyz, S_top.xyz, smoothstep(0.0, 1.0, y)) + S_glow.xyz * pow(1.0 - clamp(y, 0.0, 1.0), 3.0) * 0.55;
}
fn skyAt(uv: vec2f) -> vec3f {
  let base: vec3f = nightAt(uv.y);
  if (S_dawn.x < 0.003) { return base; }
  let c: vec4f = cloudTex(clamp(uv, vec2f(0.004, S_sea.x + 0.004), vec2f(0.996, 0.99)));
  return base * (1.0 - c.w) + c.xyz;
}
// 波の高さ（0〜1）。向きの違う波を、大きいものから count 個重ねる。峰は鋭く、谷は平ら
fn waves(p0: vec2f, count: i32) -> f32 {
  var p: vec2f = p0;
  var turn: f32 = 0.4;
  var freq: f32 = 0.24;
  var speed: f32 = 1.05;
  var weight: f32 = 1.0;
  var sum: f32 = 0.0;
  var total: f32 = 0.0;
  for (var i: i32 = 0; i < count; i++) {
    let a: f32 = sin(turn) * 1.25;
    let dir: vec2f = vec2f(sin(a), cos(a));
    let x: f32 = dot(dir, p) * freq + S_view.z * speed + turn;
    let w: f32 = exp(sin(x) - 1.0);
    p -= dir * w * cos(x) * weight * 0.3;
    sum += w * weight;
    total += weight;
    weight *= 0.8;
    freq *= 1.22;
    speed *= 1.09;
    turn += 2.399;
  }
  return sum / total;
}
fn ripple(u: f32, v: f32) -> f32 {
  var sum: f32 = 0.0;
  for (var k: i32 = 0; k < ${DROPS}; k++) {
    let d: vec4f = at(${S.drops} + k);
    if (d.w <= 0.0) { break; }
    let deep: f32 = 0.14 + 0.86 * d.y;
    let r: f32 = length(vec2f((u - d.x) * S_view.w / deep, (v - d.y) * 2.6 / deep));
    let w: f32 = r - d.z * 0.34;
    sum += d.w * exp(-w * w * 260.0) * cos(w * 52.0) * exp(-d.z * 1.7);
  }
  return sum;
}
// 水面に散る小さな光の粒。遠くほど大きなます目に分け（1画素より細かくしない）、ますごとに違う拍子で瞬かせる
fn facets(p: vec2f, t: f32, shift: f32) -> f32 {
  let lod: vec2f = floor(log2(vec2f(t * 0.011, 0.02 + t * t * 0.0021)) + shift);
  let q: vec2f = p / exp2(lod) + shift * 7.3;
  let c: vec2f = floor(q);
  let n: u32 = u32(c.x + 40000.0) * 7919u + u32(c.y + 40000.0) * 104729u + u32(lod.x + 40.0) * 31u + u32(shift * 10.0);
  let h: f32 = hash(n);
  let d: vec2f = (fract(q) - 0.5 - (vec2f(hash(n + 1u), hash(n + 2u)) - 0.5) * 0.4) * vec2f(2.6, 3.4);
  let beat: f32 = pow(0.5 + 0.5 * sin(S_view.z * (1.1 + 2.6 * h) + h * 91.0), 14.0);
  return max(1.0 - dot(d, d), 0.0) * beat * (0.4 + 1.2 * hash(n + 3u));
}
fn glint(r: vec3f, l: vec3f, tight: f32) -> f32 { return pow(max(dot(r, l), 0.0), tight); }
fn ocean(uv: vec2f) -> vec4f {
  let h: f32 = S_sea.x;
  if (h < 0.002 || S_boat.z < 0.003) { return vec4f(0.0); }
  let q: vec2f = vec2f((uv.x - S_city.x) * S_view.w, uv.y - h);
  if (q.y > 0.09 * max(S_city.y, 0.3)) { return vec4f(0.0); }
  let land: f32 = step(0.01, S_city.y);
  if (q.y >= 0.0) {
    if (land < 0.5) { return vec4f(0.0); }
    return city(q, 0.0, skyAt(vec2f(uv.x, h + 0.012))) * S_boat.z;
  }
  let ray: vec3f = viewRay(uv);
  let down: f32 = max(-ray.y, 0.0004);
  // 波の頂の高さから底まで、視線を進めて最初に当たる所を探す
  let glide: vec2f = vec2f(0.0, S_glow.w * 420.0);
  // 夜の海は暗く、細かい波は見えないので、計算を減らす
  let lit0: f32 = step(0.003, S_dawn.x);
  let steps: i32 = i32(mix(6.0, ${small ? '7.0' : '11.0'}, lit0));
  let t0: f32 = (EYE - DEEP) / down;
  let t1: f32 = EYE / down;
  var t: f32 = mix(t0, t1, 0.62);
  if (t0 < 90.0) {
    var gap: f32 = 0.0;
    var step0: f32 = t0;
    t = t1;
    for (var i: i32 = 1; i <= steps; i++) {
      let tt: f32 = mix(t0, t1, f32(i) / f32(steps));
      let over: f32 = EYE - down * tt - waves(ray.xz * tt + glide, 4 + i32(lit0) * 2) * DEEP;
      if (over < 0.0) {
        t = mix(step0, tt, gap / max(gap - over, 0.0001));
        break;
      }
      gap = over;
      step0 = tt;
    }
  }
  let p: vec2f = ray.xz * t + glide;
  // 遠くの細かい波は1画素に収まらないので、傾きをならし、そのぶん光をにじませる
  let calm: f32 = smoothstep(6.0, 260.0, t);
  let count: i32 = i32(mix(mix(12.0, ${small ? '15.0' : '21.0'}, lit0), mix(6.0, 8.0, lit0), sqrt(calm)));
  // 水面を浅い角度で見るので、1画素が覆う範囲は奥行きの向きに長い。その幅で傾きを測って、ざらつきを消す
  let e: vec2f = vec2f(0.012 + t * 0.003, 0.012 + t * 0.004 + t * t * 0.0007);
  let mid: f32 = waves(p, count);
  let slope: vec2f = vec2f(waves(p + vec2f(e.x, 0.0), count) - mid, waves(p + vec2f(0.0, e.y), count) - mid) * DEEP / e;
  let deep0: f32 = pow(clamp(-q.y / h, 0.0, 1.0), 1.0 / 1.7);
  let rip: f32 = ripple(uv.x, deep0);
  let rip2: f32 = ripple(uv.x + 0.004, deep0);
  let flat0: f32 = mix(1.0, 0.16, sqrt(calm));
  let n: vec3f = normalize(vec3f(-(slope.x + (rip2 - rip) * 5.0) * flat0, 1.0, -(slope.y - rip * 0.5) * flat0));
  var r: vec3f = reflect(ray, n);
  r = normalize(vec3f(r.x, abs(r.y) + 0.004, r.z));
  let facing: f32 = clamp(dot(-ray, n), 0.0, 1.0);
  let mirror: f32 = 0.02 + 0.98 * pow(1.0 - facing, 5.0) * mix(1.0, 0.72, calm);
  // 映る空の色。向きを画面の場所に戻して拾う
  let up: vec2f = r.xy / max(r.z, 0.12) * S_right.w;
  let seen: vec2f = vec2f(0.5 + up.x / S_view.w, h + min(up.y, 1.0 - h));
  let above: vec3f = skyAt(seen);
  let glass: vec3f = skyAt(vec2f(uv.x, h + 0.25));
  var col: vec3f = above * mirror;
  // 水の中から返る色。朝日が差すと、波の頂が透ける
  let s: vec3f = sunRay();
  let thin: f32 = pow(max(mid - 0.22, 0.0), 1.5) * pow(max(dot(normalize(vec3f(ray.x, 0.0, ray.z)), normalize(vec3f(s.x, 0.0, s.z))), 0.0), 6.0);
  col += (vec3f(0.0012, 0.0045, 0.0085) + glass * vec3f(0.02, 0.055, 0.065)) * (1.0 - mirror) * (0.5 + mid);
  col += vec3f(0.55, 0.3, 0.13) * thin * S_sea.y * 0.5 * (1.0 - calm);
  // 街の明かりと影
  if (land > 0.5) {
    let m: vec4f = city(vec2f(q.x + (r.x - ray.x) * 0.18, clamp(-q.y * 0.42 + max(n.x + n.z, 0.0) * 0.02, 0.0002, 0.088)), 0.006, vec3f(0.0));
    col = col * (1.0 - m.w * 0.35 * mirror) + m.xyz * mirror * 1.6 * exp(q.y * 9.0);
  }
  // 太陽・月・船の灯・灯台のきらめき
  let tight: f32 = mix(900.0, 210.0, sqrt(calm));
  if (S_sea.y > 0.001) {
    let g: f32 = glint(r, s, tight * 1.5) + 0.07 * glint(r, s, tight * 0.12);
    col += vec3f(1.0, 0.46, 0.15) * g * 2.6 * exp(q.y * 4.5) * S_sea.y * smoothstep(-0.012, 0.03, S_dawn.z);
  }
  if (S_moon.z > 0.003) {
    // 高い月のきらめきは、正確には足もとの波にしか映らない。月の高さを視線の角度へ寄せて、水平線から手前まで続く光の道にする
    let m0: vec3f = viewRay(S_moon.xy);
    let m: vec3f = normalize(vec3f(m0.x, length(m0.xz) * min(mix(-ray.y, m0.y, 0.3), 0.16 - ray.y * 0.7), m0.z));
    let side: f32 = r.x / max(length(r.xz), 0.05) - m0.x / max(length(m0.xz), 0.05);
    let lane: f32 = exp(-side * side * mix(26.0, 90.0, sqrt(calm)));
    let body: f32 = (glint(r, m, mix(340.0, 90.0, sqrt(calm))) * 1.1 + 0.07 * glint(r, m, 12.0)) * lane;
    // 月のほうを向いた小さな波の面が、ひとつずつ瞬く
    let out0: f32 = ray.x / max(length(ray.xz), 0.05) - m0.x / max(length(m0.xz), 0.05);
    let spread: f32 = exp(-out0 * out0 * 46.0) * (1.0 - 0.65 * smoothstep(0.9, 1.15, S_moon.y)) * (0.25 + 1.5 * smoothstep(0.12, 0.5, mid));
    let g: f32 = body * 0.75 + (facets(p, t, 0.0) + facets(p, t, 0.5)) * spread * 1.5;
    col += vec3f(0.62, 0.74, 0.9) * g * 0.9 * S_moon.z * exp(q.y * S_moon.w) * (1.0 - S_dawn.x);
  }
  if (S_boat.y > 0.0) {
    let g: f32 = glint(normalize(vec3f(r.x, r.y * 0.3, r.z)), viewRay(vec2f(S_boat.x, h + 0.012)), 1500.0) * exp(q.y * 7.0);
    col += vec3f(1.0, 0.5, 0.17) * g * 0.7 * (1.0 - S_sea.y);
  }
  if (S_beam.z > 0.003) {
    let g: f32 = glint(normalize(vec3f(r.x, r.y * 0.2, r.z)), viewRay(vec2f(S_beam.x, h + 0.02)), 900.0);
    col += vec3f(1.0, 0.82, 0.55) * g * S_beam.z * (0.15 + pow(abs(cos(S_beam.y)), 40.0)) * exp(q.y * 3.0);
  }
  for (var k: i32 = 0; k < ${SHELLS}; k++) {
    let a: vec4f = at(${S.shells} + k * 2);
    let b: vec4f = at(${S.shells} + k * 2 + 1);
    if (b.w <= 0.0) { break; }
    if (a.z >= 0.0) {
      let l: vec3f = viewRay(a.xy);
      col += shellTint(b.x, a.z) * shellGlow(a.z) * b.w * a.w * (glint(r, l, 220.0) * 9.0 + glint(r, l, 28.0) * 1.1) * (0.04 + mirror);
    }
  }
  col += vec3f(0.5, 0.42, 0.32) * clamp(abs(rip) * 4.0, 0.0, 0.6) * 0.25;
  // 水平線のそばは空気に溶ける
  let air: f32 = 1.0 - exp(-t * 0.0011);
  col = mix(col, skyAt(vec2f(uv.x, h + 0.006)) * 0.8, air * 0.75);
  return vec4f(col, 1.0) * S_boat.z;
}
`;
