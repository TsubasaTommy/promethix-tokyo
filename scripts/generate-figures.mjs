/**
 * 「海図の外」の石像と、灯を持つ左手を彫って、public/depths/figures.bin にまとめる。形は design/depths/figures.mjs。
 *
 *   SCULTA=<sculta-3d を展開した場所> node scripts/generate-figures.mjs [書き出す先] [作る形の名前 …]
 *
 * 立体の計算には Sculta（https://github.com/wrong-nebula/sculta、GPL-3.0）の WebAssembly 版 0.4.7 を使う。
 * サイトの依存には入れず、使うときだけプロジェクトの外へ取ってくる（npm pack sculta-3d@0.4.7 --ignore-scripts）。
 * サイトに載るのは、できあがった形のデータだけ。
 *
 * 手順: 重ねた塊を1枚の皮にする → なじませる → 目鼻を足す・くぼませる → 三角形を減らす → くぼみの暗さを焼く
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = process.env.SCULTA;
if (!pkg) throw new Error('SCULTA に、sculta-3d を展開した場所を指定してください');
const [out = `${root}public/depths/figures.bin`, ...only] = process.argv.slice(2);
const { loadSculta } = await import(pathToFileURL(resolve(pkg, 'lib/edge.mjs')).href);
const { MODELS } = await import(pathToFileURL(process.env.FIGURES ?? `${root}design/depths/figures.mjs`).href);
const engine = await loadSculta(readFileSync(resolve(pkg, 'wasm/sculta.wasm')));

function readGlb(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jl = dv.getUint32(12, true);
  const j = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jl)));
  const bin = bytes.byteOffset + 28 + jl;
  const pos = []; const idx = [];
  const read = (i) => { const a = j.accessors[i]; const b = j.bufferViews[a.bufferView]; const o = bin + (b.byteOffset ?? 0) + (a.byteOffset ?? 0); const n = a.count * ({ SCALAR: 1, VEC3: 3 }[a.type]); const s = bytes.buffer.slice(o, o + n * ({ 5123: 2, 5125: 4, 5126: 4 }[a.componentType])); return new ({ 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType])(s); };
  for (const m of j.meshes) for (const p of m.primitives) { const base = pos.length / 3; for (const x of read(p.attributes.POSITION)) pos.push(x); for (const x of read(p.indices)) idx.push(x + base); }
  // 同じ場所の頂点を1つにする
  const map = new Map(); const P = []; const re = [];
  for (let i = 0; i < pos.length; i += 3) { const k = `${Math.round(pos[i] * 1e5)},${Math.round(pos[i + 1] * 1e5)},${Math.round(pos[i + 2] * 1e5)}`; if (!map.has(k)) { map.set(k, P.length / 3); P.push(pos[i], pos[i + 1], pos[i + 2]); } re.push(map.get(k)); }
  const F = []; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [re[idx[i]], re[idx[i + 1]], re[idx[i + 2]]]; if (a !== b && b !== c && a !== c) F.push(a, b, c); }
  return { P: new Float64Array(P), F };
}
/** 縮まないならし（内へ・外へを交互に） */
function relax({ P, F }, times) {
  const n = P.length / 3; const near = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < F.length; i += 3) for (let k = 0; k < 3; k++) { near[F[i + k]].add(F[i + (k + 1) % 3]); near[F[i + (k + 1) % 3]].add(F[i + k]); }
  for (let t = 0; t < times * 2; t++) { const k = t % 2 ? -0.53 : 0.5; const Q = P.slice(); for (let i = 0; i < n; i++) { let x = 0, y = 0, z = 0; for (const j of near[i]) { x += Q[j * 3]; y += Q[j * 3 + 1]; z += Q[j * 3 + 2]; } const c = near[i].size || 1; P[i * 3] += (x / c - Q[i * 3]) * k; P[i * 3 + 1] += (y / c - Q[i * 3 + 1]) * k; P[i * 3 + 2] += (z / c - Q[i * 3 + 2]) * k; } }
}
/** 角を溶かす。減ったぶんは、面の向きへ少しふくらませて戻す */
function melt(m, times) {
  const N0 = normals(m); const before = m.P.slice();
  const n = m.P.length / 3; const near = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < m.F.length; i += 3) for (let k = 0; k < 3; k++) { near[m.F[i + k]].add(m.F[i + (k + 1) % 3]); near[m.F[i + (k + 1) % 3]].add(m.F[i + k]); }
  for (let t = 0; t < Math.round(times * 3); t++) { const Q = m.P.slice(); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { let x = 0; for (const j of near[i]) x += Q[j * 3 + c]; m.P[i * 3 + c] = Q[i * 3 + c] * 0.4 + (x / (near[i].size || 1)) * 0.6; } }
  let lost = 0; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) lost += (before[i * 3 + c] - m.P[i * 3 + c]) * N0[i * 3 + c]; lost /= n;
  const N = normals(m); for (let i = 0; i < m.P.length; i++) m.P[i] += N[i] * lost;
}
const toObj = ({ P, F }) => { const o = []; for (let i = 0; i < P.length; i += 3) o.push(`v ${P[i].toFixed(6)} ${P[i + 1].toFixed(6)} ${P[i + 2].toFixed(6)}`); for (let i = 0; i < F.length; i += 3) o.push(`f ${F[i] + 1} ${F[i + 1] + 1} ${F[i + 2] + 1}`); return new TextEncoder().encode(o.join('\n')); };
function run(code, assets = {}) {
  const s = engine.createSession();
  try { for (const [k, b] of Object.entries(assets)) s.insertAsset(k, b); s.eval(code, { strict: false }); return readGlb(s.exportBytes('glb', 'r')); } finally { s.free(); }
}
export function normals({ P, F }) {
  const N = new Float64Array(P.length);
  for (let i = 0; i < F.length; i += 3) { const [a, b, c] = [F[i] * 3, F[i + 1] * 3, F[i + 2] * 3]; const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]]; const w = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]; const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[v + k] += n[k]; }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}
