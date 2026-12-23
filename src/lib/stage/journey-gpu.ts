/// <reference types="@webgpu/types" />
/** 旅の景色（journey.ts）の WebGPU 版の描画。空の粒の上に、アルファつきで月・地球・雲を重ねる */

import { cloudWgsl, globeWgsl, GLOBE_LEVELS, JOURNEY_VEC4, loadGlobe, makeNoise, NOISE_SIZE, setReady, type JourneyPose } from './journey';

const HEAD = /* wgsl */ `
const PI: f32 = 3.14159265;
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f }
@vertex
fn vs(@builtin(vertex_index) vi: u32) -> VOut {
  let p = vec2f(f32((vi << 1u) & 2u) * 2.0 - 1.0, f32(vi & 2u) * 2.0 - 1.0);
  var o: VOut;
  o.pos = vec4f(p, 0.0, 1.0);
  o.uv = p * 0.5 + 0.5;
  return o;
}
@group(0) @binding(0) var<uniform> JU: array<vec4f, ${JOURNEY_VEC4}>;
@group(0) @binding(1) var noiseT: texture_3d<f32>;
@group(0) @binding(2) var wrapS: sampler;
fn noise3(p: vec3f) -> vec3f { return textureSampleLevel(noiseT, wrapS, p, 0.0).xyz; }
`;
const CLOUD = (small: boolean) => /* wgsl */ `
${HEAD}
${cloudWgsl(small)}
@fragment
fn fs(in: VOut) -> @location(0) vec4f {
  let g = fract(52.9829189 * fract(dot(floor(in.pos.xy), vec2f(0.06711056, 0.00583715))));
  return clouds(in.uv, g);
}
`;
const GLOBE = /* wgsl */ `
${HEAD}
@group(0) @binding(3) var edgeS: sampler;
@group(0) @binding(4) var moonT: texture_2d<f32>;
@group(0) @binding(5) var earthT: texture_2d<f32>;
@group(0) @binding(6) var cloudT: texture_2d<f32>;
fn moonTex(uv: vec2f, lod: f32) -> f32 { return textureSampleLevel(moonT, edgeS, uv, lod).x; }
fn earthTex(uv: vec2f, lod: f32) -> f32 { return textureSampleLevel(earthT, edgeS, uv, lod).x; }
fn cloudTex(uv: vec2f) -> vec4f { return textureSampleLevel(cloudT, edgeS, vec2f(uv.x, 1.0 - uv.y), 0.0); }
${globeWgsl}
@fragment
fn fs(in: VOut) -> @location(0) vec4f { return globes(in.uv, 1.0 / abs(JU[6].w)); }
`;

export function createJourneyGpu(o: { device: GPUDevice; hdr: GPUTextureFormat; small: boolean }) {
  const { device, hdr, small } = o;
  const pipe = (code: string, blend?: GPUBlendState) => {
    const module = device.createShaderModule({ code });
    return device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vs' },
      fragment: { module, entryPoint: 'fs', targets: [{ format: hdr, blend }] },
    });
  };
  const cloudPipe = pipe(CLOUD(small));
  const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' };
  const globePipe = pipe(GLOBE, { color: over, alpha: over });

  const buf = device.createBuffer({ size: JOURNEY_VEC4 * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const TEX = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT;
  const blank = () => device.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: TEX });
  const noise = device.createTexture({
    size: [NOISE_SIZE, NOISE_SIZE, NOISE_SIZE],
    dimension: '3d',
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  let moon = blank();
  let earth = blank();
  let cloud: GPUTexture | null = null;
  const wrap = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' });
  const edge = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });

  let cloudGroup: GPUBindGroup | null = null;
  let globeGroup: GPUBindGroup | null = null;
  const bind = () => {
    if (!cloud) return;
    const make = (p: GPURenderPipeline, list: [number, GPUBindingResource][]) =>
      device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: list.map(([binding, resource]) => ({ binding, resource })) });
    const shared: [number, GPUBindingResource][] = [[0, { buffer: buf }], [1, noise.createView()], [2, wrap]];
    cloudGroup = make(cloudPipe, shared);
    globeGroup = make(globePipe, [...shared, [3, edge], [4, moon.createView()], [5, earth.createView()], [6, cloud.createView()]]);
  };

  let alive = true;
  let texReady = 0;
  let noiseReady = 0;
  let loading = false;
  const upload = (levels: ImageBitmap[]) => {
    const t = device.createTexture({ size: [levels[0].width, levels[0].height], format: 'rgba8unorm', mipLevelCount: GLOBE_LEVELS, usage: TEX });
    levels.forEach((b, mipLevel) => {
      device.queue.copyExternalImageToTexture({ source: b }, { texture: t, mipLevel }, [b.width, b.height]);
      b.close();
    });
    return t;
  };
  const load = async (changed: () => void) => {
    if (loading) return;
    loading = true;
    const [m, e] = await Promise.all([loadGlobe('moon', small), loadGlobe('earth', small)]);
    if (!alive) return;
    if (m && e) {
      moon.destroy();
      earth.destroy();
      moon = upload(m);
      earth = upload(e);
      texReady = 1;
      bind();
      changed();
    }
    const n = await makeNoise(() => alive);
    if (!n || !alive) return;
    device.queue.writeTexture({ texture: noise }, n as Uint8Array<ArrayBuffer>, { bytesPerRow: NOISE_SIZE * 4, rowsPerImage: NOISE_SIZE }, [NOISE_SIZE, NOISE_SIZE, NOISE_SIZE]);
    noiseReady = 1;
    changed();
  };

  let h = 1;
  return {
    load,
    resize(w: number, height: number) {
      h = height;
      cloud?.destroy();
      cloud = device.createTexture({
        size: [Math.max(1, w >> 1), Math.max(1, height >> 1)],
        format: hdr,
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      });
      bind();
    },
    update(p: JourneyPose) {
      setReady(p, texReady, noiseReady, h);
      device.queue.writeBuffer(buf, 0, p.data as Float32Array<ArrayBuffer>);
    },
    /** 雲を半分の解像度で描いておく（本体の描画パスの前に呼ぶ） */
    encodeClouds(enc: GPUCommandEncoder, p: JourneyPose) {
      if (!cloud || !cloudGroup || !p.clouds) return;
      const rp = enc.beginRenderPass({ colorAttachments: [{ view: cloud.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
      if (noiseReady) {
        rp.setPipeline(cloudPipe);
        rp.setBindGroup(0, cloudGroup);
        rp.draw(3);
      }
      rp.end();
    },
    draw(rp: GPURenderPassEncoder, p: JourneyPose) {
      if (!globeGroup || !p.active) return;
      rp.setPipeline(globePipe);
      rp.setBindGroup(0, globeGroup);
      rp.draw(3);
    },
    destroy() {
      alive = false;
      [moon, earth, noise].forEach((t) => t.destroy());
      cloud?.destroy();
      buf.destroy();
    },
  };
}
