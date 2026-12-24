/**
 * シェーダーを WGSL で1つだけ書き、GLSL ES 3.00 にも直して、WebGPU と WebGL2 の両方で使うための部品。
 *
 * layers.ts / journey.ts / post.ts の *_CORE では次を守る（toGlsl() が直せる範囲）:
 *   - 変数の型をかならず書く（let x: f32 = …）
 *   - select・行列・構造体・ポインタを使わない（どちらかを選ぶときは mix と step か、if で書く）
 *   - uniform は名前で読む（S_sea.x、J_moon.y）。並びは frame.ts の S / J。番号で読むときは at(i)
 *   - 粒の層は、色を gCol（rgb と不透明度）に書き、位置と大きさを戻り値にする。gDisc を 1 に近づけると、にじむ点がレンズのボケの玉になる
 *   - 前置き（HEAD）・表 datum()・画像の読み方だけは、描画側（webgpu.ts / webgl2.ts）が言語ごとに用意する
 */

import { FRAME_VEC4, J, S } from './frame';

const TYPE: Record<string, string> = {
  f32: 'float', i32: 'int', u32: 'uint', bool: 'bool',
  vec2f: 'vec2', vec3f: 'vec3', vec4f: 'vec4', vec2i: 'ivec2', vec3i: 'ivec3', vec2u: 'uvec2',
};
const type = (t: string) => t.trim().replace(/^\w+/, (n) => TYPE[n] ?? n);

/** S_名前 / J_名前 を uniform の番号に直す。知らない名前は書き間違いなので止める */
function uniforms(src: string): string {
  return src.replace(/\b([SJ])_(\w+)/g, (whole, group: 'S' | 'J', name: string) => {
    const index = (group === 'S' ? S : J)[name as never] as number | undefined;
    if (index === undefined) throw new Error(`[stage] uniform ${whole} はありません`);
    return `SU[${index}]`;
  });
}

/** 型を書いた WGSL の関数を GLSL にする（この章のシェーダーで使う範囲だけ） */
function toGlsl(src: string): string {
  return src
    .replace(/array<(\w+), (\d+)>/g, (_, t, n) => `${type(t)}[${n}]`)
    .replace(/fn (\w+)\(([^)]*)\)(?: -> (\w+))?/g, (_, name, args: string, ret?: string) =>
      `${ret ? type(ret) : 'void'} ${name}(${args.replace(/(\w+): (\w+)/g, (__, n, t) => `${type(t)} ${n}`)})`)
    .replace(/\bconst (\w+): ([\w[\]]+) =/g, (_, n, t) => `const ${type(t)} ${n} =`)
    .replace(/\b(?:let|var) (\w+): ([\w[\]]+)/g, (_, n, t) => `${type(t)} ${n}`)
    .replace(/\b(vec[234][fiu]|f32|i32|u32)\(/g, (_, t) => `${type(t)}(`)
    .replace(/\batan2\(/g, 'atan(');
}

export const wgsl = uniforms;
export const glsl = (src: string) => toGlsl(uniforms(src));

/* ── 言語ごとの前置き ── */
const HASH = /* wgsl */ `
const PI: f32 = 3.14159265;
const TAU: f32 = 6.28318531;
fn hash(n: u32) -> f32 {
  var x: u32 = n * 747796405u + 2891336453u;
  x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u;
  x = (x >> 22u) ^ x;
  return f32(x) / 4294967295.0;
}
`;
export const WGSL_HEAD = /* wgsl */ `
@group(0) @binding(0) var<uniform> SU: array<vec4f, ${FRAME_VEC4}>;
fn at(i: i32) -> vec4f { return SU[i]; }
${HASH}
`;
export const GLSL_HEAD = /* glsl */ `
layout(std140) uniform Frame { vec4 SU[${FRAME_VEC4}]; };
vec4 at(int i) { return SU[i]; }
${toGlsl(HASH)}
`;

/** 画面全体を覆う三角形。uv は左下が (0, 0) */
export const WGSL_FULL_VS = /* wgsl */ `
struct Full { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex
fn vs(@builtin(vertex_index) vi: u32) -> Full {
  let p = vec2f(f32((vi << 1u) & 2u) * 2.0 - 1.0, f32(vi & 2u) * 2.0 - 1.0);
  var o: Full;
  o.pos = vec4f(p, 0.0, 1.0);
  o.uv = p * 0.5 + 0.5;
  return o;
}
`;
export const GLSL_FULL_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2) * 2.0 - 1.0, float(gl_VertexID & 2) * 2.0 - 1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

/**
 * 粒の層の包み。層の関数 name(番号) は「中心（画面の割合。左下が 0,0）と、幅・高さ（CSS px）」を返し、色を gCol に書く。
 * どの層も乗算済みアルファで重ねる: 不透明度を 0 にして出せば加算（光る粒）、そのまま出せば上塗り（ink = 船や絵の粒）になる
 */
