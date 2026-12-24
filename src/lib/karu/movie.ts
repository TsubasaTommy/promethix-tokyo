/** 冒頭の話。7枚の絵を、カメラの動き・火の粉・斬れ目でつなぐ。押すと次へ、「とばす」で題へ */
import { load } from './art';
import { after, now } from './clock';

/** [ことば, 秒, 拡大の始まりと終わり, 横と縦の動き（画面に対する割合）, 灯の場所（絵の中の割合）, つなぎ方, ことばを左に置くか] */
type Scene = [text: string, sec: number, zoom: [number, number], pan: [number, number], lamp: [number, number], join: 'fade' | 'cut' | 'slash', left?: boolean];
export const STORY: Scene[] = [
  ['魔王が 太陽を奪っていった。', 5.6, [1.06, 1.2], [0.01, -0.03], [0.83, 0.46], 'fade', true],
  ['空が裂けて 魔界の口が開いた。', 6.2, [1.3, 1.06], [0, 0.02], [0.5, 0.3], 'fade'],
  ['悪魔が町を埋め 灯は一つだけ残った。', 5.8, [1.02, 1.12], [0, 0.02], [0.588, 0.22], 'fade', true],
  ['灯を持って 魔界へ下りる。', 3.8, [1.2, 1.05], [-0.03, 0], [0.52, 0.84], 'slash'],
  ['斬るたび 悪魔の力が灯に落ちる。', 4.8, [1.02, 1.24], [0, 0], [0.57, 0.65], 'cut'],
  ['斬るほど 体は悪魔に近づいていく。', 6.2, [1.34, 1.04], [0, -0.04], [0.52, 0.84], 'fade'],
  ['いちばん奥で 魔王が待っている。', 5.2, [1.18, 1.03], [0, 0.03], [0.49, 0.64], 'fade'],
];
/** 話の前に、真っ暗な画面へ、この一文だけを出す。押すと先へ進む */
const OPENING = ['太陽を浴びるものがいなければ、', '太陽は幸福と言えるのだろうか。'];
/** cue: 絵が替わるたびに、その番号で呼ぶ（音の合図）。veil: 画面をすっかり覆っている間だけ true（後ろの景色を描かずに済ませる） */
export async function opening(root: HTMLElement, calm: boolean, cue: (i: number) => void, veil: (on: boolean) => void): Promise<void> {
  cue(-1); root.hidden = false; veil(true); root.replaceChildren(...OPENING.map((t) => { const s = document.createElement('span'); s.textContent = t; return s; }));
  let skip = () => {}; const pressed = new Promise<void>((r) => { skip = r; }), on = (e: Event) => { if (e instanceof KeyboardEvent && (e.ctrlKey || e.metaKey || e.key === 'Tab')) return; e.preventDefault(); skip(); }; root.addEventListener('click', on); addEventListener('keydown', on);
  [...root.children].forEach((s, i) => s.animate(calm ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, clipPath: 'inset(0 0 100% 0)' }, { opacity: 1, clipPath: 'inset(0 0 -5% 0)' }], { duration: 2200, delay: 900 + i * 2100, fill: 'both', easing: 'cubic-bezier(.3,.6,.3,1)' }));
  await Promise.race([pressed, wait(9200)]); root.removeEventListener('click', on); removeEventListener('keydown', on); veil(false);
  await root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1100, fill: 'forwards' }).finished; await wait(200); root.hidden = true; root.getAnimations().forEach((a) => a.cancel());
}
const wait = (ms: number) => new Promise<void>((r) => after(ms, r));
/** cue・veil は opening と同じ */
export async function movie(root: HTMLElement, calm: boolean, cue: (i: number) => void, veil: (on: boolean) => void): Promise<void> {
  const c = root.querySelector('canvas')!, g = c.getContext('2d')!, line = root.querySelector<HTMLElement>('p')!, skip = root.querySelector<HTMLButtonElement>('button')!;
  const art = STORY.map((_, i) => load(`mov/${i}`).catch(() => null)); if (!(await art[0])) return; // 絵が無ければ、話ごと省く
  root.hidden = false; veil(true); skip.focus({ preventScroll: true });
  const size = () => { const k = Math.min(1.5, devicePixelRatio); c.width = innerWidth * k; c.height = innerHeight * k; }; size(); addEventListener('resize', size);
  let over = false, next = () => {}; const end = () => { over = true; next(); }, on = (e: Event) => { if (e instanceof KeyboardEvent && (e.ctrlKey || e.metaKey || e.key === 'Tab')) return; if (e.target === skip || (e instanceof KeyboardEvent && e.key === 'Escape')) return end(); e.preventDefault(); next(); };
  root.addEventListener('click', on); addEventListener('keydown', on);
  const bits = Array.from({ length: calm ? 0 : 90 }, () => ({ x: Math.random(), y: Math.random(), s: 0.4 + Math.random() * 1.8, p: Math.random() * 7 }));
  let prev: ImageBitmap | null = null;
  const paint = (b: ImageBitmap, u: number, [, , zoom, pan, lamp]: Scene, dx = 0, dy = 0): [number, number, number] => { const W = c.width, H = c.height, e = calm ? 1 : u * u * (3 - 2 * u) * 0.4 + u * 0.6, z = Math.max(W / b.width, H / b.height) * (calm ? 1.04 : zoom[0] + (zoom[1] - zoom[0]) * e), w = b.width * z, h = b.height * z, x = (W - w) / 2 + pan[0] * W * (e - 0.5) + dx, y = (H - h) / 2 + pan[1] * H * (e - 0.5) + dy; g.drawImage(b, x, y, w, h); return [x + lamp[0] * w, y + lamp[1] * h, h]; }; // 戻り値は、灯の画面での位置
  for (let i = 0; i < STORY.length && !over; i++) {
    const S = STORY[i], b = await art[i]; if (!b) continue; cue(i);
    const t0 = now(), len = S[1] * 1000, was = prev, before = STORY[Math.max(0, i - 1)]; let go = false; next = () => { go = true; }; line.classList.toggle('is-left', !!S[6]);
    line.replaceChildren(...S[0].split(' ').map((t) => { const s = document.createElement('span'); s.textContent = t; return s; }));
    [...line.children].forEach((s, n) => s.animate(calm ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, clipPath: 'inset(0 0 100% 0)' }, { opacity: 1, clipPath: 'inset(0 0 -5% 0)' }], { duration: 900, delay: 500 + n * 1050, fill: 'both', easing: 'cubic-bezier(.3,.7,.3,1)' }));
    await new Promise<void>((done) => {
      let last = t0;
      const f = () => {
        const at = now(), t = at - t0, u = Math.min(1, t / len), dt = Math.min(0.05, (at - last) / 1000), W = c.width, H = c.height; last = at; g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#020204'; g.fillRect(0, 0, W, H);
        const j = Math.min(1, t / (S[5] === 'fade' ? 1100 : 420)), snap = 1 - (1 - j) ** 4, [lx, ly, lh] = paint(b, u, S, calm || S[5] === 'fade' ? 0 : (1 - snap) * W * 0.02 * Math.sin(t * 0.09));
        if (j < 1 && was && !calm && S[5] === 'slash') { // 前の絵が斬られて、上下にずれて落ちる
          for (const s of [-1, 1]) { g.save(); g.beginPath(); g.moveTo(0, H * 0.72); g.lineTo(W, H * 0.24); g.lineTo(W, s < 0 ? 0 : H); g.lineTo(0, s < 0 ? 0 : H); g.clip(); g.globalAlpha = 1 - j * j; paint(was, 1, before, s * snap * W * 0.16, s * snap * H * 0.2); g.restore(); }
          g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(255,240,214,${1 - j})`; g.lineWidth = H * 0.018 * (1 - j); g.beginPath(); g.moveTo(-9, H * 0.722); g.lineTo(W + 9, H * 0.238); g.stroke();
        } else if (j < 1 && S[5] === 'fade') { if (was) { g.globalAlpha = 1 - j; paint(was, 1, before); } else { g.globalAlpha = 1 - j; g.fillRect(0, 0, W, H); } }
        else if (j < 1) { g.globalAlpha = (1 - j) * 0.8; g.fillStyle = '#ffe2b0'; g.fillRect(0, 0, W, H); }
        g.globalAlpha = 1; g.globalCompositeOperation = 'lighter';
        if (!calm) { const fl = 0.1 + 0.05 * Math.sin(at * 0.011) + 0.03 * Math.sin(at * 0.027), q = g.createRadialGradient(lx, ly, 0, lx, ly, lh * 0.4); q.addColorStop(0, `rgba(255,150,60,${fl})`); q.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); }
        for (const p of bits) { const v = (i === 3 ? 0.5 : i === 4 ? 0.22 : 0.05) * p.s; p.y -= v * dt; p.x += Math.sin(at * 0.0011 + p.p) * 0.03 * dt * p.s + (i === 3 ? 0.35 * dt * p.s : 0); if (p.y < -0.03 || p.x > 1.05) { p.y = 1.03; p.x = Math.random(); } const a = 0.35 + 0.5 * Math.sin(at * 0.006 + p.p) ** 2, r = p.s * H * 0.0016; g.strokeStyle = `rgba(255,${130 + p.s * 40},60,${a})`; g.lineWidth = r; g.beginPath(); g.moveTo(p.x * W, p.y * H); g.lineTo(p.x * W - (i === 3 ? r * 9 : 0), p.y * H + r * (i > 2 && i < 5 ? 9 : 2)); g.stroke(); }
        g.globalCompositeOperation = 'source-over'; if (u >= 1 || go || over) done(); else requestAnimationFrame(f);
      }; requestAnimationFrame(f);
    });
    prev = b;
  }
  root.removeEventListener('click', on); removeEventListener('keydown', on); removeEventListener('resize', size); veil(false);
  await root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: over ? 350 : 900, fill: 'forwards' }).finished; await wait(30); root.hidden = true; root.getAnimations().forEach((a) => a.cancel()); c.width = c.height = 0; (await Promise.all(art)).forEach((b) => b?.close());
}
