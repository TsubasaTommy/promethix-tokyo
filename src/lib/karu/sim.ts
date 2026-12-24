/**
 * 進み方。描画も音も知らないので、Node だけで最後までを早回しできる（scripts/check-karu.mjs）。
 * 大きな数はすべて常用対数で持つ（e = 3.2 なら 10^3.2 個）。
 *
 * 夜は、時間では進まない。今夜の強化に使った燠（sp）だけが月を動かし、goalOf(night) まで使うと月が真上に来る。
 * 強化しなければ、何時間たっても、月も、町も、出来事も、そのままになる。どの転生が来るかは data.ts の PLAN の順。
 * 月が真上に来たら、すぐに転生しても、残って稼いでもよい。余分に使うほど月がもう一度満ち（moons）、次の転生で、その数だけの夜をまとめて越える。
 *
 * 遊ぶ長さは、どこにも決めていない。あるのは、転生ごとの強さ（STEP・BOON）と、夜の高さ（highOf）と、札の値段だけ。
 * どれだけ早く進むかは、遊び方で決まる（scripts/check-karu.mjs が、いろいろな遊び方で止まらないことを確かめる）。
 */
import { BACK, DUEL, EARLY, ELDER, END, GONE, INN } from './wayside';
import { BODY, BOSSES, FATE_AT, FATES, FORMS, GAINS, LAMP_OUT, ODD, PARTS, PLACES, PLAN, fatesBy, from30, partOf, type Word } from './data';
import { CAPS, RITES, UPS, earned, riteCost, riteForce, riteSpent } from './rites';

export interface Save {
  v: 1; /** 並びの版。1 は転生の間隔を詰める前 */ r: number; at: number; time: number; night: number; nt: number;
  /** 手持ちの燠・今夜集めた燠・倒した数（常用対数） */
  e: number; tot: number; kills: number; /** 今夜、強化に使った燠（常用対数）。月を動かすもの */ sp: number;
  body: number[]; skill: number[][];
  /** これまでの最高の段。技の形は、転生しても忘れない */
  best: number[][];
  /** 体の強化の、これまでの最高の段 */
  peak: number[];
  /** 買った転生の札 */
  fates: number[];
  /** 転生の器に割り振った段 */
  rites: number[][]; bosses: number; bossOf: number; /** 今夜の勢い（0〜7）。越えるたびに、景色が広がる */ tide: number; gains: number; ended: boolean;
  /** 一度でも起きた、体の変化（grain.ts の id） */
  turns: string[];
  /** 倒した長の数（chiefs.ts の並び） */
  chiefs: number[];
  /** 大きな相手をはじめて倒した時（秒）と、場所 */
  felled: ([number, number] | null)[];
  /** 姿ごとの抜け殻の、見つけた段の数（husks.ts）と、矢印に気づいた段の数 */
  husks: number[]; pointed: number;
  /** 寄り道の転生（ways.ts の並び）をした回数 / 客死した町 / 今夜、目を離していた秒 */
  ways: number[]; inns: number[]; lost: number;
  /** 心の声。始まりの問いを出したか（-1 はまだ）/ もう映した言葉（mind.ts の印） */
  card: number; said: string[]; /** 自動の強化を使うか */ auto: boolean; /** 最後に心の声を映した時刻（遊んだ秒） */ mused: number;
}
export type Event =
  | { type: 'buy'; key: string; level: number; mark: number; auto: boolean; /** 自動の強化が打った */ self: boolean; /** 手で打ったか、自動の強化がはじめての段に届いた。技の形の変化を見せる */ felt: boolean } | { type: 'learn'; kind: number; part: number } | { type: 'fate'; i: number }
  | { type: 'rebirth'; layer: number; form: number; first: boolean; /** 越えた夜の数 */ over: number; /** もらった通貨（段ごと） */ gifts: number[]; /** 燠が増えた桁 */ power: number; /** 寄り道の番号。ふつうの転生は -1 */ way: number } | { type: 'way'; i: number } | { type: 'rite'; k: number; sec: number; first: boolean } | { type: 'pour'; k: number; j: number; level: number } | { type: 'full'; layer: number } | { type: 'boss'; i: number; how: 'come' | 'fall'; again: number }
  | { type: 'gain'; i: number } | { type: 'place'; i: number } | { type: 'odd'; i: number } | { type: 'end' } | { type: 'tide'; level: number } | { /** 開いたままだった札が、ひとりでに宿った */ type: 'settle' };

const L = Math.log10, NONE = -99;
export const add = (a: number, b: number) => { const m = Math.max(a, b); return m + L(1 + 10 ** (Math.min(a, b) - m)); };
export const sub = (a: number, b: number) => (b >= a ? NONE : a + L(1 - 10 ** (b - a)));
/** 節目（10・25・50・100、そのあとは100ごと）を、いくつ越えたか */
export const mark = (l: number) => (l < 10 ? 0 : l < 25 ? 1 : l < 50 ? 2 : l < 100 ? 3 : 3 + Math.floor(l / 100));
export const nextMark = (l: number) => (l < 10 ? 10 : l < 25 ? 25 : l < 50 ? 50 : (Math.floor(l / 100) + 1) * 100);

