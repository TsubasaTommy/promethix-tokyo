/**
 * 心の声。主人公の問いと答え、技の本性、群れの怯え、倒した相手の最後の言葉を、戦いの中に大きく映す。戦いは止めない。
 * 背景を真っ暗にするのは、終わりだけ。ほかは少し陰らせるだけで、短く出す。何をいつ言うかは lines.ts。
 * 文字はここで1枚の絵に描き、映し方は gpu.wgsl の words() が決める。景色を描けない環境では、文字だけを出す。雑談と、目覚める前の答えは絵にせず、頭の横に小さく出す（index.ts）。
 */
import { ASK, AWAKE, CARDS, CHAT, NATURE, DREAD, DREADS, NATURES, REPLY, WISH, WISHES, createTalk, lowly, plain, type Say } from './lines';
import { TONGUE, readable, tongue } from './tongue';
import type { Sim } from './sim';
import { clamp01 } from '../env';

type Time = [number, number, number, number, number];
/** [現れる秒, 残る秒, 消える秒, 背景の暗さ, 群れの影に透ける文字の強さ]。戦いながら出すとき（種類ごと）。残る秒は、読み切れる長さまで延ばす */
const LIGHT: Time[] = [[0.7, 1.3, 0.4, 0.34, 0.5], [0.24, 1.6, 0.6, 0.34, 0.55], [0.22, 1.5, 0.55, 0.34, 0.5], [1.2, 1.8, 0.9, 0.3, 0.45], [1, 2, 1.1, 0.42, 0.45]];
/** 始まりと終わり */
const DEEP: Time[] = [[1.8, 2.6, 1.3, 0.9, 0.42], [1.1, 3.6, 1.7, 0.94, 0.6]];
/** 絵の大きさ。画面の高さに合わせて、中央に映す */
export const PAGE = [1600, 900] as const;
/** 縦書きで、右上へ寄せる字・横倒しにする字 */
const SMALL = 'ぁぃぅぇぉっゃゅょァィゥェォッャュョ', LYING = 'ー…―';

/** 読めない字で映すもの。悪魔の言葉と、戦いの中の問い（終わりの問いだけは読める） */ const foreign = (kind: number, deep = false) => kind === DREAD || kind === WISH || (kind === ASK && !deep);
interface Thought { kind: number; text: string; hue: string; /** 真っ暗にして映す */ deep: boolean; time: Time }
/** シェーダーへ渡す値。[暗さ, 現れ, 消え, 種類, 色 r,g,b, 透け] */
export type Shine = number[];

