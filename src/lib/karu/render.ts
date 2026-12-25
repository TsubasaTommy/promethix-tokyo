/**
 * WebGPU の描画。群れ・粒・技の光を GPU だけで動かして描く。何をどこに出すかは scene.ts が決め、
 * 1フレームぶんの値（data）と、技の光の一覧（fx）を渡してくる。シェーダーは gpu.wgsl。
 */
import { PAGE } from './mind';
import { FX } from './vfx';
import { MAX_FLOWS, createFluid } from './fluid';
import { HORDE } from './sim';
import code from './gpu.wgsl?raw';

/** uniform の並び（vec4 の番号）。gpu.wgsl の struct U と同じ順 */
export const O = { cam: 0, view: 1, hero: 2, crowd: 3, tint: 4, tint2: 5, misc: 6, top: 7, low: 8, fog: 9, moon: 10, sky: 11, ex: 12, cut: 13, tone: 14, boss: 15, boss2: 16, warp: 17, light: 21, spout: 37, strike: 101, gem: 165, body: 166, aura: 167, aura2: 168, cine: 169, chief: 170, lord: 171, awe: 172, dusk: 173, shade: 174, mind: 175, mind2: 176, flow: 177, flow2: 178, flow3: 179, flow4: 180, moons: 181, ward: 182, sea: 183, sea2: 184, flood: 185, lords: 186, size: 194 } as const;
export const MAX_FOES = HORDE, MAX_FX = 420, MAX_STRIKES = 32, MAX_SPOUTS = 16;
/** 遠景の絵の大きさ */
export const FAR = [1536, 512] as const;
/** 模様の表の一辺。gpu.wgsl の noise() と cells() が読む */
const NOISE = 256;
/** 粒の上限。技の光から生まれる細かい粒まで含めて、上書きで消えない数 */
const BITS = 1 << 19, GRID = 256 * 256;
export interface Art { foes: (ImageBitmap | HTMLCanvasElement)[]; decal: HTMLCanvasElement; hero: HTMLCanvasElement; moon: ImageBitmap; bossSize: number }
export interface Shot { /** 技の光の後ろに続く、流れだけの力の出どころの数 */ flows: number; foes: number; under: number; fx: number; spout: number; fall: number; boss: boolean }