/** 呼び声の段だけで増える敵の数。打つたびに、少しずつ増える */
export const called = (l: number, f: number) => Math.ceil(f ? Math.min(l * (1 + f), 260 + f * 220) : l * 0.5);
/** 体の強化の段の合計。押しは刃と一緒に育つので数えない */
export const bodyLevels = (body: number[]) => body.reduce((a, b, i) => a + (i === PUSH ? 0 : b), 0);
/** 体と、その姿の技の、段の合計 */
export const levelsOf = (s: Save, form: number) => bodyLevels(s.body) + s.skill[form].reduce((a, b) => a + b, 0);
/** 体の強化を、あと一段打ったときに増える燠（%） */
export const bodyStep = (i: number, l: number) => Math.round((((1 + BODYA[i] * (l + 1)) / (1 + BODYA[i] * l)) * 10 ** ((mark(l + 1) - mark(l)) * 0.18) - 1) * 100);
/** 押し。刃と一緒に育つので、札は無い */
export const PUSH = 2;
/** 勢いが上がる所（今夜の伸びの割合） */
export const TIDES = [0.05, 0.14, 0.25, 0.38, 0.52, 0.68, 0.85];

/* ── 値段 ── */
const BODY0 = [0.12, 0.6, 1.25, 1.15, 1.8], BODYG = [0.17, 0.185, 0.2, 0.2, 0.19], BODYA = [0.24, 0.16, 0.1, 0.16, 0.2];
/** 月が昇るほど、燠は濃くなる。真上に来るまでに、稼ぎがこの桁だけ伸びる。強化が夜の始めに片寄らず、最後まで続くようにするもの */
const DEEPEN = 5;
/** 転生で強くなる桁に対する、札の値段の広がり */
const SPREAD = 1.5;
const LAY = [0, 0.13, 0.3, 0.5, 0.7, 0.06, 0.4, 0.6]; // 種類が開いてから、何割の所でその札が買えるようになるか
/** 最初の夜に、技1〜5と異能1〜3が開く値段 */
const FIRST = [2.3, 9.4, 12.4, 14.6, 16.3, 6.6, 13.7, 15.5];
const GROW: number[][] = [], BASE: number[][] = [];
export const bodyCost = (i: number, l: number) => BODY0[i] + BODYG[i] * l;
export const skillCost = (k: number, j: number, l: number) => BASE[k][j] + GROW[k][j] * l;

export const fresh = (): Save => ({ v: 1, r: 6, at: 0, time: 0, night: 0, nt: 0, e: NONE, tot: NONE, sp: NONE, kills: NONE, body: BODY.map(() => 0), skill: FORMS.map(() => Array(PARTS).fill(0)), best: FORMS.map(() => Array(PARTS).fill(0)), peak: BODY.map(() => 0), fates: [], rites: RITES.map(() => Array(UPS).fill(0)), bosses: 0, bossOf: 0, tide: 0, gains: 0, ended: false, turns: [], chiefs: Array(24).fill(0), felled: [], husks: [], pointed: 0, ways: Array(6).fill(0), inns: [], lost: 0, card: -1, said: [], auto: true, mused: -9999 });

