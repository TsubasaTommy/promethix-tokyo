// 月と夜の地球の画像 → public/stage/moon.webp / earth.webp（`pnpm gen:globes`）
// 背面のステージの旅（src/lib/stage/journey.ts）が、月と地球の球に貼る。
//
// 形式（journey.ts と一致させること）: どちらもグレースケールで、正距円筒図法の帯を縦に積む。
//   moon.webp   上から 明るさ / 法線の東向き成分 / 法線の北向き成分（0.5 = 傾きなし）。経度は表側の ±130° だけ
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

async function write(name, w, h, tiles, quality) {
  const out = resolve(root, 'public/stage', name);
  mkdirSync(dirname(out), { recursive: true });
  const buf = Buffer.concat(tiles.map((t) => Buffer.from(t)));
  await sharp(buf, { raw: { width: w, height: h * tiles.length, channels: 1 } })
    .webp({ quality, effort: 6 })
    .toFile(out);
  console.log(`${name}: ${w}×${h * tiles.length}, ${Math.round(statSync(out).size / 1024)}KB`);
}

async function moon() {
  const LON = 130;
  const W = 1408;
  const H = 832;
  const FULL = Math.round((W * 180) / LON);
  const left = Math.round((FULL - W) / 2);
  const read = (file) =>
    sharp(resolve(root, 'design/moon', file)).resize(FULL, H, { fit: 'fill' }).extract({ left, top: 0, width: W, height: H }).greyscale().raw();
  const color = await read('moon-color.jpg').toBuffer();
  // 標高図は 8bit・1280px なので、ならして階段を消し、細かい凹凸は明るさの差（クレーターの縁は明るい）から足す
  const smooth = await sharp(resolve(root, 'design/moon/moon-height.jpg'))
    .greyscale()
    .blur(1.1)
    .resize(FULL, H, { fit: 'fill', kernel: 'cubic' })
    .extract({ left, top: 0, width: W, height: H })
    .raw()
    .toBuffer();
  const wide = await sharp(color, { raw: { width: W, height: H, channels: 1 } }).blur(5).toColourspace('b-w').raw().toBuffer();
  for (const [name, b] of Object.entries({ color, smooth, wide })) if (b.length !== W * H) throw new Error(`${name} が1チャンネルではありません（${b.length / W / H}）`);
  // 8bit の段が傾きの縞になるので、小数のままもう一度ならす
  let soft = Float32Array.from(smooth);
  for (let pass = 0; pass < 6; pass++) {
    const step = pass % 2 ? W : 1;
    const next = Float32Array.from(soft);
    for (let i = step * 2; i < W * H - step * 2; i++)
      next[i] = (soft[i - step * 2] + soft[i + step * 2] + 4 * (soft[i - step] + soft[i + step]) + 6 * soft[i]) / 16;
    soft = next;
  }
  const relief = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) relief[i] = soft[i] + (color[i] - wide[i]) * 0.16;
  const at = (x, y) => relief[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
  const nx = new Uint8Array(W * H);
  const ny = new Uint8Array(W * H);
  // 傾きは実物より強調する（大写しでもクレーターの陰影が読めるように）
  const K = 13;
  for (let y = 0; y < H; y++) {
    const c = Math.max(0.2, Math.cos((0.5 - (y + 0.5) / H) * Math.PI));
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      nx[i] = clamp(127.5 - ((at(x + 1, y) - at(x - 1, y)) * K) / c);
      ny[i] = clamp(127.5 + (at(x, y + 1) - at(x, y - 1)) * K);
    }
  }
  await write('moon.webp', W, H, [color, nx, ny], 46);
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
  await write('earth.webp', W, H, [lights, coast], 70);
}

await Promise.all([moon(), earth()]);
