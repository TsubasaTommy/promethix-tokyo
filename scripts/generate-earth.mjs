// design/earth/earth-at-night-2048.jpg → public/stage/earth-mesh.bin（`pnpm gen:earth`）
// 背面の火のステージの形 3「網の地球」が引く表を作る。`--check` で出力を検証するだけにする。
//
// 形式（src/lib/stage/geo.ts / earth.ts と一致させること）:
//   8192 レコード × int16 × 4（リトルエンディアン）。ヘッダーなし。座標は東京が TOKYO_FRONT を向くよう回転済み。
//   [0, V)        網の頂点: x, y, z = 単位ベクトル × 32767、w = 1 陸 / 0 海（0 番は東京で w = 2）
//   [V, V+E)      網の辺:   x, y = 両端の頂点の番号、z = 0、w = 両端のうち陸の数（0〜2）
//   [V+E, N)      陸の点:   x, y, z = 単位ベクトル × 32767、w = 街明かりの強さ × 9999
//   網は正二十面体を FREQ 分割したジオデシック球（頂点の1つが東京）。陸の点はフィボナッチ球の上で等間隔。
//
// 元画像: NASA Earth Observatory / NOAA NGDC "Earth at Night"（2012年、パブリックドメイン）。出典は design/earth/README.md
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(root, 'public/stage/earth-mesh.bin');

const FREQ = 8;
const V = 10 * FREQ * FREQ + 2; // 642
const E = 30 * FREQ * FREQ; // 1920
const N = 8192;
const DOTS = N - V - E; // 5630
const TOKYO_LAT = 35.68;
const TOKYO_LON = 139.77;
const FRONT = norm([0, 0.25, 1]);

function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const deg = (r) => (r * 180) / Math.PI;

function check() {
  const fail = (msg) => {
    console.error(`earth-mesh.bin: NG — ${msg}`);
    process.exit(1);
  };
  let buf;
  try {
    buf = readFileSync(OUT);
  } catch {
    fail(`${OUT} がありません`);
  }
  if (buf.length !== N * 8) fail(`サイズが ${buf.length}（期待 ${N * 8}）`);
  const a = new Int16Array(buf.buffer, buf.byteOffset, N * 4);
  const unit = (i) => {
    const v = [a[i * 4] / 32767, a[i * 4 + 1] / 32767, a[i * 4 + 2] / 32767];
    const len = Math.hypot(...v);
    if (len < 0.98 || len > 1.02) fail(`レコード ${i} の長さが ${len.toFixed(3)}`);
    return v;
  };
  let landNodes = 0;
  for (let i = 0; i < V; i++) {
    unit(i);
    const w = a[i * 4 + 3];
    if (i === 0 ? w !== 2 : w !== 0 && w !== 1) fail(`頂点 ${i} の w が ${w}`);
    if (w >= 1) landNodes++;
  }
  const tokyoAng = deg(Math.acos(Math.min(1, dot(norm(unit(0)), FRONT))));
  if (tokyoAng > 0.5) fail(`東京の頂点が正面から ${tokyoAng.toFixed(2)}° 離れている`);
  let maxLen = 0;
  for (let i = V; i < V + E; i++) {
    const p = a[i * 4];
    const q = a[i * 4 + 1];
    if (p < 0 || p >= V || q < 0 || q >= V || p === q) fail(`辺 ${i} の端が ${p}, ${q}`);
    const want = Math.min(1, a[p * 4 + 3]) + Math.min(1, a[q * 4 + 3]);
    if (a[i * 4 + 3] !== want) fail(`辺 ${i} の w が ${a[i * 4 + 3]}（期待 ${want}）`);
    maxLen = Math.max(maxLen, deg(Math.acos(Math.min(1, dot(norm(unit(p)), norm(unit(q)))))));
  }
  if (maxLen > 10) fail(`辺が長すぎる（${maxLen.toFixed(1)}°）`);
  let lit = 0;
  for (let i = V + E; i < N; i++) {
    unit(i);
    const w = a[i * 4 + 3];
    if (w < 0 || w > 9999) fail(`陸の点 ${i} の w が ${w}`);
    if (w > 2000) lit++;
  }
  const landRatio = landNodes / V;
  if (landRatio < 0.2 || landRatio > 0.45) fail(`陸の頂点の割合が ${(landRatio * 100).toFixed(1)}%`);
  console.log(
    `earth-mesh.bin: ok — 頂点 ${V}（陸 ${(landRatio * 100).toFixed(1)}%）/ 辺 ${E}（最長 ${maxLen.toFixed(1)}°）/ 陸の点 ${DOTS}（灯 ${lit}）`,
  );
}

