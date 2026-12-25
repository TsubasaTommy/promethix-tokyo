/** 冒頭と結末の話。絵を、カメラの動き・火の粉・斬れ目でつなぐ。押すと次へ、「とばす」で終わりへ */
import { load } from './art';
import { after, now } from './clock';
import { murmur } from './souls';

/** [ことば, 秒, 拡大の始まりと終わり, 横と縦の動き（画面に対する割合）, 灯の場所（絵の中の割合）, つなぎ方, 音の合図（overture.ts の番号）, ことばを左に置くか, 絵の名前（省くと番号）] */
type Scene = [text: string, sec: number, zoom: [number, number], pan: [number, number], lamp: [number, number], join: 'fade' | 'cut' | 'slash', cue: number, left?: boolean, art?: string];
export const STORY: Scene[] = [
  ['空が裂けてから夜が明けない', 5.6, [1.3, 1.06], [0, 0.02], [0.5, 0.3], 'fade', 1, false, '1'],
  ['我らは衰退した', 5, [1.06, 1.2], [0.01, -0.03], [0.83, 0.46], 'fade', 0, true, '0'],
  ['愛しい者を守れなかった', 5, [1.04, 1.18], [0, 0.03], [0.53, 0.84], 'slash', 3],
  ['魔王の妃となり', 5.6, [1.28, 1.04], [0, -0.03], [0.6, 0.35], 'fade', 5, true],
  ['我らは人類最後の希望', 4.8, [1.14, 1.02], [-0.03, 0], [0.54, 0.73], 'fade', 4, true],
  ['もう誰も残っていない...', 5.6, [1.02, 1.14], [0, 0.02], [0.63, 0.66], 'cut', 2, true],
];
/** 最初の大きな相手を斬ったあとに出す。自分の力が何なのかを知る */
export const LEARNED: Scene[] = [['底無き呪いに 魔魂は引き寄せられる', 6.6, [1.24, 1.02], [0, -0.03], [0.535, 0.6], 'fade', 7, false, '7']];
/** 結末。魔王を倒したあとに出す */
export const FINALE: Scene[] = [
  ['終わった...', 5, [1.14, 1], [0, 0], [0.65, 0.47], 'fade', 2, false, 'e0'],
  ['「……だれ」 彼女は後ずさった。', 6, [1.16, 1.03], [0.03, 0], [0.8, 0.3], 'fade', 5, true, 'e1'],
  ['...', 6, [1.02, 1.2], [0, 0], [0.69, 0.36], 'cut', 6, true, 'e2'],
  ['助けに来たのだ...', 5.4, [1.3, 1.04], [0, 0], [0.345, 0.34], 'cut', 6, false, '6'],
  ['彼女は泣いていた。', 5.6, [1.03, 1.14], [0, 0.02], [0.53, 0.5], 'fade', 1, false, 'e3'],
  ['泣かなくていい。 我が...魔王だ', 7.4, [1.5, 1.02], [0, -0.03], [0.505, 0.7], 'fade', 7, false, 'e4'],
];
/** 話の前。真っ暗な画面で、悪魔が何かを喋る（souls.ts）。押すと先へ進む */
/** cue: 絵が替わるたびに、その番号で呼ぶ（音の合図）。veil: 画面をすっかり覆っている間だけ true（後ろの景色を描かずに済ませる） */
export async function opening(root: HTMLElement, calm: boolean, cue: (i: number) => void, veil: (on: boolean) => void): Promise<void> {
  cue(-1); root.hidden = false; veil(true); root.replaceChildren();
  let over = false, skip = () => {}; const pressed = new Promise<void>((r) => { skip = r; }), on = (e: Event) => { if (e instanceof KeyboardEvent && (e.ctrlKey || e.metaKey || e.key === 'Tab')) return; e.preventDefault(); skip(); }; root.addEventListener('click', on); addEventListener('keydown', on);
  const said = murmur(root, calm, () => over); await Promise.race([pressed, said]); root.removeEventListener('click', on); removeEventListener('keydown', on);
  const c = root.querySelector('canvas'); if (c) await c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: 'forwards' }).finished; over = true; await said; await wait(200); root.hidden = true; // 後ろは黒いまま（karu.astro の [data-state='movie']）、話へ渡す
}
const wait = (ms: number) => new Promise<void>((r) => after(ms, r));
/** cue・veil は opening と同じ */
export async function movie(root: HTMLElement, calm: boolean, cue: (i: number) => void, veil: (on: boolean) => void, scenes = STORY): Promise<void> {
  const c = root.querySelector('canvas')!, g = c.getContext('2d')!, line = root.querySelector<HTMLElement>('p')!, skip = root.querySelector<HTMLButtonElement>('button')!;
  line.replaceChildren(); root.hidden = false; veil(true); // 絵を待つ間に後ろが見えないよう、先に黒く覆う
  const art = scenes.map((s, i) => load(`mov/${s[8] ?? i}`).catch(() => null)); if (!(await art[0])) { root.hidden = true; return; } // 絵が無ければ、話ごと省く
  skip.focus({ preventScroll: true });
  const size = () => { const k = Math.min(1.5, devicePixelRatio); c.width = innerWidth * k; c.height = innerHeight * k; }; size(); addEventListener('resize', size);
  let over = false, next = () => {}; const end = () => { over = true; next(); }, on = (e: Event) => { if (e instanceof KeyboardEvent && (e.ctrlKey || e.metaKey || e.key === 'Tab')) return; if (e.target === skip || (e instanceof KeyboardEvent && e.key === 'Escape')) return end(); e.preventDefault(); next(); };
  root.addEventListener('click', on); addEventListener('keydown', on);
  const bits = Array.from({ length: calm ? 0 : 90 }, () => ({ x: Math.random(), y: Math.random(), s: 0.4 + Math.random() * 1.8, p: Math.random() * 7 }));
  let prev: ImageBitmap | null = null;
  const paint = (b: ImageBitmap, u: number, [, , zoom, pan, lamp]: Scene, dx = 0, dy = 0): [number, number, number] => { const W = c.width, H = c.height, e = calm ? 1 : u * u * (3 - 2 * u) * 0.4 + u * 0.6, z = Math.max(W / b.width, H / b.height) * (calm ? 1.04 : zoom[0] + (zoom[1] - zoom[0]) * e), w = b.width * z, h = b.height * z, x = (W - w) / 2 + pan[0] * W * (e - 0.5) + dx, y = (H - h) / 2 + pan[1] * H * (e - 0.5) + dy; g.drawImage(b, x, y, w, h); return [x + lamp[0] * w, y + lamp[1] * h, h]; }; // 戻り値は、灯の画面での位置
  for (let i = 0; i < scenes.length && !over; i++) {
    const S = scenes[i], b = await art[i]; if (!b) continue; cue(S[6]);
    const t0 = now(), rush = S[5] === 'slash', len = S[1] * 1000, was = prev, before = scenes[Math.max(0, i - 1)]; let go = false; next = () => { go = true; }; line.classList.toggle('is-left', !!S[7]);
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
        for (const p of bits) { const v = (rush ? 0.5 : i > 5 ? 0.26 : 0.05) * p.s; p.y -= v * dt; p.x += Math.sin(at * 0.0011 + p.p) * 0.03 * dt * p.s + (rush ? 0.35 * dt * p.s : 0); if (p.y < -0.03 || p.x > 1.05) { p.y = 1.03; p.x = Math.random(); } const a = 0.35 + 0.5 * Math.sin(at * 0.006 + p.p) ** 2, r = p.s * H * 0.0016; g.strokeStyle = `rgba(255,${130 + p.s * 40},60,${a})`; g.lineWidth = r; g.beginPath(); g.moveTo(p.x * W, p.y * H); g.lineTo(p.x * W - (rush ? r * 9 : 0), p.y * H + r * (rush || i > 5 ? 9 : 2)); g.stroke(); }
        g.globalCompositeOperation = 'source-over'; if (u >= 1 || go || over) done(); else requestAnimationFrame(f);
      }; requestAnimationFrame(f);
    });
    prev = b;
  }
  root.removeEventListener('click', on); removeEventListener('keydown', on); removeEventListener('resize', size);
  await root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: over ? 350 : 900, fill: 'forwards' }).finished; await wait(30); root.hidden = true; root.getAnimations().forEach((a) => a.cancel()); c.width = c.height = 0; (await Promise.all(art)).forEach((b) => b?.close());
}
