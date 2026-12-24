// dist/ を手元の Google Chrome（ヘッドレス）で開くための共通部品。
// OGP の撮影（generate-images.mjs）と、書体ごとの文字の集計（font-usage.mjs）が使う。
// Chrome の場所は環境変数 CHROME_PATH で変えられる。
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2' };

/** /__design/… は design/、/fonts.css は src/styles/fonts.css、ほかは dist/ から返す */
function fileFor(path) {
  if (path.startsWith('/__design/')) return join(root, 'design', path.slice(10));
  if (path === '/fonts.css') return join(root, 'src/styles/fonts.css');
  return join(root, 'dist', path === '/' ? 'index.html' : path);
}

/** Chrome を1つ立ち上げて work に渡し、終わったら片づける。work には open / run / shoot を渡す */
export async function withChrome(work) {
  if (!existsSync(join(root, 'dist/index.html'))) throw new Error('dist/ がありません。先に `pnpm build` を実行してください。');
  if (!existsSync(CHROME)) throw new Error(`Chrome が見つかりません: ${CHROME}（CHROME_PATH で指定できます）`);
  const server = createServer((req, res) => {
    const file = fileFor(normalize(decodeURIComponent(new URL(req.url, 'http://localhost').pathname)));
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const profile = mkdtempSync(join(tmpdir(), 'phx-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--enable-unsafe-webgpu', '--no-first-run', 'about:blank'], {
    stdio: ['ignore', 'ignore', 'pipe'],
  });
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
    await send('Page.enable');
    await work({
      /** 文字列の式をページで実行して、その値を返す */
      run: async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value,
      open: async (url, width, height) => {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await send('Page.navigate', { url: origin + url });
        await sleep(600);
      },
      /** いまの画面を PNG で返す */
      shoot: async () => Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
    });
    ws.close();
  } finally {
    chrome.kill();
    server.close();
    await sleep(400);
    rmSync(profile, { recursive: true, force: true });
  }
}
