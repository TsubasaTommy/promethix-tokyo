/// <reference types="@webgpu/types" />
/**
 * WebGPU で描く。層（layers.ts）を順に重ね、ブルームと合成（post.ts）を通して画面に出す。
 * シェーダーは WebGL2 版（webgl2.ts）と同じもので、ここにあるのはそれを動かす段取りだけ。
 *
 *   - 最初の1枚に要る層（layers.ts の plan）のパイプラインができたら描き始め、残りは裏で用意して、できた層から加わる
 *   - 値はすべて uniform の配列1本（frame.ts）。粒のバッファは、星の表とマスコットの粒の表だけ
 */

import { DAWN_CORE } from './dawn';
import { FRAME_VEC4, type Frame, type ImageName, type StageRenderer } from './frame';
import { cloudCore, NOISE_CORE, NOISE_SIZE } from './journey';
import { layers, plan, type Layer, type LayerName } from './layers';
import { BLOOM, POST_CORE, type PostName } from './post';
import { wgsl, WGSL_FULL_VS, WGSL_HEAD, wgslPrints, wgslQuads } from './shader';

const HDR: GPUTextureFormat = 'rgba16float';
/** 画像の、縮小した段の数（小さく映るときのちらつきを防ぐ）。月と地球は明るさだけ、海辺の絵は色つき */
const LEVELS = 5;
const FORMAT: Record<ImageName, GPUTextureFormat> = { moon: 'r8unorm', earth: 'r8unorm', atlas: 'rgba8unorm-srgb' };
const BLACK: GPUColor = { r: 0, g: 0, b: 0, a: 0 };

const TABLE = { stars: 1, points: 2 };
const table = (name: 'stars' | 'points') => /* wgsl */ `
@group(0) @binding(${TABLE[name]}) var<storage, read> rows: array<vec4f>;
fn datum(i: u32) -> vec4f { return rows[i]; }
`;
const NOISE = /* wgsl */ `
@group(0) @binding(3) var noiseT: texture_3d<f32>;
@group(0) @binding(4) var wrapS: sampler;
fn noise3(p: vec3f) -> vec3f { return textureSampleLevel(noiseT, wrapS, p, 0.0).xyz; }
`;
const IMAGES = /* wgsl */ `
${NOISE}
@group(0) @binding(5) var edgeS: sampler;
@group(0) @binding(6) var moonT: texture_2d<f32>;
@group(0) @binding(7) var earthT: texture_2d<f32>;
@group(0) @binding(8) var cloudT: texture_2d<f32>;
fn moonTex(uv: vec2f, lod: f32) -> f32 { return textureSampleLevel(moonT, edgeS, uv, lod).x; }
fn earthTex(uv: vec2f, lod: f32) -> f32 { return textureSampleLevel(earthT, edgeS, uv, lod).x; }
fn moonPx() -> f32 { return f32(textureDimensions(moonT).x); }
fn earthPx() -> f32 { return f32(textureDimensions(earthT).x); }
fn cloudTex(uv: vec2f) -> vec4f { return textureSampleLevel(cloudT, edgeS, vec2f(uv.x, 1.0 - uv.y), 0.0); }
`;
const ATLAS_HEAD = /* wgsl */ `
@group(0) @binding(5) var edgeS: sampler;
@group(0) @binding(9) var atlasT: texture_2d<f32>;
fn atlasTex(uv: vec2f, lod: f32) -> vec4f { return textureSampleLevel(atlasT, edgeS, uv, lod); }
`;
const full = (before: string, core: string, call: string) => /* wgsl */ `
${WGSL_HEAD}
${before}
${WGSL_FULL_VS}
${wgsl(core)}
@fragment
fn fs(in: Full) -> @location(0) vec4f { return ${call}; }
`;
const POST_HEAD = /* wgsl */ `
@group(0) @binding(1) var srcT: texture_2d<f32>;
@group(0) @binding(2) var edgeS: sampler;
@group(0) @binding(3) var bloomT: texture_2d<f32>;
fn srcPx() -> vec2f { return vec2f(textureDimensions(srcT)); }
fn srcTex(uv: vec2f) -> vec3f { return textureSampleLevel(srcT, edgeS, vec2f(uv.x, 1.0 - uv.y), 0.0).xyz; }
fn bloomTex(uv: vec2f) -> vec3f { return textureSampleLevel(bloomT, edgeS, vec2f(uv.x, 1.0 - uv.y), 0.0).xyz; }
`;

