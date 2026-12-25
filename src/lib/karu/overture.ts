/**
 * はじまりの話の音。話の間は曲を止め、絵ごとに 1 つの合図を鳴らす（どの絵でどれを鳴らすかは movie.ts の STORY。-1 は話の前の一文）。
 * 合図はそれぞれ自分の出口を持つので、押して先へ進めたら、前の絵の音だけをすぐに引かせられる。
 */
import { MURMUR } from './souls';
import { babble } from './tongue';

type Cue = -1 | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | /** 最初の夜の終わり（awake.ts） */ 8 | 9 | 10 | 11;
const rnd = (a: number, b: number) => a + Math.random() * (b - a), D = 73.42, up = (n: number, f = D) => f * 2 ** (n / 12);

export function createOverture(ctx: AudioContext) {
  const master = ctx.createGain(), squash = ctx.createDynamicsCompressor(); squash.threshold.value = -16; squash.ratio.value = 4; master.connect(squash).connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  // 石の堂の響き
  const room = ctx.createConvolver(), ir = ctx.createBuffer(2, ctx.sampleRate * 3.4, ctx.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); let low = 0; for (let i = 0; i < q.length; i++) { const t = i / q.length; low += (Math.random() * 2 - 1 - low) * (0.5 * (1 - t) ** 2 + 0.05); q[i] = low * (1 - t) ** 2.6; } } room.buffer = ir;
  const wet = ctx.createGain(); wet.gain.value = 0.6; room.connect(wet).connect(master);
  let bus = ctx.createGain(), sources: AudioScheduledSourceNode[] = [];

  /** 音の形。立ち上がって hold 秒とどまり、fall 秒で消える */
  const shape = (peak: number, rise: number, hold: number, fall: number, wait: number) => { const g = ctx.createGain(), t = ctx.currentTime + wait; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + rise); g.gain.setValueAtTime(peak, t + rise + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + rise + hold + fall); g.connect(bus); return { g, t, end: t + rise + hold + fall + 0.05 }; };
  const run = (s: AudioScheduledSourceNode, t: number, end: number) => { s.start(t); s.stop(end); sources.push(s); };
  const tone = (from: number, to: number, peak: number, rise: number, hold: number, fall: number, type: OscillatorType = 'sine', wait = 0) => { const { g, t, end } = shape(peak, rise, hold, fall, wait), o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, t); if (to !== from) o.frequency.exponentialRampToValueAtTime(to, end); o.connect(g); run(o, t, end); };
  const air = (type: BiquadFilterType, from: number, to: number, q: number, peak: number, rise: number, hold: number, fall: number, wait = 0) => { const { g, t, end } = shape(peak, rise, hold, fall, wait), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, end); s.connect(f).connect(g); run(s, t, end); };
  const bell = (f: number, peak: number, sec: number, wait = 0) => { [[0.5, 0.5, 1.2], [1, 1, 1], [2.01, 0.42, 0.62], [2.76, 0.24, 0.42], [5.4, 0.1, 0.18]].forEach(([k, a, l]) => tone(f * k, f * k * 0.998, peak * a, 0.004, 0, sec * l, 'sine', wait)); };
  /** 歌う人たち。少しずつずれた声を、口の形の高さで絞る */
  const choir = (f: number, peak: number, rise: number, hold: number, fall: number, wait = 0) => { const { g, t, end } = shape(peak, rise, hold, fall, wait); for (const [mid, q, a] of [[620, 5, 1], [1080, 7, 0.55], [2500, 8, 0.16]]) { const b = ctx.createBiquadFilter(), v = ctx.createGain(); b.type = 'bandpass'; b.frequency.value = mid; b.Q.value = q; v.gain.value = a * 2.4; b.connect(v).connect(g); for (const off of [-9, -3, 4, 10]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.setValueAtTime(off - 5, t); o.detune.linearRampToValueAtTime(off + 5, end); o.connect(b); run(o, t, end); } } };
  const heart = (peak: number, wait: number) => { tone(62, 38, peak, 0.006, 0, 0.3, 'sine', wait); tone(54, 36, peak * 0.6, 0.006, 0, 0.26, 'sine', wait + 0.2); tone(128, 74, peak * 0.3, 0.005, 0, 0.16, 'triangle', wait); tone(112, 68, peak * 0.2, 0.005, 0, 0.14, 'triangle', wait + 0.2); }; // 上の音は、小さなスピーカーでも聞こえるように
  const drum = (peak: number, wait: number, f = 92) => { tone(f, 34, peak, 0.003, 0, 0.42, 'sine', wait); air('lowpass', 900, 120, 0.6, peak * 0.5, 0.002, 0, 0.14, wait); };

  const CUES: Record<Cue, () => void> = {
    // 話の前。低い持続音の中で、悪魔が喋る（言葉の始まりと長さは souls.ts の MURMUR）
    [-1]: () => { tone(D / 2, D / 2, 0.2, 1.6, 4.6, 2.4, 'sine'); tone(up(1), up(0.6), 0.05, 2, 4, 2.4, 'triangle'); air('bandpass', 260, 420, 0.8, 0.07, 2, 4, 2.4); for (const [at, n, x] of MURMUR) { babble(ctx, bus, 58, n + 2, 0.2, at + 0.9, (x - 0.5) * 2); babble(ctx, bus, 87, n + 2, 0.07, at + 0.97, (0.5 - x) * 2); drum(0.4, at + 0.85, 60); air('lowpass', 90, 420, 1.4, 0.2, 0.9, 0.1, 1.2, at); } },
    // 冷えていく太陽。明るい和音が、下がりながら濁り、風だけが残る
    0: () => { for (const [n, m] of [[12, 12], [16, 15], [19, 19], [24, 23]]) tone(up(n), up(m - 0.5), 0.05, 1.2, 1.4, 3.6, 'triangle'); choir(up(12), 0.05, 1.4, 0.8, 2.6); tone(D / 2, D / 2 * 0.94, 0.2, 1, 2.6, 3); air('bandpass', 900, 300, 0.7, 0.12, 2.8, 1.6, 2.4, 0.6); bell(up(35), 0.03, 4, 2.6); },
    // 裂ける空。低いうなりが割れ、向こう側の声が降りてくる
    1: () => { tone(D / 2, D * 0.36, 0.24, 1.1, 2.6, 2, 'sine'); air('bandpass', 160, 2600, 0.9, 0.3, 1.5, 0.02, 0.5); air('highpass', 5200, 700, 0.6, 0.3, 0.004, 0.05, 1.2, 1.5); drum(0.7, 1.52, 74); for (const [n, w] of [[0, 1.7], [6, 1.95], [13, 2.25], [18, 2.6]]) choir(up(n), 0.055, 0.9, 1.7, 1.6, w); for (let i = 0; i < 22; i++) { const f = rnd(1500, 3800); air('bandpass', f, f * 0.55, 9, 0.07, 0.02, 0, 0.16, 2 + rnd(0, 3)); } bell(up(6), 0.06, 4, 3.2); },
    // 残った灯。心音だけの闇に、火が付く
    2: () => { [0.35, 1.45, 2.5, 3.5, 4.4].forEach((w, i) => heart(0.3 + i * 0.04, w)); air('highpass', 1400, 3800, 0.6, 0.15, 0.03, 0.05, 0.5, 2); air('lowpass', 300, 700, 0.6, 0.13, 0.5, 1.8, 1, 2.1); for (let i = 0; i < 16; i++) air('bandpass', rnd(1800, 4600), rnd(1200, 2600), 4, rnd(0.05, 0.14), 0.001, 0, 0.03, 2.2 + rnd(0, 2.8)); tone(D, D, 0.07, 1.2, 1.2, 1.2, 'triangle', 2.2); },
    // 消しに来る群れ。斬れ目と、低くこすれ合う音
    3: () => { air('highpass', 6200, 900, 0.7, 0.32, 0.004, 0.02, 0.4); tone(1900, 260, 0.07, 0.002, 0, 0.35, 'sawtooth'); for (const n of [0, 1, 6, 7]) tone(up(n), up(n + 0.8), 0.055, 0.7, 1.2, 1, 'sawtooth', 0.15); for (let i = 0; i < 12; i++) air('bandpass', rnd(260, 520), rnd(500, 1100), 6, 0.16, 0.06, 0, 0.18, 0.4 + i * 0.2 + rnd(0, 0.1)); drum(0.4, 0.05, 70); },
    // 斬る。鼓動が太鼓になり、速まって、力が湧く
    4: () => { drum(0.55, 0, 120); air('highpass', 3000, 500, 0.6, 0.25, 0.002, 0, 0.5); let w = 0.7, gap = 0.62; for (let i = 0; w < 4.3; i++) { drum(0.26 + i * 0.016, w, 86 + i * 3); w += gap; gap = Math.max(0.13, gap * 0.86); } for (const n of [12, 19, 24]) tone(up(n - 5), up(n), 0.045, 2.6, 1.1, 0.7, 'sawtooth', 0.4); for (let i = 0; i < 18; i++) { const f = up([24, 27, 31, 34, 36][i % 5] + (i > 9 ? 12 : 0)); tone(f, f, 0.022, 0.003, 0, 0.5, 'sine', 1 + i * 0.19); } },
    // 斬るほど。歌が一段ずつ上がり、最後に翼が開く
    5: () => { [[0, 7, 12, 15], [3, 10, 15, 19], [5, 12, 17, 20], [7, 14, 19, 25]].forEach((c, i) => { c.forEach((n) => choir(up(n + 12), 0.042, 0.45, 0.85, 0.9, i * 1.42)); tone(up(c[0] - 12), up(c[0] - 12), 0.2, 0.1, 0.9, 0.7, 'sine', i * 1.42); drum(0.3, i * 1.42, 78); }); air('bandpass', 240, 1300, 0.8, 0.26, 0.6, 0, 0.5, 4.1); air('bandpass', 1300, 200, 0.8, 0.24, 0.06, 0, 0.9, 4.75); },
    // 月が動く。静けさ。石のきしみ。それから、はじめて澄んだ和音
    6: () => { air('lowpass', 110, 240, 2.5, 0.5, 0.7, 0.9, 0.7, 0.5); air('bandpass', 180, 90, 9, 0.34, 0.5, 0.9, 0.5, 0.8); tone(41, 34, 0.32, 0.5, 1, 1, 'sine', 0.6); drum(0.42, 2.75, 60); for (const n of [12, 19, 24, 28, 31, 38]) { choir(up(n), 0.026, 1.1, 1, 2.6, 2.8); tone(up(n), up(n), 0.03, 0.9, 1, 3, 'triangle', 2.8); } bell(up(24), 0.13, 6.5, 2.8); bell(up(31), 0.05, 5, 3.5); },
    // 呪いが湧く。太鼓が速まり、歌が低い所から押し上げる
    7: () => { CUES[4](); [[0, 7, 12], [1, 8, 13], [3, 10, 15], [6, 13, 18]].forEach((c, i) => c.forEach((n) => choir(up(n), 0.05, 0.5, 0.9, 0.9, 0.3 + i * 1.3))); air('lowpass', 90, 900, 1.6, 0.4, 4.2, 0.3, 1.2, 0.3); },
    // 死んでいく。心音が間遠になり、耳鳴りが細り、それを押しのけて、低い所から憎しみがせり上がる
    8: () => { [0.2, 1.3, 2.7, 4.4].forEach((w, i) => heart(0.5 - i * 0.05, w)); tone(2960, 2940, 0.02, 0.4, 2.4, 2, 'sine', 0.1); air('lowpass', 260, 90, 0.7, 0.3, 0.8, 2, 2, 0.2); let w = 5.2, gap = 0.62; for (let i = 0; w < 11.2; i++) { heart(0.3 + i * 0.012, w); w += gap; gap = Math.max(0.2, gap * 0.93); } for (const n of [0, 1, 6, 7, 13]) { tone(up(n - 12), up(n - 7), 0.05, 6.4, 0.6, 0.2, 'sawtooth', 4.2); choir(up(n + 6), 0.045, 5.6, 1, 0.2, 5); } air('bandpass', 180, 3400, 1.2, 0.34, 6.6, 0.3, 0.1, 4.4); },
    // 目が開く。止まっていた心臓が一度だけ打ち、石がきしみ、息を吸い込むように音が集まって、弾ける
    9: () => { heart(0.9, 0.1); tone(D / 2, D / 2, 0.24, 1.2, 1.6, 1.4, 'sine', 0.9); air('lowpass', 110, 260, 2.4, 0.4, 0.3, 0.5, 0.3, 1.5); air('bandpass', 200, 5200, 1, 0.4, 1.4, 0.02, 0.1, 1.5); drum(0.9, 2.95, 70); air('highpass', 5200, 500, 0.6, 0.4, 0.003, 0.04, 1.3, 2.95); for (const n of [0, 1, 6, 12, 13]) choir(up(n), 0.06, 0.05, 1, 1.4, 2.95); },
    // 魂が字になる（souls.ts の SOULS の長さ）。粒のきらめきの奥で、読めない声が1つずつ増えていく
    10: () => { tone(D / 2, D / 2, 0.16, 2.4, 3.2, 0.8, 'sine'); for (let i = 0; i < 46; i++) { const f = up([36, 39, 43, 46, 48, 51][i % 6]); tone(f, f * 1.01, rnd(0.008, 0.022), 0.02, 0, rnd(0.3, 0.9), 'sine', 5.4 * (i / 46) ** 0.7 + rnd(0, 0.2)); } [0, 7, 13, 18].forEach((n, i) => choir(up(n), 0.036, 1.3, 4.4 - i * 1.1, 0.8, 0.3 + i * 1.1)); for (let i = 0; i < 13; i++) babble(ctx, bus, rnd(52, 118), Math.floor(rnd(3, 8)), 0.05 + i * 0.006, 0.4 + 4.6 * (i / 13) ** 0.7, rnd(-0.8, 0.8)); air('bandpass', 500, 2400, 1.1, 0.12, 5.4, 0.3, 0.5); },
    // 命が消える（souls.ts の wane）。炎の音が細り、心音が間遠になって、火の粉のはぜる音がひとつ残る
    11: () => { air('lowpass', 520, 120, 0.7, 0.34, 0.6, 1, 4.2); air('bandpass', 900, 300, 0.8, 0.1, 0.6, 0.8, 3.6); for (let i = 0; i < 34; i++) { const w = 0.3 + 5.4 * (i / 34) ** 1.5; air('bandpass', rnd(1500, 4200), rnd(900, 2000), 5, rnd(0.05, 0.16) * (1 - w / 7), 0.001, 0, 0.035, w); } [0.8, 2.1, 3.7, 5.7].forEach((w, i) => heart(0.42 - i * 0.09, w)); tone(up(24), up(23.4), 0.02, 2.4, 1, 3, 'sine', 0.6); },
  };
  /** 絵ごとの音の大きさ。続けて聞いて、同じくらいに揃える */
  const LOUD: Record<Cue, number> = { [-1]: 0.62, 0: 0.72, 1: 2.1, 2: 1.1, 3: 1.15, 4: 0.85, 5: 0.55, 6: 0.62, 7: 0.7, 8: 0.95, 9: 1, 10: 0.9, 11: 0.9 };
  /** いまの合図を引かせる */
  const leave = (sec: number) => { const old = bus, l = sources, t = ctx.currentTime; sources = []; old.gain.cancelScheduledValues(t); old.gain.setValueAtTime(old.gain.value, t); old.gain.linearRampToValueAtTime(0, t + sec); setTimeout(() => { l.forEach((s) => { try { s.stop(); } catch { /* もう止まっている */ } }); old.disconnect(); }, sec * 1000 + 80); };
  return {
    cue(i: Cue) { leave(i === 2 || i === 3 || i === 7 || i > 7 ? 0.05 : 0.9); bus = ctx.createGain(); bus.gain.value = LOUD[i]; bus.connect(master); bus.connect(room); CUES[i](); },
    /** 話が終わった。最後の響きだけを残して消える */
    end(sec = 0.6) { leave(sec); bus = ctx.createGain(); },
    /** 音の大きさ（0〜1） */ level(k: number) { master.gain.setTargetAtTime(k, ctx.currentTime, 0.05); },
  };
}
export type Overture = ReturnType<typeof createOverture>;
