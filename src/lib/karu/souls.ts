/**
 * 真っ暗な画面に、粒で描くもの。
 *  souls: 死んだあとの暗がり。青い粒が寄り集まって、読めない字（tongue.ts）になる。従えた悪魔の魂。最後はほどけて、開く目へ吸い込まれる。
 *  murmur: 話の前。赤い粒の字で、悪魔が何かを喋る。言葉は1つずつ現れて、崩れて消える。
 *  wane: 命の終わり。炎が力なく弱まり、火の粉ひとつになって消える。
 */
import { now } from './clock';
import { readable, TONGUE, tongue } from './tongue';

const rnd = (a: number, b: number) => a + Math.random() * (b - a), c01 = (v: number) => Math.min(1, Math.max(0, v)), ease = (v: number) => v * v * (3 - 2 * v);
/** 字が増え終わる秒 / ほどけ始める秒 / 吸い込まれきる秒。鳴らす音（overture.ts の 10）もこの長さに合わせてある */
export const SOULS = { full: 4.6, loose: 6.3, end: 7.8 } as const;
/** 喋る言葉。[始まる秒, 音節の数（字の数）, 横（画面に対する割合）, 大きさ（画面の高さに対する割合）]。声（overture.ts の -1）と共通 */
export const MURMUR: readonly [number, number, number, number][] = [[0.7, 5, 0.62, 0.15], [2.5, 3, 0.5, 0.15], [4, 5, 0.38, 0.17]];
/** 1つの言葉が残っている秒 / 話し終わる秒 */
const HELD = 3.1, SAID = 8.3;
/** 命が消えきる秒。鳴らす音は overture.ts の 11 */
export const WANE = 7.6;
/** 粒が字になるまでの秒と、字の列の数 / 暗い色から順に、4つの色 */
const FORM = 1.25, COLUMNS = 62, BLUE = ['#123a9c', '#1f62e0', '#3f93ff', '#86c8ff'], RED = ['#5e0806', '#b3120c', '#f02a1c', '#ff6a4a'], FIRE = ['#7a1c08', '#e0480e', '#ff9130', '#ffdc96'];
interface Glyphs { art: HTMLCanvasElement; x: number; y: number; at: number }
interface Mote { x: number; y: number; tx: number; ty: number; at: number; swirl: number; r: number; tone: number; late: number }

