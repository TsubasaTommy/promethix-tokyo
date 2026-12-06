/// <reference types="@webgpu/types" />
/**
 * 火の核の流体シミュレーション（WebGPU のコンピュートシェーダー、3D の一様格子）。
 *
 * 格子の各セルは速度 (u, v, w) と温度 T を持つ。1フレームの手順:
 *   1. 粒子 → 格子: 形の粒が自分のいるセルに熱を積む（webgpu.ts のシミュレーションが原子加算で書く）
 *   2. advect   … 速度と温度を RK2 のセミラグランジュ法で移流し、熱源・冷却・浮力・ポインタ・クリックを加える
 *   3. vorticity / confine … 渦度を求め、渦の閉じ込め（vorticity confinement）で細かい渦を保つ
 *   4. divergence / jacobi / project … 圧力のポアソン方程式を Jacobi 法で解き、速度を非圧縮にする
 *      （project で温度を 3D テクスチャにも書き出し、描画側がレイマーチで炎の体を描く）
 * 炎の粒は次のフレームでこの速度場に乗って流れ、温度で色が決まる。
 *
 * 参考にした手法（コードは独自実装）:
 *   - J. Stam, "Stable Fluids" (SIGGRAPH 1999) … セミラグランジュ移流と圧力投影
 *   - R. Fedkiw, J. Stam, H. W. Jensen, "Visual Simulation of Smoke" (SIGGRAPH 2001) … 浮力と渦の閉じ込め
 *   - C. Horvath, W. Geiger, "Directable, High-Resolution Simulation of Fire on the GPU" (SIGGRAPH 2009)
 *     … 粒子が格子へ熱を積み、格子の流れで粒子を運ぶ構成
 *   - 冷却項 T -= c·(T/Tmax)^4 は A. Chan "Real-time fire" の解説による
 *
 * 格子はワールド座標に固定してある（形が画面上を移動すると、炎はその場に残って消えていく）。
 */

/** 格子の範囲と解像度 */
export interface Grid {
  min: [number, number, number];
  cell: number;
  dims: [number, number, number];
  /** 圧力の Jacobi 反復回数（偶数。結果が p0 に戻るように） */
  iterations: number;
}

/** 画面に映る範囲（z=0 で縦 ±3.15）と、形の配置（scene.ts の LAYOUT_*）を覆う箱 */
export function gridFor(small: boolean): Grid {
  const box = small
    ? { min: [-2.6, -4.2, -2.0] as [number, number, number], size: [5.2, 9.0, 4.0], cell: 0.16, iterations: 16 }
    : { min: [-6.4, -3.6, -2.4] as [number, number, number], size: [12.8, 7.8, 4.8], cell: 0.14, iterations: 20 };
  return {
    min: box.min,
    cell: box.cell,
    dims: box.size.map((s) => Math.ceil(s / box.cell)) as [number, number, number],
    iterations: box.iterations,
  };
}

/**
 * 格子を扱う WGSL の共通関数。Frame の grid0 = (min.xyz, cell)、grid1 = (nx, ny, nz, 熱源の係数)。
 * `trilinear(name, buf)` は vec4f の配列を三線形補間で読む関数を作る。
 */
export const GRID_WGSL = /* wgsl */ `
fn gDims() -> vec3i { return vec3i(F.grid1.xyz); }
fn gIdx(c: vec3i) -> u32 {
  let d = gDims();
  let q = clamp(c, vec3i(0), d - vec3i(1));
  return u32(q.x + d.x * (q.y + d.y * q.z));
}
fn gCoord(pw: vec3f) -> vec3f { return (pw - F.grid0.xyz) / F.grid0.w - 0.5; }
fn gInside(pw: vec3f) -> bool {
  let g = gCoord(pw);
  return all(g > vec3f(0.5)) && all(g < vec3f(gDims()) - 1.5);
}
`;

export const trilinear = (name: string, buf: string) => /* wgsl */ `
fn ${name}(pw: vec3f) -> vec4f {
  let d = gDims();
  let g = clamp(gCoord(pw), vec3f(0.0), vec3f(d - vec3i(1)));
  let a = vec3i(floor(g));
  let f = g - floor(g);
  let b = a + vec3i(1);
  let c000 = ${buf}[gIdx(a)];
  let c100 = ${buf}[gIdx(vec3i(b.x, a.y, a.z))];
  let c010 = ${buf}[gIdx(vec3i(a.x, b.y, a.z))];
  let c110 = ${buf}[gIdx(vec3i(b.x, b.y, a.z))];
  let c001 = ${buf}[gIdx(vec3i(a.x, a.y, b.z))];
  let c101 = ${buf}[gIdx(vec3i(b.x, a.y, b.z))];
  let c011 = ${buf}[gIdx(vec3i(a.x, b.y, b.z))];
  let c111 = ${buf}[gIdx(b)];
  return mix(
    mix(mix(c000, c100, f.x), mix(c010, c110, f.x), f.y),
    mix(mix(c001, c101, f.x), mix(c011, c111, f.x), f.y),
    f.z
  );
}
`;

