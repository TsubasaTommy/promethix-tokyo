// design/*.svg → public/*.png を再生成する（`pnpm gen:images`）。
// ラスタライズには Astro が依存として持つ sharp を使う（日本語はシステムフォントで描画）。
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

/** pnpm はトランジティブ依存を hoist しないため、通常解決に失敗したら .pnpm 配下から解決する */
function loadSharp() {
  try {
    return require('sharp');
  } catch {
    // .pnpm が無い環境（npm/yarn、pnpm の node-linker=hoisted）でも案内を出せるよう存在確認する
    const pnpmDir = resolve(root, 'node_modules/.pnpm');
    const entry = existsSync(pnpmDir)
      ? readdirSync(pnpmDir).find((d) => d.startsWith('sharp@'))
      : undefined;
    if (!entry) {
      throw new Error(
        'sharp が見つかりません。`pnpm install` を実行するか、`pnpm add -D sharp` で明示的に追加してください。'
      );
    }
    return createRequire(resolve(pnpmDir, entry, 'node_modules/sharp/package.json'))('sharp');
  }
}

const jobs = [
  ['design/og.svg', 'public/og.png'],
  ['design/logo.svg', 'public/logo.png'],
  ['design/apple-touch-icon.svg', 'public/apple-touch-icon.png'],
];

const sharp = loadSharp();
for (const [src, out] of jobs) {
  const png = await sharp(readFileSync(resolve(root, src))).png({ compressionLevel: 9 }).toBuffer();
  writeFileSync(resolve(root, out), png);
  console.log(`${src} → ${out} (${png.length} bytes)`);
}
