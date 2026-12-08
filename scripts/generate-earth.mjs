// design/earth/earth-at-night-2048.jpg → public/stage/earth.bin（`pnpm gen:earth`）
// 背面の火のステージの形 3「夜の地球」が引く点の表を作る。`--check` で出力を検証するだけにする。
//
// 形式（src/lib/stage/geo.ts / earth.ts と一致させること）:
//   8192 レコード × int16 × 4（リトルエンディアン）。ヘッダーなし。
//   x, y, z = 単位ベクトル × 32767（東京が TOKYO_FRONT を向くよう回転済み）
//   w = kind * 10000 + round(bright * 9999)  … kind 0 陸 / 1 街明かり / 2 東京の芯
//   並び: 陸 2867 → 街明かり 4915 → 東京の芯 410
//
// 元画像: NASA Earth Observatory / NOAA NGDC "Earth at Night"（2012年、パブリックドメイン）。出典は design/earth/README.md
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(root, 'public/stage/earth.bin');

const LAND = 2867;
const LIGHT = 4915;
const TOKYO = 410;
const N = LAND + LIGHT + TOKYO;
const TOKYO_LAT = 35.68;
const TOKYO_LON = 139.77;
const FRONT = norm([0, 0.25, 1]);

function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const deg = (r) => (r * 180) / Math.PI;

function check() {
  const fail = (msg) => {
    console.error(`earth.bin: NG — ${msg}`);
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
  const counts = [0, 0, 0];
  let nearJapan = 0;
  let landZ = 0;
  for (let i = 0; i < N; i++) {
    const v = [a[i * 4] / 32767, a[i * 4 + 1] / 32767, a[i * 4 + 2] / 32767];
    const len = Math.hypot(...v);
    if (len < 0.98 || len > 1.02) fail(`レコード ${i} の長さが ${len.toFixed(3)}`);
    const kind = Math.floor(a[i * 4 + 3] / 10000);
    const want = i < LAND ? 0 : i < LAND + LIGHT ? 1 : 2;
    if (kind !== want) fail(`レコード ${i} の kind が ${kind}（期待 ${want}）`);
    counts[kind]++;
    const ang = deg(Math.acos(Math.min(1, dot(norm(v), FRONT))));
    if (kind === 2 && ang > 3) fail(`東京の芯 ${i} が正面から ${ang.toFixed(1)}° 離れている`);
    if (kind === 1 && ang <= 25) nearJapan++;
    if (kind === 0) landZ += v[2];
  }
  if (nearJapan / LIGHT < 0.2) fail(`日本の周辺の街明かりが ${((nearJapan / LIGHT) * 100).toFixed(1)}%（20% 以上が必要）`);
  if (landZ / LAND <= 0) fail('陸の点が正面の半球に寄っていない');
  console.log(`earth.bin: ok — 陸 ${counts[0]} / 街明かり ${counts[1]} / 東京 ${counts[2]}、日本の周辺の街明かり ${((nearJapan / LIGHT) * 100).toFixed(1)}%`);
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

/** 生成のたびに同じ結果にするための、シードを固定した乱数 */
function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 東京が正面（TOKYO_FRONT）を向くよう、経度を東京基準にしてから x 軸まわりに傾ける（北は上のまま）
const TILT = Math.atan2(FRONT[1], FRONT[2]) - (TOKYO_LAT * Math.PI) / 180;
function toVec(lat, lon) {
  const la = (lat * Math.PI) / 180;
  const lo = ((lon - TOKYO_LON) * Math.PI) / 180;
  const x = Math.cos(la) * Math.sin(lo);
  const y = Math.sin(la);
  const z = Math.cos(la) * Math.cos(lo);
  return [x, y * Math.cos(TILT) + z * Math.sin(TILT), -y * Math.sin(TILT) + z * Math.cos(TILT)];
}

async function generate() {
  const sharp = await loadSharp();
  const { data, info } = await sharp(resolve(root, 'design/earth/earth-at-night-2048.jpg'))
    .raw()
    .toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  const C = info.channels;
  const rand = mulberry32(20261208);

  // 画素ごとの重み（陸・街明かり）
  const landW = new Float64Array(W * H);
  const lightW = new Float64Array(W * H);
  const lum = new Float32Array(W * H);
  for (let v = 0; v < H; v++) {
    const lat = 90 - ((v + 0.5) / H) * 180;
    const area = Math.cos((lat * Math.PI) / 180);
    for (let u = 0; u < W; u++) {
      const i = v * W + u;
      const r = data[i * C];
      const g = data[i * C + 1];
      const b = data[i * C + 2];
      const L = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
      lum[i] = L;
      // 海はほぼ一様な藍（約 1, 2, 30）。それより明るいか青いところを陸とする
      const isLand = b >= 34 || r + g > 10;
      const dir = toVec(lat, ((u + 0.5) / W) * 360 - 180);
      const ang = deg(Math.acos(Math.min(1, dot(dir, FRONT))));
      const back = dir[2] < 0;
      if (isLand) landW[i] = area * (back ? 0.3 : 1);
      const l = Math.max(0, L - 0.14);
      lightW[i] = l * l * area * (ang <= 40 ? 6 : 1) * (back ? 0.15 : 1);
    }
  }

  const sampler = (w) => {
    const cum = new Float64Array(w.length);
    let s = 0;
    for (let i = 0; i < w.length; i++) cum[i] = s += w[i];
    return () => {
      const x = rand() * s;
      let lo = 0;
      let hi = cum.length - 1;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (cum[m] < x) lo = m + 1;
        else hi = m;
      }
      return lo;
    };
  };
  const pickLand = sampler(landW);
  const pickLight = sampler(lightW);

  const out = new Int16Array(N * 4);
  const put = (k, vec, kind, bright) => {
    const n = norm(vec);
    out[k * 4] = Math.round(n[0] * 32767);
    out[k * 4 + 1] = Math.round(n[1] * 32767);
    out[k * 4 + 2] = Math.round(n[2] * 32767);
    out[k * 4 + 3] = kind * 10000 + Math.round(Math.min(1, Math.max(0, bright)) * 9999);
  };
  // 画素の中で少しずらして、格子の目が出ないようにする
  const fromPixel = (i) => {
    const u = i % W;
    const v = Math.floor(i / W);
    const lat = 90 - ((v + rand()) / H) * 180;
    const lon = ((u + rand()) / W) * 360 - 180;
    return toVec(lat, lon);
  };
  let k = 0;
  for (let n = 0; n < LAND; n++, k++) {
    const i = pickLand();
    put(k, fromPixel(i), 0, Math.min(1, lum[i] * 4));
  }
  for (let n = 0; n < LIGHT; n++, k++) {
    const i = pickLight();
    put(k, fromPixel(i), 1, Math.min(1, (lum[i] - 0.14) / 0.86));
  }
  for (let n = 0; n < TOKYO; n++, k++) {
    // 東京から半径 1.2° 以内に一様に
    const r = 1.2 * Math.sqrt(rand());
    const th = rand() * Math.PI * 2;
    put(k, toVec(TOKYO_LAT + r * Math.sin(th), TOKYO_LON + (r * Math.cos(th)) / Math.cos((TOKYO_LAT * Math.PI) / 180)), 2, 1 - r / 1.2);
  }

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, Buffer.from(out.buffer));
}

if (process.argv.includes('--check')) {
  check();
} else {
  await generate();
  check();
}
