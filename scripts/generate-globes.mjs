// 月と夜の地球の画像 → public/stage/moon.webp / earth.webp（`pnpm gen:globes`）
// 背面のステージの旅（src/lib/stage/journey.ts）が、月と地球の球に貼る。
//
// 形式（journey.ts と一致させること）: どちらもグレースケールで、正距円筒図法の帯を縦に積む。
//   moon.webp   上の 2/3 に明るさ（経度は表側の ±130° だけ）。下の 1/3 に、半分の大きさの傾きを
//               東向き・北向きの順に横に並べる（0〜1 が傾き -2〜2）。さらに細かい凹凸は、シェーダーが明るさの差から足す
//   earth.webp  上から 街の灯 / 陸の明るさ。経度は ±180°
//
// 元画像と出典は design/moon/README.md と design/earth/README.md
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

function loadSharp() {
  try {
    return require('sharp');
  } catch {
    const pnpmDir = resolve(root, 'node_modules/.pnpm');
    const entry = existsSync(pnpmDir) ? readdirSync(pnpmDir).find((d) => d.startsWith('sharp@')) : undefined;
    if (!entry) throw new Error('sharp が見つかりません。`pnpm install` を実行してください。');
    return createRequire(resolve(pnpmDir, entry, 'node_modules/sharp/package.json'))('sharp');
  }
}
const sharp = loadSharp();
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));

async function write(name, width, height, data, quality) {
  const out = resolve(root, 'public/stage', name);
  mkdirSync(dirname(out), { recursive: true });
  await sharp(data, { raw: { width, height, channels: 1 } }).webp({ quality, effort: 6 }).toFile(out);
  console.log(`${name}: ${width}×${height}, ${Math.round(statSync(out).size / 1024)}KB`);
}

async function moon() {
  const LON = 130;
  // 元画像（2600×1300）の解像度をそのまま使う
  const W = 1872;
  const H = 1296;
  const SMALL = 2;
  const [w, h] = [W / SMALL, H / SMALL];
  /** 表側の ±130° だけを切り出す */
  const cut = (file, width, height, prepare = (image) => image) => {
    const full = Math.round((width * 180) / LON);
    return prepare(sharp(resolve(root, 'design/moon', file)).greyscale())
      .resize(full, height, { fit: 'fill', kernel: 'cubic' })
      .extract({ left: Math.round((full - width) / 2), top: 0, width, height })
      .toColourspace('b-w')
      .raw()
      .toBuffer();
  };
  const color = await cut('moon-color.jpg', W, H);
  // 標高図は 8bit なので、縮める前にならして階段を消す
  const height = await cut('moon-height.jpg', w, h, (image) => image.blur(1.1));
  if (color.length !== W * H || height.length !== w * h) throw new Error('1チャンネルになっていません');
  let soft = Float32Array.from(height);
  for (const step of [1, w]) {
    const next = Float32Array.from(soft);
    for (let i = step; i < w * h - step; i++) next[i] = (soft[i - step] + soft[i + step] + 2 * soft[i]) / 4;
    soft = next;
  }
  const at = (x, y) => soft[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
  // 傾きは実物より強調する（大写しでもクレーターの陰影が読めるように）
  const K = 17 / SMALL;
  const pack = (slope) => clamp(127.5 + slope * 0.5);
  const sheet = Buffer.alloc(W * (H + h), 128);
  color.copy(sheet);
  for (let y = 0; y < h; y++) {
    const c = Math.max(0.2, Math.cos((0.5 - (y + 0.5) / h) * Math.PI));
    for (let x = 0; x < w; x++) {
      const i = (H + y) * W + x;
      sheet[i] = pack(-((at(x + 1, y) - at(x - 1, y)) * K) / c);
      sheet[i + w] = pack((at(x, y + 1) - at(x, y - 1)) * K);
    }
  }
  await write('moon.webp', W, H + h, sheet, 58);
}

async function earth() {
  const W = 2048;
  const H = 1024;
  const { data, info } = await sharp(resolve(root, 'design/earth/earth-at-night-2048.jpg'))
    .resize(W, H, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const lights = new Uint8Array(W * H);
  const land = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const [r, g, b] = [data[i * info.channels], data[i * info.channels + 1], data[i * info.channels + 2]];
    // 街の灯は暖色、地形と海は青い濃淡（海 b≈26、砂漠 b≈75）で描かれている
    lights[i] = clamp((r - 16) * 1.35);
    land[i] = clamp(Math.max((b - r * 0.5 - 31) * 4.8, Math.min(60, (r - 14) * 1.6)));
  }
  // JPEG のざらつきが海岸線に出るので、陸だけならす
  const coast = await sharp(land, { raw: { width: W, height: H, channels: 1 } }).median(3).blur(1).toColourspace('b-w').raw().toBuffer();
  if (coast.length !== W * H) throw new Error('coast が1チャンネルではありません');
  await write('earth.webp', W, H * 2, Buffer.concat([lights, coast]), 70);
}

await Promise.all([moon(), earth()]);