export function createMind(sim: Sim, root: HTMLElement, calm: boolean, hue: (f: number) => string, paint: (c: HTMLCanvasElement) => void, heard: (kind: number) => void, /** 雑談を出す。出している秒を返す */ chat: (text: string) => number) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; [c.width, c.height] = PAGE;
  /** にじみのもと。同じ字を、半分の大きさの別の紙に青で書く（書いた絵を読み戻すと、その間ゲームが止まる） */
  const c2 = document.createElement('canvas'), ink = c2.getContext('2d')!; [c2.width, c2.height] = [PAGE[0] / 2, PAGE[1] / 2];
  /** 問いが消えたら言う、つぶやきの答え */ let mutter = ''; const queue: Thought[] = [], shine: Shine = [0, 0, 0, 0, 1, 1, 1, 0]; let now: Thought | null = null, t = 0, rest = 0, busy = false, seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const talk = createTalk(sim), HUES = ['20, 92, 255', '255, 196, 118', '', '148, 172, 206', '226, 232, 246'];
  const push = (kind: number, text: string, deep = false, h = HUES[kind]) => { const l = (deep ? DEEP : LIGHT)[kind], n = foreign(kind, deep) ? 0 : text.replace(/\n/g, '').length; queue.push({ kind, text, hue: h, deep, time: [l[0], Math.max(l[1], n / 8), l[2], l[3], l[4]] }); };
  /** 答える。目覚める前は、頭の横でつぶやくだけ */ const answer = (text: string, deep = false) => { if (lowly(text)) mutter = plain(text); else push(REPLY, text, deep); };
  const speak = (v: Say) => { if (v.kind === CHAT) { rest = chat(v.text) + 1; return; } push(v.kind, v.text, false, v.kind === NATURE ? hue(v.form) : undefined); if (v.reply) answer(v.reply); };

  /* ── 文字を絵にする。赤=字の形、緑=現れる順（字の中では形との比）、青=にじみ ── */
  const glyph = (ch: string, x: number, y: number, size: number, order: number, upright: boolean) => {
    g.save(); g.translate(x + (upright && SMALL.includes(ch) ? size * 0.1 : 0), y - (upright && SMALL.includes(ch) ? size * 0.1 : 0)); if (upright && LYING.includes(ch)) g.rotate(Math.PI / 2);
    g.fillStyle = `rgb(255, ${Math.round(order * 255)}, 0)`; g.fillText(ch, 0, 0); const m = g.getTransform(); ink.setTransform(m.a / 2, m.b / 2, m.c / 2, m.d / 2, m.e / 2, m.f / 2); ink.font = g.font; ink.fillText(ch, 0, 0); g.restore();
  };
  /** 縦書き。x は右端の列の中央、y は上端 */
  const column = (text: string, x: number, y: number, size: number, from = 0, span = 1, gap = 1.42) => { const n = text.replace(/\n/g, '').length; let k = 0; text.split('\n').forEach((l, i) => [...l].forEach((ch, j) => glyph(ch, x - i * size * gap, y + (j + 0.5) * size * 1.06 + i * size * 0.7, size, from + (k++ / Math.max(1, n)) * span, true))); };
  const draw = (q: Thought) => {
    g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.fillStyle = '#000'; g.fillRect(0, 0, ...PAGE); g.globalCompositeOperation = 'lighter'; g.textAlign = 'center'; g.textBaseline = 'middle';
    ink.resetTransform(); ink.clearRect(0, 0, c2.width, c2.height); ink.textAlign = 'center'; ink.textBaseline = 'middle'; ink.fillStyle = '#00f';
    const demon = foreign(q.kind, q.deep), said = demon ? tongue(q.text) : q.text, lines = said.split('\n'), rows = lines.length, long = Math.max(...lines.map((l, i) => l.length + i * 0.66)), font = (s: number, w = 900) => { g.font = demon ? `${s}px "${TONGUE}"` : `${w} ${s}px "Zen Old Mincho", "Hiragino Mincho ProN", serif`; };
    if (demon && q.kind === ASK) { // 何列もの声が、少しずつ遅れて重なる
      const s = Math.min(96, 640 / (long * 1.06)); [[0, 1, 34], [-1, 0.74, 96], [1, 0.74, 70], [-2, 0.52, 40], [2, 0.52, 150]].forEach(([side, k, y], i) => { font(s * k); column(tongue(q.text.replace(/\n/g, ''), i * 3), 960 + side * s * 1.5, y, s * k, i * 0.13, 0.4); });
    } else if (q.kind === ASK || q.kind === WISH || (q.kind === REPLY && q.deep)) {
      const s = Math.min(q.kind === ASK ? 92 : q.kind === REPLY ? 122 : 88, 560 / (long * 1.06)); font(s, q.kind === REPLY ? 900 : 700); column(said, 960 + ((rows - 1) * s * 1.42) / 2, Math.max(56, 340 - long * s * 0.53), s);
    } else if (q.kind === NATURE || q.kind === REPLY) { // 刻みつけるように、斜めに大きく
      const n = q.text.length, s = Math.min(rows > 2 ? 132 : n < 4 ? 240 : 176, 820 / Math.max(...lines.map((l, i) => l.length + i * 0.5))); font(s); g.save(); g.translate(1030, 330); g.rotate(-0.09); let k = 0;
      const wide = (ch: string) => (ch === '.' ? 0.36 : 0.98), at = (l: string, j: number) => { const w = [...l].map(wide), all = w.reduce((p, v) => p + v, 0); return w.slice(0, j).reduce((p, v) => p + v, 0) + w[j] / 2 - all / 2; }; // 点は詰めて置く
      lines.forEach((l, i) => [...l].forEach((ch, j) => glyph(ch, at(l, j) * s + (i - (rows - 1) / 2) * s * 0.5, (i - (rows - 1) / 2) * s * 1.04, s, (k++ / n) * 0.7, false))); g.restore();
    } else { // 同じ言葉が、あちこちから
      seed = 7 + sim.save.night * 31 + q.text.length; const at: [number, number, number][] = [[1010, 110, Math.min(74, 400 / long)]]; for (let i = 0; i < 80 && at.length < (sim.form < AWAKE ? 3 : 9); i++) { const s = 22 + rnd() * 24, x = 640 + rnd() * 800, y = 60 + rnd() * 330; if (y + s * long * 1.06 < 500 && at.every(([a, b, z]) => Math.abs(a - x) > (z + s) * (0.9 + rows * 0.5) || Math.abs(b - y) > (z + s) * long * 0.6)) at.push([x, y, s]); }
      at.forEach(([x, y, s], i) => { font(s, 700); column(tongue(q.text, i), x + ((rows - 1) * s) / 2, y, s, i ? 0.12 + (i / at.length) * 0.7 : 0, i ? 0.1 : 0.2, 1.2); });
    }
    // にじみ。形をぼかして、青に足す
    g.filter = `blur(${q.kind === DREAD ? 8 : 20}px)`; g.drawImage(c2, 0, 0, ...PAGE); g.filter = 'none'; paint(c);
  };
  const begin = async (q: Thought) => {
    busy = true; try { await Promise.race([Promise.all([700, 900].map((w) => document.fonts.load(`${w} 90px "Zen Old Mincho"`, q.text))), new Promise((r) => setTimeout(r, 1500))]); } catch { /* 書体が届かなくても、手元の明朝で出す */ }
    if (foreign(q.kind, q.deep) && !(await readable())) { busy = false; return; }
    draw(q); root.textContent = foreign(q.kind, q.deep) ? '悪魔が何か言っている' : q.text.replace(/\n/g, ' '); root.dataset.kind = String(q.kind); root.classList.add('is-on'); const [r, gr, b] = q.hue.split(',').map((v) => (Number(v) / 255) ** 2.2); shine[3] = q.deep ? q.kind : q.kind + 8; [shine[4], shine[5], shine[6]] = [r, gr, b]; now = q; t = 0; busy = false; heard(q.kind);
  };
  const idle = () => !now && !busy && !queue.length && !mutter;
  return {
    shine, /** 戦いの数字を隠すほどのものを、映しているか */ get on() { return !!now && now.deep; }, get kind() { return now ? now.kind : -1; }, /** 何も映していないか。映している間は、中央の題を出さない */ get free() { return !now && !busy; },
    /** 毎フレーム */
    look() { const s = sim.save; if (s.card >= 0) return; s.card = 0; sim.spoke(); talk.hush(); },
    /** 夜の始まり。オーラの噴き出す中で、最初の一言を映す */
    vow(text = CARDS[0][1]) { queue.length = 0; queue.push({ kind: REPLY, text, hue: '255, 62, 44', deep: false, time: [1.7, 1.9, 0.9, 0.16, 0.6] }); rest = 0; },
    /** 終わり。真っ暗な中で、倒れた相手の問いに答える */
    end() { this.leave(); const [ask, reply] = CARDS[CARDS.length - 1]; push(ASK, ask, true, '230, 236, 250'); push(REPLY, reply, true); },
    /** 転生が始まった。映しているものを、すぐに燃やす。答えと願いは、転生のあとに残す */
    leave() { const keep = queue.filter((q) => q.kind === REPLY || q.kind === WISH); queue.length = 0; queue.push(...keep); mutter = ''; if (now) t = Math.max(t, now.time[0] + now.time[1]); },
    /** 技を放った。剣を振ったその瞬間に出すので、順番を待たせない */
    cast(k: number, j: number) { if (rest > 0 || !idle()) return; const v = talk.cast(k, j); if (!v) return; speak(v); if (queue.length) void begin(queue.shift()!); },
    /** 大きな相手を、はじめて倒した */
    fell(i: number) { if (WISHES[i] && sim.once(`w${i}`)) { push(WISH, WISHES[i]); talk.hush(); } },
    /** ほかの言葉が出ている間は、黙っている */ hush: () => talk.hush(),
    /** 確認用 */
    show(kind: number, a: number, b = 0) { queue.length = 0; now = null; rest = 0; if (kind === CHAT) { rest = chat(String(a)); return; } push(kind, [CARDS[a]?.[0], plain(CARDS[a]?.[1] ?? ''), plain(NATURES[a]?.[b] ?? ''), DREADS[a]?.[b], WISHES[a]][kind] ?? '', false, kind === NATURE ? hue(a) : undefined); },
    /** hold: 転生の演出や、題の出ている間は始めない */
    frame(dt: number, hold: boolean) {
      if (now) {
        const [a, b, z, dark, through] = now.time; t += dt; const inn = Math.min(1, t / a), out = clamp01((t - a - b) / z);
        shine[0] = dark * Math.min(1, t / (now.kind === NATURE ? 0.12 : 0.7)) * (1 - out * out); shine[1] = calm ? 1 : inn; shine[2] = out; shine[7] = through;
        if (out >= 1) { rest = now.kind === ASK && (mutter || queue[0]?.kind === REPLY) ? 0.1 : 2.2; now = null; shine[0] = 0; root.classList.remove('is-on'); }
      } else if (!busy && (rest -= dt) <= 0 && !hold) { if (mutter && !queue.length) { rest = chat(mutter) + 1; mutter = ''; return; } if (!queue.length) { const v = talk.next(); if (v) speak(v); } if (queue.length) void begin(queue.shift()!); }
    },
  };
}