/** pnpm はトランジティブ依存を hoist しないため、通常解決に失敗したら .pnpm 配下から解決する（generate-images.mjs と同じ） */
async function loadSharp() {
  const { createRequire } = await import('node:module');
  const { existsSync, readdirSync } = await import('node:fs');
  const require = createRequire(import.meta.url);
  try {
    return require('sharp');
  } catch {
    const pnpmDir = resolve(root, 'node_modules/.pnpm');
    const entry = existsSync(pnpmDir) ? readdirSync(pnpmDir).find((d) => d.startsWith('sharp@')) : undefined;
    if (!entry) throw new Error('sharp が見つかりません。`pnpm install` を実行してください。');
    return createRequire(resolve(pnpmDir, entry, 'node_modules/sharp/package.json'))('sharp');
  }
}

// 東京が正面（FRONT）を向くよう、経度を東京基準にしてから x 軸まわりに傾ける（北は上のまま）
const TILT = Math.atan2(FRONT[1], FRONT[2]) - (TOKYO_LAT * Math.PI) / 180;
function toVec(lat, lon) {
  const la = (lat * Math.PI) / 180;
  const lo = ((lon - TOKYO_LON) * Math.PI) / 180;
  const x = Math.cos(la) * Math.sin(lo);
  const y = Math.sin(la);
  const z = Math.cos(la) * Math.cos(lo);
  return [x, y * Math.cos(TILT) + z * Math.sin(TILT), -y * Math.sin(TILT) + z * Math.cos(TILT)];
}
/** toVec の逆（[緯度, 経度]） */
function toLatLon(d) {
  const y = d[1] * Math.cos(TILT) - d[2] * Math.sin(TILT);
  const z = d[1] * Math.sin(TILT) + d[2] * Math.cos(TILT);
  const lat = deg(Math.asin(Math.max(-1, Math.min(1, y))));
  let lon = deg(Math.atan2(d[0], z)) + TOKYO_LON;
  if (lon > 180) lon -= 360;
  return [lat, lon];
}

/** 正二十面体を FREQ 分割したジオデシック球。頂点の1つを FRONT に合わせ、その頂点を 0 番にする */
function geodesic() {
  const g = (1 + Math.sqrt(5)) / 2;
  const base = [];
  for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) base.push([0, s1, s2 * g], [s1, s2 * g, 0], [s2 * g, 0, s1]);
  const faces = [];
  for (let i = 0; i < 12; i++)
    for (let j = i + 1; j < 12; j++)
      for (let k = j + 1; k < 12; k++) {
        const d = (p, q) => Math.hypot(base[p][0] - base[q][0], base[p][1] - base[q][1], base[p][2] - base[q][2]);
        if (Math.abs(d(i, j) - 2) < 1e-6 && Math.abs(d(j, k) - 2) < 1e-6 && Math.abs(d(i, k) - 2) < 1e-6) faces.push([i, j, k]);
      }
  // base[0] を FRONT へ回す（ロドリゲスの回転）
  const from = norm(base[0]);
  const axis = norm(cross(from, FRONT));
  const ang = Math.acos(Math.min(1, dot(from, FRONT)));
  const rot = (v) => {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const kv = cross(axis, v);
    const kd = dot(axis, v) * (1 - c);
    return [v[0] * c + kv[0] * s + axis[0] * kd, v[1] * c + kv[1] * s + axis[1] * kd, v[2] * c + kv[2] * s + axis[2] * kd];
  };
  const verts = [];
  const index = new Map();
  const vid = (p) => {
    const n = rot(norm(p));
    const key = n.map((x) => x.toFixed(5)).join(',');
    let id = index.get(key);
    if (id === undefined) {
      id = verts.length;
      verts.push(n);
      index.set(key, id);
    }
    return id;
  };
  const edges = new Map();
  const edge = (p, q) => {
    const key = p < q ? `${p},${q}` : `${q},${p}`;
    if (!edges.has(key)) edges.set(key, p < q ? [p, q] : [q, p]);
  };
  for (const [A, B, C] of faces) {
    const at = (i, j) => {
      const w = FREQ - i - j;
      return vid([0, 1, 2].map((c) => (base[A][c] * w + base[B][c] * i + base[C][c] * j) / FREQ));
    };
    for (let i = 0; i <= FREQ; i++)
      for (let j = 0; i + j <= FREQ; j++) {
        const p = at(i, j);
        if (i + j < FREQ) {
          edge(p, at(i + 1, j));
          edge(p, at(i, j + 1));
          edge(at(i + 1, j), at(i, j + 1));
        }
      }
  }
  // FRONT に最も近い頂点（東京）を 0 番と入れ替える
  let t = 0;
  for (let i = 1; i < verts.length; i++) if (dot(verts[i], FRONT) > dot(verts[t], FRONT)) t = i;
  const swap = (i) => (i === t ? 0 : i === 0 ? t : i);
  [verts[0], verts[t]] = [verts[t], verts[0]];
  return { verts, edges: [...edges.values()].map(([p, q]) => [swap(p), swap(q)]) };
}

