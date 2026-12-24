/**
 * 曲。ファイルは使わず、その場で組み立てて鳴らす（ト短調）。同じ小節は二度と来ない。
 * 姿（form）が進むと楽器が加わり、その姿の技を1つ覚えるたびに声部（learned）が1つ増える。転生すると薄くなり、また積み上がる。
 * 群れが畏れている間は拍が止まって声だけになり、大きな相手の前では太鼓が倍になる。
 */
import type { Voices } from './audio';

export interface Mood { form: number; /** その姿で覚えた技の数（0〜7） */ learned: number; place: number; boss: boolean; awe: boolean; /** 転生・題など、曲を引かせる間 */ hush: boolean; /** 最後まで進み、朝が来たか */ dawn?: boolean }
/** 和音の進み方。ト音からの半音と、短三和音なら 3・長三和音なら 4。場所ごとに違うものを使う */
const ROADS: [number, number][][] = [
  [[0, 3], [8, 4], [5, 3], [7, 4]], [[0, 3], [5, 3], [10, 4], [3, 4]], [[0, 3], [10, 4], [8, 4], [7, 4]], [[0, 3], [1, 4], [0, 3], [7, 3]], [[0, 3], [3, 4], [5, 3], [8, 4]], [[0, 3], [7, 3], [8, 4], [1, 4]],
];
const G = 49, hz = (semi: number) => G * Math.pow(2, semi / 12);
/** 音の並び（1小節を16に割る）。数字は和音の何番目の音か、-1 は休み */
const ARPS = [[0, -1, -1, 2, -1, -1, 1, -1, -1, 3, -1, -1, 2, -1, -1, -1], [0, -1, 1, -1, 2, -1, 3, -1, 4, -1, 3, -1, 2, -1, 1, -1], [0, -1, -1, 1, 2, -1, -1, 3, -1, -1, 2, 1, -1, -1, 2, -1], [3, 2, -1, 1, -1, 2, -1, 0, 3, -1, 2, -1, 1, -1, 2, -1]];
const DRUMS = [[0], [0, 3], [0, 6, 8], [0, 3, 8, 11], [0, 6, 8, 14]];