/** その夜までに開いた、いちばん新しい種類（＝姿） */
const FORM_AT = [0]; PLAN.forEach(([, k], i) => FORM_AT.push(Math.max(FORM_AT[i], k + 1)));
export const formAt = (n: number) => FORM_AT[Math.min(n, FORM_AT.length - 1)];
const LEN = PLAN.map(([h], i) => (h - (i ? PLAN[i - 1][0] : 0)) * 3600);
/** その夜の長さの目安（秒）と、始まる時刻の目安（時間） */
export const lengthOf = (n: number) => LEN[n] ?? 900;
/** 手を止めて読ませるもの（心の声・抜け殻）の間隔。種類を問わず、まとめて数える（遊んだ秒） */
export const LULL = 1800;
export const hourOf = (n: number) => (n ? (PLAN[n - 1]?.[0] ?? PLAN[PLAN.length - 1][0] + (n - PLAN.length) * 0.25) : 0);
export const layerOf = (n: number) => PLAN[n]?.[1] ?? 9;
/** 段 k の転生1回で、悪魔の持つ燠がどれだけ濃くなるか（桁）。上の転生ほど強い */
export const STEP = [1.8, 2.2, 2.6, 3, 3.4, 3.8, 4.2, 4.6, 5, 5.4];
/** n 回転生したあとの、燠の濃さ（桁）と、段 k の転生をした回数 */
const DEEP = [0], TIMES = STEP.map(() => [0]); PLAN.forEach(([, k], i) => { DEEP.push(DEEP[i] + STEP[k]); TIMES.forEach((t, j) => t.push(t[i] + (j === k ? 1 : 0))); });
export const deepOf = (n: number) => DEEP[Math.min(n, PLAN.length)] + Math.max(0, n - PLAN.length) * STEP[9];
export const timesOf = (k: number, n: number) => TIMES[k][Math.min(n, PLAN.length)] + (k === 9 ? Math.max(0, n - PLAN.length) : 0);
/** n 回転生したあとまでに手に入る、札の力の合計（桁） */
const dealt = (n: number) => { let r = 0; for (let i = 0, c = fatesBy(n); i < c; i++) r += fatePower(i); return r; };
/** 最初の3つの勢いは、打った段の数でも上がる。手で打つのが遅い人にも、すぐに変化が来る */
const EAGER = [6, 24, 60];
/** 大きな相手が、はじめて来る時刻（時間） */
const CALLS = [0, 0.1, 0.18, 0.4, 0.65, 0.95, 1.3, 1.8, 2.4, 3.1, 3.9, 4.8, 5.8, 6.9, 8.2, 9.7, 11.2, 13.5, 18.6, 19.3, 19.9, 20.7, 21.7, 22.6, 24.6, 25.6, 27.6, 30].map(from30);
/** 転生の札1枚の効き目（常用対数） */
const POWER = [0.62, 0.7, 0.72, 0.74, 0.76, 0.78, 0.78, 0.8, 0.8, 0.8];
export const fatePower = (i: number) => (i === LAMP_OUT ? 0 : i >= FATES.length ? 0.8 : POWER[formAt(FATE_AT[i]) - 1] ?? 0.8);
/** 1つの種類の技が、段の並びから生む強さ（桁） */
const kindPower = (level: (j: number) => number) => { let a = 0; for (let j = 0; j < PARTS; j++) { const l = level(j); if (l > 0) a += (0.35 + l * 0.11) * 2 ** mark(l); } return L(1 + a); };
/** 体と、種類 f までの技を、手持ち g で一様に育てきったときの強さ（桁） */
const might = (f: number, g: number) => {
  let r = 0; for (let i = 0; i < BODY.length; i++) { const l = Math.max(0, Math.floor((g - 1 - BODY0[i]) / BODYG[i])); r += L(1 + BODYA[i] * l) + mark(l) * 0.18; }
  for (let k = 0; k <= f; k++) r += kindPower((j) => Math.floor((g - 1 - BASE[k][j]) / GROW[k][j])); return r;
};
/** 札を育てきった強さから、月が真上に来るまでの余り（桁）。月の濃さ・器・大きな相手の褒美で埋める。大きいほど夜は長い */
const REST = (n: number) => 6.7 + 0.148 * n - 0.0005 * n * n - (n ? 0.7 / n : 0);
/** 月が真上に来るまでに、強化に使う燠（桁）。転生で強くなったぶんと、その姿の札を育てきった強さから、夜ごとに決まる */
const GOAL: number[] = [];
for (let n = 0; n <= PLAN.length; n++) {
  const k = formAt(n), low = deepOf(n) + dealt(n) + REST(n);
  if (!n || k > formAt(n - 1)) { // 新しい種類の値段。その姿になる直前の夜の終わりから、その姿の最後の夜までに、開き切る
    const b = FORM_AT.lastIndexOf(k), from = n ? GOAL[n - 1] - 2.2 : 0, span = n ? SPREAD * (deepOf(b) + dealt(b) - deepOf(n - 1) - dealt(n - 1)) + 1 : 0;
    BASE[k] = LAY.map((v, j) => (n ? from + span * v : FIRST[j])); GROW[k] = LAY.map((v, j) => { const g = n ? (span * (1 - v)) / (k > 5 ? 560 : 125) : 0.2; return Math.max(0.045, j < 5 ? g : g * 1.5); });
  }
  let g = low; for (let i = 0; i < 60; i++) { const to = low + might(k, g); if (to - g < 1e-3) break; g = to; } GOAL.push(g);
}
export const goalOf = (n: number) => GOAL[n] ?? GOAL[PLAN.length] + (n - PLAN.length) * 7;
/** 夜の高さ。今夜の強化で伸ばす桁 */
const highOf = (n: number) => goalOf(n) - deepOf(n) - dealt(n);
/** 夜 n の始まりにいる場所 / そのときまでに出会っているはずの、大きな相手の数 */
const placeOn = (n: number) => { let p = 0; while (p + 1 < PLACES.length && hourOf(n) >= PLACES[p + 1].at) p++; return p; };
const metBy = (n: number) => CALLS.filter((h) => h <= hourOf(n)).length;
/** 月が昇りきるまでに、少なくともかかる秒。どれだけ強くても、一夜の景色は見える */
const RISE = 36;
/** 満月のあと、この桁だけ余分に使うごとに、月がもう一度満ちる */
const OVER = 0.85;

