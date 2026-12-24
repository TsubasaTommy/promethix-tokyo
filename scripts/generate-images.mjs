// OGP 画像・ロゴ・アイコンを作り直す（`pnpm build` のあとに `pnpm gen:images`）。
//
//   design/icon.svg  → public/favicon.svg（角丸）/ favicon.ico（16・32・48）/ apple-touch-icon.png（180）
//   design/logo.html → public/logo.png（512×512）
//   design/og.html   → public/og.jpg（1200×630）。dist/ のトップページを開き、背面のステージごと撮る
//
// 本体の書体と WebGPU のステージをそのまま使うため、ロゴと OGP は手元の Google Chrome で描く
// （場所は環境変数 CHROME_PATH で変えられる。起動は chrome.mjs）。
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { root, withChrome } from './chrome.mjs';

const require = createRequire(import.meta.url);
/** OGP に使うスクロール位置（px）。少し進むと月が大きくなり、海と船もまだ見える */
const OG_SCROLL = 130;

/** pnpm はトランジティブ依存を hoist しないため、通常解決に失敗したら .pnpm 配下から解決する */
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

/** PNG を並べた ICO（SVG のアイコンに対応していないブラウザ用） */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size, at);
    head.writeUInt8(size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(data.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.data)]);
}

const write = (name, data) => {
  writeFileSync(join(root, 'public', name), data);
  console.log(`public/${name} (${(data.length / 1024).toFixed(1)} KB)`);
};

const sharp = loadSharp();
const icon = readFileSync(join(root, 'design/icon.svg'), 'utf8');
const rounded = icon.replace('rx="0"', 'rx="14"').replace(/<!--[\s\S]*?-->\s*/, '');
const png = (svg, size) => sharp(Buffer.from(svg), { density: (72 * size) / 64 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
write('favicon.svg', Buffer.from(rounded));
write('favicon.ico', ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(rounded, size) })))));
write('apple-touch-icon.png', await png(icon, 180));

/* ── ここから Chrome で描くもの ── */
await withChrome(async ({ open, run, shoot }) => {
  await open('/__design/logo.html', 512, 512);
  await run('document.fonts.ready.then(() => 1)');
  write('logo.png', await sharp(await shoot()).png({ compressionLevel: 9, palette: true, quality: 92 }).toBuffer());

  // 海の出来事（魚や客船）が写り込まないよう ?sea=none で開き、月の画像が届くまで待つ
  await open('/?sea=none', 1200, 630);
  const stage = await run(`(async () => {
    for (let i = 0; i < 80 && !document.documentElement.dataset.stage; i++) await new Promise((r) => setTimeout(r, 100));
    document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(readFileSync(join(root, 'design/og.html'), 'utf8'))});
    scrollTo(0, ${OG_SCROLL});
    await document.fonts.ready;
    await new Promise((r) => setTimeout(r, 3500));
    return document.documentElement.dataset.stage;
  })()`);
  if (stage !== 'webgpu') throw new Error(`ステージが WebGPU で描けていません（${stage}）。og.jpg は書き換えていません`);
  write('og.jpg', await sharp(await shoot()).jpeg({ quality: 86, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer());
});