/** out は、曲だけの音量を通る所 */
export function createScore(a: Voices, out: AudioNode) {
  const { ctx } = a, bus = ctx.createGain(), wire = () => { bus.connect(vol); }; const vol = ctx.createGain(); bus.gain.value = 0; const echo = ctx.createGain(); echo.gain.value = 0.7; echo.connect(a.room); vol.connect(out); vol.connect(echo); wire(); const hand = ctx.createGain(); hand.connect(a.master); hand.connect(echo); // 強化の音は、曲の音量に関わらず聞こえる
  /* 弓の音と声。鳴り続け、和音が変わると音の高さだけが滑る */
  const line = (n: number, type: OscillatorType, cut: number, q: number) => {
    const g = ctx.createGain(), f = ctx.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = q; f.connect(g).connect(bus);
    const os = Array.from({ length: n * 2 }, (_, i) => { const o = ctx.createOscillator(); o.type = type; o.detune.value = i % 2 ? 7 : -7; o.frequency.value = hz(0); o.connect(f); o.start(); return o; });
    return { to(level: number, t: number, slow = 1.2) { g.gain.setTargetAtTime(level, t, slow); }, tune(notes: number[], t: number) { notes.forEach((s, i) => { for (const k of [0, 1]) os[i * 2 + k].frequency.setTargetAtTime(hz(s), t, 0.12); }); }, bright(v: number, t: number) { f.frequency.setTargetAtTime(v, t, 0.8); } };
  };
  const cello = line(1, 'sawtooth', 240, 0.8), viol = line(2, 'sawtooth', 900, 0.6), organ = line(3, 'triangle', 1500, 0.4);
  // 声は、母音の山（ア・オ）を2つ通して作る
  const choirIn = ctx.createGain(), choirOut = ctx.createGain(); choirOut.gain.value = 0; choirIn.gain.value = 1; for (const [f, q, g] of [[620, 5, 0.9], [1050, 7, 0.45], [2600, 8, 0.12]]) { const b = ctx.createBiquadFilter(), k = ctx.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; k.gain.value = g; choirIn.connect(b).connect(k).connect(choirOut); } choirOut.connect(bus);
  const throats = Array.from({ length: 6 }, (_, i) => { const o = ctx.createOscillator(), v = ctx.createOscillator(), d = ctx.createGain(); o.type = 'sawtooth'; o.detune.value = [-9, 6, -4, 10, -7, 5][i]; v.frequency.value = 4.4 + i * 0.23; d.gain.value = 9; v.connect(d).connect(o.detune); o.connect(choirIn); o.start(); v.start(); return o; });

  const pluck = (s: number, t: number, v: number, sec = 1.1, to = bus) => { for (const [k, g, d] of [[1, 1, 1], [2, 0.35, 0.5], [3, 0.14, 0.3]]) { const o = ctx.createOscillator(), e = ctx.createGain(); o.type = 'triangle'; o.frequency.value = hz(s) * k; e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(v * g, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, t + sec * d); o.connect(e).connect(to); o.start(t); o.stop(t + sec * d + 0.02); } };
  const chime = (s: number, t: number, v: number, to = bus) => { for (const [k, g, d] of [[1, 1, 3], [2.76, 0.4, 1.6], [5.4, 0.16, 0.8]]) { const o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.value = hz(s) * k; e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(v * g, t + 0.006); e.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(e).connect(to); o.start(t); o.stop(t + d + 0.02); } };
  const drum = (t: number, v: number, high = false) => { const o = ctx.createOscillator(), e = ctx.createGain(); o.frequency.setValueAtTime(high ? 170 : 96, t); o.frequency.exponentialRampToValueAtTime(high ? 80 : 40, t + 0.18); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(v, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, t + (high ? 0.2 : 0.42)); o.connect(e).connect(bus); o.start(t); o.stop(t + 0.5); };
  const chain = (t: number, v: number) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), e = ctx.createGain(); s.buffer = a.noise; f.type = 'highpass'; f.frequency.value = 5200; e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(v, t + 0.003); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); s.connect(f).connect(e).connect(bus); s.start(t, Math.random()); s.stop(t + 0.1); };

  let next = 0, step = 0, bar = 0, walk = 7, now: [number, number] = [0, 3], mood: Mood = { form: 0, learned: 0, place: 0, boss: false, awe: false, hush: false }, was = false, arp = 0, beat = 0;
  /** 和音の中の n 番目の音。3つで1オクターブ上がる */
  const chordNote = (c: [number, number], n: number) => c[0] + [0, c[1], 7][((n % 3) + 3) % 3] + Math.floor(n / 3) * 12;
  const strike = (t: number) => {
    const m = mood, f = m.form, L = m.learned, road = ROADS[(m.place + (f > 5 ? 2 : 0)) % ROADS.length], c = (now = road[Math.floor(bar / 2) % 4]), s = step % 16, quiet = m.awe || m.hush, low = c[0] > 6 ? c[0] - 12 : c[0];
    if (s === 0) {
      if (bar % 4 === 0) { arp = Math.floor(Math.random() * ARPS.length); beat = Math.floor(Math.random() * 2); }
      const breath = 0.8 + 0.2 * Math.sin(bar * 0.7); // 弓の強さは、ゆっくり満ち引きする
      cello.tune([low + (L >= 4 && bar % 4 > 1 ? 7 : 0)], t); cello.to(quiet ? 0.03 : (0.055 + Math.min(0.05, f * 0.008)) * breath, t); cello.bright(200 + f * 34 + (m.boss ? 160 : 0), t);
      viol.tune([chordNote(c, 4), chordNote(c, 5)], t); viol.to(quiet || (f < 3 && L < 5) ? 0 : (0.011 + f * 0.0012) * breath, t); viol.bright(620 + f * 90, t);
      organ.tune([low, low + 12, low + 19], t); organ.to(f >= 9 && !m.awe ? 0.02 : 0, t, 2);
      const v = [low + 24, low + 24, c[0] + 24 + c[1], c[0] + 24 + c[1], low + 31, c[0] + 36]; throats.forEach((o, i) => o.frequency.setTargetAtTime(hz(v[i]), t, 0.09)); choirOut.gain.setTargetAtTime(m.awe ? 0.085 : f < 4 ? 0 : (bar % 8 > 3 || f > 6 ? 0.03 + f * 0.0035 : 0.012) * (m.hush ? 0.5 : 1), t, m.awe ? 0.5 : 1.4);
    }
    if (quiet) { if (m.awe && s % 16 === 0) drum(t, 0.12); return; } // 静けさの間は、遠い心音だけ
    /* 爪弾き。技を覚えるほど、音の数が増える */
    const n = ARPS[arp][s]; if (n >= 0 && (s % 4 === 0 || Math.random() < 0.34 + L * 0.09)) pluck(24 + chordNote(c, n), t, 0.035 + f * 0.0018 + (s ? 0 : 0.012), 1 + (f < 2 ? 0.7 : 0)); if (L >= 2 && n >= 0 && s % 8 === 6) pluck(36 + chordNote(c, n + 1), t, 0.018, 0.7);
    /* 太鼓 */
    if (f >= 2 || m.boss || L >= 3) { const d = DRUMS[Math.min(DRUMS.length - 1, Math.floor(f / 3) + beat + (m.boss ? 1 : 0))]; if (d.includes(s)) drum(t, (s ? 0.13 : 0.2) + Math.min(0.08, f * 0.01)); if ((m.boss || f >= 6) && s % 4 === 2 && Math.random() < 0.55) drum(t, 0.06, true); if (bar % 8 === 7 && s > 11) drum(t, 0.05 + (s - 11) * 0.03, true); }
    if (L >= 5 && s % 4 === 2) chain(t, 0.012 + (s % 8 === 6 ? 0.008 : 0));
    /* 高い鐘の旋律。となりの音へ歩き、和音の音に着地する */
    if (f >= 1 && (s === 0 || s === 6 || s === 10) && Math.random() < (f >= 7 ? 0.75 : 0.3) * (bar % 4 === 3 ? 0.5 : 1)) { walk = Math.max(5, Math.min(11, walk + Math.floor(Math.random() * 3) - 1)); (f >= 4 ? chime : pluck)(24 + chordNote(c, walk - 2), t, f >= 7 ? 0.026 : 0.02); }
    if (!s && bar % 8 === 0) chime(12 + low, t, 0.05);
  };
  let muted = false, unplug = 0;
  return {
    /** 音源の曲が鳴っている間は、黙る。key は、その曲の主音（強化の音だけは、それに合わせて鳴らす） */
    yield(v: boolean, key = 0) { if (v) now = [key, 3]; if (v === muted) return; muted = v; clearTimeout(unplug); if (v) unplug = window.setTimeout(() => bus.disconnect(), 4000); /* 鳴り続けている弓と声を、計算ごと止める */ else wire(); bus.gain.setTargetAtTime(v ? 0 : 0.85, ctx.currentTime, 0.6); },
    /** 強化を打った音。いま鳴っている和音の上を、続けて打つほど上へのぼる */
    ring(n: number, big: boolean) { const t = ctx.currentTime, i = 3 + (n % 7); pluck(12 + chordNote(now, i), t, 0.2, 0.7, hand); pluck(24 + chordNote(now, i), t + 0.012, 0.06, 0.4, hand); if (big) [0, 1, 2, 3].forEach((k) => chime(12 + chordNote(now, i + k), t + k * 0.055, 0.09, hand)); },
    set mood(m: Mood) { if (m.form !== mood.form) { bar = 0; step = 0; } mood = m; },
    /** いまから ahead 秒ぶんの音を、先に予約する */
    ahead(sec: number) {
      if (muted) { next = 0; return; }
      const at = ctx.currentTime; if (next < at) next = at + 0.05; if (!was) { was = true; bus.gain.setTargetAtTime(0.85, at, 2.5); }
      while (next < at + sec) { strike(next); const bpm = mood.awe ? 46 : (64 + mood.form * 3.2) * (mood.boss ? 1.18 : 1); next += 15 / bpm; if (++step % 16 === 0) bar++; }
    },
  };
}
