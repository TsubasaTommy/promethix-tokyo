// OGP 画像・ロゴ・アイコンを作り直す（`pnpm build` のあとに `pnpm gen:images`）。
//
//   design/icon.svg  → public/favicon.svg（角丸）/ favicon.ico（16・32・48）/ apple-touch-icon.png（180）
//   design/logo.html → public/logo.png（512×512）
//   design/og.html   → public/og.jpg（1200×630）。dist/ のトップページを開き、背面のステージごと撮る
//
// 本体の書体と WebGPU のステージをそのまま使うため、ロゴと OGP は手元の Google Chrome で描く
// （場所は環境変数 CHROME_PATH で変えられる）。
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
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
if (!existsSync(join(root, 'dist/index.html'))) throw new Error('dist/ がありません。先に `pnpm build` を実行してください。');
if (!existsSync(CHROME)) throw new Error(`Chrome が見つかりません: ${CHROME}（CHROME_PATH で指定できます）`);

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  const file = path.startsWith('/__design/') ? join(root, 'design', path.slice(10)) : join(root, 'dist', path === '/' ? 'index.html' : path);
  if (!existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const profile = mkdtempSync(join(tmpdir(), 'phx-images-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--enable-unsafe-webgpu', '--no-first-run', 'about:blank'], {
  stdio: ['ignore', 'ignore', 'pipe'],
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const port = await new Promise((r, fail) => {
    let log = '';
    chrome.stderr.on('data', (d) => {
      log += d;
      const m = log.match(/DevTools listening on ws:\/\/[^:]+:(\d+)/);
      if (m) r(m[1]);
    });
    setTimeout(() => fail(new Error('Chrome が起動しませんでした')), 15000).unref();
  });
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    waiting.get(m.id)?.(m.result ?? {});
    waiting.delete(m.id);
  };
  const send = (method, params = {}) => new Promise((r) => (waiting.set(++id, r), ws.send(JSON.stringify({ id, method, params }))));
  const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value;
  const open = async (url, width, height) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: origin + url });
    await sleep(600);
  };
  const shoot = async () => Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
  await send('Page.enable');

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
  ws.close();
} finally {
  chrome.kill();
  server.close();
  await sleep(400);
  rmSync(profile, { recursive: true, force: true });
}