/*
 * 炎の物理の係数（ワールド単位: 長さ = 形の半径がおよそ 1.5、時間 = 秒）。
 * 浮力・線形の冷却・渦の閉じ込め・ちらつき・渦巻き・外への流れ・風・減衰はシーンごとに変わるので、
 * webgpu.ts の MOODS から uniform（mood0〜mood3）で受け取る。ここにはシーンに依らない値だけを置く。
 */
const PHYS = {
  /** 冷却の4乗の項（熱いほど速く冷える） */
  coolQuartic: 1.2,
  /** 熱源の温度の上限 */
  maxSource: 1.3,
};

const FLUID_WGSL = (common: string) => /* wgsl */ `
${common}
${GRID_WGSL}
@group(0) @binding(1) var<storage, read_write> velA: array<vec4f>;  // xyz = 速度, w = 温度（確定した場）
@group(0) @binding(2) var<storage, read_write> velB: array<vec4f>;  // 作業用
@group(0) @binding(3) var<storage, read_write> p0: array<f32>;
@group(0) @binding(4) var<storage, read_write> p1: array<f32>;
@group(0) @binding(5) var<storage, read_write> divg: array<f32>;
@group(0) @binding(6) var<storage, read_write> vort: array<vec4f>;
@group(0) @binding(7) var<storage, read_write> heat: array<atomic<i32>>;
@group(0) @binding(8) var tempTex: texture_storage_3d<rgba16float, write>;

${trilinear('sampleA', 'velA')}

fn cellCount() -> u32 { let d = gDims(); return u32(d.x * d.y * d.z); }
fn cellOf(i: u32) -> vec3i {
  let d = gDims();
  let k = i32(i);
  return vec3i(k % d.x, (k / d.x) % d.y, k / (d.x * d.y));
}
fn worldOf(c: vec3i) -> vec3f { return F.grid0.xyz + (vec3f(c) + 0.5) * F.grid0.w; }
fn onEdge(c: vec3i) -> bool { return any(c == vec3i(0)) || any(c == gDims() - vec3i(1)); }

const EX = vec3i(1, 0, 0);
const EY = vec3i(0, 1, 0);
const EZ = vec3i(0, 0, 1);

@compute @workgroup_size(256)
fn advect(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= cellCount()) { return; }
  let c = cellOf(i);
  let pw = worldOf(c);
  let dt = F.params.z;

  // RK2（中点法）でさかのぼって、そこにあった速度と温度を持ってくる
  let v0 = velA[i].xyz;
  let vm = sampleA(pw - v0 * dt * 0.5).xyz;
  let s = sampleA(pw - vm * dt);
  var vel = s.xyz;
  var T = s.w;

  // 熱源: 形の粒がこのセルに積んだ熱（256 倍の固定小数）
  // 燃え方をノイズで揺らし、炎が舌のように分かれてちらつくようにする
  let h = f32(atomicExchange(&heat[i], 0)) / 256.0;
  let flicker = 1.0 - F.mood0.w + F.mood0.w * clamp(snoise(pw * 1.8 + vec3f(0.0, -F.skyTop.w * 1.6, F.skyTop.w * 0.4)) * 0.5 + 0.6, 0.0, 1.0);
  T = max(T, min(${PHYS.maxSource}, h * F.grid1.w) * flicker);

  // 動く熱源: 0 番は見せ場（flares.ts）、1 番以降は手で遊ぶ仕掛け（gimmicks.ts）。点または線分
  var lift = 0.0;
  for (var k = 0u; k < min(u32(F.world.x), EV_COUNT); k++) {
    let e = F.ev[k];
    if (e.shape.w <= 0.0) { continue; }
    let d = evDelta(e, pw);
    let r = length(d);
    let rad = e.pos.w;
    var w = exp(-(r * r) / (rad * rad));
    if (e.shape.y > 0.0) {
      // 衝撃波: 中心ではなく、広がっていく殻に注ぐ
      let q = (r - e.shape.y) / rad;
      w = exp(-q * q);
    }
    w *= e.shape.w;
    // 噴き出す流れ + 外向き（負なら吸い込み）+ 画面に垂直な軸のまわりの渦
    let dir = normalize(d + 1e-4);
    let jet = e.vel.xyz + dir * e.shape.x + cross(vec3f(0.0, 0.0, 1.0), dir) * e.spin.x;
    vel += (jet - vel) * min(1.0, w * dt * 12.0);
    T = max(T, e.vel.w * w);
    lift += e.shape.z * e.shape.w * 3.0;
  }

  // 冷却（熱いほど速く冷える）と浮力
  T = max(0.0, T - dt * (F.mood0.y * T + ${PHYS.coolQuartic} * T * T * T * T));
  vel.y += (F.mood0.x + lift) * T * dt;
  // スクロールの速さから来る縦の風（熱いところほどよく流される）
  vel.y += F.world.z * dt * (0.4 + T);

  // シーンごとの流れ: 軸のまわりを巡る渦・中心から外への漂い・横風
  let rel = pw - F.model[3].xyz;
  let axis = normalize((F.model * vec4f(F.mood3.xyz, 0.0)).xyz + 1e-5);
  let near = exp(-dot(rel, rel) * 0.12);
  vel += cross(axis, rel) * F.mood1.x * near * dt;
  vel += normalize(rel + 1e-4) * F.mood1.y * near * dt;
  vel.x += (F.mood1.z - vel.x) * min(1.0, dt * 0.6) * step(0.001, abs(F.mood1.z));

  // ポインタ: 動かした向きに流れをかき混ぜ、近くは押しのける
  let dl = pw.xy - F.pointer.xy;
  let wp = exp(-dot(dl, dl) * 2.2 - pw.z * pw.z * 0.5) * F.pointer.z;
  vel.x += (F.grid2.x - vel.x) * min(1.0, wp * dt * 10.0);
  vel.y += (F.grid2.y - vel.y) * min(1.0, wp * dt * 10.0);
  vel += vec3f(normalize(dl + 1e-4) * wp * 2.0 * dt, 0.0);

  // クリック: 形の中心から外へ衝撃を与え、炎を一瞬燃え上がらせる
  let wr = exp(-dot(rel, rel) * 0.35) * F.pointer.w;
  vel += normalize(rel + 1e-4) * wr * 7.0;
  T += wr * 0.5;

  vel *= exp(-dt * F.mood1.w);
  if (onEdge(c)) {
    vel = vec3f(0.0);
    T *= 0.5;
  }
  velB[i] = vec4f(vel, T);
}

@compute @workgroup_size(256)
fn vorticity(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= cellCount()) { return; }
  let c = cellOf(i);
  let l = velB[gIdx(c - EX)].xyz;
  let rr = velB[gIdx(c + EX)].xyz;
  let dn = velB[gIdx(c - EY)].xyz;
  let up = velB[gIdx(c + EY)].xyz;
  let bk = velB[gIdx(c - EZ)].xyz;
  let fr = velB[gIdx(c + EZ)].xyz;
  let w = vec3f((up.z - dn.z) - (fr.y - bk.y), (fr.x - bk.x) - (rr.z - l.z), (rr.y - l.y) - (up.x - dn.x)) / (2.0 * F.grid0.w);
  vort[i] = vec4f(w, length(w));
}

@compute @workgroup_size(256)
fn confine(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= cellCount()) { return; }
  let c = cellOf(i);
  let g = vec3f(
    vort[gIdx(c + EX)].w - vort[gIdx(c - EX)].w,
    vort[gIdx(c + EY)].w - vort[gIdx(c - EY)].w,
    vort[gIdx(c + EZ)].w - vort[gIdx(c - EZ)].w
  );
  let n = g / (length(g) + 1e-5);
  let f = F.mood0.z * F.grid0.w * cross(n, vort[i].xyz);
  var v = velB[i];
  v = vec4f(v.xyz + f * F.params.z, v.w);
  velA[i] = v;
}

@compute @workgroup_size(256)
fn divergence(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= cellCount()) { return; }
  let c = cellOf(i);
  let d = (velA[gIdx(c + EX)].x - velA[gIdx(c - EX)].x)
        + (velA[gIdx(c + EY)].y - velA[gIdx(c - EY)].y)
        + (velA[gIdx(c + EZ)].z - velA[gIdx(c - EZ)].z);
  divg[i] = d / (2.0 * F.grid0.w);
  // 前のフレームの圧力から始める（収束が速い）。少し弱めて誤差が溜まらないようにする
  p0[i] *= 0.9;
}

// 圧力: (隣の6つの和 - h²·div) / 6。ストレージへのポインタは関数に渡せないので2つに書き下す
@compute @workgroup_size(256)
fn jacobiA(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= cellCount()) { return; }
  let c = cellOf(i);
  let s = p0[gIdx(c - EX)] + p0[gIdx(c + EX)] + p0[gIdx(c - EY)] + p0[gIdx(c + EY)] + p0[gIdx(c - EZ)] + p0[gIdx(c + EZ)];
  p1[i] = (s - divg[i] * F.grid0.w * F.grid0.w) / 6.0;
}

@compute @workgroup_size(256)
fn jacobiB(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= cellCount()) { return; }
  let c = cellOf(i);
  let s = p1[gIdx(c - EX)] + p1[gIdx(c + EX)] + p1[gIdx(c - EY)] + p1[gIdx(c + EY)] + p1[gIdx(c - EZ)] + p1[gIdx(c + EZ)];
  p0[i] = (s - divg[i] * F.grid0.w * F.grid0.w) / 6.0;
}

@compute @workgroup_size(256)
fn project(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= cellCount()) { return; }
  let c = cellOf(i);
  let g = vec3f(
    p0[gIdx(c + EX)] - p0[gIdx(c - EX)],
    p0[gIdx(c + EY)] - p0[gIdx(c - EY)],
    p0[gIdx(c + EZ)] - p0[gIdx(c - EZ)]
  ) / (2.0 * F.grid0.w);
  var v = velA[i];
  v = vec4f(v.xyz - g, v.w);
  velA[i] = v;
  textureStore(tempTex, c, vec4f(v.w, 0.0, 0.0, 1.0));
}
`;

