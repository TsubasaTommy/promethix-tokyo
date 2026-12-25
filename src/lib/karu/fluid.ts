/**
 * 流体。画面に沿った流れを GPU だけで解き、技の光・主人公・倒れた敵の動きを力として受け取る。式は fluid.wgsl。
 * 場所と姿ごとの、流れの性格もここに置く。
 */
import code from './fluid.wgsl?raw';

type RGB = [number, number, number];
/** 場所ごとの流れ。並びは data.ts の PLACES と同じ */
export interface Current { /** 渦の強さ・浮く強さ・速さの弱まり・風 */ flow: [number, number, number, number]; /** 消える速さ・見え方（fluid.wgsl の showF）・濃さ・光の強さ */ look: [number, number, number, number]; /** 煙の色 */ mist: RGB }
const C = (flow: Current['flow'], look: Current['look'], mist: Current['mist']): Current => ({ flow, look, mist });
export const CURRENTS: Current[] = [
  C([1.0, 0.5, 0.7, 0.5], [0.55, 0, 1.0, 1.0], [0.05, 0.075, 0.13]), // 夜霧と煙
  C([0.4, -0.1, 1.4, 0.2], [0.35, 5, 1.1, 0.8], [0.15, 0.155, 0.17]), // 動かない、灰
  C([1.7, 0.2, 0.3, 0.9], [0.4, 1, 0.8, 1.0], [0.02, 0.16, 0.17]), // 水の底
  C([1.3, -1.3, 0.6, 0.6], [0.55, 0, 1.0, 1.0], [0.13, 0.08, 0.15]), // 上から垂れてくる霧
  C([2.2, 0.3, 0.35, 0.5], [0.5, 5, 0.9, 1.1], [0.17, 0.125, 0.055]), // 巻き戻る砂
  C([0.8, 1.2, 0.7, 0.7], [0.6, 0, 0.7, 1.0], [0.24, 0.21, 0.17]), // 朝もや
  C([1.5, 1.5, 0.6, 0.6], [0.8, 2, 0.9, 1.3], [0.13, 0.035, 0.03]), // 祭りの火と煙
  C([0.6, 0.15, 0.4, 0.35], [0.28, 3, 0.8, 0.9], [0.06, 0.05, 0.16]), // 寝息のような靄
  C([1.9, 2.0, 0.5, 0.5], [0.9, 2, 1.1, 1.4], [0.15, 0.045, 0.012]), // 溶けた岩の熱気
  C([0.9, 0.0, 0.9, 0.3], [0.5, 1, 0.7, 0.9], [0.09, 0.15, 0.15]), // 平らにそろう水
  C([1.4, 0.5, 0.9, 1.3], [0.55, 6, 1.0, 1.0], [0.16, 0.025, 0.05]), // 粘る体液のような銀
  C([1.2, 0.1, 0.25, 1.0], [0.5, 5, 0.9, 1.0], [0.13, 0.115, 0.085]), // 輪の塵
  C([2.4, -2.4, 0.3, 0.4], [0.5, 3, 1.0, 1.1], [0.03, 0.03, 0.10]), // 落ちていく光
  C([1.0, 0.0, 0.6, 0.5], [0.45, 4, 1.0, 1.0], [0.6, 0.62, 0.65]), // 線だけの流れ
  C([1.1, 0.3, 0.5, 0.6], [0.42, 5, 1.0, 0.9], [0.17, 0.16, 0.14]), // 骨の粉
  C([3.0, 0.2, 0.2, 1.1], [0.42, 3, 0.9, 1.3], [0.11, 0.02, 0.15]), // 閉じていく星雲
  C([1.6, -0.8, 0.5, 0.6], [0.4, 7, 1.2, 1.0], [0.62, 0.66, 0.7]), // 白い煙と、黒い光
  C([1.6, 1.4, 0.45, 0.6], [0.55, 2, 0.9, 1.4], [0.10, 0.04, 0.035]), // 夜明け前の火
];
/** 姿ごとの、体の気。[まわる強さ, 昇る速さ, 濃さ, 熱, 広さ]。昇る速さが負なら、地を這う */
export const WAKES: [number, number, number, number, number][] = [
  [0, 0.10, 0.10, 0.1, 0.5], [0.1, 0.16, 0.30, 0.35, 0.6], [0.3, 0.30, 0.42, 0.7, 0.7], [0.1, 0.22, 0.32, 0.5, 0.75], [0.6, 0.12, 0.42, 0.2, 0.8], [-0.4, -0.22, 0.46, 0, 0.95], [0.9, 0.36, 0.55, 0.8, 0.95], [-1.1, 0.42, 0.62, 0.9, 1.05], [0.5, 0.55, 0.62, 0.3, 1.15], [2.2, 0.05, 0.75, 0, 1.3], [-2.6, 0.10, 0.60, 0, 1.4],
];
/** 流れだけが使う、力の出どころ。技の光の一覧の後ろに続けて置く */
export const MAX_FLOWS = 24;
/** 流れの細かさ。速さ・煙・圧力をならす回数・散る粒 */
const SIZE = [288, 162] as const, DYE = [[640, 360], [960, 540]] as const, /** 圧力をならす回数。4 か 2 ずつ進めるので、偶数 */ ROUNDS = [12, 22] as const, MOTES = 36000;

