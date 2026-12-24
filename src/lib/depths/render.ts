/**
 * 「海図の外」の描画（WebGL2。ライブラリなし）。1フレームの流れ:
 *   1. 手の灯のまわり6方向の影（近くの建物と、影の体）
 *   2. ぬれた床と水に映る景色（床を鏡にして、半分の大きさで描く）
 *   3. 本番。空 → 建物 → 動くもの → 人 → 壁の字 → 水 → 炎 → ほこり → 手と灯
 *   4. にじみと仕上げ
 * 燭台と常夜灯の影は動かないので、場所に入ったときに上から見た1枚として焼いておく（visibility()）。
 */
import { CELL, OPAQUE, cellAt, floorAt, toWorld, type Level, type LevelId } from './levels';
import { buildLevel, sandAt } from './build';
import { EYE, type Game } from './game';
import { LAYERS, MATERIAL_FS } from './materials';
import { apply, camera, chain, identity, move, mul, perspective, planes, posture, rotY, rotZ, scaling, stanceOf, uncamera, visible, type Mat4 } from './math';
import { STRIDE, seeded, type Baked, type V3 } from './mesh';
import { TALL, boyMesh, dynamicMesh, figureMesh, heldMesh, type DynamicId } from './props';
import {
  DECAL_FS, DECAL_VS, DOWN_FS, DUST_FS, DUST_VS, FINAL_FS, FLAME_FS, FLAME_VS, FULL_VS, LAMP_RANGE, MAX_LIGHTS, SHADOW_FS, SKY_FS, SOLID_FS, SOLID_VS,
  UP_FS, WATER_FS, WATER_VS,
} from './shaders';
import { drawWritings } from './writing';

/** 影の解像度と、近い面・遠い面 */
const CUBE = 512;
const NEAR = 0.05;
const FAR = LAMP_RANGE + 1;
const VIS = 128;
const BLOOM = 5;

/** 場所ごとの光と霧。水は 水面の高さ・ゆれ・濁り */
interface Mood {
  fog: [number, number, number, number];
  amb: V3;
  sun: V3;
  sunDir: V3;
  wet: number;
  dust: number;
  sky: number;
  water?: { y: number; swell: number; tint: [number, number, number, number]; cells: string };
}
const DOWN: V3 = [0.12, 0.96, -0.25];
const MOODS: Record<LevelId, Mood> = {
  gate: { fog: [0.005, 0.0062, 0.0075, 0.05], amb: [0.03, 0.036, 0.044], sun: [0, 0, 0], sunDir: DOWN, wet: 0.8, dust: 1, sky: 0, water: { y: -0.012, swell: 0.6, tint: [0.02, 0.028, 0.03, 0.3], cells: ',' } },
  hall: { fog: [0.0062, 0.0078, 0.0095, 0.034], amb: [0.034, 0.042, 0.052], sun: [0.02, 0.026, 0.034], sunDir: DOWN, wet: 0.9, dust: 1.2, sky: 0, water: { y: -0.012, swell: 0.6, tint: [0.02, 0.028, 0.03, 0.3], cells: ',' } },
  town: { fog: [0.0105, 0.0135, 0.017, 0.036], amb: [0.036, 0.045, 0.058], sun: [0.05, 0.058, 0.07], sunDir: DOWN, wet: 0.75, dust: 0.8, sky: 1, water: { y: -0.5, swell: 1, tint: [0.012, 0.02, 0.024, 0.72], cells: '~i' } },
  church: { fog: [0.0072, 0.0078, 0.0092, 0.034], amb: [0.036, 0.04, 0.05], sun: [0.018, 0.022, 0.03], sunDir: [0, 0.6, -0.8], wet: 0.7, dust: 1.4, sky: 0 },
  deep: { fog: [0.006, 0.0062, 0.0072, 0.03], amb: [0.028, 0.03, 0.036], sun: [0, 0, 0], sunDir: DOWN, wet: 0, dust: 1.6, sky: 0 },
  shore: { fog: [0.3, 0.19, 0.17, 0.011], amb: [0.2, 0.22, 0.33], sun: [1.25, 0.62, 0.32], sunDir: [0.36, 0.13, -0.92], wet: 0, dust: 0.3, sky: 2, water: { y: 0, swell: 1.5, tint: [0.1, 0.16, 0.2, 0.55], cells: '' } },
};

interface Glow {
  id: string;
  at: V3;
  strength: number;
  color: V3;
  layer: number;
  /** 炎の大きさ。0 なら光だけ */
  flame: number;
}
interface Geometry {
  vao: WebGLVertexArrayObject;
  parts: Baked['parts'];
  buffers: WebGLBuffer[];
}

export type Renderer = NonNullable<ReturnType<typeof createRenderer>>;

