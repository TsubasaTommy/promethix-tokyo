/**
 * WebGL2 で描く（WebGPU が使えないブラウザ向け）。段取りも絵も webgpu.ts と同じ。
 * 粒の表は RGBA32F の画像に並べ、頂点シェーダーが番号で読む。
 */

import { DAWN_CORE } from './dawn';
import { FRAME_VEC4, type StageRenderer } from './frame';
import { cloudCore, NOISE_CORE, NOISE_SIZE } from './journey';
import { layers, plan, type Layer, type LayerName } from './layers';
import { BLOOM, POST_CORE, type PostName } from './post';
import { glsl, GLSL_FULL_VS, GLSL_HEAD, glslPrints, glslQuads } from './shader';

/** 画像の割り当て（全シェーダー共通の番号） */
const UNIT = { uSrc: 0, uBloom: 1, uNoise: 2, uMoon: 3, uEarth: 4, uCloud: 5, uStars: 6, uPoints: 7, uAtlas: 8 } as const;
const IMAGE_UNIT = { moon: UNIT.uMoon, earth: UNIT.uEarth, atlas: UNIT.uAtlas };
/** 粒の表を並べる画像の幅 */
const ROW = 1024;

const VERSION = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
`;
const HEAD = VERSION + GLSL_HEAD;
const table = (name: 'stars' | 'points') => {
  const u = name === 'stars' ? 'uStars' : 'uPoints';
  return `uniform sampler2D ${u};\nvec4 datum(uint i) { return texelFetch(${u}, ivec2(int(i) % ${ROW}, int(i) / ${ROW}), 0); }\n`;
};
const NOISE = /* glsl */ `
uniform sampler3D uNoise;
vec3 noise3(vec3 p) { return textureLod(uNoise, p, 0.0).xyz; }
`;
const IMAGES = /* glsl */ `
${NOISE}
uniform sampler2D uMoon;
uniform sampler2D uEarth;
uniform sampler2D uCloud;
float moonTex(vec2 uv, float lod) { return textureLod(uMoon, uv, lod).x; }
float earthTex(vec2 uv, float lod) { return textureLod(uEarth, uv, lod).x; }
float moonPx() { return float(textureSize(uMoon, 0).x); }
float earthPx() { return float(textureSize(uEarth, 0).x); }
vec4 cloudTex(vec2 uv) { return textureLod(uCloud, uv, 0.0); }
`;
const ATLAS_HEAD = /* glsl */ `
uniform sampler2D uAtlas;
vec4 atlasTex(vec2 uv, float lod) { return textureLod(uAtlas, uv, lod); }
`;
const POST_HEAD = /* glsl */ `
uniform sampler2D uSrc;
uniform sampler2D uBloom;
vec2 srcPx() { return vec2(textureSize(uSrc, 0)); }
vec3 srcTex(vec2 uv) { return textureLod(uSrc, uv, 0.0).xyz; }
vec3 bloomTex(vec2 uv) { return textureLod(uBloom, uv, 0.0).xyz; }
`;
const full = (before: string, core: string, call: string) => `${HEAD}${before}
in vec2 vUv;
out vec4 color;
${glsl(core)}
void main() { color = ${call}; }`;

interface Target { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number }

export async function createWebGL2(canvas: HTMLCanvasElement, small: boolean, nightmare: boolean, onLost: () => void): Promise<StageRenderer | null> {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  // 半精度の描画先が使えない環境では 8bit で代用する（明るいところの階調が粗くなるだけ）
  const half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  let alive = true;
  const lost = (e: Event) => {
    e.preventDefault();
    if (alive) onLost();
  };
  canvas.addEventListener('webglcontextlost', lost);

  /* ── シェーダー（裏で並行して作れる環境では、できあがりを待つ間も画面を止めない） ── */
  const programs: WebGLProgram[] = [];
  const build = async (vs: string, fs: string): Promise<WebGLProgram> => {
    const prog = gl.createProgram()!;
    programs.push(prog);
    const shaders = ([[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const).map(([type, src]) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(prog, sh);
      return sh;
    });
    gl.linkProgram(prog);
    do await new Promise((r) => setTimeout(r, parallel ? 12 : 0));
    while (alive && parallel && !gl.isContextLost() && !gl.getProgramParameter(prog, parallel.COMPLETION_STATUS_KHR));
    if (!alive) throw new Error('destroyed');
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(shaders.map((sh) => gl.getShaderInfoLog(sh)).join('\n') || gl.getProgramInfoLog(prog) || 'link');
    }
    shaders.forEach((sh) => gl.deleteShader(sh));
    const block = gl.getUniformBlockIndex(prog, 'Frame');
    if (block !== gl.INVALID_INDEX) gl.uniformBlockBinding(prog, block, 0);
    gl.useProgram(prog);
    for (const [name, unit] of Object.entries(UNIT)) gl.uniform1i(gl.getUniformLocation(prog, name), unit);
    return prog;
  };
  const FULL_VS = VERSION + GLSL_FULL_VS;
  const all: Record<LayerName, Layer> = layers(small);
  const { first: early, later } = plan(all, nightmare);
  const pipes: Partial<Record<LayerName, { prog: WebGLProgram; first: WebGLUniformLocation | null }>> = {};
  const layerProgram = async (name: LayerName) => {
    const l = all[name];
    let prog: WebGLProgram;
    if (l.full) prog = await build(FULL_VS, full(l.textures ? IMAGES : '', l.core, `${name}(vUv)`));
    else if (l.print) {
      const q = glslPrints(l.core, name);
      const head = `${HEAD}${ATLAS_HEAD}${l.data ? table(l.data) : ''}`;
      prog = await build(head + q.vs, head + q.fs);
    } else {
      const q = glslQuads(l.core, name, !!l.ink);
      prog = await build(`${HEAD}${l.data ? table(l.data) : ''}${q.vs}`, VERSION + q.fs);
    }
    pipes[name] = { prog, first: gl.getUniformLocation(prog, 'uFirst') };
  };
  const postProgram = (name: PostName) => build(FULL_VS, full(POST_HEAD, POST_CORE(small), `${name}(vUv)`));
  // 半分の解像度で先に描いておく絵（雲海と夜明けの空）
  const firsts: Partial<Record<'clouds' | 'dawnSky', WebGLProgram>> = {};
  const makeFirst = async (name: 'clouds' | 'dawnSky', core: string) => {
    firsts[name] = await build(FULL_VS, full(NOISE, core, name + '(vUv, fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))))'));
  };

  let post: Record<PostName, WebGLProgram>;
  try {
    const [bright, down, up, composite] = await Promise.all([
      ...(['bright', 'down', 'up', 'composite'] as const).map(postProgram),
      ...early.map(layerProgram),
    ]) as WebGLProgram[];
    post = { bright, down, up, composite };
  } catch (e) {
    console.warn('[stage] WebGL2 のシェーダーを作れません', e);
    alive = false;
    return null;
  }

  /* ── 素材 ── */
  const uniform = gl.createBuffer()!;
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, uniform);
  gl.bufferData(gl.UNIFORM_BUFFER, FRAME_VEC4 * 16, gl.DYNAMIC_DRAW);
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);

  const image = (unit: number, kind: number, min: number, mag: number, wrap: number) => {
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(kind, t);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, mag);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(kind, k, wrap);
    return t;
  };
  const flat2d = (unit: number, linear = true) => {
    const t = image(unit, gl.TEXTURE_2D, linear ? gl.LINEAR : gl.NEAREST, linear ? gl.LINEAR : gl.NEAREST, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return t;
  };
  const textures: WebGLTexture[] = [flat2d(UNIT.uMoon), flat2d(UNIT.uEarth), flat2d(UNIT.uAtlas), flat2d(UNIT.uStars, false), flat2d(UNIT.uPoints, false)];
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  // 雲のノイズは GPU で一度だけ作る（奥行きの1枚ずつ）
  const noise = image(UNIT.uNoise, gl.TEXTURE_3D, gl.LINEAR, gl.LINEAR, gl.REPEAT);
  textures.push(noise);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const makeNoise = async () => {
    const prog = await build(FULL_VS, `${VERSION}