export async function createWebGPU(canvas: HTMLCanvasElement, small: boolean, nightmare: boolean, onLost: () => void): Promise<StageRenderer | null> {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  const format = navigator.gpu.getPreferredCanvasFormat();

  /* ── 束ね方。層はどれも同じ束を使い、要るものだけを読む ── */
  const V = GPUShaderStage.VERTEX;
  const F = GPUShaderStage.FRAGMENT;
  const sceneLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: V | F, buffer: {} },
      { binding: 1, visibility: V, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: V, buffer: { type: 'read-only-storage' } },
      { binding: 3, visibility: F, texture: { viewDimension: '3d' } },
      { binding: 4, visibility: F, sampler: {} },
      { binding: 5, visibility: F, sampler: {} },
      { binding: 6, visibility: F, texture: {} },
      { binding: 7, visibility: F, texture: {} },
      { binding: 8, visibility: F, texture: {} },
      { binding: 9, visibility: F, texture: {} },
    ],
  });
  const postLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: F, buffer: {} },
      { binding: 1, visibility: F, texture: {} },
      { binding: 2, visibility: F, sampler: {} },
      { binding: 3, visibility: F, texture: {} },
    ],
  });

  /* ── パイプライン（裏で並行して作る） ── */
  const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' };
  const add: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one', operation: 'add' };
  const pipeline = (o: { code: string; layout: GPUBindGroupLayout; format?: GPUTextureFormat; blend?: GPUBlendComponent; strip?: boolean }) => {
    const module = device.createShaderModule({ code: o.code });
    return device.createRenderPipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [o.layout] }),
      vertex: { module, entryPoint: 'vs' },
      fragment: { module, entryPoint: 'fs', targets: [{ format: o.format ?? HDR, blend: o.blend && { color: o.blend, alpha: o.blend } }] },
      primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list' },
    });
  };
  const all: Record<LayerName, Layer> = layers(small);
  const { first: early, later } = plan(all, nightmare);
  const pipes: Partial<Record<LayerName, GPURenderPipeline>> = {};
  const layerPipe = async (name: LayerName) => {
    const l = all[name];
    pipes[name] = await pipeline({
      code: l.full
        ? full(l.textures ? IMAGES : '', l.core, `${name}(in.uv)`)
        : l.print
          ? `${WGSL_HEAD}${ATLAS_HEAD}${l.data ? table(l.data) : ''}${wgslPrints(l.core, name)}`
          : `${WGSL_HEAD}${l.data ? table(l.data) : ''}${wgslQuads(l.core, name, !!l.ink)}`,
      layout: sceneLayout,
      blend: over,
      strip: !l.full,
    });
  };
  const postPipe = (name: PostName) =>
    pipeline({
      code: full(POST_HEAD, POST_CORE(small), `${name}(in.uv)`),
      layout: postLayout,
      format: name === 'composite' ? format : HDR,
      blend: name === 'up' ? add : undefined,
    });
  // 半分の解像度で先に描いておく絵（雲海と夜明けの空）
  const firsts: Partial<Record<'clouds' | 'dawnSky', GPURenderPipeline>> = {};
  const makeFirst = async (name: 'clouds' | 'dawnSky', core: string) => {
    firsts[name] = await pipeline({
      code: full(NOISE, core, name + '(in.uv, fract(52.9829189 * fract(dot(floor(in.pos.xy), vec2f(0.06711056, 0.00583715)))))'),
      layout: sceneLayout,
    });
  };

  let post: Record<PostName, GPURenderPipeline>;
  try {
    // 失敗したら canvas に触れる前に諦める（一度 webgpu で使った canvas からは webgl2 を取れない）
    const [bright, down, up, composite] = await Promise.all([
      ...(['bright', 'down', 'up', 'composite'] as const).map(postPipe),
      ...early.map(layerPipe),
    ]) as GPURenderPipeline[];
    post = { bright, down, up, composite };
  } catch (e) {
    console.warn('[stage] WebGPU のパイプラインを作れません', e);
    device.destroy();
    return null;
  }
  const ctx = canvas.getContext('webgpu');
  if (!ctx) {
    device.destroy();
    return null;
  }
  ctx.configure({ device, format, alphaMode: 'opaque' });
  let alive = true;
  void device.lost.then(() => alive && onLost());

  /* ── 素材 ── */
  const uniform = device.createBuffer({ size: FRAME_VEC4 * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const storage = (data: Frame) => {
    const b = device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(b, 0, data);
    return b;
  };
  const tables = { stars: storage(new Float32Array(4)), points: storage(new Float32Array(4)) };
  const TEX = GPUTextureUsage.TEXTURE_BINDING;
  const blank = device.createTexture({ size: [1, 1], format: HDR, usage: TEX });
  const images: Record<ImageName, GPUTexture> = { moon: blank, earth: blank, atlas: blank };
  const wrap = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' });
  const edge = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });

  // 雲のノイズは GPU で一度だけ作る
  const noise = device.createTexture({ size: [NOISE_SIZE, NOISE_SIZE, NOISE_SIZE], dimension: '3d', format: 'rgba8unorm', usage: TEX | GPUTextureUsage.STORAGE_BINDING });
  const makeNoise = async () => {
    const module = device.createShaderModule({
      code: /* wgsl */ `
@group(0) @binding(0) var made: texture_storage_3d<rgba8unorm, write>;
${NOISE_CORE}
@compute @workgroup_size(4, 4, 4)
fn main(@builtin(global_invocation_id) id: vec3u) { textureStore(made, id, noiseTexel(vec3f(id) / ${NOISE_SIZE}.0)); }
`,
    });
    const pipe = await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'main' } });
    const enc = device.createCommandEncoder();
    const cp = enc.beginComputePass();
    cp.setPipeline(pipe);
    cp.setBindGroup(0, device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: noise.createView() }] }));
    cp.dispatchWorkgroups(NOISE_SIZE / 4, NOISE_SIZE / 4, NOISE_SIZE / 4);
    cp.end();
    device.queue.submit([enc.finish()]);
  };

  // 画像の縮小した段は、1つ上の段を半分に縮めて作る
  const shrinks: Partial<Record<GPUTextureFormat, GPURenderPipeline>> = {};
  const mipmaps = (tex: GPUTexture) => {
    let shrink = shrinks[tex.format];
    if (!shrink) {
      const module = device.createShaderModule({
        code: /* wgsl */ `
${WGSL_FULL_VS}
@group(0) @binding(0) var srcT: texture_2d<f32>;
@group(0) @binding(1) var edgeS: sampler;
@fragment
fn fs(in: Full) -> @location(0) vec4f { return textureSampleLevel(srcT, edgeS, vec2f(in.uv.x, 1.0 - in.uv.y), 0.0); }
`,
      });
      shrink = shrinks[tex.format] = device.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: [{ format: tex.format }] } });
    }
    const enc = device.createCommandEncoder();
    for (let level = 1; level < tex.mipLevelCount; level++) {
      const rp = enc.beginRenderPass({ colorAttachments: [{ view: tex.createView({ baseMipLevel: level, mipLevelCount: 1 }), loadOp: 'clear', storeOp: 'store', clearValue: BLACK }] });
      rp.setPipeline(shrink);
      rp.setBindGroup(0, device.createBindGroup({
        layout: shrink.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: tex.createView({ baseMipLevel: level - 1, mipLevelCount: 1 }) }, { binding: 1, resource: edge }],
      }));
      rp.draw(3);
      rp.end();
    }
    device.queue.submit([enc.finish()]);
  };

  /* ── 描画先（大きさが変わるたびに作り直す） ── */
  interface Pass { view: GPUTextureView; group: GPUBindGroup; pipe: GPURenderPipeline; load: GPULoadOp }
  let targets: GPUTexture[] = [];
  let sceneView: GPUTextureView | null = null;
  let cloud: GPUTexture | null = null;
  let passes: Pass[] = [];
  let compositeGroup: GPUBindGroup | null = null;
  let groups: { scene: GPUBindGroup; clouds: GPUBindGroup } | null = null;

  const target = (w: number, h: number) => {
    const t = device.createTexture({ size: [Math.max(1, w), Math.max(1, h)], format: HDR, usage: TEX | GPUTextureUsage.RENDER_ATTACHMENT });
    targets.push(t);
    return t;
  };
  const postGroup = (src: GPUTexture, bloom: GPUTexture) =>
    device.createBindGroup({
      layout: postLayout,
      entries: [{ binding: 0, resource: { buffer: uniform } }, { binding: 1, resource: src.createView() }, { binding: 2, resource: edge }, { binding: 3, resource: bloom.createView() }],
    });
  const bind = () => {
    if (!cloud) return;
    const make = (clouds: GPUTexture) =>
      device.createBindGroup({
        layout: sceneLayout,
        entries: [
          { buffer: uniform }, { buffer: tables.stars }, { buffer: tables.points }, noise.createView(), wrap, edge,
          images.moon.createView(), images.earth.createView(), clouds.createView(), images.atlas.createView(),
        ].map((resource, binding) => ({ binding, resource })),
      });
    // 雲を描いている間は、描き先の雲の絵を読めない
    groups = { scene: make(cloud), clouds: make(blank) };
  };
  const drawFull = (enc: GPUCommandEncoder, p: Pass) => {
    const rp = enc.beginRenderPass({ colorAttachments: [{ view: p.view, loadOp: p.load, storeOp: 'store', clearValue: BLACK }] });
    rp.setPipeline(p.pipe);
    rp.setBindGroup(0, p.group);
    rp.draw(3);
    rp.end();
  };

  // 残りの層は、描き始めてから用意する
  const ready = Promise.allSettled([makeNoise(), ...(nightmare ? [] : [makeFirst('clouds', cloudCore(small)), makeFirst('dawnSky', DAWN_CORE)]), ...later.map(layerPipe)]).then((results) => {
    for (const r of results) if (alive && r.status === 'rejected') console.warn('[stage] 一部の層を作れません', r.reason);
  });

  return {
    kind: 'webgpu',
    ready,
    resize(w, h, ratio) {
      const pw = Math.max(1, Math.round(w * ratio));
      const ph = Math.max(1, Math.round(h * ratio));
      canvas.width = pw;
      canvas.height = ph;
      targets.forEach((t) => t.destroy());
      targets = [];
      const scene = target(pw, ph);
      sceneView = scene.createView();
      const [cw, ch] = [w, h].map((n) => Math.round(n * Math.min(ratio, 1)));
      cloud = target(cw >> 1, ch >> 1);
      const mips = Array.from({ length: BLOOM.levels }, (_, i) => target(cw >> (i + 1), ch >> (i + 1)));
      const pass = (pipe: GPURenderPipeline, src: GPUTexture, dst: GPUTexture, load: GPULoadOp = 'clear'): Pass => ({ view: dst.createView(), group: postGroup(src, blank), pipe, load });
      passes = [pass(post.bright, scene, mips[0])];
      for (let i = 1; i < mips.length; i++) passes.push(pass(post.down, mips[i - 1], mips[i]));
      for (let i = mips.length - 2; i >= 0; i--) passes.push(pass(post.up, mips[i + 1], mips[i], 'load'));
      compositeGroup = postGroup(scene, mips[0]);
      bind();
    },
    async probe() {
      const from = performance.now();
      await device.queue.onSubmittedWorkDone();
      return performance.now() - from;
    },
    setData(name, data) {
      tables[name].destroy();
      tables[name] = storage(data);
      bind();
    },
    setImage(name, image) {
      const t = device.createTexture({ size: [image.width, image.height], format: FORMAT[name], mipLevelCount: LEVELS, usage: TEX | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
      device.queue.copyExternalImageToTexture({ source: image }, { texture: t, premultipliedAlpha: name === 'atlas' }, [image.width, image.height]);
      mipmaps(t);
      if (images[name] !== blank) images[name].destroy();
      images[name] = t;
      bind();
    },
    render(frame, draws, first) {
      if (!groups || !sceneView || !compositeGroup || !cloud) return;
      device.queue.writeBuffer(uniform, 0, frame);
      const enc = device.createCommandEncoder();
      const firstPipe = first && firsts[first];
      if (firstPipe) drawFull(enc, { view: cloud.createView(), group: groups.clouds, pipe: firstPipe, load: 'clear' });
      const rp = enc.beginRenderPass({ colorAttachments: [{ view: sceneView, loadOp: 'clear', storeOp: 'store', clearValue: BLACK }] });
      rp.setBindGroup(0, groups.scene);
      for (const d of draws) {
        const pipe = pipes[d.layer];
        if (!pipe) continue;
        rp.setPipeline(pipe);
        if (all[d.layer].full) rp.draw(3);
        else rp.draw(4, d.count, 0, d.first ?? 0);
      }
      rp.end();
      for (const p of passes) drawFull(enc, p);
      drawFull(enc, { view: ctx.getCurrentTexture().createView(), group: compositeGroup, pipe: post.composite, load: 'clear' });
      device.queue.submit([enc.finish()]);
    },
    destroy() {
      alive = false;
      device.destroy();
    },
  };
}