export function createRenderer(canvas: HTMLCanvasElement, small: boolean) {
  const context = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!context || !context.getExtension('EXT_color_buffer_float')) return null;
  const gl = context;
  gl.getExtension('OES_texture_float_linear');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const samples = Math.min(4, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array).slice(0, 1));

  /* ── 部品 ── */
  const programs: { p: WebGLProgram; at: Map<string, WebGLUniformLocation | null> }[] = [];
  const program = (vs: string, fs: string) => {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(`[depths] ${gl.getShaderInfoLog(s)}`);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    const made = { p, at: new Map<string, WebGLUniformLocation | null>() };
    programs.push(made);
    return made;
  };
  type Program = ReturnType<typeof program>;
  let current: Program;
  const using = (p: Program) => {
    current = p;
    gl.useProgram(p.p);
  };
  const loc = (name: string) => {
    let l = current.at.get(name);
    if (l === undefined) {
      l = gl.getUniformLocation(current.p, name);
      current.at.set(name, l);
    }
    return l;
  };
  const f1 = (n: string, v: number) => gl.uniform1f(loc(n), v);
  const i1 = (n: string, v: number) => gl.uniform1i(loc(n), v);
  const f3 = (n: string, v: ArrayLike<number>) => gl.uniform3f(loc(n), v[0], v[1], v[2]);
  const f4 = (n: string, a: number, b: number, c: number, d: number) => gl.uniform4f(loc(n), a, b, c, d);
  const m4 = (n: string, v: Mat4) => gl.uniformMatrix4fv(loc(n), false, v);
  const bind = (unit: number, target: number, t: WebGLTexture | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, t);
  };

  const solid = program(SOLID_VS, SOLID_FS);
  const shadow = program(SOLID_VS, SHADOW_FS);
  const water = program(WATER_VS, WATER_FS);
  const decal = program(DECAL_VS, DECAL_FS);
  const flame = program(FLAME_VS, FLAME_FS);
  const dust = program(DUST_VS, DUST_FS);
  const sky = program(FULL_VS, SKY_FS);
  const down = program(FULL_VS, DOWN_FS);
  const up = program(FULL_VS, UP_FS);
  const final = program(FULL_VS, FINAL_FS);
  const none = gl.createVertexArray();

  /* ── 素材 ── */
  const texSize = small ? 512 : 1024;
  const materials = gl.createTexture();
  {
    const make = program(FULL_VS, MATERIAL_FS);
    bind(0, gl.TEXTURE_2D_ARRAY, materials);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(texSize) + 1, gl.RGBA8, texSize, texSize, LAYERS);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(0, 0, texSize, texSize);
    using(make);
    gl.bindVertexArray(none);
    for (let i = 0; i < LAYERS; i++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, materials, 0, i);
      i1('uLayer', i);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.deleteFramebuffer(fb);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, small ? 4 : 8);
  }

  /* ── 影の6面 ── */
  const cube = gl.createTexture();
  bind(3, gl.TEXTURE_CUBE_MAP, cube);
  gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1, gl.DEPTH_COMPONENT24, CUBE, CUBE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const cubeFb = gl.createFramebuffer();
  const lens = perspective(Math.PI / 2, 1, NEAR, FAR);
  const FACES: [V3, V3][] = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
  const faceView = ([f, u]: [V3, V3], e: V3): Mat4 => {
    const s: V3 = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
    return mul(new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, 0, 0, 0, 1]), move(-e[0], -e[1], -e[2]));
  };

  /* ── 立体 ── */
  const upload = (b: Baked): Geometry => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, b.vertices, gl.STATIC_DRAW);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, b.indices, gl.STATIC_DRAW);
    for (let i = 0; i < 6; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0);
    gl.vertexAttribPointer(1, 3, gl.BYTE, true, STRIDE, 12);
    gl.vertexAttribIPointer(2, 1, gl.UNSIGNED_BYTE, STRIDE, 15);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, STRIDE, 16);
    gl.vertexAttribPointer(4, 3, gl.UNSIGNED_BYTE, true, STRIDE, 24);
    gl.vertexAttribIPointer(5, 1, gl.UNSIGNED_BYTE, STRIDE, 27);
    gl.bindVertexArray(null);
    return { vao, parts: b.parts, buffers: [vb, ib] };
  };
  const discard = (g: Geometry | null) => {
    if (!g) return;
    gl.deleteVertexArray(g.vao);
    g.buffers.forEach((b) => gl.deleteBuffer(b));
  };
  const drawAll = (g: Geometry) => {
    gl.bindVertexArray(g.vao);
    for (const p of g.parts) gl.drawElements(gl.TRIANGLES, p.count, gl.UNSIGNED_INT, p.start * 4);
  };
  const drawSeen = (g: Geometry, ps: number[][], keep: (p: Baked['parts'][number]) => boolean = () => true) => {
    gl.bindVertexArray(g.vao);
    for (const p of g.parts) if (visible(ps, p.min, p.max) && keep(p)) gl.drawElements(gl.TRIANGLES, p.count, gl.UNSIGNED_INT, p.start * 4);
  };
  const tall = upload(figureMesh(TALL));
  const boyBody = upload(boyMesh(false));
  const boyHead = upload(boyMesh(true));
  const held = upload(heldMesh());
  const dynamics = Object.fromEntries((['lantern', 'key', 'cabin', 'crypt', 'slab'] as DynamicId[]).map((id) => [id, upload(dynamicMesh(id))])) as Record<DynamicId, Geometry>;

  const floats = (sizes: number[]) => {
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = sizes.reduce((a, b) => a + b) * 4;
    sizes.reduce((o, n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, o);
      return o + n * 4;
    }, 0);
    gl.bindVertexArray(null);
    return {
      vao, count: 0,
      fill(data: Float32Array) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
        this.count = data.length / (stride / 4);
      },
    };
  };
  const words = floats([3, 2, 1]);
  const dials = floats([3, 2, 1]);
  const pond = floats([3]);
  const text = gl.createTexture();
  const occ = gl.createTexture();
  const vis = gl.createTexture();

  /* ── 描画先 ── */
  interface Target { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }
  let targets: Target[] = [];
  let mirror: (Target & { depth: WebGLRenderbuffer }) | null = null;
  let resolve: Target | null = null;
  let multi: { fb: WebGLFramebuffer; color: WebGLRenderbuffer; depth: WebGLRenderbuffer } | null = null;
  let W = 0;
  let Hh = 0;
  const target = (w: number, h: number, mips = false): Target => {
    const tex = gl.createTexture();
    bind(6, gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA16F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb, tex, w, h };
  };
  const drop = () => {
    for (const t of [...targets, resolve, mirror]) if (t) {
      gl.deleteFramebuffer(t.fb);
      gl.deleteTexture(t.tex);
    }
    if (mirror) gl.deleteRenderbuffer(mirror.depth);
    if (multi) {
      gl.deleteFramebuffer(multi.fb);
      gl.deleteRenderbuffer(multi.color);
      gl.deleteRenderbuffer(multi.depth);
    }
    targets = [];
  };
  const size = (w: number, h: number) => {
    if (w === W && h === Hh) return;
    drop();
    W = w;
    Hh = h;
    canvas.width = w;
    canvas.height = h;
    resolve = target(w, h);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    const buffer = (format: number, slot: number) => {
      const rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, rb);
      return rb;
    };
    multi = { fb, color: buffer(gl.RGBA16F, gl.COLOR_ATTACHMENT0), depth: buffer(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT) };
    let [bw, bh] = [w, h];
    for (let i = 0; i < BLOOM; i++) {
      bw = Math.max(2, bw >> 1);
      bh = Math.max(2, bh >> 1);
      targets.push(target(bw, bh));
    }
    const m = target(Math.max(2, w >> 1), Math.max(2, h >> 1), true);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, m.w, m.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    mirror = { ...m, depth };
  };

  /* ── 場所 ── */
  let level: Level | null = null;
  let mood = MOODS.gate;
  let mesh: Geometry | null = null;
  let glows: Glow[] = [];
  let writings: ReturnType<typeof drawWritings> | null = null;
  let builtFor = '';
  /** 開いた戸の進み具合 */
  const opened = { cabin: 0, crypt: 0, slab: 0 };

  const glowsOf = (l: Level): Glow[] => {
    const out: Glow[] = [];
    const amber: V3 = [1, 0.55, 0.22];
    for (const t of l.things) {
      const [x, z] = [toWorld(t.at[0]), toWorld(t.at[1])];
      const y = floorAt(l, x, z);
      if (t.kind === 'candle') out.push({ id: t.id, at: [x, y + 1.36, z], strength: 6, color: amber, layer: 0, flame: 0.085 });
      if (t.kind === 'lamp') out.push({ id: t.id, at: [x, y + 2.93, z], strength: 22, color: [1, 0.6, 0.27], layer: 0, flame: 0.16 });
      if (t.kind === 'heart') out.push({ id: t.id, at: [x, y + 1.32, z], strength: 8, color: amber, layer: 0, flame: 0.17 });
    }
    // 自分の灯を持つ前にも見えるように、割れ目からの弱い光
    if (l.id === 'gate') out.push({ id: '', at: [14, 4.6, 39.5], strength: 2.4, color: [0.42, 0.6, 0.85], layer: 0, flame: 0 });
    if (l.id === 'hall') out.push({ id: '', at: [17, 11, 33.5], strength: 5, color: [0.35, 0.5, 0.72], layer: 0, flame: 0 }, { id: '', at: [17, 10, 4], strength: 4, color: [0.35, 0.5, 0.72], layer: 0, flame: 0 });
    if (l.id === 'church') out.push({ id: '', at: [19, 8.6, 11.5], strength: 5, color: [0.5, 0.42, 0.5], layer: 0, flame: 0 }, { id: '', at: [19, 9, 23], strength: 3.2, color: [0.32, 0.44, 0.62], layer: 0, flame: 0 });
    out.forEach((g, i) => (g.layer = i));
    return out;
  };

  /** 上から見た、壁の近さ（すみの暗さ）と、屋根の下かどうか。それと、灯ごとの壁の影 */
  const bakeMaps = (l: Level) => {
    const cols = l.map[0].length;
    const rows = l.map.length;
    const flat = l.id !== 'deep' && l.id !== 'shore';
    const wall = (x: number, z: number) => flat && OPAQUE.has(cellAt(l, Math.floor(x), Math.floor(z)));
    const posts: { x: number; z: number; r: number }[] = [];
    if (flat) {
      l.map.forEach((row, z) => [...row].forEach((c, x) => c === 'o' && posts.push({ x: x + 0.5, z: z + 0.5, r: 0.2 })));
      l.props.forEach((p) => p.r && p.r > 0.35 && posts.push({ x: p.at[0] + 0.5, z: p.at[1] + 0.5, r: p.r / CELL * 0.8 }));
    }
    const data = new Uint8Array(VIS * VIS * 2);
    const raw = new Float32Array(VIS * VIS);
    for (let j = 0; j < VIS; j++) for (let i = 0; i < VIS; i++) {
      const [x, z] = [((i + 0.5) / VIS) * cols, ((j + 0.5) / VIS) * rows];
      raw[j * VIS + i] = wall(x, z) ? 1 : posts.some((p) => Math.hypot(p.x - x, p.z - z) < p.r) ? 0.7 : 0;
      data[(j * VIS + i) * 2 + 1] = '_d'.includes(cellAt(l, Math.floor(x), Math.floor(z))) ? 255 : 0;
    }
    const [rx, rz] = [Math.max(1, Math.round((0.32 * VIS) / cols)), Math.max(1, Math.round((0.32 * VIS) / rows))];
    for (let j = 0; j < VIS; j++) for (let i = 0; i < VIS; i++) {
      let s = 0;
      let n = 0;
      for (let b = -rz; b <= rz; b++) for (let a = -rx; a <= rx; a++) {
        s += raw[Math.min(VIS - 1, Math.max(0, j + b)) * VIS + Math.min(VIS - 1, Math.max(0, i + a))];
        n++;
      }
      data[(j * VIS + i) * 2] = Math.min(255, (s / n) * 340);
    }
    bind(1, gl.TEXTURE_2D, occ);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, VIS, VIS, 0, gl.RG, gl.UNSIGNED_BYTE, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

    const layers = new Uint8Array(VIS * VIS * Math.max(1, glows.length)).fill(255);
    if (flat) glows.forEach((g, k) => {
      const [gx, gz] = [g.at[0] / CELL, g.at[2] / CELL];
      const high = g.at[1] > 3.5;
      for (let j = 0; j < VIS; j++) for (let i = 0; i < VIS; i++) {
        const [x, z] = [((i + 0.5) / VIS) * cols, ((j + 0.5) / VIS) * rows];
        const n = Math.ceil(Math.hypot(x - gx, z - gz) / 0.16);
        let lit = 1;
        for (let s = 1; s < n && lit; s++) {
          const [px, pz] = [gx + ((x - gx) * s) / n, gz + ((z - gz) * s) / n];
          // 船は建物の中にあるので、上からの光は越える
          if (wall(px, pz) && !(high && cellAt(l, Math.floor(px), Math.floor(pz)) === '=')) lit = 0;
          else if (!high && s > 2 && posts.some((p) => Math.hypot(p.x - px, p.z - pz) < p.r * 0.8 && Math.hypot(p.x - x, p.z - z) > p.r + 0.1)) lit = 0.15;
          if (lit < 1) break;
        }
        if (wall(x, z)) lit = Math.max(lit, 0);
        layers[(k * VIS + j) * VIS + i] = lit * 255;
      }
    });
    bind(2, gl.TEXTURE_2D_ARRAY, vis);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, VIS, VIS, Math.max(1, glows.length), 0, gl.RED, gl.UNSIGNED_BYTE, layers);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
  };

  const prepare = (game: Game) => {
    const l = game.level;
    const looped = game.flags.has('looped');
    const key = `${l.id}|${l.id === 'gate' && looped}`;
    if (key === builtFor) return;
    builtFor = key;
    level = l;
    mood = MOODS[l.id];
    discard(mesh);
    mesh = upload(buildLevel(l, game.flags).bake());
    glows = glowsOf(l);
    bakeMaps(l);
    writings = drawWritings(l, () => false);
    bind(5, gl.TEXTURE_2D, text);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, writings.image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    words.fill(writings.data);
    const quads: number[] = [];
    if (mood.water) {
      const y = mood.water.y;
      const add = (x0: number, z0: number, x1: number, z1: number) => quads.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z0, x1, y, z1, x0, y, z1);
      if (l.id === 'shore') add(-160, -260, 190, 60);
      else l.map.forEach((row, z) => [...row].forEach((c, x) => mood.water!.cells.includes(c) && add(x * CELL, z * CELL, (x + 1) * CELL, (z + 1) * CELL)));
    }
    pond.fill(new Float32Array(quads));
    opened.cabin = Number(game.flags.has('cabin'));
    opened.crypt = Number(game.flags.has('crypt'));
    opened.slab = Number(game.flags.has('dial'));
  };

  /* ── 1フレーム ── */
  const bones = new Float32Array(160);
  const rings = new Float32Array(16);
  let ringAt = 0;
  let dark = 0;
  let dread = 0;
  let walk = 0;
  let reach = 0;
  let swayX = 0;
  let swayY = 0;
  let lastYaw = 0;
  let lastPitch = 0;
  let glowPower = 0;
  const rand = seeded(3);
  const view = { fov: 1.2 };

  interface Shot {
    time: number;
    dt: number;
    /** 画面を閉じる度合い 0〜1 */
    shut: number;
    bright: number;
    /** ゆれを止める */
    still: boolean;
  }

  const lampLit = (g: Glow, game: Game): number => {
    if (g.id.startsWith('lamp')) return game.lamps.has(g.id) ? Math.min(1, game.lamps.get(g.id)! / 3) : 0;
    return 1;
  };

  const draw = (game: Game, shot: Shot): void => {
    prepare(game);
    const l = level!;
    const { player, him } = game;
    const { dt, time } = shot;
    const ease = (k: number) => 1 - Math.exp(-dt * k);

    // 目が暗さに慣れるまで、2秒ほどかかる
    const lit = player.light ? 1 : 0;
    dark += ((l.id === 'shore' ? 0 : 1 - lit) - dark) * ease(lit ? 9 : 1.1);
    glowPower += (lit - glowPower) * ease(lit ? 7 : 14);
    dread += (game.dread() - dread) * ease(2);
    walk += (Math.min(1, him.speed / 1.4) - walk) * ease(5);
    const gap = Math.hypot(him.x - player.x, him.z - player.z);
    reach += ((him.mode === 'hunt' && gap < 3.4 ? 1 : 0) - reach) * ease(5);
    opened.cabin += (Number(game.flags.has('cabin')) - opened.cabin) * ease(1.6);
    opened.crypt += (Number(game.flags.has('crypt')) - opened.crypt) * ease(0.9);
    opened.slab += (Number(game.flags.has('dial')) - opened.slab) * ease(0.8);

    // カメラ。歩くと、わずかに上下する
    const step = player.bob * Math.PI;
    const bob = shot.still ? 0 : Math.min(1, player.moving / 2.4);
    const ground = l.id === 'shore' ? sandAt(player.x, player.z) : player.y;
    const eye: V3 = [player.x, ground + EYE + 0.032 * bob * Math.sin(step * 2) + (shot.still ? 0 : 0.006 * Math.sin(time * 1.3)), player.z];
    const roll = shot.still ? 0 : 0.0045 * bob * Math.sin(step) + 0.012 * dread * Math.sin(time * 0.7);
    const { yaw, pitch } = player;
    const aspect = W / Hh;
    view.fov = aspect < 1 ? 1.38 : 1.16;
    const lensMain = perspective(view.fov, aspect, 0.06, 160);
    const cam = camera(eye, yaw, pitch, roll);
    const vp = mul(lensMain, cam);
    const toWorldM = uncamera(eye, yaw, pitch, roll);

    // 手の灯は、向きを変えると少し遅れて付いてくる
    const dyaw = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw));
    if (!shot.still) {
      swayX += (Math.max(-0.12, Math.min(0.12, dyaw * 1.4)) - swayX) * ease(7);
      swayY += (Math.max(-0.08, Math.min(0.08, (pitch - lastPitch) * 1.2)) - swayY) * ease(7);
    }
    lastYaw = yaw;
    lastPitch = pitch;
    const has = game.flags.has('lantern') && l.id !== 'shore';
    const wide = Math.min(1, aspect / 1.5);
    const hand: V3 = [-0.1 - 0.32 * wide - swayX * 0.6 + 0.01 * bob * Math.sin(step), -0.02 - swayY * 0.5 + 0.012 * bob * Math.sin(step * 2 + 0.6), -0.82];
    const swing = shot.still ? 0 : 0.05 * Math.sin(time * 1.1) + 0.12 * bob * Math.sin(step) + swayX * 1.6;
    const handM = chain(toWorldM, move(...hand), rotY(0.18), rotZ(swing * 0.5));
    const flameAt = apply(handM, [0, -0.26, 0]);
    const flick = shot.still ? 1 : 0.93 + 0.05 * Math.sin(time * 9.1) * Math.sin(time * 5.3) + 0.04 * Math.sin(time * 23);
    const low = game.oil < 0.18 ? 0.55 + 0.45 * Math.min(1, game.oil / 0.18) * (0.8 + 0.2 * Math.sin(time * 13) * Math.sin(time * 3.7)) : 1;
    const lampPower = has ? 13 * glowPower * flick * low : 0;

    // 近い灯から順に使う
    const lights = glows
      .map((g) => ({ g, power: lampLit(g, game) * g.strength * (g.flame && !shot.still ? 0.94 + 0.06 * Math.sin(time * 7.3 + g.layer * 2) * Math.sin(time * 4.1 + g.layer) : 1), d: Math.hypot(g.at[0] - eye[0], g.at[1] - eye[1], g.at[2] - eye[2]) }))
      .filter((o) => o.power > 0.001)
      .sort((a, b) => a.d - b.d)
      .slice(0, MAX_LIGHTS);

    // 影の体
    const boy = l.id === 'shore';
    const y = floorAt(l, him.x, him.z);
    const sit = him.mode === 'sit' ? 1 : 0;
    posture(TALL, stanceOf(him, y, time, walk, reach, sit), bones);
    const ghost = !boy && him.solid > 0.02;
    const fade = Math.min(1, him.solid * 1.05);

    // 動くもの
    const things: { g: Geometry; m: Mat4 }[] = [];
    const base = (id: string) => l.things.find((t) => t.id === id);
    if (l.id === 'gate' && !game.flags.has('lantern')) things.push({ g: dynamics.lantern, m: move(toWorld(7), 0.9, toWorld(17.6)) });
    if (l.id === 'hall') {
      if (!game.flags.has('key')) {
        const k = base('key')!;
        things.push({ g: dynamics.key, m: chain(move(toWorld(k.at[0]), 0.805, toWorld(k.at[1])), rotY(0.7), scaling(1.5)) });
      }
      things.push({ g: dynamics.cabin, m: chain(move(16.02, 0, 15.9), rotY(opened.cabin * 1.5)) });
    }
    if (l.id === 'church') {
      things.push({ g: dynamics.crypt, m: move(toWorld(9), opened.crypt * 3.7, 9.75) });
      things.push({ g: dynamics.slab, m: chain(move(14.02, -3.1 * opened.slab, toWorld(2)), rotY(-Math.PI / 2)) });
    }

    if (boy) {
      // 浜の子ども。沖を見ていて、ときどき顔だけを動かす
      const at = chain(move(toWorld(6), sandAt(toWorld(6), toWorld(4)) - 0.01, toWorld(4)), rotY(0.3), scaling(0.86));
      things.push({ g: boyBody, m: at }, { g: boyHead, m: chain(at, move(0, 1.515, -0.004), rotY(shot.still ? 0 : 0.26 * Math.sin(time * 0.31) * Math.sin(time * 0.13)), scaling(1.12)) });
    }

    /* 1. 影 */
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    const casting = lampPower > 0.05;
    if (casting) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, cubeFb);
      gl.viewport(0, 0, CUBE, CUBE);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 2);
      using(shadow);
      const near = (p: Baked['parts'][number]) => {
        const d = [0, 1, 2].map((i) => Math.max(p.min[i] - flameAt[i], 0, flameAt[i] - p.max[i]));
        return Math.hypot(...d) < LAMP_RANGE;
      };
      for (let i = 0; i < 6; i++) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, cube, 0);
        gl.drawBuffers([gl.NONE]);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        const m = mul(lens, faceView(FACES[i], flameAt));
        m4('uVP', m);
        i1('uRig', 0);
        m4('uModel', ID);
        drawSeen(mesh!, planes(m), near);
        for (const t of things) {
          m4('uModel', t.m);
          drawAll(t.g);
        }
        if (ghost && fade > 0.5) {
          i1('uRig', 1);
          gl.uniformMatrix4fv(loc('uBones'), false, bones);
          drawAll(tall);
        }
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }

    /* 共通の値 */
    const common = (e: V3) => {
      f3('uEye', e);
      f4('uLamp', flameAt[0], flameAt[1], flameAt[2], lampPower);
      f1('uTime', time % 4000);
      f1('uDark', dark);
      f1('uGain', 1);
      i1('uCount', lights.length);
      if (lights.length) {
        gl.uniform4fv(loc('uLP'), lights.flatMap((o) => [...o.g.at, o.power]));
        gl.uniform4fv(loc('uLC'), lights.flatMap((o) => [...o.g.color, l.id === 'deep' ? -1 : o.g.layer]));
      }
      f3('uAmb', mood.amb);
      f3('uSunDir', mood.sunDir);
      f3('uSunCol', mood.sun);
      f4('uFog', ...mood.fog);
      f4('uGrid', 1 / (l.map[0].length * CELL), 1 / (l.map.length * CELL), l.id === 'deep' || l.id === 'shore' ? 0 : 1, 0);
      i1('uMat', 0);
      i1('uOcc', 1);
      i1('uVis', 2);
      i1('uShadow', 3);
      i1('uMirror', 4);
      i1('uText', 5);
    };
    bind(0, gl.TEXTURE_2D_ARRAY, materials);
    bind(1, gl.TEXTURE_2D, occ);
    bind(2, gl.TEXTURE_2D_ARRAY, vis);
    bind(3, gl.TEXTURE_CUBE_MAP, cube);
    bind(5, gl.TEXTURE_2D, text);

    const plane = mood.water?.y ?? 0;
    const flowing = pond.count > 0;
    const reflecting = !small && (mood.wet > 0 || flowing);
    const scene = (m: Mat4, e: V3, clip: number, w: number, h: number, mirrored: boolean) => {
      // 空
      if (mood.sky) {
        gl.depthMask(false);
        using(sky);
        gl.bindVertexArray(none);
        i1('uKind', mood.sky);
        f3('uEye', e);
        f3('uSunDir', mood.sunDir);
        f1('uTime', time);
        f1('uGain', 1);
        f1('uDark', dark);
        f4('uFog', ...mood.fog);
        f4('uLamp', flameAt[0], flameAt[1], flameAt[2], lampPower);
        m4('uRay', invert(m));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.depthMask(true);
      }
      using(solid);
      common(e);
      m4('uVP', m);
      m4('uModel', ID);
      i1('uRig', 0);
      gl.uniform2f(loc('uRes'), w, h);
      f4('uCast', casting ? 1 : 0, (FAR + NEAR) / (FAR - NEAR) * 0.5 + 0.5, (-FAR * NEAR) / (FAR - NEAR), swing * 2 + yaw);
      f4('uWet', 0, mood.wet, !mirrored && reflecting && l.id !== 'town' ? 1 : 0, clip);
      f1('uGhost', 0);
      f1('uFade', 1);
      drawSeen(mesh!, planes(m));
      for (const t of things) {
        m4('uModel', t.m);
        drawAll(t.g);
      }
      if (ghost) {
        i1('uRig', 1);
        f1('uGhost', sit ? 0.12 : 1);
        f1('uFade', fade);
        gl.uniformMatrix4fv(loc('uBones'), false, bones);
        drawAll(tall);
      }
      // 壁の字
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.depthMask(false);
      using(decal);
      common(e);
      m4('uVP', m);
      f1('uClip', clip);
      gl.bindVertexArray(words.vao);
      gl.drawArrays(gl.TRIANGLES, 0, words.count);
      if (l.id === 'church') {
        dials.fill(writings!.dial(game.dial));
        gl.bindVertexArray(dials.vao);
        gl.drawArrays(gl.TRIANGLES, 0, dials.count);
      }
    };
    const fires = (m: Mat4, right: V3) => {
      const list = lights.filter((o) => o.g.flame);
      if (!list.length) return;
      gl.blendFunc(gl.ONE, gl.ONE);
      using(flame);
      gl.bindVertexArray(none);
      m4('uVP', m);
      f1('uTime', time);
      f1('uGain', 1);
      f3('uRight', right);
      gl.uniform4fv(loc('uAt'), list.flatMap((o) => [o.g.at[0], o.g.at[1], o.g.at[2], o.g.flame]));
      gl.uniform1fv(loc('uBlue'), list.map((o) => (o.power / o.g.strength) * Math.exp(-o.d * mood.fog[3])));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, list.length);
    };
    const right: V3 = [Math.cos(yaw), 0, Math.sin(yaw)];

    /* 2. 映り込み */
    if (reflecting && mirror) {
      bind(4, gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.fb);
      gl.viewport(0, 0, mirror.w, mirror.h);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.clearColor(mood.fog[0], mood.fog[1], mood.fog[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const flip = mul(vp, chain(move(0, 2 * plane, 0), scaling(1, -1, 1)));
      scene(flip, [eye[0], 2 * plane - eye[1], eye[2]], plane + 0.03, mirror.w, mirror.h, true);
      fires(flip, right);
      bind(4, gl.TEXTURE_2D, mirror.tex);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    /* 3. 本番 */
    gl.bindFramebuffer(gl.FRAMEBUFFER, multi!.fb);
    gl.viewport(0, 0, W, Hh);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.clearColor(mood.fog[0] * (1 + 2.2 * dark), mood.fog[1] * (1 + 2.2 * dark), mood.fog[2] * (1 + 2.2 * dark), 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (reflecting && mirror) bind(4, gl.TEXTURE_2D, mirror.tex);
    scene(vp, eye, -1e3, W, Hh, false);
    if (flowing && mood.water) {
      // 足もとの波紋
      for (let i = 0; i < 4; i++) rings[i * 4 + 2] += dt;
      const under = cellAt(l, Math.floor(player.x / CELL), Math.floor(player.z / CELL)) === ',';
      ringAt -= dt * Math.max(0.15, player.moving);
      if (under && ringAt < 0) {
        ringAt = 0.9;
        const k = [0, 1, 2, 3].reduce((a, b) => (rings[a * 4 + 2] > rings[b * 4 + 2] ? a : b));
        rings.set([player.x + (rand() - 0.5) * 0.3, player.z + (rand() - 0.5) * 0.3, 0, Math.min(1, 0.25 + player.moving * 0.4)], k * 4);
      }
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      using(water);
      common(eye);
      m4('uVP', vp);
      gl.uniform2f(loc('uRes'), W, Hh);
      f4('uTint', ...mood.water.tint);
      f1('uSwell', shot.still ? 0.4 : mood.water.swell);
      i1('uMirrored', reflecting ? 1 : 0);
      gl.uniform4fv(loc('uRing'), rings);
      gl.bindVertexArray(pond.vao);
      gl.drawArrays(gl.TRIANGLES, 0, pond.count);
    }
    fires(vp, right);
    // ほこり
    if (!shot.still) {
      gl.blendFunc(gl.ONE, gl.ONE);
      using(dust);
      common(eye);
      m4('uVP', vp);
      f1('uPx', Hh);
      f1('uFall', l.id === 'deep' ? 0.12 : 0.02);
      gl.bindVertexArray(none);
      gl.drawArrays(gl.POINTS, 0, Math.round((small ? 180 : 420) * mood.dust));
    }
    // 手と灯。壁にめり込まないよう、いちばん手前に描く
    if (has && mode(game)) {
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.depthRange(0, 0.02);
      using(solid);
      common(eye);
      m4('uVP', mul(perspective(aspect < 1 ? 1.3 : 0.95, aspect, 0.02, 10), cam));
      m4('uModel', chain(toWorldM, move(...hand), rotZ(swing * 0.4), rotY(0.12)));
      i1('uRig', 0);
      f4('uCast', 0, 0, 0, 0);
      f4('uWet', -99, 0, 0, -1e3);
      f1('uGhost', 0);
      f1('uFade', 1);
      f4('uLamp', flameAt[0], flameAt[1], flameAt[2], lampPower * 0.2);
      f3('uAmb', mood.amb.map((v) => v * 2.4 + 0.012 * glowPower));
      drawAll(held);
      if (glowPower > 0.02) {
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        gl.blendFunc(gl.ONE, gl.ONE);
        using(flame);
        gl.bindVertexArray(none);
        m4('uVP', mul(perspective(aspect < 1 ? 1.3 : 0.95, aspect, 0.02, 10), cam));
        f1('uTime', time);
        f1('uGain', 1);
        f3('uRight', right);
        const f = apply(chain(toWorldM, move(...hand), rotZ(swing * 0.4), rotY(0.12)), [0, -0.268, 0]);
        gl.uniform4fv(loc('uAt'), [f[0], f[1], f[2], 0.03]);
        gl.uniform1fv(loc('uBlue'), [glowPower * low * 0.8]);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
      }
      gl.depthRange(0, 1);
    }

    /* 4. 仕上げ */
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, multi!.fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolve!.fb);
    gl.blitFramebuffer(0, 0, W, Hh, 0, 0, W, Hh, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindVertexArray(none);
    using(down);
    i1('uFrom', 6);
    let source = resolve!;
    targets.forEach((t, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      gl.viewport(0, 0, t.w, t.h);
      bind(6, gl.TEXTURE_2D, source.tex);
      f1('uCut', i ? 0 : 0.35);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      source = t;
    });
    using(up);
    i1('uFrom', 6);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = targets.length - 2; i >= 0; i--) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[i].fb);
      gl.viewport(0, 0, targets[i].w, targets[i].h);
      bind(6, gl.TEXTURE_2D, targets[i + 1].tex);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, Hh);
    using(final);
    bind(6, gl.TEXTURE_2D, resolve!.tex);
    bind(7, gl.TEXTURE_2D, targets[0].tex);
    i1('uFrom', 6);
    i1('uBloom', 7);
    f1('uTime', shot.still ? 0 : time % 100);
    f1('uDread', shot.still ? dread * 0.4 : dread);
    f1('uDark', dark);
    f1('uShut', shot.shut);
    f1('uBright', shot.bright);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  return {
    gl,
    size,
    draw,
    prepare,
    /** 描き終えるまで待つ（負荷を測るとき） */
    finish: () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)),
    dispose() {
      drop();
      discard(mesh);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

const ID = identity();
/** 手を描くか（結末の表示中は描かない） */
const mode = (game: Game): boolean => game.mode !== 'held' || game.level.id !== 'shore';

/** 4×4 の逆行列 */
function invert(m: Mat4): Mat4 {
  const a = Array.from({ length: 4 }, (_, r) => [m[r], m[4 + r], m[8 + r], m[12 + r], ...[0, 1, 2, 3].map((k) => Number(k === r))]);
  for (let c = 0; c < 4; c++) {
    let p = c;
    for (let r = c + 1; r < 4; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    const d = a[c][c] || 1e-9;
    for (let k = 0; k < 8; k++) a[c][k] /= d;
    for (let r = 0; r < 4; r++) if (r !== c) {
      const f = a[r][c];
      for (let k = 0; k < 8; k++) a[r][k] -= f * a[c][k];
    }
  }
  const out = new Float32Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) out[c * 4 + r] = a[r][4 + c];
  return out;
}