export const wgslQuads = (core: string, name: string, ink: boolean) => /* wgsl */ `
var<private> gCol: vec4f;
var<private> gDisc: f32;
${uniforms(core)}
struct Quad { @builtin(position) pos: vec4f, @location(0) uv: vec3f, @location(1) @interpolate(flat) col: vec4f }
@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Quad {
  var o: Quad;
  gCol = vec4f(0.0);
  let p = ${name}(ii);
  let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32((vi >> 1u) & 1u) * 2.0 - 1.0);
  // 見えない粒は画面の外へ捨てる
  o.pos = mix(vec4f(2.0, 2.0, 0.0, 1.0), vec4f(p.xy * 2.0 - 1.0 + corner * p.zw / SU[${S.view}].xy, 0.0, 1.0), step(0.002, gCol.w));
  o.uv = vec3f(corner, gDisc);
  o.col = gCol;
  return o;
}
@fragment
fn fs(in: Quad) -> @location(0) vec4f {
  ${ink
    ? 'let m = smoothstep(1.0, 0.4, length(in.uv.xy)) * in.col.a;\n  return vec4f(in.col.rgb * m, m);'
    : 'let r = length(in.uv.xy);\n  let m = smoothstep(1.0, 0.0, r);\n  return vec4f(in.col.rgb * in.col.a * mix(m * m, smoothstep(1.0, 0.8, r) * (0.3 + 0.2 * r * r), in.uv.z), 0.0);'}
}
`;
export const glslQuads = (core: string, name: string, ink: boolean): { vs: string; fs: string } => ({
  vs: /* glsl */ `
uniform uint uFirst;
vec4 gCol;
float gDisc;
${glsl(core)}
out vec3 vUv;
flat out vec4 vCol;
void main() {
  gCol = vec4(0.0);
  gDisc = 0.0;
  vec4 p = ${name}(uFirst + uint(gl_InstanceID));
  vec2 corner = vec2(float(gl_VertexID & 1) * 2.0 - 1.0, float((gl_VertexID >> 1) & 1) * 2.0 - 1.0);
  gl_Position = gCol.w < 0.002 ? vec4(2.0, 2.0, 0.0, 1.0) : vec4(p.xy * 2.0 - 1.0 + corner * p.zw / SU[${S.view}].xy, 0.0, 1.0);
  vUv = vec3(corner, gDisc);
  vCol = gCol;
}
`,
  fs: /* glsl */ `
in vec3 vUv;
flat in vec4 vCol;
out vec4 o;
void main() {
  ${ink
    ? 'float m = smoothstep(1.0, 0.4, length(vUv.xy)) * vCol.a;\n  o = vec4(vCol.rgb * m, m);'
    : 'float r = length(vUv.xy);\n  float m = smoothstep(1.0, 0.0, r);\n  o = vec4(vCol.rgb * vCol.a * mix(m * m, smoothstep(1.0, 0.8, r) * (0.3 + 0.2 * r * r), vUv.z), 0.0);'}
}
`,
});

/**
 * 絵を貼る層の包み。層の関数 name(番号, 角) は、角（0〜1。左上が 0,0）の「位置（画面の割合）と、画像の中の位置」を返し、
 * 掛ける色と不透明度を gCol、読む段（ミップ）と読み方を gFx に書く。1画素の色は nameInk() が決める
 */
export const wgslPrints = (core: string, name: string) => /* wgsl */ `
var<private> gCol: vec4f;
var<private> gFx: vec4f;
${uniforms(core)}
struct Print { @builtin(position) pos: vec4f, @location(0) uv: vec4f, @location(1) @interpolate(flat) col: vec4f, @location(2) @interpolate(flat) fx: vec4f }
@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Print {
  var o: Print;
  let r = ${name}(ii, vec2f(f32(vi & 1u), f32((vi >> 1u) & 1u)));
  o.pos = vec4f(r.xy * 2.0 - 1.0, 0.0, 1.0);
  o.uv = vec4f(r.zw, r.xy);
  o.col = gCol;
  o.fx = gFx;
  return o;
}
@fragment
fn fs(in: Print) -> @location(0) vec4f { return ${name}Ink(in.uv, in.col, in.fx); }
`;
export const glslPrints = (core: string, name: string): { vs: string; fs: string } => ({
  vs: /* glsl */ `
uniform uint uFirst;
vec4 gCol;
vec4 gFx;
${glsl(core)}
out vec4 vUv;
flat out vec4 vCol;
flat out vec4 vFx;
void main() {
  vec4 r = ${name}(uFirst + uint(gl_InstanceID), vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)));
  gl_Position = vec4(r.xy * 2.0 - 1.0, 0.0, 1.0);
  vUv = vec4(r.zw, r.xy);
  vCol = gCol;
  vFx = gFx;
}
`,
  fs: /* glsl */ `
vec4 gCol;
vec4 gFx;
${glsl(core)}
in vec4 vUv;
flat in vec4 vCol;
flat in vec4 vFx;
out vec4 o;
void main() { o = ${name}Ink(vUv, vCol, vFx); }
`,
});