export interface FluidIn { dev: GPUDevice; head: string; uni: GPUBuffer; fxs: GPUBuffer; foes: GPUBuffer; /** 描く敵の番号と、間接描画の引数（render.ts） */ order: GPUBuffer; shown: GPUBuffer; noise: GPUTexture; hero: GPUTexture; smp: GPUSampler; tiled: GPUSampler; into: GPUTextureFormat }
export async function createFluid({ dev, head, uni, fxs, foes, order, shown, noise, hero, smp, tiled, into }: FluidIn) {
  const V = GPUShaderStage, T = GPUTextureUsage, B = GPUBufferUsage, F = 'rgba16float' as const, R = 'r16float' as const, m = dev.createShaderModule({ code: head + code });
  const motes = dev.createBuffer({ size: MOTES * 48, usage: B.STORAGE }), list = dev.createBuffer({ size: MOTES * 4, usage: B.STORAGE }), alive = dev.createBuffer({ size: 16, usage: B.STORAGE | B.INDIRECT | B.COPY_DST }); dev.queue.writeBuffer(alive, 0, new Uint32Array([6, 0, 0, 0]));
  const common = (vis: number): GPUBindGroupLayoutEntry[] => [{ binding: 0, visibility: vis, buffer: {} }, { binding: 3, visibility: vis, sampler: {} }, { binding: 4, visibility: vis, sampler: {} }, { binding: 5, visibility: vis, texture: {} }, { binding: 8, visibility: vis, texture: {} }], both = V.VERTEX | V.FRAGMENT, ro = { type: 'read-only-storage' as const };
  const commons: GPUBindGroupEntry[] = [{ binding: 0, resource: { buffer: uni } }, { binding: 3, resource: smp }, { binding: 4, resource: tiled }, { binding: 5, resource: noise.createView() }, { binding: 8, resource: hero.createView() }];
  const l0 = dev.createBindGroupLayout({ entries: [...common(both), { binding: 1, visibility: both, buffer: ro }, { binding: 2, visibility: both, buffer: ro }, { binding: 7, visibility: V.VERTEX, buffer: ro }, { binding: 11, visibility: V.VERTEX, buffer: ro }, { binding: 12, visibility: V.VERTEX, buffer: ro }] }), g0 = dev.createBindGroup({ layout: l0, entries: [...commons, { binding: 1, resource: { buffer: fxs } }, { binding: 2, resource: { buffer: foes } }, { binding: 7, resource: { buffer: motes } }, { binding: 11, resource: { buffer: list } }, { binding: 12, resource: { buffer: order } }] });
  const k0 = dev.createBindGroupLayout({ entries: [...common(V.COMPUTE), { binding: 6, visibility: V.COMPUTE, buffer: { type: 'storage' } }, { binding: 1, visibility: V.COMPUTE, buffer: ro }, { binding: 2, visibility: V.COMPUTE, buffer: ro }, { binding: 9, visibility: V.COMPUTE, buffer: { type: 'storage' } }, { binding: 10, visibility: V.COMPUTE, buffer: { type: 'storage' } }] }), h0 = dev.createBindGroup({ layout: k0, entries: [...commons, { binding: 6, resource: { buffer: motes } }, { binding: 1, resource: { buffer: fxs } }, { binding: 2, resource: { buffer: foes } }, { binding: 9, resource: { buffer: alive } }, { binding: 10, resource: { buffer: list } }] });
  const l1 = dev.createBindGroupLayout({ entries: [0, 1, 2].map((binding) => ({ binding, visibility: both | V.COMPUTE, texture: {} })) }), lay = dev.createPipelineLayout({ bindGroupLayouts: [l0, l1] }), l2 = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: V.COMPUTE, texture: {} }, { binding: 1, visibility: V.COMPUTE, texture: {} }, { binding: 3, visibility: V.COMPUTE, storageTexture: { format: F } }] });
  const ADD: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } }, INK: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } }, GLOW: GPUBlendState = { ...ADD, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
  const pipe = (v: string, f: string, format: GPUTextureFormat, blend?: GPUBlendState, deep = false) => dev.createRenderPipelineAsync({ layout: lay, vertex: { module: m, entryPoint: v }, fragment: { module: m, entryPoint: f, targets: [{ format, blend }] }, primitive: { topology: 'triangle-list' }, ...(deep ? { depthStencil: { format: 'depth24plus' as const, depthWriteEnabled: false, depthCompare: 'always' as const } } : {}) });
  const smooth = (TURNS: number) => dev.createComputePipelineAsync({ layout: dev.createPipelineLayout({ bindGroupLayouts: [k0, l2] }), compute: { module: m, entryPoint: 'pressC', constants: { TURNS } } });
  const [curl, advect, div, press4, press2, project, dye, push, stain, fadePush, fadeStain, show, mote, float] = await Promise.all([pipe('fullV', 'curlF', R), pipe('bodyV', 'advectF', F), pipe('fullV', 'divF', R), smooth(4), smooth(2), pipe('fullV', 'projectF', F), pipe('bodyV', 'dyeF', F), pipe('pushV', 'pushF', F, ADD), pipe('pushV', 'stainF', F, ADD), pipe('fadeV', 'fadePushF', F, ADD), pipe('fadeV', 'fadeStainF', F, ADD), pipe('fullV', 'showF', into, INK, true), pipe('moteV', 'moteF', into, GLOW, true), dev.createComputePipelineAsync({ layout: dev.createPipelineLayout({ bindGroupLayouts: [k0, l1] }), compute: { module: m, entryPoint: 'floatC' } })]);
  const tex = (w: number, h: number, format: GPUTextureFormat, usage: number = T.RENDER_ATTACHMENT) => dev.createTexture({ size: [w, h], format, usage: T.TEXTURE_BINDING | usage }).createView();
  const [v0, v1] = [tex(...SIZE, F), tex(...SIZE, F)], [w, d] = [tex(...SIZE, R), tex(...SIZE, R)], p = [tex(...SIZE, F, T.STORAGE_BINDING), tex(...SIZE, F, T.STORAGE_BINDING)];
  const bind = (a: GPUTextureView, b = a, c = a) => dev.createBindGroup({ layout: l1, entries: [a, b, c].map((resource, binding) => ({ binding, resource })) });
  let level = 1, ink: GPUTextureView[] = [], old: GPUTexture[] = [], gs: Record<string, GPUBindGroup[]> = {}, now = 0, turn = 0;
  const gCurl = bind(v0), gDiv = bind(v1), gPress = [0, 1].map((i) => dev.createBindGroup({ layout: l2, entries: [{ binding: 0, resource: p[i] }, { binding: 1, resource: d }, { binding: 3, resource: p[1 - i] }] })), gProject = [bind(p[0], v1), bind(p[1], v1)];
  const remake = () => { old.forEach((t) => t.destroy()); old = [0, 1].map(() => dev.createTexture({ size: [...DYE[level]], format: F, usage: T.TEXTURE_BINDING | T.RENDER_ATTACHMENT })); ink = old.map((t) => t.createView()); gs = { advect: ink.map((t) => bind(v0, w, t)), dye: ink.map((t) => bind(t, v0)), show: ink.map((t) => bind(t, v0)), float: ink.map((t) => bind(v0, t)) }; }; remake();
  return {
    /** いまの速さ。粒を流すのに、ほかの計算からも読む */ flow: v0,
    /** 細かさ。0 粗い 1 細かい */ set level(n: number) { if (n !== level) { level = n; remake(); } }, get level() { return level; },
    /** 流れを1歩進める。n は技の光と力の出どころを合わせた数 */
    step(enc: GPUCommandEncoder, n: number, crowd: boolean) {
      const pass = (view: GPUTextureView, pl: GPURenderPipeline, g: GPUBindGroup) => { const r = enc.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] }); r.setPipeline(pl); r.setBindGroup(0, g0); r.setBindGroup(1, g); r.draw(3); return r; };
      pass(w, curl, gCurl).end();
      const a = pass(v1, advect, gs.advect[now]); if (crowd) { a.setPipeline(fadePush); a.drawIndirect(shown, 32); } if (n) { a.setPipeline(push); a.draw(6, n); } a.end();
      pass(d, div, gDiv).end(); const s = enc.beginComputePass(); s.setBindGroup(0, h0); for (let i = ROUNDS[level]; i > 0; ) { const k = i < 4 ? 2 : 4; s.setPipeline(k < 4 ? press2 : press4); s.setBindGroup(1, gPress[turn]); s.dispatchWorkgroups(Math.ceil(SIZE[0] / 16), Math.ceil(SIZE[1] / 16)); turn = 1 - turn; i -= k; } s.end();
      pass(v0, project, gProject[turn]).end();
      const b = pass(ink[1 - now], dye, gs.dye[now]); if (crowd) { b.setPipeline(fadeStain); b.drawIndirect(shown, 32); } if (n) { b.setPipeline(stain); b.draw(6, n); } b.end(); now = 1 - now;
      enc.clearBuffer(alive, 4, 4); const c = enc.beginComputePass(); c.setPipeline(float); c.setBindGroup(0, h0); c.setBindGroup(1, gs.float[now]); c.dispatchWorkgroups(Math.ceil((level ? MOTES : MOTES / 3) / 64)); c.end();
    },
    /** 景色の上に、煙を重ねる / 乗っている粒を描く */
    smoke(r: GPURenderPassEncoder) { r.setPipeline(show); r.setBindGroup(0, g0); r.setBindGroup(1, gs.show[now]); r.draw(3); },
    dots(r: GPURenderPassEncoder) { r.setPipeline(mote); r.setBindGroup(0, g0); r.setBindGroup(1, gs.show[now]); r.drawIndirect(alive, 0); },
  };
}