uniform float uSlice;
out vec4 color;
${glsl(NOISE_CORE)}
void main() { color = noiseTexel(vec3(floor(gl_FragCoord.xy), uSlice) / ${NOISE_SIZE}.0); }`);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, NOISE_SIZE, NOISE_SIZE);
    gl.disable(gl.BLEND);
    const slice = gl.getUniformLocation(prog, 'uSlice');
    for (let z = 0; z < NOISE_SIZE; z++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, noise, 0, z);
      gl.uniform1f(slice, z);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.deleteFramebuffer(fbo);
  };

  /* ── 描画先（大きさが変わるたびに作り直す） ── */
  let targets: Target[] = [];
  let scene: Target | null = null;
  let cloud: Target | null = null;
  let mips: Target[] = [];
  const target = (unit: number, w: number, h: number): Target => {
    const [tw, th] = [Math.max(1, w), Math.max(1, h)];
    const tex = image(unit, gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, tw, th, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const t = { tex, fbo, w: tw, h: th };
    targets.push(t);
    return t;
  };
  const into = (t: Target | null) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
    gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height);
  };
  const read = (unit: number, t: Target) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
  };
  const drawFull = (prog: WebGLProgram, src: Target, dst: Target | null) => {
    into(dst);
    read(UNIT.uSrc, src);
    gl.useProgram(prog);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const ready = Promise.allSettled([makeNoise(), ...(nightmare ? [] : [makeFirst('clouds', cloudCore(small)), makeFirst('dawnSky', DAWN_CORE)]), ...later.map(layerProgram)]).then((results) => {
    for (const r of results) if (alive && r.status === 'rejected') console.warn('[stage] 一部の層を作れません', r.reason);
  });

  return {
    kind: 'webgl2',
    ready,
    resize(w, h, ratio) {
      const pw = Math.max(1, Math.round(w * ratio));
      const ph = Math.max(1, Math.round(h * ratio));
      canvas.width = pw;
      canvas.height = ph;
      for (const t of targets) {
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fbo);
      }
      targets = [];
      scene = target(UNIT.uSrc, pw, ph);
      const [cw, ch] = [w, h].map((n) => Math.round(n * Math.min(ratio, 1)));
      mips = Array.from({ length: BLOOM.levels }, (_, i) => target(UNIT.uSrc, cw >> (i + 1), ch >> (i + 1)));
      cloud = target(UNIT.uCloud, cw >> 1, ch >> 1);
    },
    setData(name, data) {
      const rows = Math.ceil(data.length / 4 / ROW);
      const padded = new Float32Array(rows * ROW * 4);
      padded.set(data);
      gl.activeTexture(gl.TEXTURE0 + (name === 'stars' ? UNIT.uStars : UNIT.uPoints));
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, ROW, rows, 0, gl.RGBA, gl.FLOAT, padded);
    },
    setImage(name, source) {
      const color = name === 'atlas';
      gl.activeTexture(gl.TEXTURE0 + IMAGE_UNIT[name]);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, color);
      gl.texImage2D(gl.TEXTURE_2D, 0, color ? gl.SRGB8_ALPHA8 : gl.R8, color ? gl.RGBA : gl.RED, gl.UNSIGNED_BYTE, source);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 4);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    render(frame, draws, first) {
      if (!scene || !cloud) return;
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, frame);
      gl.disable(gl.BLEND);
      const firstProg = first && firsts[first];
      if (firstProg) {
        // 描き先を読んだままにしない（帰還ループになる）
        gl.activeTexture(gl.TEXTURE0 + UNIT.uCloud);
        gl.bindTexture(gl.TEXTURE_2D, null);
        into(cloud);
        gl.useProgram(firstProg);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        read(UNIT.uCloud, cloud);
      }
      gl.activeTexture(gl.TEXTURE0 + UNIT.uSrc);
      gl.bindTexture(gl.TEXTURE_2D, null);
      into(scene);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      for (const d of draws) {
        const p = pipes[d.layer];
        if (!p) continue;
        gl.useProgram(p.prog);
        if (all[d.layer].full) gl.drawArrays(gl.TRIANGLES, 0, 3);
        else {
          gl.uniform1ui(p.first, d.first ?? 0);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, d.count);
        }
      }
      gl.disable(gl.BLEND);
      drawFull(post.bright, scene, mips[0]);
      for (let i = 1; i < mips.length; i++) drawFull(post.down, mips[i - 1], mips[i]);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = mips.length - 2; i >= 0; i--) drawFull(post.up, mips[i + 1], mips[i]);
      gl.disable(gl.BLEND);
      read(UNIT.uBloom, mips[0]);
      drawFull(post.composite, scene, null);
    },
    destroy() {
      alive = false;
      canvas.removeEventListener('webglcontextlost', lost);
      programs.forEach((p) => gl.deleteProgram(p));
      textures.forEach((t) => gl.deleteTexture(t));
      for (const t of targets) {
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fbo);
      }
      gl.deleteBuffer(uniform);
      gl.deleteVertexArray(vao);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
