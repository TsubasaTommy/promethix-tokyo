/**
 * 場所ごとの曲（音源のファイル）。曲のある場所だけがこれで鳴り、無い場所と、音源を読めなかったときは score.ts の合成の曲が鳴る。
 * 音源は public/karu/bgm/ に置き、SONGS に1行足して、TRACKS で場所に割り当てる。
 * 同じ曲を使う場所どうしは、始まる所（from）と高さ（semi）を変えて、同じには聞こえないようにする。
 */
import type { Mood } from './score';

/** key: 主音（ト=0 からの半音。強化の音を合わせる） / bar: 1小節の長さ（秒） / loop: くり返す区間（秒） / peaks: 大きな相手が出たときに飛ぶ、いちばん盛り上がる所（秒） */
export interface Song { file: string; key: number; bar: number; loop: [number, number]; peaks: number[]; gain: number }
export interface Track { song: string; /** 始まる所。くり返しの頭か、peaks の番号。無ければ、曲の頭から */ from?: 'loop' | number; semi?: number }
export const SONGS: Record<string, Song> = {
  battle: { file: 'battle.webm', key: 7, bar: 1.5985, loop: [28.45, 145.162], peaks: [54.02, 105.17], gain: 0.8 },
  choir: { file: 'choir.webm', key: 7, bar: 2.8571, loop: [13.667, 133.667], peaks: [59.38, 105.1], gain: 0.8 },
  water: { file: 'water.webm', key: 7, bar: 1.379, loop: [13.904, 129.726], peaks: [44.24, 88.37], gain: 0.8 },
  festival: { file: 'festival.webm', key: 7, bar: 1.6, loop: [20.55, 138.951], peaks: [42.95, 106.95], gain: 0.8 },
  star: { file: 'star.webm', key: 7, bar: 1.3793, loop: [18.897, 134.762], peaks: [74.07, 118.21], gain: 0.8 },
  castle: { file: 'castle.webm', key: 7, bar: 1.3793, loop: [13.166, 137.306], peaks: [69.72, 113.86], gain: 0.8 },
  king: { file: 'king.webm', key: 7, bar: 1.4116, loop: [21.498, 142.92], peaks: [72.32, 113.25, 125.96], gain: 0.84 },
};
/** data.ts の PLACES の番号 → 曲 */
export const TRACKS: Record<number, Track> = {
  0: { song: 'battle' }, 3: { song: 'battle', from: 0, semi: -1 }, 4: { song: 'battle', from: 'loop', semi: 1 },
  1: { song: 'choir' }, 5: { song: 'choir', from: 0, semi: 1 }, 14: { song: 'choir', from: 'loop', semi: -1 },
  2: { song: 'water' }, 7: { song: 'water', from: 'loop', semi: -1 }, 10: { song: 'water', from: 0, semi: -2 },
  6: { song: 'festival' }, 11: { song: 'festival', from: 0, semi: 1 },
  8: { song: 'star' }, 9: { song: 'star', from: 0, semi: 1 }, 12: { song: 'star', from: 'loop', semi: -2 }, 13: { song: 'star', from: 1, semi: 2 },
  15: { song: 'castle' }, 16: { song: 'castle', from: 0, semi: -1 },
  17: { song: 'king' },
  [-1]: { song: 'choir' },
};
/** 曲が始まる所（秒） */
const headOf = ({ song, from }: Track) => (from === undefined ? 0 : from === 'loop' ? SONGS[song].loop[0] : SONGS[song].peaks[from]);
/** 朝が来たあとの曲（TRACKS の番号） */
const DAWN = -1;
/** 大きな相手が続けて出ても、曲が飛び続けないように空ける秒数 */
const REST = 50;
/** 読めなかった曲を、もう一度取りに行くまでの秒数 */
const RETRY = 30;

interface Playing { place: number; song: string; s: AudioBufferSourceNode; g: GainNode; at: number; from: number; rate: number }