async function generate() {
  const sharp = await loadSharp();
  const { data, info } = await sharp(resolve(root, 'design/earth/earth-at-night-2048.jpg'))
    .raw()
    .toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const C = info.channels;
  const pixel = (lat, lon) => {
    const u = Math.min(W - 1, Math.max(0, Math.floor(((lon + 180) / 360) * W)));
    const v = Math.min(H - 1, Math.max(0, Math.floor(((90 - lat) / 180) * H)));
    return (v * W + u) * C;
  };
  // 海はほぼ一様な藍（約 1, 2, 30）。それより明るいか青いところを陸とする
  const isLand = (lat, lon) => {
    const i = pixel(lat, lon);
    return data[i + 2] >= 34 || data[i] + data[i + 1] > 10;
  };
  const light = (lat, lon) => {
    const i = pixel(lat, lon);
    const L = (0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]) / 255;
    return Math.min(1, Math.max(0, (L - 0.14) / 0.6));
  };

  const { verts, edges } = geodesic();
  if (verts.length !== V || edges.length !== E) throw new Error(`網の数が違う: 頂点 ${verts.length} / 辺 ${edges.length}`);
  // 頂点が陸か: まわり ±2.5° の 5 × 5 点のうち 35% 以上が陸
  const landOf = verts.map((d) => {
    const [lat, lon] = toLatLon(d);
    let n = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) n += isLand(Math.max(-89.9, Math.min(89.9, lat + i * 1.25)), ((lon + j * 1.25 + 540) % 360) - 180) ? 1 : 0;
    return n / 25 >= 0.35 ? 1 : 0;
  });

  // 陸の点: フィボナッチ球（等間隔）のうち陸にあるもの。ちょうど DOTS 個になるよう球の点数を探す
  const fib = (M) => {
    const ga = Math.PI * (3 - Math.sqrt(5));
    const out = [];
    for (let i = 0; i < M; i++) {
      const y = 1 - (2 * (i + 0.5)) / M;
      const lat = deg(Math.asin(y));
      const lon = ((deg(i * ga) % 360) + 540) % 360 - 180;
      if (isLand(lat, lon)) out.push([lat, lon]);
    }
    return out;
  };
  let M = Math.round(DOTS / 0.3);
  let dots = fib(M);
  for (let n = 0; n < 20 && dots.length < DOTS; n++) {
    M = Math.ceil(M * (DOTS / dots.length) * 1.002) + 1;
    dots = fib(M);
  }
  if (dots.length < DOTS) throw new Error('陸の点が足りない');
  // 多い分は等間隔に間引く
  const extra = dots.length - DOTS;
  if (extra > 0) {
    const drop = new Set();
    for (let i = 0; i < extra; i++) drop.add(Math.floor(((i + 0.5) * dots.length) / extra));
    dots = dots.filter((_, i) => !drop.has(i)).slice(0, DOTS);
    while (dots.length < DOTS) dots.push(dots[dots.length - 1]);
  }

  const out = new Int16Array(N * 4);
  const putVec = (k, v, w) => {
    const n = norm(v);
    out[k * 4] = Math.round(n[0] * 32767);
    out[k * 4 + 1] = Math.round(n[1] * 32767);
    out[k * 4 + 2] = Math.round(n[2] * 32767);
    out[k * 4 + 3] = w;
  };
  verts.forEach((v, i) => putVec(i, v, i === 0 ? 2 : landOf[i]));
  edges.forEach(([p, q], i) => {
    const k = V + i;
    out[k * 4] = p;
    out[k * 4 + 1] = q;
    out[k * 4 + 2] = 0;
    out[k * 4 + 3] = Math.min(1, landOf[p] + (p === 0 ? 1 : 0)) + Math.min(1, landOf[q] + (q === 0 ? 1 : 0));
  });
  dots.forEach(([lat, lon], i) => putVec(V + E + i, toVec(lat, lon), Math.round(light(lat, lon) * 9999)));

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, Buffer.from(out.buffer));
}

if (process.argv.includes('--check')) {
  check();
} else {
  await generate();
  check();
}