/** 画面いっぱいの紙を足し、done が真を返すまで毎フレーム描く */
const sheet = async (into: HTMLElement, paint: (g: CanvasRenderingContext2D, W: number, H: number, t: number) => boolean | void, stop: () => boolean) => {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.className = 'rouse__souls'; into.append(c); const [W, H] = span(); c.width = W; c.height = H; const t0 = now();
  await new Promise<void>((done) => { const f = () => { if (stop()) return done(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; if (paint(g, W, H, (now() - t0) / 1000)) return done(); requestAnimationFrame(f); }; f(); }); c.remove();
};
const span = (): [number, number] => { const W = Math.min(1920, innerWidth); return [W, Math.round((W * innerHeight) / innerWidth)]; };
/** 光る粒の絵。色ごとに1枚 */
const glow = (tones: string[], core: string) => tones.map((v) => { const n = document.createElement('canvas'), q = n.getContext('2d')!, l = q.createRadialGradient(8, 8, 0, 8, 8, 8); n.width = n.height = 16; l.addColorStop(0, core); l.addColorStop(0.3, v); l.addColorStop(1, `${v}00`); q.fillStyle = l; q.fillRect(0, 0, 16, 16); return n; });
/** 字の列を1本、離れた所で描いて、光の付いた絵と、粒の行き先に分ける */
const carve = (text: string, size: number, tone: string, shade: string, step: number) => {
  const pad = size * 0.9, art = document.createElement('canvas'), g = art.getContext('2d', { willReadFrequently: true })!, set = [...text], line = size * 0.68;
  art.width = Math.ceil(size * 1.6 + pad * 2); art.height = Math.ceil(line * set.length + pad * 2); g.font = `${size}px "${TONGUE}"`; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = '#fff';
  const write = () => set.forEach((c, i) => g.fillText(c, art.width / 2, pad + i * line)); write();
  const d = g.getImageData(0, 0, art.width, art.height).data, dots: [number, number][] = []; for (let y = 0; y < art.height; y += step) for (let x = 0; x < art.width; x += step) if (d[(y * art.width + x) * 4 + 3] > 110) dots.push([x, y]);
  g.clearRect(0, 0, art.width, art.height); g.fillStyle = tone; g.shadowColor = shade; g.shadowBlur = size * 0.4; write(); g.shadowBlur = size * 0.1; write(); return { art, dots };
};
/** 字を1本、画面に置く。粒は、離れた所から集まる */
const place = (words: Glyphs[], motes: Mote[], W: number, tones: string[], tone: number, text: string, size: number, at: number, most: number, spot: (w: number, h: number) => [number, number]) => {
  const { art, dots } = carve(text, size, tones[tone], tones[1], Math.max(2, Math.round(size / 26))), [x, y] = spot(art.width, art.height), keep = Math.min(1, most / dots.length); words.push({ art, x, y, at });
  for (const [dx, dy] of dots) if (Math.random() < keep) { const a = rnd(0, 6.283), far = rnd(0.12, 0.5) * W; motes.push({ x: x + dx + Math.cos(a) * far, y: y + dy + Math.sin(a) * far * 0.7, tx: x + dx, ty: y + dy, at: at + rnd(0, 0.35), swirl: rnd(-1.6, 1.6), r: Math.max(1, size * rnd(0.012, 0.028)), tone: Math.random() < 0.12 ? 3 : tone, late: rnd(0, 0.55) }); }
};
/** 集まっている間と、字になったあとの、粒の場所と濃さ */
const gather = (m: Mote, t: number): [number, number, number] => { const u = (t - m.at) / FORM, e = ease(c01(u)), b = m.swirl * (1 - e), dx = (m.x - m.tx) * (1 - e), dy = (m.y - m.ty) * (1 - e); return [m.tx + dx * Math.cos(b) - dy * Math.sin(b) + Math.sin(t * 3 + m.x) * 0.8, m.ty + dx * Math.sin(b) + dy * Math.cos(b) + Math.cos(t * 2.6 + m.y) * 0.8, u < 0 ? Math.max(0, (u + 0.5) * 1.4) : u > 1 ? Math.max(0.3, 1 - (u - 1) * 1.4) : 0.95]; };
const free = (words: Glyphs[]) => { for (const w of words) w.art.width = 0; };

/** SOULS.end 秒で終わる。eye: 吸い込まれる先（画面に対する割合）/ stop: もう要らなくなったか */
export async function souls(into: HTMLElement, calm: boolean, eye: [number, number], stop: () => boolean): Promise<void> {
  const known = await readable(), [W, H] = span(), ex = eye[0] * W, ey = eye[1] * H, words: Glyphs[] = [], motes: Mote[] = [], dots = glow(BLUE, '#eaf6ff');
  if (known) for (let i = 0; i < COLUMNS; i++) { // 大きな字は少なく手前に、小さな字は奥に。左右に散らして、重なりすぎないようにする
    const near = i % 6 === 0, size = near ? H * rnd(0.13, 0.17) : H * rnd(0.05, 0.1);
    place(words, motes, W, BLUE, near ? 3 : i % 3 ? 1 : 2, tongue('魂'.repeat(Math.floor(rnd(2, 6))), Math.floor(rnd(0, 480))), size, i ? 0.5 + (SOULS.full - FORM - 0.5) * (i / COLUMNS) ** 0.62 : 0, 300, (w, h) => (i ? [(((i * 0.618) % 1) * 1.02 - 0.01) * W - w / 2, rnd(-0.08, 0.98) * H - h * rnd(0.2, 0.7)] : [W / 2 - w / 2, H / 2 - h / 2]));
  }
  await sheet(into, (g, _w, _h, t) => {
    if (t >= SOULS.end) return true; for (const w of words) { const u = c01((t - w.at - FORM * 0.72) / 0.5), out = c01((t - SOULS.loose) / 0.3); if (!u || out >= 1) continue; g.globalAlpha = u * (1 - out) * (0.72 + 0.28 * Math.sin(t * 5 + w.x)); g.drawImage(w.art, w.x, w.y); }
    if (!calm) for (const m of motes) {
      let [x, y, a] = gather(m, t), r = m.r; if (!a) continue;
      if (t > SOULS.loose + m.late) { const q = c01((t - SOULS.loose - m.late) / (SOULS.end - SOULS.loose - 0.55)), e = q * q * q, b = m.swirl * e * 1.4, dx = (m.tx - ex) * (1 - e), dy = (m.ty - ey) * (1 - e); x = ex + dx * Math.cos(b) - dy * Math.sin(b); y = ey + dx * Math.sin(b) + dy * Math.cos(b); a = 1 - q ** 8; r *= 1 + q * 0.6; }
      g.globalAlpha = a; g.drawImage(dots[m.tone], x - r * 2, y - r * 2, r * 4, r * 4);
    }
  }, stop); free(words);
}

/** 悪魔が喋る。字は息をするように揺れ、言い終えた言葉から、火の粉になって上へ崩れる */
export async function murmur(into: HTMLElement, calm: boolean, stop: () => boolean): Promise<void> {
  if (!(await readable())) return; const [W, H] = span(), words: Glyphs[] = [], motes: (Mote & { end: number })[] = [], dots = glow(RED, '#ffe0c8');
  for (const [at, n, x, size] of MURMUR) { const own: Mote[] = []; place(words, own, W, RED, 2, tongue('喋'.repeat(n), Math.floor(rnd(0, 480))), size * H, at, 1500, (w, h) => [x * W - w / 2, H * 0.48 - h / 2]); for (const m of own) motes.push({ ...m, end: at + HELD + rnd(0, 0.9) }); }
  await sheet(into, (g, _w, h, t) => {
    if (t >= SAID) return true; for (const w of words) { const s = t - w.at, u = c01((s - FORM * 0.72) / 0.35), out = c01((s - HELD) / 0.6), talk = 0.62 + 0.38 * Math.abs(Math.sin(s * 9) * Math.sin(s * 5.3 + 1)); if (!u || out >= 1) continue; g.globalAlpha = u * (1 - out) * talk; g.drawImage(w.art, w.x + (calm ? 0 : Math.sin(t * 31) * 1.5 * talk), w.y); }
    if (!calm) for (const m of motes) { let [x, y, a] = gather(m, t); if (!a) continue; const q = c01((t - m.end) / 1.5); if (q) { x += m.swirl * h * 0.09 * q + Math.sin(t * 4 + m.tx) * 14 * q; y -= h * (0.1 + 0.2 * m.late) * q * q + h * 0.03 * q; a *= 1 - q; } if (a <= 0) continue; const r = m.r; g.globalAlpha = a; g.drawImage(dots[m.tone], x - r * 2, y - r * 2, r * 4, r * 4); }
  }, stop); free(words);
}

/** 炎の強さ。揺れながら細り、最後に一度だけ持ち直して、尽きる */
const LIFE: [number, number][] = [[0, 0], [0.7, 1], [1.7, 0.9], [2.6, 0.56], [3.2, 0.62], [4.1, 0.27], [4.5, 0.4], [5.4, 0.1], [6.3, 0.045], [6.9, 0]];
const life = (t: number) => { const i = LIFE.findIndex(([at]) => at > t); if (i < 0) return 0; if (!i) return 0; const [a, p] = LIFE[i - 1], [b, q] = LIFE[i]; return p + (q - p) * ease((t - a) / (b - a)); };
/** WANE 秒で終わる */
export async function wane(into: HTMLElement, calm: boolean, stop: () => boolean): Promise<void> {
  const dots = glow(FIRE, '#ffe9c0'), bits = Array.from({ length: 2600 }, (_, i) => ({ at: rnd(0, 1), keep: i / 2600, x: rnd(-1, 1) * rnd(0.35, 1), v: rnd(0.55, 1), h: rnd(0.45, 1.08), p: rnd(0, 6.28), r: rnd(0.5, 1.5), stray: Math.random() < 0.05 }));
  await sheet(into, (g, W, H, t) => {
    if (t >= WANE) return true; const k = life(t), x0 = W / 2, y0 = H * 0.62, tall = H * 0.56 * k ** 0.85, wide = H * 0.13 * k ** 0.62, low = 1 - k;
    if (calm) { g.globalAlpha = k; const r = H * 0.05 * (0.3 + k); g.drawImage(dots[2], x0 - r, y0 - r * 2, r * 2, r * 2); return; }
    const halo = H * 0.42 * k ** 0.5; if (k > 0.01) { g.globalAlpha = 0.17 * k ** 0.6 * (0.85 + 0.15 * Math.sin(t * 13)); g.drawImage(dots[1], x0 - halo, y0 - tall * 0.3 - halo, halo * 2, halo * 2); }
    const lean = Math.sin(t * 1.7) * 0.25 + Math.sin(t * 4.1) * 0.12 + low * 0.35 * Math.sin(t * 0.9); // 弱るほど、流される
    for (const b of bits) {
      if (b.keep > 0.03 + k ** 0.75) continue; // 弱るほど、粒が減る
      const u = (t * b.v * (0.8 + 0.3 * k) + b.at) % 1, up = b.stray ? u * 1.8 : u * b.h, body = Math.sin(Math.PI * Math.min(1, up) ** 0.58) ** 0.9 * (1 - 0.35 * up), curl = Math.sin(up * 7 - t * 6 + b.p * 0.25) * 0.16 * up + lean * up * up * 0.8; // 根もとは細く、下寄りでふくらみ、先で尖る
      const x = x0 + wide * (b.x * (b.stray ? 0.7 : body) + curl), y = y0 - up * tall, edge = Math.abs(b.x), r = H * 0.0042 * b.r * (b.stray ? 0.7 : 0.7 + 0.7 * k ** 0.5) * (1 - up * 0.35);
      g.globalAlpha = c01(u * 8) * (b.stray ? (1 - u) * 0.9 : c01((1 - u) * 2.4) * (0.5 - 0.2 * edge)) * c01(k * 12); g.drawImage(dots[b.stray ? 2 : up + edge * 0.35 < 0.3 ? 3 : up + edge * 0.4 < 0.62 ? 2 : up < 0.85 ? 1 : 0], x - r * 2, y - r * 2, r * 4, r * 4);
    }
    // 芯に残る熾と、尽きるときに昇る、最後の火の粉
    const e = c01(t / 1.2) * (1 - c01((t - 6.1) / 1.1)), r = H * 0.007 * (1 + 0.25 * Math.sin(t * 7)); g.globalAlpha = e; g.drawImage(dots[1], x0 - r * 2, y0 - r * 2, r * 4, r * 4);
    const q = c01((t - 5.7) / 1.7); if (q > 0 && q < 1) { const s = H * 0.0045 * (1 - q * 0.6); g.globalAlpha = (1 - q) * (0.7 + 0.3 * Math.sin(t * 23)); g.drawImage(dots[2], x0 + Math.sin(q * 5) * H * 0.018 - s * 2, y0 - q ** 0.8 * H * 0.24 - s * 2, s * 4, s * 4); }
  }, stop);
}