export interface Fluid {
  /** 確定した速度・温度の場（粒のシミュレーションが読む） */
  readonly field: GPUBuffer;
  /** 粒が熱を積むバッファ（atomic<i32>） */
  readonly heat: GPUBuffer;
  /** 温度の 3D テクスチャ（レイマーチ用） */
  readonly temperature: GPUTexture;
  encode(pass: GPUComputePassEncoder): void;
  destroy(): void;
}

/** パイプラインまで作る。検証エラーは呼び出し側の pushErrorScope で拾う */
export function createFluid(device: GPUDevice, common: string, frameBuf: GPUBuffer, grid: Grid): Fluid {
  const [nx, ny, nz] = grid.dims;
  const cells = nx * ny * nz;
  const storage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
  const buf = (bytesPerCell: number) => device.createBuffer({ size: cells * bytesPerCell, usage: storage });
  const velA = buf(16);
  const velB = buf(16);
  const p0 = buf(4);
  const p1 = buf(4);
  const divg = buf(4);
  const vort = buf(16);
  const heat = buf(4);
  const temperature = device.createTexture({
    size: [nx, ny, nz],
    dimension: '3d',
    format: 'rgba16float',
    usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
  });

  const S = GPUShaderStage.COMPUTE;
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: S, buffer: { type: 'uniform' } },
      ...[1, 2, 3, 4, 5, 6, 7].map((binding) => ({ binding, visibility: S, buffer: { type: 'storage' as const } })),
      { binding: 8, visibility: S, storageTexture: { access: 'write-only', format: 'rgba16float', viewDimension: '3d' } },
    ],
  });
  const group = device.createBindGroup({
    layout,
    entries: [
      { binding: 0, resource: { buffer: frameBuf } },
      ...[velA, velB, p0, p1, divg, vort, heat].map((b, k) => ({ binding: k + 1, resource: { buffer: b } })),
      { binding: 8, resource: temperature.createView() },
    ],
  });
  const module = device.createShaderModule({ code: FLUID_WGSL(common) });
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
  const pipe = (entryPoint: string) => device.createComputePipeline({ layout: pipelineLayout, compute: { module, entryPoint } });
  const advect = pipe('advect');
  const vorticity = pipe('vorticity');
  const confine = pipe('confine');
  const divergence = pipe('divergence');
  const jacobiA = pipe('jacobiA');
  const jacobiB = pipe('jacobiB');
  const project = pipe('project');

  const groups = Math.ceil(cells / 256);
  const steps: GPUComputePipeline[] = [advect, vorticity, confine, divergence];
  for (let k = 0; k < grid.iterations; k += 2) steps.push(jacobiA, jacobiB);
  steps.push(project);

  return {
    field: velA,
    heat,
    temperature,
    encode(pass) {
      pass.setBindGroup(0, group);
      for (const p of steps) {
        pass.setPipeline(p);
        pass.dispatchWorkgroups(groups);
      }
    },
    destroy() {
      [velA, velB, p0, p1, divg, vort, heat].forEach((b) => b.destroy());
      temperature.destroy();
    },
  };
}
