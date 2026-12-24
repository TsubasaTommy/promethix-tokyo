/**
 * 石積み・石畳・板・漆喰などの素材。画像は使わず、読み込み時に GPU で1度だけ描いて、配列のテクスチャに入れる。
 * 1枚が2m四方で、くり返しても継ぎ目が出ない。RG = 面の傾き、B = 明るさ、A = ざらつき。並びは mesh.ts の M。
 */
export const LAYERS = 10;

export const MATERIAL_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform int uLayer;
float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float vn(vec2 p, float n) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, n), b = mod(i + 1.0, n);
  return mix(mix(h1(a), h1(vec2(b.x, a.y)), f.x), mix(h1(vec2(a.x, b.y)), h1(b), f.x), f.y);
}
float fbm(vec2 p, float n) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { s += a * vn(p, n); p = p * 2.0 + 17.0; n *= 2.0; a *= 0.5; }
  return s;
}
/* ひび。いちばん近い2点からの距離の差 */
float crack(vec2 p, float n) {
  vec2 i = floor(p), f = fract(p);
  float a = 9.0, b = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y);
    vec2 c = mod(i + g, n);
    float d = length(g + vec2(h1(c), h1(c + 41.0)) - f);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return b - a;
}
/* 高さ。tone と rough も返す */
float relief(vec2 uv, out float tone, out float rough) {
  float fine = fbm(uv * 32.0, 32.0), mid = fbm(uv * 8.0 + 3.0, 8.0), wide = fbm(uv * 3.0 + 9.0, 3.0);
  tone = 0.5; rough = 0.8;
  if (uLayer == 0) {
    float row = floor(uv.y * 5.0);
    float shift = h1(vec2(row, 3.0));
    /* 石の長さをそろえない（目地の位置を、段ごとにずらす） */
    float x = uv.x * 3.0 + shift;
    x += 0.22 * sin(x * 2.0944 + row * 2.3);
    float col = floor(x);
    vec2 id = vec2(mod(col, 3.0), row);
    vec2 f = vec2(fract(x), fract(uv.y * 5.0));
    vec2 e = min(f, 1.0 - f) * vec2(1.0 / 3.0, 0.2) + (mid - 0.5) * 0.012;
    float edge = smoothstep(0.004, 0.022, min(e.x, e.y));
    float chip = smoothstep(0.56, 0.74, fbm(uv * 9.0 + 31.0, 9.0));
    tone = mix(0.3, 0.52 + 0.13 * (h1(id + 7.0) - 0.5) + 0.5 * (mid - 0.5) + 0.26 * (fine - 0.5), edge) * (0.62 + 0.72 * wide);
    rough = mix(0.96, 0.62 + 0.3 * fine, edge);
    return edge * (0.6 + 0.24 * h1(id)) + 0.2 * mid + 0.13 * fine - 0.22 * chip * edge;
  }
  if (uLayer == 1) {
    vec2 g = uv * 2.0;
    float row = floor(g.y);
    float x = g.x + 0.5 * mod(row, 2.0);
    vec2 id = vec2(mod(floor(x), 2.0), row);
    vec2 f = vec2(fract(x), fract(g.y));
    vec2 e = min(f, 1.0 - f) + (mid - 0.5) * 0.02;
    float edge = smoothstep(0.006, 0.03, min(e.x, e.y));
    float worn = fbm(uv * 4.0 + 5.0, 4.0);
    float split = smoothstep(0.0, 0.03, crack(uv * 3.0, 3.0) + 0.02 * fine) ;
    tone = mix(0.2, 0.47 + 0.13 * (h1(id + 3.0) - 0.5) + 0.36 * (mid - 0.5) + 0.12 * (fine - 0.5), edge) * mix(0.7, 1.0, split) * (0.75 + 0.5 * worn);
    rough = mix(0.9, 0.34 + 0.5 * worn + 0.14 * fine, edge);
    return edge * (0.5 + 0.14 * h1(id)) + 0.16 * worn + 0.07 * fine + 0.12 * split;
  }
  if (uLayer == 2) {
    float n = 8.0;
    float row = floor(uv.y * n);
    float f = fract(uv.y * n);
    float r = h1(vec2(row, 11.0));
    float joint = abs(fract(uv.x + r) - 0.5);
    float edge = smoothstep(0.01, 0.07, min(f, 1.0 - f)) * smoothstep(0.0015, 0.006, joint);
    float grain = fbm(vec2(uv.x * 4.0 + r * 4.0, uv.y * 64.0), 64.0);
    float ring = 0.5 + 0.5 * sin((uv.y * n + 0.35 * vn(vec2(uv.x * 4.0 + floor(r * 9.0), row), 8.0)) * 38.0 + r * 9.0);
    tone = mix(0.1, 0.4 + 0.3 * (r - 0.5) + 0.42 * (grain - 0.5) + 0.12 * ring, edge) * (0.74 + 0.5 * wide);
    rough = 0.62 + 0.3 * grain;
    return edge * (0.55 + 0.14 * r) + 0.3 * grain + 0.05 * ring;
  }
  if (uLayer == 3) {
    float c = crack(uv * 4.0 + 0.3 * mid, 4.0);
    float line = smoothstep(0.0, 0.035, c + 0.05 * (fine - 0.4));
    float gone = smoothstep(0.6, 0.66, fbm(uv * 4.0 + 13.0, 4.0));
    tone = (0.62 + 0.3 * (mid - 0.5) + 0.12 * (fine - 0.5)) * mix(0.62, 1.0, line) * mix(1.0, 0.5, gone) * (0.72 + 0.5 * wide);
    rough = 0.9;
    return 0.3 * mid + 0.12 * fine + 0.2 * line + 0.4 * (1.0 - gone);
  }
  if (uLayer == 4) {
    float pit = smoothstep(0.6, 0.8, fbm(uv * 16.0 + 7.0, 16.0));
    tone = 0.52 + 0.24 * (mid - 0.5) + 0.3 * (fine - 0.5) + 0.22 * (wide - 0.5) - 0.12 * pit;
    rough = 0.6 + 0.25 * fine;
    return 0.16 * mid + 0.1 * fine - 0.14 * pit;
  }
  if (uLayer == 5) {
    float rust = smoothstep(0.42, 0.66, mid);
    tone = 0.5 + 0.3 * (fine - 0.5) - 0.2 * rust;
    rough = 0.28 + 0.4 * rust + 0.12 * fine;
    return 0.12 * mid * rust + 0.05 * fine;
  }
  if (uLayer == 6) {
    float weave = sin(uv.x * 6.2832 * 128.0) * sin(uv.y * 6.2832 * 128.0);
    float fold = vn(vec2(uv.x * 8.0, uv.y * 2.0), 8.0);
    tone = 0.5 + 0.06 * weave + 0.24 * (mid - 0.5) + 0.2 * (fold - 0.5);
    rough = 0.95;
    return 0.03 * weave + 0.25 * fold + 0.1 * mid;
  }
  if (uLayer == 7) {
    float r = 1.0 - abs(fbm(uv * 4.0, 4.0) * 2.0 - 1.0);
    tone = 0.42 + 0.4 * (mid - 0.5) + 0.2 * (fine - 0.5);
    rough = 0.88;
    return 0.8 * r + 0.3 * mid + 0.14 * fine;
  }
  if (uLayer == 8) {
    float row = floor(uv.y * 8.0);
    float x = uv.x * 6.0 + 0.5 * mod(row, 2.0);
    vec2 id = vec2(mod(floor(x), 6.0), row);
    vec2 f = vec2(fract(x), fract(uv.y * 8.0));
    float edge = smoothstep(0.0, 0.08, min(f.x, 1.0 - f.x)) * smoothstep(0.0, 0.12, f.y);
    tone = (0.5 + 0.4 * (h1(id) - 0.5) + 0.3 * (mid - 0.5)) * mix(0.35, 1.0, edge);
    rough = 0.55 + 0.3 * fine;
    return edge * (1.0 - 0.65 * f.y + 0.2 * h1(id + 5.0)) + 0.08 * fine;
  }
  float wave = sin((uv.y * 7.0 + 0.5 * fbm(uv * 3.0, 3.0)) * 6.2832);
  tone = 0.56 + 0.12 * wave * 0.5 + 0.2 * (fine - 0.5) + 0.2 * (wide - 0.5);
  rough = 0.94;
  return 0.12 * wave + 0.1 * fine;
}
void main() {
  float t, r, a, b;
  float e = 1.0 / 512.0;
  float h = relief(vUv, t, r);
  float hx = relief(vUv + vec2(e, 0.0), a, b), hy = relief(vUv + vec2(0.0, e), a, b);
  vec2 g = clamp((vec2(hx, hy) - h) * 9.0, -1.0, 1.0);
  o = vec4(0.5 - 0.5 * g, clamp(t, 0.0, 1.0), clamp(r, 0.05, 1.0));
}`;
