/** 音。合成は ./audio.ts と同じものを使い、技ごとにどの音を重ねるかだけを決める */
import { createAudio } from './audio';
import type { Event } from './sim';
import { createBgm } from './bgm';
import { after } from './clock';
import { createScore, type Mood } from './score';
import { babble } from './tongue';

const BOOM = ['kabuto', 'fuminari', 'dantou', 'chijiku', 'houraku', 'bankin', 'gyokuza', 'banma', 'tentsui', 'ryusei', 'rinkai', 'tetsuzan', 'kokkou', 'bakurin', 'ryugaku'], CUT = ['senjin', 'setsuna', 'mumyou', 'rekkuu', 'gekirin', 'kyouran', 'shokuga', 'issai'], AIR = ['zangetsu', 'tsujikaze', 'tamagari', 'gouma', 'chouseki', 'ujin', 'maten', 'rinne', 'garou'], RAIN = ['shigure', 'hyakuma', 'kiseki', 'kouhai', 'kunrin', 'danzai'], TOLL = ['souretsu', 'matsugo', 'shinpan', 'chokumei', 'jakumetsu', 'enpei', 'naraku', 'kokuu'];
type Tone = ReturnType<typeof createAudio>['voices'];
const rnd = (a: number, b: number) => a + Math.random() * (b - a), many = (n: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) f(i); };
/** 兆しの音。並びは omens.ts の HERE（0〜17）と ROAM（18〜23）と同じ */
const OMEN: ((v: Tone) => void)[] = [
  (v) => many(5, (i) => { v.tone(rnd(300, 340), 120, 0.16, 0.002, 0.12, 'square', 0.6, i * 0.55); v.hiss('bandpass', 2400, 700, 1, 0.16, 0.001, 0.07, 0.6, i * 0.55); }), // 釘
  (v) => v.tone(48, 46, 0.2, 1.2, 2.2, 'sine', 0.9), // 音の無い鐘。低い震えだけ
  (v) => { v.hiss('lowpass', 260, 900, 0.5, 0.22, 1.6, 2.2, 0.5); v.hiss('highpass', 2200, 1200, 0.5, 0.05, 1.9, 1.8, 0.5); }, // 潮
  (v) => many(5, (i) => v.tone(rnd(700, 900), 160, 0.03, 0.06, 0.7, 'sine', 0.8, i * 0.4)), // 落ちる悪魔
  (v) => many(14, (i) => v.tone(rnd(1400, 3200), rnd(2600, 4200), 0.05, 0.002, 0.14, 'triangle', 0.5, i * 0.12)), // 戻る瓦
  (v) => [392, 494, 587, 784].forEach((f, i) => v.tone(f, f, 0.035, 0.9, 2.6, 'sine', 0.9, i * 0.05)), // 正午。長三和音
  (v) => many(8, (i) => { v.tone(rnd(300, 420), rnd(1300, 1900), 0.03, 0.3, 0.2, 'sine', 0.5, i * 0.34); v.hiss('lowpass', 2600, 160, 0.5, 0.2, 0.003, 0.5, 0.8, i * 0.34 + 0.5); }), // 花火
  (v) => many(2, (i) => { v.hiss('bandpass', 260, 520, 1.4, 0.24, 0.9, 0.3, 0.5, i * 2.2); v.hiss('bandpass', 480, 200, 1.4, 0.2, 0.2, 0.9, 0.5, i * 2.2 + 1.1); }), // 寝息
  (v) => many(6, (i) => { v.hiss('lowpass', 300, 2400, 0.6, 0.24, 0.1, 0.5, 0.4, i * 0.32); v.tone(80, 44, 0.2, 0.004, 0.35, 'sine', 0.3, i * 0.32); }), // 噴く火
  (v) => many(3, (i) => v.tone(784, 784, 0.03, 0.02, 1.2, 'sine', 0.95, i * 0.7)), // 応える灯
  (v) => many(3, (i) => v.tone(34, 52, 0.36, 0.5, 0.7, 'sine', 0.5, i * 0.95)), // 星の息
  (v) => many(8, (i) => v.hiss('bandpass', rnd(300, 500), rnd(900, 1500), 1.2, 0.22, 0.12, 0.22, 0.4, i * 0.21)), // 横切る石
  (v) => many(10, (i) => v.tone(rnd(1800, 2600), 330, 0.035, 0.004, 0.5, 'sine', 0.8, i * 0.24)), // 落ちる光
  (v) => { v.hiss('highpass', 5200, 5000, 0.5, 0.05, 0.01, 1.2, 0); v.tone(98, 98, 0.12, 0.002, 0.08, 'square', 0, 1.3); }, // 紙になる
  (v) => { v.tone(42, 30, 0.4, 0.3, 1.8, 'sine', 0.6); v.hiss('lowpass', 180, 90, 0.6, 0.3, 0.5, 1.6, 0.6); }, // 寝返り
  (v) => many(6, (i) => v.tone(70 + i * 5, 38, 0.24, 0.003, 0.3, 'triangle', 0.6, i * 0.24)), // 壁の一歩
  (v) => many(9, (i) => v.tone(196 * Math.pow(2, [0, 3, 5, 7, 10][i % 5] / 12), 392 * Math.pow(2, [0, 3, 5, 7, 10][i % 5] / 12), 0.03, 0.4, 0.5, 'sine', 0.9, i * 0.17)), // 起き上がる影
  (v) => { v.hiss('bandpass', 300, 640, 6, 0.24, 0.7, 0.5, 0.7); v.tone(174, 233, 0.03, 0.8, 0.4, 'sawtooth', 0.6); [294, 392, 494].forEach((f) => v.tone(f, f, 0.026, 0.6, 3, 'sine', 0.9, 1)); }, // 開く扉
  () => {}, // 三つの鐘は、鐘そのものが鳴る
  (v) => many(16, (i) => v.hiss('bandpass', rnd(900, 1500), rnd(500, 800), 2, 0.17, 0.02, 0.09, 0.5, i * 0.11)), // 渡る羽
  (v) => many(6, (i) => v.tone(98, 97, 0.1, 0.01, 0.8, 'triangle', 0.9, i * 0.72)), // 喪の列
  (v) => many(4, (i) => v.tone(3100, 1200, 0.045, 0.02, 0.8, 'sine', 0.95, i * 0.55)), // 流れた星
  (v) => v.hiss('lowpass', 200, 420, 0.5, 0.26, 2, 2.6, 0.8), // 霧
  (v) => { v.tone(147, 73, 0.09, 0.5, 3, 'sine', 0.9); v.hiss('lowpass', 900, 120, 0.5, 0.14, 0.4, 2.6, 0.7); }, // 隠れた月
];
/** 長の声。並びは群れの種類（歩く者・四つ足・大男・灯持ち・長物・鳥）と同じ。組が進むほど低い */
const CHIEF: ((v: Tone, k: number) => void)[] = [
  (v, k) => many(3, (i) => v.tone(165 * k, 110 * k, 0.1, 0.05, 0.5, 'sawtooth', 0.7, i * 0.22)), (v, k) => { v.tone(220 * k, 520 * k, 0.09, 0.35, 0.4, 'sawtooth', 0.9); v.tone(520 * k, 260 * k, 0.09, 0.05, 1.2, 'triangle', 0.95, 0.7); }, (v, k) => { v.boom(0.7 * k); v.tone(62 * k, 48 * k, 0.24, 0.1, 1, 'sawtooth', 0.5, 0.15); },
  (v, k) => many(4, (i) => v.tone(587 * k * (1 + i * 0.25), 587 * k * (1 + i * 0.25), 0.035, 0.01, 1.2, 'sine', 0.9, i * 0.16)), (v, k) => { v.hiss('bandpass', 1800 * k, 4200 * k, 5, 0.16, 0.5, 0.25, 0.8); v.tone(1320 * k, 1250 * k, 0.05, 0.002, 0.9, 'triangle', 0.9, 0.7); }, (v, k) => many(3, (i) => v.tone(980 * k, 520 * k, 0.1, 0.01, 0.26, 'sawtooth', 0.8, i * 0.27)),
];
/** 癖の音。番号は habits.ts と同じ。無いものは、黙って出る */
const TUNE = [0, 3, 5, 7, 5, 3, 0, -2, 0], HABIT: Record<number, (v: Tone) => void> = {
  0: (v) => many(8, (i) => v.tone(150, 70, 0.09, 0.002, 0.09, 'triangle', 0.5, i * 0.38)), 1: (v) => many(5, (i) => v.hiss('bandpass', 1600, 2600, 0.8, 0.09, 0.08, 0.2, 0.3, 0.3 + i * 0.36)), 3: (v) => v.tone(1180, 1165, 0.07, 0.002, 3, 'triangle', 0.95, 0.7), 6: (v) => v.hiss('lowpass', 500, 1500, 0.6, 0.2, 0.16, 0.4, 0.3, 0.15),
  10: (v) => TUNE.forEach((n, i) => v.tone(196 * 2 ** (n / 12), 196 * 2 ** (n / 12), 0.05, 0.06, 0.42, 'triangle', 0.4, 0.4 + i * 0.44)), 17: (v) => many(4, (i) => v.tone(2400, 1900, 0.04, 0.001, 0.04, 'square', 0.2, i * 0.2)), 18: (v) => many(12, (i) => v.tone(130, 60, 0.08, 0.002, 0.1, 'triangle', 0.6, i * 0.38)),
  19: (v) => many(3, (i) => v.tone(220, 218, 0.07, 0.004, 1.6, 'triangle', 0.95, i * 0.55)), 20: (v) => many(4, (i) => v.hiss('bandpass', 420 + i * 40, 300, 7, 0.16, 0.2, 0.3, 0.8, i * 0.4)), 28: (v) => v.tone(660, 440, 0.035, 0.4, 1.6, 'sine', 0.9), 31: (v) => many(4, (i) => v.tone(1500 - i * 90, 900, 0.03, 0.002, 0.5, 'sine', 0.9, 0.8 + i * 0.7)), 33: (v) => many(12, (i) => v.tone(i % 2 ? 150 : 128, 66, 0.08, 0.002, 0.1, 'triangle', 0.5, i * 0.4)),
};
/** 曲に埋もれないように、まとめて大きくする */
const louder = (v: Tone, k: number): Tone => ({ ...v, tone: (a, b, p, ...r) => v.tone(a, b, Math.min(0.5, p * k), ...r), hiss: (y, a, b, q, p, ...r) => v.hiss(y, a, b, q, Math.min(0.5, p * k), ...r) });
export function createSound() {
  const a = createAudio(), v = a.voices, music = v.ctx.createGain(), score = createScore(v, music), bgm = createBgm(v.ctx, music), play = (e: unknown) => a.play(e as Event); let aweWas = false, run = 0, rang = -9, held = false; music.gain.value = 0; music.connect(v.out); const far = louder(v, 2.4), near = louder(v, 3);
  window.setInterval(() => { if (v.ctx.state === 'running' && !document.hidden && !held) score.ahead(0.4); }, 120);
  return {
    /** 曲と、そのほかの音の大きさ（0〜1） */ level(song: number, rest: number) { a.on(rest > 0, rest); music.gain.setTargetAtTime(0.6 * song, v.ctx.currentTime, 0.1); }, hide: a.hide, /** はじまりの話の間は、曲を止めておく */ hold(v: boolean) { held = v; bgm.hold(v); }, score, bgm, voices: v,
    /** 毎フレーム。いまの様子を曲に伝える */
    mood(m: Mood) { score.mood = m; if (!held) bgm.mood = m; score.yield(bgm.on, bgm.key); if (m.awe !== aweWas) { aweWas = m.awe; if (m.awe) { v.hiss('lowpass', 2600, 120, 0.5, 0.2, 0.02, 1.4, 0.8); v.tone(65.4, 49, 0.26, 0.02, 2.4, 'sine', 0.8); } else { v.boom(0.7); v.hiss('highpass', 500, 5200, 0.6, 0.12, 0.25, 0.2, 0.6); } } }, set form(f: number) { a.form = f; },
    cry(kind: string, id = '') {
      if (kind === 'omen') OMEN[+id]?.(far); if (kind === 'chief') CHIEF[+id % 6]?.(+id % 6 === 2 ? v : near, [1, 0.9, 0.8, 0.7][Math.floor(+id / 6)] ?? 1); if (kind === 'chieffall') { v.boom(0.75); v.bell(146.8, 2.6, 0.1); }
      if (kind === 'husk') { far.hiss('lowpass', 700, 160, 0.6, 0.14, 0.4, 2.2, 0.7); [196, 233, 294, 233].forEach((f, i) => far.tone(f, f * 0.985, 0.04, 0.05, 2.2, 'sine', 0.95, 0.5 + i * 0.6)); }
      if (kind === 'mind') { // 心の声。問い・答え・本性・嘲り・願い
        if (id === '0') { far.hiss('lowpass', 180, 900, 0.7, 0.12, 1.4, 1.2, 0.8); far.tone(98, 92.5, 0.09, 0.7, 3.4, 'sine', 0.9); far.tone(146.8, 138.6, 0.035, 0.9, 3, 'triangle', 0.95, 0.5); }
        if (id === '1') { v.boom(0.8); far.tone(73.4, 73.4, 0.16, 0.02, 3.6, 'sine', 0.8); [146.8, 220, 293.7, 440].forEach((f, i) => far.tone(f, f, 0.05 - i * 0.008, 0.02, 3.8 - i * 0.4, 'triangle', 0.95, i * 0.09)); }
        if (id === '2') { v.tone(55, 38, 0.3, 0.004, 0.7, 'sine', 0.4); v.hiss('bandpass', 2600, 500, 0.9, 0.16, 0.004, 0.32, 0.5); }
        if (id === '3') for (let i = 0; i < 4; i++) babble(v.ctx, v.master, rnd(88, 170), 5 + i, 0.2, i * 0.22, rnd(-0.8, 0.8)); // 群れのささやき
        if (id === '4') { babble(v.ctx, v.master, 58, 11, 0.5); babble(v.ctx, v.master, 87, 11, 0.16, 0.05, 0.4); [440, 392, 329.6, 293.7].forEach((f, i) => far.tone(f, f * 0.99, 0.035, 0.05, 2.4, 'sine', 0.95, i * 0.45)); }
      }
      if (kind === 'past') { const i = +id, f = 146.8 * 2 ** ([0, 3, 5, 7, 10, 12, 15, 17, 19, 22][i % 10] / 12); v.tone(58, 40, 0.34, 0.004, 0.42, 'sine', 0.35); v.tone(52, 38, 0.2, 0.004, 0.34, 'sine', 0.35, 0.17); far.tone(f, f, 0.05, 0.006, 2.8, 'triangle', 0.95); far.tone(f * 2, f * 2, 0.02, 0.01, 2.2, 'sine', 0.95, 0.02); } // 姿をたどるたび、鼓動と、一段ずつ上がる鐘
      if (kind === 'breath') { far.hiss('lowpass', 900, 140, 0.6, 0.16, 0.3, 2.2, 0.7); far.tone(73.4, 73.4, 0.07, 0.8, 3, 'sine', 0.9); }
      if (kind === 'knell') far.tone(1180, 1165, 0.05, 0.002, 2.4, 'triangle', 0.95); if (kind === 'habit') HABIT[+id]?.(far);
      if (kind === 'clang') { [1720, 2590, 3910].forEach((f, i) => v.tone(f * rnd(0.96, 1.04), f * 0.985, 0.075 - i * 0.018, 0.001, 0.34 - i * 0.07, 'triangle', 0.5)); v.hiss('bandpass', 3800, 1500, 1, 0.22, 0.001, 0.07, 0.2); }
      if (kind === 'tread') { const k = +id, w = 0.13 + k * 0.012; v.tone(74 - k * 3, 34, w, 0.004, 0.17 + k * 0.012, 'sine', 0.22); v.tone(138 - k * 5, 62, w * 0.4, 0.003, 0.09, 'triangle', 0.2); v.hiss('lowpass', 420, 150, 0.6, w * 0.6, 0.004, 0.12, 0.2); if (k < 6) v.hiss('bandpass', 2700, 2100, 3, 0.022, 0.01, 0.07, 0.25, 0.05); } // 重い足音と、遅れて鳴る鎧
      if (kind === 'dodge') v.hiss('bandpass', 700, 2300, 0.9, 0.24, 0.05, 0.14, 0.15);
      if (kind === 'tide') { v.boom(1.25); v.tone(41, 34, 0.5, 0.01, 1.4, 'sine', 0.5); v.hiss('highpass', 300, 6000, 0.6, 0.22, 0.02, 0.9, 0.7); [0, 7, 12, 15, 19].slice(0, 2 + Math.ceil(+id / 2)).forEach((n, i) => { const f = 146.8 * 2 ** ((n + [0, 0, 3, 3, 5, 7, 8, 12][+id]) / 12); v.tone(f, f, 0.075, 0.01, 1.5, 'sawtooth', 0.7, i * 0.055); }); }
      if (kind === 'ward') { const p = rnd(0.8, 1.25); v.hiss('bandpass', 260 * p, 1100 * p, 0.7, 0.34, 0.32, 0.6, 0.6); v.hiss('lowpass', 150, 420 * p, 0.5, 0.3, 0.25, 0.7, 0.4, 0.12); v.hiss('highpass', 3000 * p, 5200, 0.6, 0.05, 0.3, 0.5, 0.7, 0.05); } // 縁を回る嵐の、ひと巡り
      if (kind === 'swing') { play({ type: 'swing', time: 0.35 }); play({ type: 'hit', first: true, kill: true }); }
      if (kind === 'slam') { play({ type: 'swing', time: 0.35 }); play({ type: 'hit', first: true, kill: true }); play({ type: 'land', speed: 9 }); }
      if (kind === 'cast') {
        if (id === 'jakou') play({ type: 'cast', skill: 'jakou' }); if (id === 'shukuchi') { play({ type: 'cast', skill: 'shukuchi' }); after(1000, () => play({ type: 'blast', skill: 'shukuchi' })); }
        if (id === 'sekka' || id === 'ketsuro') play({ type: 'blast', skill: 'sekka' }); if (id === 'jibaku' || id === 'senju') play({ type: 'blast', skill: 'hasami' }); if (id === 'kuruma' || id === 'hiodoshi') { many(5, (i) => { v.hiss('bandpass', 420 + i * 130, 3400 + i * 300, 1.2, 0.5, 0.07, 0.11, 0.25, 0.14 + i * 0.16); v.tone(210 + i * 28, 90, 0.16, 0.004, 0.13, 'sawtooth', 0.2, 0.16 + i * 0.16); v.hiss('highpass', 5200, 3200, 0.8, 0.12, 0.002, 0.08, 0.2, 0.18 + i * 0.16); }); setTimeout(() => { v.boom(1.1); v.tone(1240, 1190, 0.09, 0.001, 0.7, 'triangle', 0.7); }, 980); }
        if (BOOM.includes(id)) after(560, () => play({ type: 'blast', skill: 'kabuto' })); if (CUT.includes(id)) play({ type: 'cast', skill: 'senjin' }); if (AIR.includes(id)) play({ type: 'cast', skill: 'zangetsu' }); if (RAIN.includes(id)) play({ type: 'cast', skill: 'shigure' }); if (TOLL.includes(id)) play({ type: 'bell' });
        if (id === 'houkou') { play({ type: 'boss', how: 'leave' }); play({ type: 'blast', skill: 'bakurin' }); }
      }
      if (kind === 'gather') play({ type: 'boss', how: 'come' }); if (kind === 'rite') { play({ type: 'bell' }); play({ type: 'blast', skill: 'kabuto' }); }
      if (kind === 'boss') play({ type: 'boss', how: 'come' }); if (kind === 'fall') play({ type: 'boss', how: 'fall' }); if (kind === 'break') play({ type: 'break' });
      if (kind === 'rebirth') play({ type: 'rebirth' }); if (kind === 'turn') play({ type: 'bell' });
      if (kind === 'buy' || kind === 'step') { const t = v.ctx.currentTime; run = t - rang < 0.9 ? run + 1 : 0; if (t - rang > 0.05) score.ring(run, kind === 'step'); rang = t; }
      if (kind === 'buy') play({ type: 'buy', level: +id, step: false }); if (kind === 'step') play({ type: 'buy', level: +id, step: true }); if (kind === 'fate') play({ type: 'combo' });
    },
  };
}