/** 戦っているのに、札や器を開いたままにしていると、ひとりでに宿るまでの秒。見落としても、行き止まりにはならない */
const NEGLECT = 90;
/** 自動の強化。n 回転生したあと、何秒ごとに・何段ずつ打つか。keep は、打つ札の値段の、手持ちに対する上限（桁）。はじめは手で打つより遅く、転生するほど追いつく */
export const autoPace = (n: number) => ({ sec: Math.max(0.12, 0.8 * 0.95 ** n), count: 1 + Math.floor(n / 6), keep: Math.max(0, 0.4 - 0.01 * n) });
export type Sim = ReturnType<typeof createSim>;
/** 進めるのは step だけ。画面を見ている間しか呼ばれないので、離れている間は何も起きない */
export function createSim(s: Save) {
  const events: Event[] = [], out = (e: Event) => void (events.length < 200 && events.push(e));
  let rate: number, dirty: boolean, tideAt: number, boss: { i: number; left: number; len: number; again: number } | null, /** 終わりの場面が済むまで、相手を来させない残り秒 */ peace: number, wasFull: boolean, place: number, autoIn: number, ripeFor: number, /** 月が真上に来たあとに打った強化の数 */ after: number, duelOf: number, wayWas: number, recallIn: number, /** 自動の強化が、次に打つまでの秒 */ selfIn: number, /** はじめての相手を倒しきる前に転生したときの、残り秒。次に会うときは、そこから続ける（毎回無傷で出直すと、短い夜では倒しきれない） */ hurt: number, /** 起こりを平均でならして数える（早送り） */ level: boolean, /** 群れの中にある燠 */ air: number, /** 札や器を開いたままにしている秒 */ left: number, tendIn: number;
  const gauge = RITES.map(() => 0), hot = RITES.map(() => 0), told = RITES.map(() => false);
  /** 保存しない値を、まっさらに戻す */
  const full = () => s.sp >= goalOf(s.night) && s.nt >= RISE;
  const clear = () => { rate = autoIn = ripeFor = after = recallIn = selfIn = hurt = peace = left = tendIn = 0; dirty = true; tideAt = -9; boss = null; wasFull = full(); level = false; place = duelOf = wayWas = -1; air = NONE; gauge.fill(0); hot.fill(0); told.fill(false); }; clear();
  const form = () => formAt(s.night), hour = () => hourOf(s.night) + (climb() * lengthOf(s.night)) / 3600;
  /** 次の転生でまとめて越えられる夜の数の上限。空を落とすたびに増える */
  const most = () => 3 + timesOf(7, s.night) + timesOf(8, s.night) * 2;
  /** いまの夜から、一度に越えてよい夜の数。姿の変わる夜・まだ見ていない町や大きな相手・結末の前の夜では止まる */
  const limit = () => { const n = s.night, m = most(); let i = 1; while (i < m && n + i < PLAN.length && formAt(n + i) === form() && placeOn(n + i + 1) <= Math.max(place, placeOn(n)) + 1 /* 町を飛ばさない */ && metBy(n + i) <= s.bosses + 2) i++; return i; };
  const swift = () => 1 + 0.1 * timesOf(6, s.night);
  /** いま転生すると越える夜の数（＝空に並ぶ月の数。まだなら 0） */
  const moons = () => (full() ? Math.min(limit(), 1 + Math.floor(((s.sp - goalOf(s.night)) * swift()) / OVER)) : 0);
  /** いま転生したら、始まりの燠が何桁増えるか */
  const boost = () => deepOf(s.night + Math.max(1, moons())) - deepOf(s.night);
  const kindGain = (k: number) => kindPower((j) => s.skill[k][j]);
  /* ── 転生の器 ── */
  const open = (k: number) => earned(k, s.night) > 0, points = (k: number) => earned(k, s.night) - riteSpent(s.rites[k]);
  const riteUp = (k: number, j: number) => s.rites[k][j] < CAPS[k] && riteCost(s.rites[k][j]) <= points(k);
  const ready = (k: number) => open(k) && s.rites[k].some((_, j) => riteUp(k, j));
  const pour = (k: number, j: number) => { if (!open(k) || !riteUp(k, j)) return false; s.rites[k][j]++; dirty = true; out({ type: 'pour', k, j, level: s.rites[k][j] }); return true; };
  /** その器の点を、少ない札から順に、使い切るまで */
  const pourAll = (k: number) => { let n = 0; for (;;) { let b = -1; for (let j = 0; j < UPS; j++) if (riteUp(k, j) && (b < 0 || s.rites[k][j] < s.rites[k][b])) b = j; if (b < 0 || !pour(k, b)) return n > 0; n++; } };
  const burst = (k: number, chain = true) => { const f = riteForce(k, s.rites[k]); gauge[k] = 0; hot[k] = f.sec; dirty = true; out({ type: 'rite', k, sec: f.sec, first: !told[k] }); told[k] = true; if (k === 9 && chain) for (let i = 0; i < 9; i++) if (open(i) && hot[i] <= 0) burst(i, false); };
  const wait = (k: number) => riteForce(k, s.rites[k]).wait / (1 + 0.08 * timesOf(2, s.night));
  const turn = (dt: number) => { for (let k = 0; k < RITES.length; k++) { if (!open(k)) break; if (hot[k] > 0) { if ((hot[k] -= dt) <= 0) dirty = true; } else if ((gauge[k] += dt / wait(k)) >= 1) burst(k); } };
  const riteGain = (k: number) => { if (!open(k)) return 0; const f = riteForce(k, s.rites[k]), share = f.sec / (f.sec + wait(k)); return L(f.base) + L(level ? 1 + (f.burst - 1) * share : hot[k] > 0 ? f.burst : 1); };
  const recall = () => Math.min(0.95, 0.6 + 0.04 * timesOf(0, s.night));
  const solve = () => {
    let r = deepOf(s.night) - 0.24;
    for (let i = 0; i < 5; i++) r += L(1 + BODYA[i] * s.body[i]) + mark(s.body[i]) * 0.18;
    for (let k = 0; k <= form(); k++) r += kindGain(k);
    for (const i of s.fates) r += fatePower(i);
    for (let k = 0; k < RITES.length; k++) r += riteGain(k);
    r += s.gains * 0.05 + s.bosses * 0.02;
    // 離魂のあとは、影が下の段の転生を引き受ける
    if (form() >= 4) r += L(1 + 0.02 * shades());
    dirty = false;
    return (rate = r);
  };
  const shades = () => (form() < 4 ? 0 : Math.floor(climb() * (12 + 12 * timesOf(3, s.night))));
  const now = () => (dirty ? solve() : rate) + (DEEPEN + 0.1 * timesOf(4, s.night)) * climb();
  /** 月の高さ（0〜1）。燠は桁で増えるので、量の割合ではなく、真上まであと何桁かで数える。続けて強化する人には、だいたい一定の速さで昇って見える */
  const climb = () => { const left = goalOf(s.night) - s.sp, h = highOf(s.night); return Math.min(s.nt / RISE, left <= 0 ? 1 : left >= h ? 0 : Math.sqrt(1 - left / h) / (1 + (left / 4) ** 1.4)); };
  const pay = (c: number) => { s.e = sub(s.e, c); s.sp = add(s.sp, c); };
  /** 眺めているあいだ（live）、燠はいったん群れの中（air）に置かれ、倒した粒が体に触れてから手に入る。合計は、時間で入るときと同じ */
  let live = false;
  const earn = (v: number) => { s.e = add(s.e, v); s.tot = add(s.tot, v); }, gain = (v: number) => { if (live) air = add(air, v); else earn(v); };

  /* ── 札 ── */
  const cost = (key: string): number => { const [t, a, b] = key.split(':'); return t === 'b' ? bodyCost(+a, s.body[+a]) : skillCost(+a, +b, s.skill[+a][+b]); };
  /** 一段打つ。seen は、打つ前に越えていた節目（まとめて積んだときは、積む前の数） */
  const raise = (key: string, auto: boolean | 'self' = false, seen = -1) => {
    const c = cost(key); if (c > s.e) return false;
    const [t, a, b] = key.split(':'); let l: number, m: number, top: number;
    pay(c); dirty = true; if (!auto && full()) after++;
    if (t === 'b') { m = seen < 0 ? mark(s.body[+a]) : seen; l = ++s.body[+a]; top = s.peak[+a]; s.peak[+a] = Math.max(s.peak[+a], l); if (+a === 0) s.body[PUSH] = l; }
    else {
      const k = +a, j = +b; m = seen < 0 ? mark(s.skill[k][j]) : seen; l = ++s.skill[k][j]; top = s.best[k][j];
      if (!s.best[k][j]) out({ type: 'learn', kind: k, part: j });
      s.best[k][j] = Math.max(s.best[k][j], l);
    }
    out({ type: 'buy', key, level: l, mark: mark(l) > m ? mark(l) : 0, auto: !!auto, self: auto === 'self', felt: !auto || (auto === 'self' && l > top) });
    return true;
  };
  /** まとめて買う。安いものから、手持ちがなくなるまで。最後の2割は残さない */
  const sweep = (keys: string[], max = 4000, auto: boolean | 'self' = false, keep = 0) => {
    let n = 0;
    // まず、手持ちの1割までで買える段数を、それぞれ一度に積む
    for (const key of keys) {
      const [t, a, b] = key.split(':'), g = t === 'b' ? BODYG[+a] : GROW[+a][+b], c = cost(key), step = Math.floor((s.e - 1.2 - c) / g);
      if (step < 2) continue;
      const k = Math.min(step, max), sum = c + sub(g * (k - 1), 0) - L(10 ** g - 1); // 最後の1段を除いた合計
      const seen = mark(t === 'b' ? s.body[+a] : s.skill[+a][+b]); pay(sum); if (t === 'b') s.body[+a] += k - 1; else s.skill[+a][+b] += k - 1;
      raise(key, auto, seen); n += k;
    }
    for (; n < max; n++) { let best = '', c = s.e - keep; for (const key of keys) { const v = cost(key); if (v <= c) { c = v; best = key; } } if (!best || !raise(best, auto)) break; }
    return n;
  };
  const keysOf = (k: number) => Array.from({ length: PARTS }, (_, j) => `s:${k}:${j}`).filter((_, j) => shown(k, j));
  const bodyKeys = BODY.map((_, i) => `b:${i}`).filter((_, i) => i !== PUSH);
  /** その札が、もう並んでいるか。買えるようになる少し前から見せる */
  const shown = (k: number, j: number) => k <= form() && (s.best[k][j] > 0 || s.tot > BASE[k][j] - (k ? 1.4 : 1));
  /** 影が代わりに買ってくれる種類。離魂のあとは、いちばん新しい2つより古いもの。羽化のあとは、体の強化も */
  const byShade = (k: number) => form() >= 4 && k < form() - 1;
  /** 転生の札 i を、いま取れるか。玉座に座れるのは、最後の相手を倒してから */
  const offered = (i: number) => i < fatesBy(s.night) && !s.fates.includes(i) && (i !== LAMP_OUT || s.bosses >= BOSSES.length);
  /** 開いているのに、まだ買っていない転生の札 */
  const waiting = () => { const l: number[] = []; for (let i = 0; i < fatesBy(s.night); i++) if (offered(i)) l.push(i); return l; };
  const fate = () => waiting()[0] ?? -1;

  /** 手で一つ打つと、手持ちの1%もしない安い札は、つられて一緒に育つ。どれかを買い忘れても、遅くなるだけで止まらない */
  const buy = (key: string): boolean => { const ok = press(key); if (ok && /^[bsat]/.test(key)) sweep(all(), 60, true, 2); return ok; };
  const all = () => { const l = [...bodyKeys]; for (let k = 0; k <= form(); k++) l.push(...keysOf(k)); return l; };
  const press = (key: string): boolean => {
    if (key === 'rebirth') return rebirth();
    if (key.startsWith('fate:')) { const i = +key.slice(5); if (!offered(i)) return false; s.fates.push(i); dirty = true; if (i === LAMP_OUT) fall(); /* 戦っている相手は、先に倒れる */ out({ type: 'fate', i }); if (i === LAMP_OUT) { s.ended = true; peace = END.scene + END.rest; out({ type: 'end' }); } return true; }
    if (key.startsWith('p:')) { const [, k, j] = key.split(':'); return j === 'all' ? pourAll(+k) : pour(+k, +j); }
    if (key.startsWith('all:')) { const a = key.slice(4); return sweep(a === 'b' ? bodyKeys : a === 'old' ? Array.from({ length: form() }, (_, k) => keysOf(k)).flat() : keysOf(+a), 60) > 0; }
    // 樹の節（10・25・50・100段）。そこまで、買えるだけ進める
    if (key.startsWith('to:')) { const [k, j, n] = key.slice(3).split(':').map(Number), need = n - s.skill[k][j]; return need > 0 && shown(k, j) && sweep([`s:${k}:${j}`], need) > 0; }
    return raise(key);
  };
  /** いま転生すると、どの寄り道になるか（ways.ts の並び。ふつうの転生なら -1）。押す前に何をしていたかで変わる。強さと時間の配分には関わらない */
  const way = (): number => { const v = detour(); return v >= 0 && s.ways[v] && (s.night * 7 + v) % 3 ? -1 : v; }; // 一度見た寄り道は、3回に1回だけ
  const detour = (): number => {
    const n = s.night; if (!full() || n < 2 || formAt(n + 1) > form()) return -1;
    if (boss) return DUEL;
    if (after >= 10 && (n % 3 === 0 || !s.ways[ELDER])) return ELDER;
    if (s.lost >= 3600 && (n % 2 || !s.ways[GONE])) return GONE;
    if (PLACES.some((p) => p.at > hourOf(n - 1) /* 着いた次の夜まで */ && p.at <= hour() + 1e-6)) return INN;
    if (form() >= 2 && (n * 17) % 9 === 4) return BACK;
    return !after && (n * 13) % 4 === 1 ? EARLY : -1;
  };
  const rebirth = () => {
    if (!full()) return false;
    const by = way(); if (by >= 0) { s.ways[by]++; if (by === INN && !s.inns.includes(Math.max(0, place))) s.inns.push(Math.max(0, place)); } s.lost = 0; ripeFor = after = 0; wayWas = -1;
    const was = form(), from = s.night, layer = layerOf(from), over = moons(), power = boost();
    s.night += over; s.nt = 0; air = NONE; s.e = s.tot = s.sp = NONE; s.body.fill(0); s.skill.forEach((r) => r.fill(0)); s.bossOf = 0; s.tide = 0; tideAt = -9; if (boss && !boss.again) hurt = boss.left; boss = null; wasFull = false; dirty = true;
    out({ type: 'rebirth', layer, form: form(), first: form() > was, over, gifts: RITES.map((_, k) => earned(k, s.night) - earned(k, from)), power, way: by });
    if (odd() >= 0) out({ type: 'odd', i: odd() });
    return true;
  };
  const odd = () => (s.night > 3 && (s.night * 7919) % 5 === 0 ? (s.night * 31) % ODD.length : -1);

  /* ── 進める ── */
  /** 大きな相手の来る所（今夜の伸びの割合） */
  const TIMES = [0.36, 0.63, 0.9];
  /** 勢い。強化が決まった所を越えると上がる。一度にいくつも越えたときは、まとめて1回。続けて上がるときは、7秒あける */
  const swell = () => { if (s.tide >= TIDES.length || (climb() < TIDES[s.tide] && levelsOf(s, form()) < (EAGER[s.tide] ?? Infinity)) || (s.night && s.nt - tideAt < 7 && s.nt >= tideAt)) return; tideAt = s.nt; do s.tide++; while (s.tide < TIDES.length && climb() >= TIDES[s.tide]); out({ type: 'tide', level: s.tide }); };
  const tend = (dt: number) => {
    if ((tendIn += dt) < 1) return; const l = waiting().filter((i) => i !== LAMP_OUT), any = l.length > 0 || RITES.some((_, k) => ready(k));
    left = any ? left + tendIn : 0; tendIn = 0; if (left < NEGLECT) return; left = 0;
    for (const i of l) { s.fates.push(i); out({ type: 'fate', i }); } for (let k = 0; k < RITES.length; k++) pourAll(k); dirty = true; out({ type: 'settle' });
  };
  const step = (dt: number) => {
    s.time += dt; s.nt += dt; if (level !== dt > 1) { level = !level; dirty = true; } if (!level) turn(dt);
    if (form() >= 4) dirty = true;
    gain(now() + L(dt)); s.kills = add(s.kills, now() * 0.86 + 0.1 - Math.max(0, 0.45 - now() * 0.2) + L(dt)); tend(dt);
    // 大きな相手。月が決まった高さまで昇ると来る
    if (peace > 0) peace -= dt;
    else if (boss) { if ((boss.left -= dt) <= 0) fall(); }
    else if (s.bossOf < TIMES.length && climb() >= TIMES[s.bossOf]) {
      const i = s.bosses < BOSSES.length ? cap() : (s.night * 5 + s.bossOf * 11) % BOSSES.length, len = Math.min(26, 13 + form());
      s.bossOf++;
      if (i >= 0) { boss = { i, left: i < s.bosses ? len : Math.min(len, hurt || len), len, again: i < s.bosses ? 1 : 0 }; out({ type: 'boss', i, how: 'come', again: boss.again }); }
    }
    // 月が真上に来たあと、前に倒した相手がもう一度道をふさぐ夜がある。早送りの間は来ない
    if (full() && dt <= 1) { ripeFor += dt; if (!boss && peace <= 0 && ripeFor > 16 && duelOf !== s.night && s.night > 1 && s.bosses && (s.night * 11) % 4 === 2) { duelOf = s.night; boss = { i: (s.night * 7) % s.bosses, left: 45, len: 45, again: 1 }; out({ type: 'boss', i: boss.i, how: 'come', again: 1 }); } const v = way(); if (v !== wayWas) { wayWas = v; if (v >= 0) out({ type: 'way', i: v }); } }
    swell(); if (full() !== wasFull) { wasFull = full(); if (wasFull) out({ type: 'full', layer: layerOf(s.night) }); }
    const h = hour();
    if (s.gains < GAINS.length && h >= GAINS[s.gains][0]) { out({ type: 'gain', i: s.gains }); s.gains++; dirty = true; }
    let p = 0; while (p + 1 < PLACES.length && h >= PLACES[p + 1].at) p++;
    if (p !== place) { place = p; out({ type: 'place', i: p }); }
    // 前の夜までに打った段の6割までは、体が覚えていて、ひとりでに戻る
    if (s.night && (recallIn -= dt) <= 0) { recallIn = 0.2; const l = bodyKeys.filter((k) => s.body[+k.slice(2)] < s.peak[+k.slice(2)] * recall()); for (let k = 0; k <= form(); k++) for (let j = 0; j < PARTS; j++) if (s.skill[k][j] < s.best[k][j] * recall()) l.push(`s:${k}:${j}`); if (l.length) sweep(l, 80, true, 0.25); }
    if (form() >= 4 && (autoIn -= dt) <= 0) { autoIn = 0.5; const l: string[] = []; for (let k = 0; k <= form(); k++) if (byShade(k)) l.push(...keysOf(k)); if (form() >= 6) l.push(...bodyKeys); sweep(l, 40, true, Math.max(0.1, 0.8 - 0.06 * timesOf(5, s.night))); }
    // 自動の強化。はじめての転生で手に入る。安い札から、1つずつ打つ。転生・札・器は選ばない
    if (s.night && s.auto && (selfIn -= dt) <= 0) { const p = autoPace(s.night), n = 1 + Math.floor(-selfIn / p.sec); selfIn += n * p.sec; sweep(all(), n * p.count, 'self', p.keep); }
  };
  /** 大きな相手は、町に来た順。新しい相手は、場所が進むまで出ない */
  const cap = () => { return hour() >= (CALLS[s.bosses] ?? 1e9) ? s.bosses : s.bosses ? (s.night * 5 + s.bossOf * 3) % s.bosses : 0; };
  const fall = () => { if (!boss) return; const { i, again } = boss; boss = null; for (let k = 0; k < RITES.length; k++) if (open(k) && hot[k] <= 0) gauge[k] = Math.min(0.99, gauge[k] + 0.3); // 大きな相手を倒すと、どの器もぐっと満ちる
    gain(now() + L(45) + 0.12 * timesOf(1, s.night)); if (i === s.bosses) { s.bosses++; hurt = 0; dirty = true; } out({ type: 'boss', i, how: 'fall', again }); };
  /** いまの姿でいる、最初の夜と最後の夜 */
  const stretch = () => { const f = form(); let a = s.night, b = s.night; while (a > 0 && formAt(a - 1) === f) a--; while (b < PLAN.length && formAt(b + 1) === f) b++; return [a, b]; };

  return {
    /** はじめてなら true。同じ文を、二度は読ませないための印 */ once: (id: string) => !s.said.includes(id) && !!s.said.push(id),
    /** 前に手を止めて読ませてから、間が空いたか / 読ませた */ lull: (sec = LULL) => s.time - s.mused > sec, spoke() { s.mused = s.time; },
    /** はじめから。同じ入れ物のまま、何も持たない最初の夜に戻す */
    renew() { Object.assign(s, fresh()); clear(); step(0); events.length = 0; },
    /** 姿 k を脱いでから、何度転生したか。まだなら -1 */
    since: (k: number) => { let n = 0; while (n <= s.night && formAt(n) <= k) n++; return n > s.night ? -1 : s.night - n; },
    save: s, events, step, /** 離れていた秒を覚える。燠も月も動かない（長く離れたあとは、寄り道が変わる） */ miss(sec: number) { s.lost += Math.max(0, sec); }, buy, /** 手でまとめて買う */ sweep: (keys: string[], max?: number) => sweep(keys, max), cost, shown, byShade, keysOf, bodyKeys, offered, waiting, fate, odd, way, climb, full, shades, place: () => Math.max(0, place), hour,
    /** 転生の器 */
    rite: { open, points, can: riteUp, /** 割り振れる札があるか */ ready, gauge: (k: number) => gauge[k], hot: (k: number) => Math.max(0, hot[k]), fill: (k: number) => { gauge[k] = 1; }, any: () => RITES.some((_, k) => ready(k)) },
    /** いまの姿の中を、どこまで進んだか（0〜1。今夜の月の高さも含む） */
    reach: () => { const [a, b] = stretch(); return Math.min(1, (s.night - a + climb()) / (b - a + 1)); },
    /** 次の転生で、姿が変わるか */ last: () => formAt(s.night + 1) > form(),
    /** いまの姿で、何割まで進んだか（0〜1） */
    ripe: () => { const [a, b] = stretch(); return b > a ? (s.night - a) / (b - a) : 1; },
    /** 群れの中にある燠を取り出す / 体に触れた燠を受け取る */
    take() { const v = air; air = NONE; return v; }, earn, set live(v: boolean) { live = v; if (!v) { earn(air); air = NONE; } },
    get form() { return form(); }, get rate(): number { return now(); },  moons, most, /** 次の月がどこまで満ちたか（0〜1）。もう増えないなら 1 */ waxing: () => { const m = moons(); return !m ? climb() : limit() <= m ? 1 : Math.min(1, ((s.sp - goalOf(s.night)) * swift()) / OVER - m + 1); }, more: () => limit() > moons(), boost, get boss() { return boss; }, get layer() { return layerOf(s.night); },
    titles: () => BOSSES.slice(0, s.bosses).map((b) => b.title),
    name: (key: string): Word => { const [t, a, b] = key.split(':'); return t === 'b' ? BODY[+a].name : partOf(+a, +b).name; },
  };
}