/** くぼみの暗さ。粗い升目に形を写し、頂点から外へ光を飛ばして、さえぎられる割合を数える */
function shade(P, N, F) {
  const min = [1e9, 1e9, 1e9]; const max = [-1e9, -1e9, -1e9];
  for (let i = 0; i < P.length; i++) { min[i % 3] = Math.min(min[i % 3], P[i]); max[i % 3] = Math.max(max[i % 3], P[i]); }
  const s = Math.max(...[0, 1, 2].map((k) => max[k] - min[k])) / 155; const reach = s * 31;
  const D = [0, 1, 2].map((k) => Math.ceil((max[k] - min[k]) / s) + 3); const G = new Uint8Array(D[0] * D[1] * D[2]);
  const cell = (x, y, z) => { const a = Math.floor((x - min[0]) / s) + 1; const b = Math.floor((y - min[1]) / s) + 1; const c = Math.floor((z - min[2]) / s) + 1; return a < 0 || b < 0 || c < 0 || a >= D[0] || b >= D[1] || c >= D[2] ? -1 : a + D[0] * (b + D[1] * c); };
  for (let i = 0; i < F.length; i += 3) { const [a, b, c] = [F[i] * 3, F[i + 1] * 3, F[i + 2] * 3]; const l = Math.max(...[[a, b], [b, c], [c, a]].map(([p, q]) => Math.hypot(P[p] - P[q], P[p + 1] - P[q + 1], P[p + 2] - P[q + 2]))); const n = Math.ceil(l / s * 1.6) + 1; for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const [p, q] = [u / n, v / n]; const r = 1 - p - q; const g = cell(P[a] * p + P[b] * q + P[c] * r, P[a + 1] * p + P[b + 1] * q + P[c + 1] * r, P[a + 2] * p + P[b + 2] * q + P[c + 2] * r); if (g >= 0) G[g] = 1; } }
  const dirs = Array.from({ length: 72 }, (_, i) => { const y = 1 - (2 * i + 1) / 72; const r = Math.sqrt(1 - y * y); return [Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r]; });
  const A = new Float64Array(P.length / 3);
  for (let i = 0; i < A.length; i++) { const [x, y, z, a, b, c] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]; let open = 0, all = 0; for (const d of dirs) { const w = d[0] * a + d[1] * b + d[2] * c; if (w < 0.12) continue; all += w; let free = 1; for (let t = 2.6 * s; t < reach; t += s * 0.9) { const g = cell(x + a * s * 0.8 + d[0] * t, y + b * s * 0.8 + d[1] * t, z + c * s * 0.8 + d[2] * t); if (g < 0) break; if (G[g]) { free = Math.min(1, t / reach) * 0.7; break; } } open += w * free; } A[i] = open / all; }
  return A;
}
const list = (a) => `union([${a.map((_, i) => `_p${i}`).join(',')}])`;
const made = {};
for (const [name, model] of Object.entries(MODELS)) {
  if (only.length && !only.includes(name)) continue;
  const all = { P: [], F: [] }; const note = []; const dim = new Set();
  for (const part of model.parts) {
    const t0 = performance.now();
    const shell = (items) => items.map((c, i) => `_p${i} = ${c}`).join('\n');
    // 重なった塊を、細かい升目で1つの皮にする
    let m = null;
    if (part.base) { m = run(`${shell(part.base)}\nr = [${part.base.map((_, i) => `_p${i}`).join(',')}] | remesh(${part.voxel})`); melt(m, part.melt); }
    m = run(`${shell(part.add)}\n${m ? '_b = load("b.obj",yup=false)\n' : ''}r = [${m ? '_b,' : ''}${part.add.map((_, i) => `_p${i}`).join(',')}] | remesh(${part.voxel})`, m ? { 'b.obj': zup(m) } : {});
    if (part.cut?.length) m = run(`${shell(part.cut)}\n_b = load("b.obj",yup=false)\nr = _b${part.cut.map((_, i) => ` | cut(_p${i})`).join('')} | remesh(${part.voxel})`, { 'b.obj': zup(m) });
    if (part.late?.length) m = run(`${shell(part.late)}\n_b = load("b.obj",yup=false)\nr = [_b,${part.late.map((_, i) => `_p${i}`).join(',')}] | remesh(${part.voxel})`, { 'b.obj': zup(m) });
    relax(m, part.relax);
    const dense = m.F.length / 3;
    m = run(`r = load("b.obj",yup=false) | decimate(${part.keep})`, { 'b.obj': zup(m) });
    const black = part.dark && Array.from({ length: m.P.length / 3 }, (_, i) => { const [c, r] = part.dark; return Math.hypot((m.P[i * 3] - c[0]) / r[0], (-m.P[i * 3 + 2] - c[1]) / r[1], (m.P[i * 3 + 1] - c[2]) / r[2]) < 1; });
    // 傾け（足もとから見て前へ）と移動。ここから先は、ゲームの座標（y が上・-z が正面）
    if (part.tilt) { const [d, c] = part.tilt; const [cs, sn] = [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)]; for (let i = 0; i < m.P.length; i += 3) { const y = m.P[i + 1] - c[2]; const f = -m.P[i + 2] - c[1]; m.P[i + 1] = c[2] + y * cs + f * sn; m.P[i + 2] = -(c[1] + f * cs - y * sn); } }
    if (part.move) for (let i = 0; i < m.P.length; i += 3) { m.P[i] += part.move[0]; m.P[i + 1] += part.move[2]; m.P[i + 2] -= part.move[1]; }
    const base = all.P.length / 3; black?.forEach((d, i) => d && dim.add(base + i)); for (const x of m.P) all.P.push(x); for (const x of m.F) all.F.push(x + base);
    note.push(`${part.name} ${dense}→${m.F.length / 3} ${Math.round(performance.now() - t0)}ms`);
  }
  const g = { P: new Float64Array(all.P), F: all.F }; const N = normals(g); const A = shade(g.P, N, g.F); for (const i of dim) A[i] *= 0.12;
  made[name] = { P: g.P, N, A, F: g.F };
  console.log(name, g.P.length / 3, 'verts', g.F.length / 3, 'tris', note.join(' / '));
}
/** GLB は y が上なので、Sculta の座標（z が上）に戻す */
function zup(m) { const Q = m.P.slice(); for (let i = 0; i < Q.length; i += 3) { Q[i + 1] = -m.P[i + 2]; Q[i + 2] = m.P[i + 1]; } return toObj({ P: Q, F: m.F }); }
/* 書き出し: 数 u32、各形: 名前16字・頂点数 u32・添字数 u32・最小 f32×3・幅 f32 ／ 頂点 i16×3+i8×3+u8 ／ 添字 u16 */
const names = Object.keys(made); let size = 4 + names.length * 40; for (const n of names) size += (made[n].P.length / 3) * 10 + made[n].F.length * 2 + 2;
const buf = new ArrayBuffer(size); const dv = new DataView(buf); dv.setUint32(0, names.length, true); let o = 4 + names.length * 40;
names.forEach((name, k) => { const { P, N, A, F } = made[name]; const n = P.length / 3; if (n > 65535) throw new Error(`${name}: 頂点が多すぎます`); const min = [0, 1, 2].map((c) => { let m = 1e9; for (let i = c; i < P.length; i += 3) m = Math.min(m, P[i]); return m; }); let w = 0; for (let i = 0; i < P.length; i++) w = Math.max(w, P[i] - min[i % 3]); const h = 4 + k * 40; for (let i = 0; i < 16; i++) dv.setUint8(h + i, name.charCodeAt(i) || 0); dv.setUint32(h + 16, n, true); dv.setUint32(h + 20, F.length, true); min.forEach((x, i) => dv.setFloat32(h + 24 + i * 4, x, true)); dv.setFloat32(h + 36, w, true); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { dv.setUint16(o + c * 2, Math.round((P[i * 3 + c] - min[c]) / w * 65535), true); dv.setInt8(o + 6 + c, Math.round(N[i * 3 + c] * 127)); } dv.setUint8(o + 9, Math.round(Math.min(1, A[i]) * 255)); o += 10; } for (const x of F) { dv.setUint16(o, x, true); o += 2; } if (o % 4) o += 2; });
writeFileSync(out, new Uint8Array(buf, 0, o)); console.log(out, (o / 1024).toFixed(0), 'KB');