export async function createRenderer(canvas: HTMLCanvasElement, art: Art, lost: (why: string) => void) {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) return null;
  const timed = adapter.features.has('timestamp-query'), dev = await adapter.requestDevice({ requiredFeatures: timed ? ['timestamp-query'] : [] });
  let gone = false; const heroArt = art.hero; // 毎フレーム送るのは、主人公の絵だけ
  dev.addEventListener('uncapturederror', (e) => console.error('[karu]', (e as GPUUncapturedErrorEvent).error.message));
  void dev.lost.then((i) => { gone = true; removeEventListener('resize', size); if (i.reason !== 'destroyed') lost(i.message); });
  const ctx = canvas.getContext('webgpu'); if (!ctx) return null;
  const format = navigator.gpu.getPreferredCanvasFormat(); ctx.configure({ device: dev, format });
  const [head, compute, shared, screen, scene, post] = code.split(/\/\/#\w+\n/), mod = (s: string) => dev.createShaderModule({ code: head + s });
  const mc = mod(compute), ms = mod(shared + scene), mp = mod(screen + post), B = GPUBufferUsage, T = GPUTextureUsage, V = GPUShaderStage;
  const buf = (size: number, usage: number) => dev.createBuffer({ size, usage });
  const uni = buf(16 * O.size, B.UNIFORM | B.COPY_DST), foes = buf(MAX_FOES * 48, B.STORAGE), bits = buf(BITS * 48, B.STORAGE), grid = buf(GRID * 4, B.STORAGE | B.COPY_DST), count = buf(160, B.STORAGE | B.COPY_SRC | B.COPY_DST), fxBuf = buf((MAX_FX + MAX_FLOWS) * 64, B.STORAGE | B.COPY_DST), /** 生きている粒の番号と、その数（gpu.wgsl の drift が書く） */ live = buf(BITS * 4, B.STORAGE), shown = buf(48, B.STORAGE | B.INDIRECT | B.COPY_DST), /** 描く敵の番号。前半は画面に見える敵、後半は倒れて煙になる敵（gpu.wgsl の sift が書く） */ order = buf(MAX_FOES * 8, B.STORAGE); dev.queue.writeBuffer(shown, 0, new Uint32Array([6, 0, 0, 0, 6, 0, 0, 0, 6, 0, 0, 0]));
  const TEX = T.TEXTURE_BINDING | T.COPY_DST | T.RENDER_ATTACHMENT;
  const paint = (source: HTMLCanvasElement | ImageBitmap, texture: GPUTexture, mipLevel = 0, premultipliedAlpha = false) => dev.queue.copyExternalImageToTexture({ source }, { texture, mipLevel, premultipliedAlpha }, [source.width, source.height]);
  const make = (w: number, h: number, mipLevelCount = 1, layers = 1) => dev.createTexture({ size: [w, h, layers], mipLevelCount, format: 'rgba8unorm', usage: TEX });
  const atlas = make(art.foes[0].width, art.foes[0].height, art.foes.length, 4), crowdArt = (l: Art['foes'], z: number) => l.forEach((source, mipLevel) => dev.queue.copyExternalImageToTexture({ source }, { texture: atlas, mipLevel, origin: [0, 0, z] }, [source.width, source.height])); crowdArt(art.foes, 0);
  const far = make(FAR[0], FAR[1]), heroTex = make(art.hero.width, art.hero.height), decal = make(art.decal.width, art.decal.height), moon = make(art.moon.width, art.moon.height), bossTex = make(art.bossSize, art.bossSize), wordTex = make(...PAGE);
  const noise = dev.createTexture({ size: [NOISE, NOISE], format: 'rg8unorm', usage: T.TEXTURE_BINDING | T.COPY_DST }), dust = new Uint8Array(NOISE * NOISE * 2); for (let i = 0, k = 9241; i < dust.length; i++) { k = (Math.imul(k, 1664525) + 1013904223) >>> 0; dust[i] = k >>> 24; } dev.queue.writeTexture({ texture: noise }, dust, { bytesPerRow: NOISE * 2 }, [NOISE, NOISE]);
  paint(art.decal, decal); paint(art.moon, moon);
  const smp = dev.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' }), tiled = dev.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' });

  /* 計算 */
  const st = (binding: number) => ({ binding, visibility: V.COMPUTE, buffer: { type: 'storage' as const } });
  const cl = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: V.COMPUTE, buffer: {} }, st(1), st(2), st(3), st(4), st(5), st(6), { binding: 7, visibility: V.COMPUTE, texture: {} }, { binding: 8, visibility: V.COMPUTE, sampler: {} }, st(9), st(10), { binding: 11, visibility: V.COMPUTE, texture: { viewDimension: '2d-array' } }, { binding: 12, visibility: V.COMPUTE, texture: {} }] }), cpl = dev.createPipelineLayout({ bindGroupLayouts: [cl] });
  const cp = (entryPoint: string) => dev.createComputePipelineAsync({ layout: cpl, compute: { module: mc, entryPoint } });
  const HDR = 'rgba16float' as const;
  /* 描画 */
  const both = V.VERTEX | V.FRAGMENT, ro = (binding: number) => ({ binding, visibility: both, buffer: { type: 'read-only-storage' as const } }), tx = (binding: number, viewDimension: GPUTextureViewDimension = '2d') => ({ binding, visibility: V.FRAGMENT, texture: { viewDimension } });
  const sl = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: both, buffer: {} }, ro(1), ro(2), ro(3), ro(4), tx(5, '2d-array'), tx(6), tx(7), { binding: 8, visibility: V.FRAGMENT, sampler: {} }, tx(9), tx(10), tx(11), tx(12), tx(13), { binding: 14, visibility: V.FRAGMENT, sampler: {} }, ...[15, 16].map((binding) => ({ binding, visibility: V.VERTEX, buffer: { type: 'read-only-storage' as const } }))] }), spl = dev.createPipelineLayout({ bindGroupLayouts: [sl] });
  const sg = dev.createBindGroup({ layout: sl, entries: [...[uni, foes, bits, grid, fxBuf].map((buffer, binding) => ({ binding, resource: { buffer } })), ...[atlas, heroTex, moon].map((t, i) => ({ binding: 5 + i, resource: t.createView() })), { binding: 8, resource: smp }, { binding: 9, resource: bossTex.createView() }, { binding: 10, resource: decal.createView() }, { binding: 11, resource: far.createView() }, { binding: 12, resource: wordTex.createView() }, { binding: 13, resource: noise.createView() }, { binding: 14, resource: tiled }, { binding: 15, resource: { buffer: live } }, { binding: 16, resource: { buffer: order } }] });
  const keep = { srcFactor: 'zero', dstFactor: 'one' } as const;
  const ADD: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: keep }, INK: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: keep };
  const rp = (v: string, f: string, write: boolean, cmp: GPUCompareFunction, blend?: GPUBlendState, constants?: Record<string, number>) => dev.createRenderPipelineAsync({ layout: spl, vertex: { module: ms, entryPoint: v }, fragment: { module: ms, entryPoint: f, constants, targets: [{ format: HDR, blend }] }, primitive: { topology: 'triangle-list' }, depthStencil: { format: 'depth24plus', depthWriteEnabled: write, depthCompare: cmp } });
  const pl = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: both, buffer: {} }, tx(1), tx(2), { binding: 3, visibility: V.FRAGMENT, sampler: {} }, tx(4), { binding: 5, visibility: V.FRAGMENT, texture: {} }] }), ppl = dev.createPipelineLayout({ bindGroupLayouts: [pl] });
  const pp = (f: string, fmt: GPUTextureFormat) => dev.createRenderPipelineAsync({ layout: ppl, vertex: { module: mp, entryPoint: 'fullV' }, fragment: { module: mp, entryPoint: f, targets: [{ format: fmt }] } });
  const [fluid, init, fill, step, sift, drift, emit, shed, crumble, exhale, back, foe, hero, bit, fx, fall, boss, bright, down, bx, by, grade] = await Promise.all([createFluid({ dev, head: head + shared + screen, uni, fxs: fxBuf, foes, order, shown, noise, hero: heroTex, smp, tiled, into: HDR }), cp('init'), cp('fill'), cp('march'), cp('sift'), cp('drift'), cp('emit'), cp('shed'), cp('crumble'), cp('exhale'), rp('fullV', 'backF', false, 'less-equal'), rp('foeV', 'foeF', true, 'less'), rp('heroV', 'heroF', false, 'always', INK), rp('bitV', 'bitF', false, 'less', ADD), Promise.all(Object.values(FX).map((KIND) => rp('fxV', 'fxF', false, 'less-equal', INK, { KIND }))), rp('fallV', 'fallF', false, 'always', ADD), rp('bossV', 'bossF', false, 'less-equal', INK), pp('brightF', HDR), pp('downF', HDR), pp('blurX', HDR), pp('blurY', HDR), pp('gradeF', format)]);
  const cg = dev.createBindGroup({ layout: cl, entries: [...[uni, foes, bits, grid, count, live, shown].map((buffer, binding) => ({ binding, resource: { buffer } })), { binding: 7, resource: fluid.flow }, { binding: 8, resource: smp }, { binding: 9, resource: { buffer: order } }, { binding: 10, resource: { buffer: fxBuf } }, { binding: 11, resource: atlas.createView() }, { binding: 12, resource: heroTex.createView() }] });

  let tex: Record<string, GPUTextureView> = {}, pg: Record<string, GPUBindGroup> = {}, old: GPUTexture[] = [], scale = 1;
  function size() {
    const k = Math.min(devicePixelRatio, 1.5) * scale, w = Math.max(2, Math.round(innerWidth * k)), h = Math.max(2, Math.round(innerHeight * k));
    if (canvas.width === w && canvas.height === h && old.length) return;
    canvas.width = w; canvas.height = h; old.forEach((t) => t.destroy()); old = [];
    const mk = (a: number, b: number, f: GPUTextureFormat) => { const t = dev.createTexture({ size: [Math.max(1, a), Math.max(1, b)], format: f, usage: T.TEXTURE_BINDING | T.RENDER_ATTACHMENT }); old.push(t); return t.createView(); };
    tex = { hdr: mk(w, h, HDR), depth: mk(w, h, 'depth24plus'), a: mk(w >> 2, h >> 2, HDR), b: mk(w >> 2, h >> 2, HDR), c: mk(w >> 4, h >> 4, HDR), d: mk(w >> 4, h >> 4, HDR) };
    const bg = (s: GPUTextureView, g = s, z = s) => dev.createBindGroup({ layout: pl, entries: [{ binding: 0, resource: { buffer: uni } }, { binding: 1, resource: s }, { binding: 2, resource: g }, { binding: 3, resource: smp }, { binding: 4, resource: z }, { binding: 5, resource: wordTex.createView() }] });
    pg = { hdr: bg(tex.hdr), a: bg(tex.a), b: bg(tex.b), c: bg(tex.c), d: bg(tex.d), grade: bg(tex.hdr, tex.a, tex.c) };
  }
  size(); addEventListener('resize', size);
  /* GPU の時間 */
  const qs = timed ? dev.createQuerySet({ type: 'timestamp', count: 6 }) : null, qb = timed ? buf(48, B.QUERY_RESOLVE | B.COPY_SRC) : null, pool = timed ? Array.from({ length: 3 }, () => ({ b: buf(48, B.COPY_DST | B.MAP_READ), busy: false })) : [];
  /* 倒した数・体に触れた魂・背後にいる数・生まれた魂を、GPU から読み戻す */
  const tally = Array.from({ length: 3 }, () => ({ b: buf(160, B.COPY_DST | B.MAP_READ), busy: false })), sum = { kills: 0, got: 0, born: 0, rear: 0, near: 0, felled: 0, blows: 0, /** 長ごとの x, y, z, 体力 */ lords: Array.from({ length: 8 }, () => [0, 0, 0, 0]) }; let seen = new Uint32Array(40);
  /** 技の光を、並びの順のまま描く。同じ種類が続く所は、まとめて1回で */
  const shine = (r: GPURenderPassEncoder, from: number, to: number) => { for (let i = from; i < to; ) { const k = fxs[i * 16 + 9]; let j = i + 1; while (j < to && fxs[j * 16 + 9] === k) j++; const p = fx[k]; if (p && !(off.size && off.has(`k${k}`))) { r.setPipeline(p); r.draw(6, j - i, 0, i); } i = j; } };
  const gpu = [0, 0, 0]; let first = true; /** 確認用。ここに入れた部品は描かない（重さの切り分け） */ const off = new Set<string>();
  const data = new Float32Array(O.size * 4), fxs = new Float32Array((MAX_FX + MAX_FLOWS) * 16);
  return {
    data, fxs, gpu, off, fluid, /** 送った仕事が、すべて終わるまで */ settled: () => dev.queue.onSubmittedWorkDone(),
    /** 確認用。GPU が途切れたことにする */
    lose() { dev.destroy(); lost('確認のため、わざと止めた'); },
    /** 前に呼んでからの、倒した数・触れた魂・生まれた魂と、いま背後にいる数 */
    tally() { const t = { ...sum }; sum.kills = sum.got = sum.born = sum.felled = sum.blows = 0; return t; },
    /** 画質。1 が等倍 */
    set scale(v: number) { if (v !== scale) { scale = v; size(); } }, get scale() { return scale; },
    boss(c: HTMLCanvasElement) { if (!gone) paint(c, bossTex, 0, true); },
    /** 1体ずつ立たせる悪魔の絵（fiend.webp）。届くまでは、描いても透明のまま */
    figures(source: ImageBitmap) { if (!gone) dev.queue.copyExternalImageToTexture({ source }, { texture: decal, origin: [0, 2048] }, [2048, 2048]); },
    /** 抜け殻の絵を、4つの場所のどれかへ */
    shell(source: HTMLCanvasElement, i: number) { if (!gone) dev.queue.copyExternalImageToTexture({ source }, { texture: decal, origin: [i * 512, 4096] }, [512, 512]); },
    /** 群れの絵の組を足す（1〜3） */
    crowd(l: Art['foes'], set: number) { if (!gone) crowdArt(l, set); },
    /** 心の声の文字（mind.ts）を取り替える */
    words(c: HTMLCanvasElement) { if (!gone) paint(c, wordTex); },
    /** 遠景を取り替える。不透明さが、手前の建物の形 */
    far(b: ImageBitmap) { if (!gone) paint(b, far); },
    draw(s: Shot) {
      if (gone) return;
      if (!off.has('copy')) paint(heroArt, heroTex, 0, true); dev.queue.writeBuffer(uni, 0, data); if (s.fx + s.flows) dev.queue.writeBuffer(fxBuf, 0, fxs, 0, (s.fx + s.flows) * 16);
      const enc = dev.createCommandEncoder(); enc.clearBuffer(grid); for (const at of [4, 20, 36]) enc.clearBuffer(shown, at, 4); enc.clearBuffer(count, 12, 4); enc.clearBuffer(count, 20, 4); enc.clearBuffer(count, 32, 128);
      const c = enc.beginComputePass(qs ? { timestampWrites: { querySet: qs, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 } } : {}), run = (p: GPUComputePipeline, n: number) => { if (n > 0) { c.setPipeline(p); c.dispatchWorkgroups(Math.ceil(n / 64)); } };
      c.setBindGroup(0, cg); if (first) { run(init, MAX_FOES); first = false; }
      if (!off.has('fill')) run(fill, s.foes); if (!off.has('march')) run(step, s.foes); run(sift, s.foes); run(emit, s.spout); if (data[(O.light + 15) * 4 + 3] > 0 && !off.has('grain')) { run(shed, s.fx * 64); run(crumble, s.foes); run(exhale, 1536); } if (!off.has('drift')) run(drift, BITS); c.end(); const wet = data[O.flow4 * 4 + 2] > 0 && !off.has('fluid'); if (wet) fluid.step(enc, s.fx + s.flows, s.foes > 0);
      const r = enc.beginRenderPass({ colorAttachments: [{ view: tex.hdr, loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: tex.depth, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' }, ...(qs ? { timestampWrites: { querySet: qs, beginningOfPassWriteIndex: 2, endOfPassWriteIndex: 3 } } : {}) });
      r.setBindGroup(0, sg); if (!off.has('foe')) { r.setPipeline(foe); r.drawIndirect(shown, 16); } // 透けない敵を先に描き、隠れる所の空と地面は計算しない
      if (!off.has('back')) { r.setPipeline(back); r.draw(3); } if (s.under && !off.has('under')) shine(r, 0, s.under);
      if (s.boss) { r.setPipeline(boss); r.draw(6); }
      if (wet) { if (!off.has('smoke')) fluid.smoke(r); if (!off.has('dots')) fluid.dots(r); r.setBindGroup(0, sg); }
      if (!off.has('bit')) { r.setPipeline(bit); r.drawIndirect(shown, 0); }
      if (s.fx > s.under && !off.has('fx')) shine(r, s.under, s.fx);
      if (!off.has('hero')) { r.setPipeline(hero); r.draw(6); } if (s.fall) { r.setPipeline(fall); r.draw(6, s.fall); } r.end();
      const pass = (view: GPUTextureView, p: GPURenderPipeline, g: GPUBindGroup, at = -1) => { const q = enc.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }], ...(qs && at >= 0 ? { timestampWrites: { querySet: qs, [at ? 'endOfPassWriteIndex' : 'beginningOfPassWriteIndex']: 4 + at } } : {}) }); q.setPipeline(p); q.setBindGroup(0, g); q.draw(3); q.end(); };
      if (!off.has('bloom')) { pass(tex.a, bright, pg.hdr, 0); pass(tex.b, bx, pg.a); pass(tex.a, by, pg.b); pass(tex.c, down, pg.a); pass(tex.d, bx, pg.c); pass(tex.c, by, pg.d); } pass(ctx.getCurrentTexture().createView(), grade, pg.grade, 1);
      const slot = pool.find((p) => !p.busy); if (slot && qs && qb) { enc.resolveQuerySet(qs, 0, 6, qb, 0); enc.copyBufferToBuffer(qb, 0, slot.b, 0, 48); }
      const mark = tally.find((p) => !p.busy); if (mark) enc.copyBufferToBuffer(count, 0, mark.b, 0, 160);
      dev.queue.submit([enc.finish()]);
      if (mark) { mark.busy = true; mark.b.mapAsync(GPUMapMode.READ).then(() => { const v = new Uint32Array(mark.b.getMappedRange().slice(0)), up = (i: number) => Math.max(0, v[i] - seen[i]); sum.kills += up(0); sum.got += up(2); sum.born += up(4); sum.rear = v[3]; sum.near = v[5]; sum.felled += up(6); sum.blows += up(7); sum.lords = sum.lords.map((_, i) => [0, 1, 2, 3].map((j) => (v[8 + i * 4 + j] | 0) / (j < 3 ? 100 : 1))); seen = v; mark.b.unmap(); mark.busy = false; }).catch(() => {}); }
      if (slot) { slot.busy = true; slot.b.mapAsync(GPUMapMode.READ).then(() => { const q = new BigInt64Array(slot.b.getMappedRange()); [q[1] - q[0], q[3] - q[2], q[5] - q[4]].forEach((v, i) => (gpu[i] = gpu[i] * 0.95 + Math.max(0, Number(v) / 1e6) * 0.05)); slot.b.unmap(); slot.busy = false; }).catch(() => {}); }
    },
  };
}