export function createBgm(ctx: AudioContext, out: AudioNode) {
  const tone = ctx.createBiquadFilter(), all = ctx.createGain(); tone.type = 'lowpass'; tone.frequency.value = 18000; tone.Q.value = 0.4; tone.connect(all).connect(out);
  /** ほどいた音は大きい（1曲で数十MB）ので、いまの曲と、次の場所で使う曲だけを持つ。鳴り終わりかけの曲は、鳴らしている側が持っている */
  const kept = new Map<string, AudioBuffer>(), asked = new Set<string>(), /** 読めなかった曲と、次に試す時刻 */ failed = new Map<string, number>(); let on: Playing | null = null, fought = false, leapt = -REST;

  const load = async (name: string) => {
    if (asked.has(name) || kept.has(name) || (failed.get(name) ?? 0) > ctx.currentTime) return; asked.add(name);
    try {
      const r = await fetch(`/karu/bgm/${SONGS[name].file}`); if (!r.ok) throw new Error(String(r.status));
      kept.set(name, await ctx.decodeAudioData(await r.arrayBuffer())); failed.delete(name);
      for (const k of kept.keys()) if (kept.size > 2 && k !== name && k !== on?.song) kept.delete(k);
    } catch (e) { failed.set(name, ctx.currentTime + RETRY); console.warn('[karu] 曲を読めなかった', SONGS[name].file, e); }
    asked.delete(name);
  };
  /** いま曲のどこを鳴らしているか（秒） */
  const where = (p: Playing, t: number) => { const [a, b] = SONGS[p.song].loop, x = p.from + (t - p.at) * p.rate; return x < b ? x : a + ((x - a) % (b - a)); };
  const fade = (p: Playing, t: number, slow: number) => { p.g.gain.cancelScheduledValues(t); p.g.gain.setTargetAtTime(0, t, slow); p.s.stop(t + slow * 7); };
  const start = (place: number, from: number, t: number, rise: number) => {
    const { song, semi = 0 } = TRACKS[place], o = SONGS[song], s = ctx.createBufferSource(), g = ctx.createGain(), rate = 2 ** (semi / 12);
    s.buffer = kept.get(song)!; s.loop = true; [s.loopStart, s.loopEnd] = o.loop; s.playbackRate.value = rate;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.gain, t + rise); s.connect(g).connect(tone); s.start(t, from); on = { place, song, s, g, at: t, from, rate };
    for (const k of kept.keys()) if (k !== song && k !== TRACKS[place + 1]?.song) kept.delete(k);
  };
  /** 小節の頭を待って、曲のいちばん盛り上がる所へ飛ぶ */
  const leap = (t: number) => {
    if (!on || t - leapt < REST) return; const o = SONGS[on.song], x = where(on, t); if (!o.peaks.length || o.peaks.some((p) => x > p - o.bar && x < p + o.bar * 6)) return; // もう盛り上がっている
    leapt = t; const beat = o.bar / 4, wait = (beat - ((x - o.loop[0]) % beat + beat) % beat) / on.rate, at = t + (wait < 0.03 ? wait + beat / on.rate : wait), was = on;
    fade(was, at, 0.05); start(was.place, o.peaks[Math.floor(Math.random() * o.peaks.length)], at, 0.02);
  };

  return {
    /** いま曲が鳴っているか。鳴っている間は、合成の曲を黙らせる */ get on() { return !!on; },
    /** いまの曲の主音 */ get key() { return on ? (SONGS[on.song].key + (TRACKS[on.place].semi ?? 0) + 12) % 12 : -1; },
    /** 確かめる用: いまの曲と、鳴らしている所 */ get now() { return on ? { song: on.song, place: on.place, at: where(on, ctx.currentTime) } : null; },
    set mood(m: Mood) {
      const t = ctx.currentTime, place = m.dawn ? DAWN : m.place, next = TRACKS[place];
      if (!next) { if (on) fade(on, t, 0.9); on = null; }
      else if (on?.place !== place) {
        if (!kept.has(next.song)) { void load(next.song); if (failed.has(next.song) && on) { fade(on, t, 0.9); on = null; } } // 読み終わるまでは、前の曲のまま。読めなかったら、合成の曲に任せる
        else { const had = on; if (had) fade(had, t, 0.9); start(place, headOf(next), t, had ? 1.6 : 0.4); }
      }
      if (m.boss && !fought) leap(t); fought = m.boss;
      tone.frequency.setTargetAtTime(m.awe ? 260 : m.hush ? 900 : 18000, t, m.awe || m.hush ? 0.25 : 0.5); all.gain.setTargetAtTime(m.awe ? 0.5 : m.hush ? 0.6 : m.boss ? 1.12 : 1, t, 0.4); // 畏れや話の間はこもらせ、戻るときに一気に開く
    },
    hold(v: boolean) { all.gain.cancelScheduledValues(ctx.currentTime); all.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, 0.3); },
  };
}
