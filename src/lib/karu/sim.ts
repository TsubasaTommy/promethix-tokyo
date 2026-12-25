/**
 * 進み方。描画も音も知らないので、Node だけで最後までを早回しできる（scripts/check-karu.mjs）。
 * 大きな数はすべて常用対数で持つ（e = 3.2 なら 10^3.2 個）。
 *
 * 買うのは、力・手数・魂呼びと、姿ごとに1枚の異能だけ。技と必殺技は、力と手数の段で、ひとりでに覚える（NEED）。
 * 攻めの強さ（strength）と、敵の体力（foeHp）・大きな相手の体力（BOSS_HP）を比べて、戦いの手応えが決まる。
 *   稼ぎ = 転生などの倍率 + 強さの6割 + 魂呼び。敵の体力に届かないぶんだけ、さらに鈍る（incomeOf）。
 * 最初の夜は、大きな相手に必ず敗れて終わる（doom）。その場面の終わりに awaken() で起き上がり、相手を倒して、次の夜へ移る。最初の必殺技は、ここで手に入る。
 * そのあとに会う大きな相手も、会った夜に倒す。最後の相手にだけ一度敗れ、転生してから、もう一度挑む。
 *
 * 夜は、今夜の強化に使った魂（sp）が月を動かして進む。goalOf(night) まで使い、今夜の大きな相手（BOSS_AT）を全部倒すと、転生できる。
 * 自動の強化を使っていれば、転生も札も、しばらく押さないとひとりでに済む。眺めているだけで、最後まで行ける。
 *
 * 通しで約20分。夜の長さは NIGHT で決める。爆発的に増える仕組みは3つ:
 *   勢い（tide）が、そのまま魂の倍率になる（SURGE。×1〜×100）。体力が尽きると ×1 に戻る。
 *   中ボスが群れで来る（RUSH）。1体ごとに、いまの稼ぎの何秒ぶんかの魂が入り、勢いも一段上がる（slay）。
 *   大きな相手を倒すと、強化がまとめて跳ね上がる（LEVELS。値段は上がらない）。
 */
import { BACK, DUEL, EARLY, ELDER, END, GONE, INN } from './wayside';
import { BODY, BOSSES, FATE_AT, FATES, FORMS, GAINS, LAMP_OUT, ODD, PARTS, PLACES, PLAN, fatesBy, partOf, type Word } from './data';
import { CAPS, RITES, UPS, earned, riteCost, riteForce, riteSpent } from './rites';

export interface Save {
  v: 1; /** 並びの版。7 までは、転生が92回あったころ */ r: number; at: number; time: number; night: number; nt: number;
  /** 手持ちの魂・今夜集めた魂・倒した数（常用対数） */
  e: number; tot: number; kills: number; /** 今夜、強化に使った魂（常用対数）。月を動かすもの */ sp: number;
  body: number[]; /** 大きな相手を倒して、ただでもらった段（body のうち） */ free: number[]; skill: number[][];
  /** 覚えた必殺技（姿の番号） */
  ults: number[];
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
  | { type: 'buy'; key: string; level: number; mark: number; auto: boolean; /** 自動の強化が打った */ self: boolean; /** 手で打ったか、自動の強化がはじめての段に届いた。技の形の変化を見せる */ felt: boolean } | { type: 'learn'; kind: number; /** 0〜4 は技、5〜7 は異能、8 は必殺技 */ part: number } | { /** 技が節目を越えた */ type: 'hone'; kind: number; part: number; mark: number } | { type: 'ult'; k: number; first: boolean } | { /** 連鎖で、まとめて魂を得た */ type: 'spoils'; n: number; amount: number; big: boolean } | { type: 'fate'; i: number }
  | { type: 'rebirth'; layer: number; form: number; first: boolean; /** 越えた夜の数 */ over: number; /** もらった通貨（段ごと） */ gifts: number[]; /** 魂が増えた桁 */ power: number; /** 寄り道の番号。ふつうの転生は -1 */ way: number; /** 最初の夜の終わりの、起き上がり */ awake?: boolean } | { /** 最初の大きな相手に敗れた。awaken() を呼ぶまで、何も進まない */ type: 'doom' } | { type: 'way'; i: number } | { type: 'rite'; k: number; sec: number; first: boolean } | { type: 'pour'; k: number; j: number; level: number } | { type: 'full'; layer: number } | { type: 'boss'; i: number; how: 'come' | 'fall' | 'repel'; again: number; /** 押し返されたとき、残っていた体力（0〜1） */ left?: number; /** 会った夜で、傷がふさがってしまう */ sealed?: boolean; /** 何度目の挑戦か */ tries?: number }
  | { type: 'gain'; i: number } | { type: 'place'; i: number } | { type: 'odd'; i: number } | { type: 'end' } | { type: 'tide'; level: number } | { /** 体力が尽きて、勢いが最初に戻った */ type: 'broken' } | { /** 中ボスが n 体、いっぺんに来る */ type: 'rush'; n: number; wave: number } | { /** 中ボスを1体倒した */ type: 'slain'; amount: number; /** この波で、あと何体 */ left: number } | { /** 大きな相手を倒して、強化が跳ね上がった */ type: 'leap'; by: number[]; /** 得る魂が何桁増えたか */ times: number } | { /** 開いたままだった札が、ひとりでに宿った */ type: 'settle' };

const L = Math.log10, NONE = -99, clamp = (v: number) => Math.min(1, Math.max(0, v));
export const add = (a: number, b: number) => { const m = Math.max(a, b); return m + L(1 + 10 ** (Math.min(a, b) - m)); };
export const sub = (a: number, b: number) => (b >= a ? NONE : a + L(1 - 10 ** (b - a)));
/** 節目（5・10・16・24、そのあとは16ごと）を、いくつ越えたか */
export const MARKS = [5, 10, 16, 24];
export const mark = (l: number) => (l < 24 ? MARKS.filter((m) => l >= m).length : 3 + Math.floor((l - 8) / 16));
export const nextMark = (l: number) => MARKS.find((m) => m > l) ?? 24 + (Math.floor((l - 24) / 16) + 1) * 16;
/** 魂呼びの節目。3段ごとに、敵も魂もまとめて増える */
export const LEAP = 3;
export const leaps = (l: number) => Math.floor(l / LEAP);

/** 一度に押し寄せる敵の、いちばん多い数。2回目の転生のあと、魂呼びがこの段まで来れば届く。その先の魂呼びは、魂だけを増やす */
export const HORDE = 50000, CROWDED = 14;
/** 1回目の転生のあとの夜だけの上限 */
const HALFWAY = 12000;
/** 勢い（0〜7）ごとの、敵の数の倍率 */
const PRESS = [0.2, 0.3, 0.4, 0.52, 0.64, 0.76, 0.88, 1];
/** 最初の夜は1体から。強化を打つほど、通りの奥から悪魔が出てくる。[その夜に打った段, 数] */
const COME = [[0, 1], [2, 2], [4, 3], [7, 5], [11, 9], [16, 16], [24, 32], [34, 60], [46, 110], [60, 190], [80, 330], [110, 560]];
/** 押し寄せる敵の数。何回転生したか・勢い・魂呼びの段で決まる */
export const hordeOf = (n: number, tide: number, call: number, bought: number) => {
  if (n) return Math.ceil(Math.min(n > 1 ? HORDE : HALFWAY, 900 * (HORDE / 900) ** Math.min(1, call / CROWDED)) * PRESS[Math.min(7, tide)]);
  let i = 0; while (i < COME.length - 2 && bought >= COME[i + 1][0]) i++; const [a, c] = [COME[i], COME[i + 1]]; return a[1] + (c[1] - a[1]) * clamp((bought - a[0]) / (c[0] - a[0])) + call * 3 + leaps(call) * 14;
};
/** 体の強化の段の合計。力・手数・魂呼び */
export const bodyLevels = (body: number[]) => body[0] + body[1] + body[CALL];
/** 体と、その姿の異能の、段の合計 */
export const levelsOf = (s: Save, form: number) => bodyLevels(s.body) + (form ? s.skill[form][5] : 0);
/** 札は無く、ほかと一緒に育つもの。押しは力と、目は魂呼びと */
export const PUSH = 2, CALL = 3, SIGHT = 4;
/** 勢い（0〜7）ごとの、魂の倍率 */
export const SURGE = [1, 2, 3, 5, 10, 20, 50, 100];
/** 押し切られずに戦い続けて、勢いが一段上がるまでの秒 */
const HEAT = 4.6;
/** 中ボスの波。[夜が始まってからの秒, 数]。はじめの夜は少なめ */
export const RUSH: [number, number][] = [[6, 3], [15, 5], [25, 8]], FIRST_RUSH: [number, number][] = [[7, 2], [17, 3], [28, 5]];
/** 中ボス1体で得る魂（いまの稼ぎの何秒ぶんか） */
const BOUNTY = 6;
/** 大きな相手を倒したとき、ただで上がる力・手数・魂呼びの段 */
const LEVELS = [15, 15, 9];
/** 最初の夜の、勢いが上がる所（今夜の伸びの割合） */
const TIDE = [0.05, 0.14, 0.25, 0.38, 0.52, 0.68, 0.85];

/* ── 値段と効き目 ── */
/** 値段（桁）は、はじめの値 + 段×傾き + 段²×反り。反りがあるので、桁が増えても、打つ回数はあまり増えない */
const PRICE = [[0.3, 0.215, 0.0032], [0.75, 0.225, 0.0032], [0, 0, 0], [1.6, 0.36, 0.0036]];
const GIFT: number[][] = [];
const price = ([b, g, q]: number[], l: number) => b + g * l + q * l * l;
/** 手持ち v 桁で、何段まで買えるか */
const levelAt = (p: number[], v: number) => (v < p[0] ? 0 : (Math.sqrt(p[1] * p[1] + 4 * p[2] * (v - p[0])) - p[1]) / (2 * p[2]));
export const bodyCost = (i: number, l: number) => price(PRICE[i], l);
/** 姿 k の異能の値段。異能は姿ごとに1枚（FORMS の gifts の1つ目）で、残りの2つは、その節目で目覚める */
export const giftCost = (k: number, l: number) => price(GIFT[k], l);
/** 力・手数・異能の、強さ（桁） */
const might = (l: number, [a, c]: number[]) => L(1 + a * l) + c * l + 0.15 * mark(l);
const EDGE = [[0.3, 0.095], [0.26, 0.085]], CRAFT = [0.2, 0.006];
/** 魂呼びで増える魂（桁）。ふだんはわずかで、節目で跳ね上がる */
const summon = (l: number) => 0.03 * l + 0.36 * leaps(l);
/** 力・手数・魂呼びを、あと一段打ったときに増える魂（%） */
export const bodyStep = (i: number, l: number) => Math.round((10 ** (i === CALL ? summon(l + 1) - summon(l) : ALPHA * (might(l + 1, EDGE[i]) - might(l, EDGE[i]))) - 1) * 100);
/** 強さのうち、魂の稼ぎになる割合。残りは、敵と大きな相手の体力を越えるためのもの */
const ALPHA = 0.6;
/** 稼ぎ（桁/秒）。all: 転生・札・器などの倍率 / power: 力・手数・異能の強さ / call: 魂呼び / hp: 敵の体力 / b: 倒した大きな相手の数 */
const incomeOf = (all: number, power: number, call: number, hp: number, b: number) => all + ALPHA * power + call + 0.05 * b - 0.3 - (1 - ALPHA) * L(1 + 10 ** (hp - all - power));

export const fresh = (): Save => ({ v: 1, r: 8, at: 0, time: 0, night: 0, nt: 0, e: NONE, tot: NONE, sp: NONE, kills: NONE, body: BODY.map(() => 0), free: BODY.map(() => 0), skill: FORMS.map(() => Array(PARTS).fill(0)), ults: [], best: FORMS.map(() => Array(PARTS).fill(0)), peak: BODY.map(() => 0), fates: [], rites: RITES.map(() => Array(UPS).fill(0)), bosses: 0, bossOf: 0, tide: 0, gains: 0, ended: false, turns: [], chiefs: Array(24).fill(0), felled: [], husks: [], pointed: 0, ways: Array(6).fill(0), inns: [], lost: 0, card: -1, said: [], auto: true, mused: -9999 });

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
/** 段 k の転生1回で、力と魂が、どれだけ増えるか（桁）。上の転生ほど強い */
export const STEP = [0.85, 0.7, 0.75, 0.8, 0.86, 0.92, 1, 1.1, 1.25, 1.5];
/** n 回転生したあとの、魂の濃さ（桁）と、段 k の転生をした回数 */
const DEEP = [0], TIMES = STEP.map(() => [0]); PLAN.forEach(([, k], i) => { DEEP.push(DEEP[i] + STEP[k]); TIMES.forEach((t, j) => t.push(t[i] + (j === k ? 1 : 0))); });
export const deepOf = (n: number) => DEEP[Math.min(n, PLAN.length)] + Math.max(0, n - PLAN.length) * STEP[9];
export const timesOf = (k: number, n: number) => TIMES[k][Math.min(n, PLAN.length)] + (k === 9 ? Math.max(0, n - PLAN.length) : 0);
/** n 回転生したあとまでに手に入る、札の力の合計（桁） */
const dealt = (n: number) => { let r = 0; for (let i = 0, c = fatesBy(n); i < c; i++) r += fatePower(i); return r; };
/** 最初の3つの勢いは、打った段の数でも上がる。手で打つのが遅い人にも、すぐに変化が来る */
const EAGER = [3, 9, 18];
/** 転生の札1枚の効き目（常用対数） */
export const FATE = 0.12;
/** 札1枚で、得る魂が何倍になるか（説明に出す） */
export const FATE_TIMES = (10 ** FATE).toFixed(1);
export const fatePower = (i: number) => (i === LAMP_OUT ? 0 : FATE);
/** 大きな相手が来る夜。最初の夜に1体、最後の相手は最後の転生のあと。残りは、あいだの夜に1〜2体ずつ */
export const BOSS_AT = BOSSES.map((_, i) => (i === BOSSES.length - 1 ? PLAN.length : i && 1 + Math.floor(((i - 1) * (PLAN.length - 1)) / (BOSSES.length - 2))));
/** その相手が来る、月の高さ。1体だけの夜は後半に、2体の夜は半ばと終わりに */
const COMES = BOSS_AT.map((n, i) => { const l = BOSS_AT.flatMap((v, j) => (v === n ? [j] : [])); return l.length < 2 ? 0.7 : 0.38 + (0.42 * l.indexOf(i)) / (l.length - 1); });
/** 会ってから、倒せない夜の数。最初の相手は、最初の夜の終わりに倒れる（awaken）。最後の相手には、一度敗れる */
export const LOSSES = BOSSES.map((_, i) => (i === BOSSES.length - 1 ? 1 : 0));
/** 進み方を見積もる、最後の夜 */
const LAST = PLAN.length + 1 + LOSSES[BOSSES.length - 1];
/** 月が昇るほど、少しだけ魂が濃くなる（桁） */
const DEEPEN = 0.25;
/** 器の、いつも効くぶんと、起こりをならしたぶん（桁）。もらった点を、4つの札に同じだけ割り振ったとき */
const riteMean = (n: number) => { let r = 0; for (let k = 0; k < RITES.length; k++) { const p = earned(k, n); if (!p) continue; let l = 0; while (l < CAPS[k] && l < 40 && riteSpent([l + 1, l + 1, l + 1, l + 1]) <= p) l++; const f = riteForce(k, [l, l, l, l]); r += L(f.base) + L(1 + ((f.burst - 1) * f.sec) / (f.sec + f.wait)); } return r; };
/** 必殺技の間隔（秒）と、連鎖でまとめて得る魂（いまの稼ぎの何秒ぶんか） */
const ULT_EVERY = 21, spoilsOf = (n: number, big: boolean) => (big ? 11 : 2.2) * (1 + 0.55 * L(1 + n)), CHAIN_EVERY = 9;
/** 強化しても、使った魂の1割を稼ぐのに、この桁の秒の10分の1がかかるようになったら、夜は終わり（月が真上に来る）。大きいほど夜は長い */
const SLACK = 2.6;
/** 一夜の長さの上限（秒の目安）。最初の夜・2つめの夜・そのあと。通しの時間は、ここで決まる */
const NIGHT = [150, 62, 52], nightOf = (n: number) => NIGHT[Math.min(2, n)];
/** 最後の相手の体力を、強さの見積もりよりどれだけ下げるか（桁）。敗れる回数は LOSSES で決まり、そのあとの夜で必ず越えられる */
const KINGLY = 0.6;
export const GOAL: number[] = [], /** 夜ごとの、使った魂（桁）→ 夜の進み具合（0〜1）の表 */ PACE: { from: number; at: number[]; sec: number }[] = [];
/** 夜ごとの、月が真上に来たときの強さ（桁）と、半ばの強さ */
export const TOP: number[] = [], MID: number[] = [];
/** 大きな相手の体力と、何体か倒したあとの、ふつうの敵の体力（桁） */
export const BOSS_HP: number[] = [], FOE_HP = [0.2];
{
  const LOOK = 48, lay = (k: number, g: number) => (k ? might(levelAt(GIFT[k], g), CRAFT) : 0);
  let met = 0;
  for (let n = 0; n <= LAST; n++) {
    const k = formAt(n);
    if (k && GIFT.length <= k) GIFT[k] = [GOAL[n - 1] - 2.2, 0.24, 0.008]; if (!GIFT[0]) GIFT[0] = [0, 1, 1];
    const all = deepOf(n) + FATE * fatesBy(n) + riteMean(n) + 0.2 + Math.min(0.62, n * 0.022), power = (g: number) => { let p = might(levelAt(PRICE[0], g), EDGE[0]) + might(levelAt(PRICE[1], g), EDGE[1]); for (let q = 1; q <= k; q++) p += lay(q, g); return p; };
    // 前の夜までに会った相手は、この夜の半ばに倒す。敵の体力は、そこで上がる
    const beaten = BOSS_AT.filter((v, i) => v + LOSSES[i] <= n).length, rate = (g: number) => incomeOf(all, power(g), 0.15 * levelAt(PRICE[CALL], g) - 0.1, FOE_HP[Math.min(met, FOE_HP.length - 1)], met);
    // 札をどれも c 桁の値段まで買い進めたときに、使っている魂の合計
    const cards = [PRICE[0], PRICE[1], PRICE[CALL], ...GIFT.slice(1, k + 1)], spent = (c: number) => { let v = 1e-9; for (const p of cards) { const l = levelAt(p, c); if (l > 0) v += 1 / (1 - 10 ** -(p[1] + 2 * p[2] * l)); } return c + L(v); };
    const from = Math.max(rate(0) + 0.5, 0.3); let c = Math.max(0.3, from - 1.5, (GOAL[n - 1] ?? 0) - 2.5 /* 前の夜の終わりまでは、ほとんど一瞬で戻る */), g = spent(c), sec = 0; const at = [0], top = [c], use = [g]; for (;;) { const to = spent((c += 0.02)), wait = 10 ** (to - rate(c) - (n ? L(SURGE[Math.min(7, Math.floor(sec / HEAT))]) : 0)); sec += wait * (1 - 10 ** (g - to)); g = to; at.push(sec); top.push(c); use.push(g); if ((L(wait) > (n ? SLACK : SLACK - 0.15) && at.length > 60) || sec > nightOf(n) || at.length > 4000) break; }
    GOAL.push(g); PACE.push({ from: use[0], sec, at: Array.from({ length: LOOK + 1 }, (_, i) => { const v = use[0] + (g - use[0]) * (i / LOOK); return at[Math.max(0, use.findIndex((x) => x >= v - 1e-9))] / sec; }) }); const half = top[at.findIndex((v) => v > sec * 0.45)], g1 = c;
    TOP.push(all + power(g1)); MID.push(all + power(half));
    for (; met < beaten; met++) { BOSS_HP[met] = Math.max(met < BOSSES.length - 1 ? all + power(top[Math.max(0, at.findIndex((v) => v > sec * COMES[met] * 0.9))]) : MID[n], (BOSS_HP[met - 1] ?? NONE) + 0.05) - (met < BOSSES.length - 1 ? 0 : KINGLY); FOE_HP[met + 1] = BOSS_HP[met] - 1.15; }
  }
}
export const goalOf = (n: number) => GOAL[n] ?? GOAL[LAST] + (n - LAST) * 0.75;
const paceOf = (n: number) => PACE[Math.min(n, LAST)];
/** 姿 k の技1〜5を、力（0）か手数（1）の何段で覚えるか。最後の1つは必殺技 */
export const NEED: [by: 0 | 1, at: number][][] = FORMS.map((_, k) => {
  if (!k) return [[0, 3], [1, 4], [0, 8], [1, 10], [0, 15], [0, 11]];
  const first = FORM_AT.indexOf(k), last = Math.max(first, FORM_AT.lastIndexOf(k)), a = GOAL[first - 1] - 0.9, b = GOAL[last] - 0.35;
  return [0, 0.2, 0.42, 0.64, 0.9, 0.1].map((u, j) => { const by = (j === 5 ? 0 : j % 2) as 0 | 1; return [by, Math.floor(levelAt(PRICE[by], a + (b - a) * u))]; });
});
/** 夜 n の始まりにいる場所 / そのときまでに出会っているはずの、大きな相手の数 */
const placeOn = (n: number) => { let p = 0; while (p + 1 < PLACES.length && hourOf(n) >= PLACES[p + 1].at) p++; return p; };
/** 月が昇りきるまでに、少なくともかかる秒。どれだけ強くても、一夜の景色は見える */
const RISE = 38;
/** 大きな相手と戦う秒。削りきれないと押し返される / どれだけ強くても、これだけはかかる秒 / 会った夜に、残る体力 */
const BOUT = 18, QUICK = 6.5, SEALED = 0.07;
/** 最初の相手が来る、月の高さと、どうしても削れずに残る体力 */
const DOOM = 0.52, SPARED = 0.3, /** 最初の夜の勢いは、それまでに全部上がる */ FIRST = TIDE.map((v) => v * DOOM * 1.1);

/** 打たれなくなってから、体力が戻りはじめるまでの秒 */
const MEND = 1.5;
/** 戦っているのに、札を開いたままにしていると、ひとりでに宿るまでの秒。自動の強化を切っているとき / 使っているとき */
const NEGLECT = 90, SOON = 7;
/** 転生できるようになってから、ひとりでに転生するまでの秒（自動の強化を使っているときだけ） */
export const REST = 10;
/** 自動の強化。最初の夜から使える。n 回転生したあと、何秒ごとに・何段ずつ打つか。keep は、打つ札の値段の、手持ちに対する上限（桁）。はじめは手で打つより遅く、転生するほど追いつく */
export const autoPace = (n: number) => ({ sec: Math.max(0.15, 0.6 * 0.9 ** n), count: 1 + Math.floor(n / 4), keep: Math.max(0, 0.2 - 0.02 * n) });
export type Sim = ReturnType<typeof createSim>;
/** 進めるのは step だけ。画面を見ている間しか呼ばれないので、離れている間は何も起きない */
export function createSim(s: Save) {
  const events: Event[] = [], out = (e: Event) => void (events.length < 200 && events.push(e));
  let rate: number, dirty: boolean, tideAt: number, /** 主人公の体力（0〜1） */ vigor: number, /** 最後に打たれてからの秒 */ safe: number, /** 体力が尽きたあと、勢いを一段ずつ上げ直している */ crawl: boolean, boss: { i: number; /** 残りの体力（0〜1） */ hp: number; /** 押し返されるまでの秒 */ left: number; again: number; sealed: boolean } | null, /** 終わりの場面が済むまで、相手を来させない残り秒 */ peace: number, wasFull: boolean, place: number, autoIn: number, ripeFor: number, /** 月が真上に来たあとに打った強化の数 */ after: number, duelOf: number, wayWas: number, recallIn: number, /** 自動の強化が、次に打つまでの秒 */ selfIn: number, /** いまの相手に、今夜挑んだ回数・押し返されたときの強さ・それからの秒 */ tries: number, metWith: number, since: number, /** 次の必殺技・小さな連鎖までの秒 */ ultIn: number, chainIn: number, /** 必殺技の結果を待っている残り秒（0 なら待っていない） */ reapIn: number, /** 次に放つ必殺技の番 */ turnOf: number, /** 起こりを平均でならして数える（早送り） */ level: boolean, /** 群れの中にある魂 */ air: number, /** 札や器を開いたままにしている秒 */ left: number, tendIn: number, /** 今夜来た中ボスの波の数・まだ倒していない数・次に倒すまでの秒（早送り） */ waves: number, pack: number, packIn: number, /** 敗れて、起き上がるのを待っている */ doomed: boolean;
  let held = false, /** 場面を見せていて、戦いが止まっている */ stage = false, /** 転生の器を開いている */ reading = false, /** 中ボスの波を待つ秒。戦っている間だけ進む */ foughtFor = 0, /** 必殺技の結果を、まだ受け取っていない */ owing = false;
  const gauge = RITES.map(() => 0), hot = RITES.map(() => 0), told = RITES.map(() => false);
  /** 保存しない値を、まっさらに戻す */
  /** 今夜の大きな相手を、まだ倒していないか。最後の相手には、敗れてもよい */ const barred = () => BOSS_AT.some((v, i) => i >= s.bosses && v + LOSSES[i] <= s.night);
  const full = () => s.night > 0 && s.sp >= goalOf(s.night) && s.nt >= RISE && !barred() && !(s.bosses >= BOSSES.length && !s.fates.includes(LAMP_OUT)); // 最初の夜は、敗れることでしか終わらない。最後の相手を倒したら、あとは結末だけ
  const clear = () => { rate = autoIn = ripeFor = after = recallIn = selfIn = tries = since = reapIn = turnOf = peace = left = tendIn = waves = pack = packIn = foughtFor = 0; doomed = false; metWith = NONE; ultIn = 6; chainIn = CHAIN_EVERY; dirty = true; tideAt = -9; vigor = 1; safe = 9; crawl = false; boss = null; wasFull = full(); level = false; place = duelOf = wayWas = -1; air = NONE; gauge.fill(0); hot.fill(0); told.fill(false); }; clear();
  const form = () => formAt(s.night), hour = () => hourOf(s.night) + (climb() * lengthOf(s.night)) / 3600;
  /** 転生できるなら 1 */
  const moons = () => (full() ? 1 : 0);
  /** いま転生したら、始まりの魂が何桁増えるか */
  const boost = () => deepOf(s.night + Math.max(1, moons())) - deepOf(s.night);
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
  /** いま押し寄せている敵の数。魂呼びが call 段のとき */
  const horde = (call = s.body[CALL]) => hordeOf(s.night, s.tide, call, levelsOf(s, form()));
  const recall = () => Math.min(0.8, 0.5 + 0.03 * timesOf(0, s.night));
  /** 力・手数・異能の強さ（桁） */ let power = 0;
  const solve = () => {
    let r = deepOf(s.night);
    for (const i of s.fates) r += fatePower(i);
    for (let k = 0; k < RITES.length; k++) r += riteGain(k);
    r += s.gains * 0.01;
    // 離魂のあとは、影が下の段の転生を引き受ける
    if (form() >= 4) r += 0.4 * L(1 + 0.02 * shades());
    power = might(s.body[0], EDGE[0]) + might(s.body[1], EDGE[1]); for (let k = 1; k <= form(); k++) power += might(s.skill[k][5], CRAFT);
    dirty = false; return (rate = r);
  };
  /** 転生・札・器・月の倍率（桁） */
  const all = () => (dirty ? solve() : rate) + (DEEPEN + 0.01 * timesOf(4, s.night)) * climb();
  /** 攻めの強さ（桁） */
  const strength = () => all() + power;
  const foeHp = () => FOE_HP[Math.min(s.bosses, FOE_HP.length - 1)];
  const shades = () => (form() < 4 ? 0 : Math.floor(climb() * (12 + 12 * timesOf(3, s.night))));
  const now = () => incomeOf(all(), power, summon(s.body[CALL]), foeHp(), s.bosses) + (s.night ? L(SURGE[s.tide]) : 0);
  /** 月の高さ（0〜1）。使った魂の桁から、夜の表（PACE）で読む。続けて強化する人には、だいたい一定の速さで昇って見える */
  const climb = () => { const p = paceOf(s.night), u = ((s.sp - p.from) / (goalOf(s.night) - p.from)) * (1 + 0.02 * timesOf(6, s.night)); if (u <= 0) return 0; if (u >= 1) return Math.min(barred() ? 0.96 : 1, s.nt / RISE); const x = u * (p.at.length - 1), i = Math.floor(x); return Math.min(s.nt / RISE, p.at[i] + (p.at[i + 1] - p.at[i]) * (x - i)); };
  const pay = (c: number) => { s.e = sub(s.e, c); s.sp = add(s.sp, c); };
  /** 眺めているあいだ（live）、魂はいったん群れの中（air）に置かれ、倒した粒が体に触れてから手に入る。合計は、時間で入るときと同じ */
  let live = false;
  const earn = (v: number) => { s.e = add(s.e, v); s.tot = add(s.tot, v); }, gain = (v: number) => { if (live) air = add(air, v); else earn(v); };

  /* ── 札 ── */
  const cost = (key: string): number => { const [t, a, b] = key.split(':'); return t === 'b' ? bodyCost(+a, s.body[+a] - s.free[+a]) : giftCost(+a, s.skill[+a][+b]); };
  /** 力と手数の段から、技と必殺技を覚え、育てる。異能の節目で、残りの異能も目覚める */
  const learn = () => {
    for (let k = 0; k <= form(); k++) {
      const row = NEED[k], g = s.skill[k][5];
      for (let j = 0; j < PARTS; j++) {
        if (j === 5 && k) continue; // 異能の札そのもの
        const l = j < 5 ? s.body[row[j][0]] - row[j][1] + 1 : k ? g - MARKS[j - 6] + 1 : [s.body[0] - 5, s.body[1] - 6, s.body[CALL] - 2][j - 5]; s.skill[k][j] = Math.max(0, l); if (l <= s.best[k][j]) continue;
        const was = s.best[k][j]; s.best[k][j] = l; if (!was) out({ type: 'learn', kind: k, part: j }); else if (j < 5 && mark(l) > mark(was)) out({ type: 'hone', kind: k, part: j, mark: mark(l) });
      }
      if ((k || s.night) && s.body[row[5][0]] >= row[5][1] && !s.ults.includes(k)) { s.ults.push(k); ultIn = Math.min(ultIn, 2.5); out({ type: 'learn', kind: k, part: 8 }); }
    }
  };
  /** 一段打つ */
  const raise = (key: string, auto: boolean | 'self' = false) => {
    const c = cost(key); if (c > s.e) return false;
    const [t, a, b] = key.split(':'), i = +a; let l: number, top: number; const step = (v: number) => (t === 'b' && i === CALL ? leaps(v) : mark(v));
    pay(c); dirty = true; if (!auto && full()) after++;
    if (t === 'b') { l = ++s.body[i]; top = s.peak[i]; s.peak[i] = Math.max(top, l); if (i === 0) s.body[PUSH] = l; if (i === CALL) s.body[SIGHT] = l; }
    else { l = ++s.skill[i][+b]; top = s.best[i][+b]; if (!top) out({ type: 'learn', kind: i, part: +b }); s.best[i][+b] = Math.max(top, l); }
    out({ type: 'buy', key, level: l, mark: step(l) > step(l - 1) ? step(l) : 0, auto: !!auto, self: auto === 'self', felt: !auto || (auto === 'self' && l > top) });
    learn(); return true;
  };
  /** まとめて買う。安いものから、手持ちがなくなるまで */
  const sweep = (keys: string[], max = 4000, auto: boolean | 'self' = false, keep = 0) => {
    let n = 0; for (; n < max; n++) { let best = '', c = s.e - keep; for (const key of keys) { const v = cost(key); if (v <= c) { c = v; best = key; } } if (!best || !raise(best, auto)) break; }
    return n;
  };
  /** 姿 k の札。はじめの姿には無い */
  const keysOf = (k: number) => (k && shown(k, 5) ? [`s:${k}:5`] : []);
  const bodyKeys = ['b:0', 'b:1', `b:${CALL}`];
  /** その札・技が、もう見えているか。異能の札は、買えるようになる少し前から */
  const shown = (k: number, j: number) => k <= form() && (s.best[k][j] > 0 || (j === 5 && k > 0 && s.tot > GIFT[k][0] - 1.2));
  /** 影が代わりに買ってくれる種類。離魂のあとは、いちばん新しい2つより古いもの。羽化のあとは、体の強化も */
  const byShade = (k: number) => form() >= 4 && k < form() - 1;
  /** 転生の札 i を、いま取れるか。玉座に座れるのは、最後の相手を倒してから */
  const offered = (i: number) => i < fatesBy(s.night) && !s.fates.includes(i) && (i !== LAMP_OUT || s.bosses >= BOSSES.length);
  /** 開いているのに、まだ買っていない転生の札 */
  const waiting = () => { const l: number[] = []; for (let i = 0; i < fatesBy(s.night); i++) if (offered(i)) l.push(i); return l; };
  const fate = () => waiting()[0] ?? -1;

  /** 手で一つ打つと、手持ちの1%もしない安い札は、つられて一緒に育つ。どれかを買い忘れても、遅くなるだけで止まらない */
  const buy = (key: string): boolean => { const ok = press(key); if (ok && /^[bsat]/.test(key)) sweep(every(), 60, true, 2); return ok; };
  const every = () => { const l = [...bodyKeys]; for (let k = 0; k <= form(); k++) l.push(...keysOf(k)); return l; };
  const press = (key: string): boolean => {
    if (key === 'rebirth') return rebirth();
    if (key.startsWith('fate:')) { const i = +key.slice(5); if (!offered(i)) return false; s.fates.push(i); dirty = true; if (i === LAMP_OUT) fall(); /* 戦っている相手は、先に倒れる */ out({ type: 'fate', i }); if (i === LAMP_OUT) { s.ended = true; peace = END.scene + END.rest; out({ type: 'end' }); } return true; }
    if (key.startsWith('p:')) { const [, k, j] = key.split(':'); return j === 'all' ? pourAll(+k) : pour(+k, +j); }
    if (key.startsWith('all:')) { const a = key.slice(4); return sweep(a === 'b' ? bodyKeys : a === 'old' ? Array.from({ length: form() }, (_, k) => keysOf(k)).flat() : keysOf(+a), 60) > 0; }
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
  /** 敗れたところから起き上がる。相手はその場で倒れ、必殺技を得て、次の夜が始まる */
  const awaken = () => { if (!doomed) return; doomed = false; fall(); if (!s.ults.includes(0)) s.ults.unshift(0); if (!s.said.includes('u0')) s.said.push('u0'); rebirth(true); };
  const rebirth = (awake = false) => {
    if (!awake && !full()) return false;
    const by = awake ? -1 : way(); if (by >= 0) { s.ways[by]++; if (by === INN && !s.inns.includes(Math.max(0, place))) s.inns.push(Math.max(0, place)); } s.lost = 0; ripeFor = after = 0; wayWas = -1;
    const was = form(), from = s.night, layer = layerOf(from), over = 1, power = boost();
    s.night += over; s.nt = 0; air = NONE; s.e = s.tot = s.sp = NONE; s.body.fill(0); s.free.fill(0); s.skill.forEach((r) => r.fill(0)); s.bossOf = 0; s.tide = 0; tideAt = -9; vigor = 1; crawl = false; boss = null; tries = since = reapIn = waves = pack = foughtFor = 0; owing = false; metWith = NONE; ultIn = 9; wasFull = false; dirty = true;
    out({ type: 'rebirth', layer, form: form(), first: form() > was, over, gifts: RITES.map((_, k) => earned(k, s.night) - earned(k, from)), power, way: by, awake });
    if (odd() >= 0) out({ type: 'odd', i: odd() });
    return true;
  };
  const odd = () => (s.night > 3 && (s.night * 7919) % 5 === 0 ? (s.night * 31) % ODD.length : -1);

  /* ── 進める ── */
  /** 勢い。最初の夜は、強化が決まった所を越えると上がる。そのあとは、押し切られずに戦い続けるほど上がる */
  const swell = () => {
    if (stage) { if (s.night) tideAt = s.nt; return; }
    if (s.tide >= FIRST.length) { crawl = false; return; }
    if (s.night) { if (s.nt - Math.max(0, tideAt) < HEAT) return; s.tide++; } else { if (climb() < FIRST[s.tide] && levelsOf(s, form()) < (EAGER[s.tide] ?? Infinity)) return; do s.tide++; while (s.tide < FIRST.length && climb() >= FIRST[s.tide]); }
    tideAt = s.nt; out({ type: 'tide', level: s.tide });
  };
  /** 中ボスの波。数だけを決め、姿と動きは画面に任せる。見ていないときは、少しずつ倒れたことにする */
  const rush = (dt: number) => {
    if (!s.night || peace > 0 || stage) return; foughtFor += dt; const l = s.night > 1 ? RUSH : FIRST_RUSH;
    if (waves < l.length && foughtFor >= l[waves][0]) { pack = l[waves][1]; packIn = 2.5; waves++; out({ type: 'rush', n: pack, wave: waves }); }
    if (!live && pack && (packIn -= dt) <= 0) { packIn = 1; slay(); }
  };
  /** 中ボスを1体倒した。魂がまとまって入り、勢いが一段上がる */
  const slay = () => { if (pack <= 0) return false; pack--; const v = now() + L(BOUNTY); earn(v); if (s.tide < FIRST.length) { s.tide++; tideAt = s.nt; out({ type: 'tide', level: s.tide }); } out({ type: 'slain', amount: v, left: pack }); return true; };
  const tend = (dt: number) => {
    if ((tendIn += dt) < 1) return; const l = waiting().filter((i) => i !== LAMP_OUT), any = l.length > 0;
    left = any ? left + tendIn : 0; tendIn = 0; if (left < (s.auto ? SOON : NEGLECT)) return; left = 0;
    for (const i of l) { s.fates.push(i); out({ type: 'fate', i }); } dirty = true; out({ type: 'settle' }); // 転生の器だけは、自分の手で割り振る
  };
  /** 敵に打たれた。v は減る体力（0〜1）。尽きると勢いが最初に戻り、また一段ずつ上がっていく。魂も強化も減らない。立て直している間は減りにくい。場面を見せている間は、画面の側が打たせない。最初の夜は、敗れる場面が決まっているので減らない */
  const hurt = (v: number) => { if (!s.night || v <= 0) return; safe = 0; if ((vigor -= crawl ? v * 0.4 : v) > 0) return; vigor = 1; s.tide = 0; tideAt = s.nt; crawl = true; out({ type: 'broken' }); };
  const step = (dt: number) => {
    if ((safe += dt) > MEND) vigor = Math.min(1, vigor + dt * 0.1);
    if (doomed) { if (live) return; awaken(); } // 見ている間は、画面の合図を待つ
    s.time += dt; s.nt += dt; if (level !== dt > 1) { level = !level; dirty = true; } if (!level) turn(dt);
    if (form() >= 4) dirty = true;
    gain(now() + L(dt)); s.kills = add(s.kills, now() * 0.4 - 0.15 + L(dt)); tend(dt); strikes(dt); rush(dt);
    // 大きな相手。まだ倒していない相手が来ていれば、月が少し昇るか、勝てる強さになったときに。倒した相手は、決まった高さで
    since += dt; if (peace > 0) peace -= dt; else if (stage && !boss) { /* 場面が終わるまで待つ */ }
    else if (boss) bout(dt);
    else {
      const i = s.bosses, due = i < BOSSES.length && s.night >= BOSS_AT[i] && !(tries && s.night < BOSS_AT[i] + LOSSES[i]); // 今夜は倒せない相手に敗れたら、次の夜まで来ない
      if (due && (tries ? strength() > metWith + 0.05 && since > 4 || since > 9 : i === BOSSES.length - 1 ? s.nt > 14 : climb() >= (i ? COMES[i] : DOOM) || (i > 0 && s.sp >= goalOf(s.night)))) meet(i);
      else if (due ? tries === 0 && s.night > 1 && !s.bossOf && COMES[i] === 0.7 && climb() >= 0.3 : false) { s.bossOf++; meet((s.night * 5 + 11) % s.bosses); /* 1体だけの夜は、前に倒した相手が先に来る */ }
    }
    // 転生できるようになったら、少し待って、ひとりでに転生する。玉座も同じ
    if (full() && dt <= 1) { const v = way(); if (v !== wayWas) { wayWas = v; if (v >= 0) out({ type: 'way', i: v }); } }
    const throne = offered(LAMP_OUT); if (s.auto && !stage && !reading && !boss && peace <= 0 && (full() || throne)) { if ((ripeFor += dt) >= REST) { ripeFor = 0; if (throne) press(`fate:${LAMP_OUT}`); else if (!s.ended) rebirth(); return; } } else if (!full() && !throne) ripeFor = 0;
    swell(); if (full() !== wasFull) { wasFull = full(); if (wasFull) out({ type: 'full', layer: layerOf(s.night) }); }
    const h = hour();
    if (s.gains < GAINS.length && h >= GAINS[s.gains][0]) { out({ type: 'gain', i: s.gains }); s.gains++; dirty = true; }
    let p = 0; while (p + 1 < PLACES.length && h >= PLACES[p + 1].at) p++;
    if (p !== place) { place = p; out({ type: 'place', i: p }); }
    // 前の夜までに打った段の6割までは、体が覚えていて、ひとりでに戻る
    if (s.night && (recallIn -= dt) <= 0) { recallIn = 0.2; const l = bodyKeys.filter((k) => s.body[+k.slice(2)] < s.peak[+k.slice(2)] * recall()); for (let k = 0; k <= form(); k++) if (k && s.skill[k][5] < s.best[k][5] * recall()) l.push(`s:${k}:5`); if (l.length) sweep(l, 80, true, 0.25); }
    if (form() >= 4 && (autoIn -= dt) <= 0) { autoIn = 0.5; const l: string[] = []; for (let k = 0; k <= form(); k++) if (byShade(k)) l.push(...keysOf(k)); if (form() >= 6) l.push(...bodyKeys); sweep(l, 40, true, Math.max(0.1, 0.8 - 0.06 * timesOf(5, s.night))); }
    // 自動の強化。安い札から、1つずつ打つ。転生・札・器は選ばない
    if (s.auto && (selfIn -= dt) <= 0) { const p = autoPace(s.night), n = 1 + Math.floor(-selfIn / p.sec); selfIn += n * p.sec; sweep(every(), n * p.count, 'self', p.keep); }
  };
  const meet = (i: number) => { boss = { i, hp: 1, left: BOUT, again: i < s.bosses ? 1 : 0, sealed: i >= s.bosses && s.night < BOSS_AT[i] + LOSSES[i] || !s.night }; if (!boss.again) tries++; ultIn = Math.min(ultIn, 7); out({ type: 'boss', i, how: 'come', again: boss.again, tries }); };
  /** 一合。強さが体力に届いていれば、時間のうちに倒しきる。足りなければ、押し返される */
  const bout = (dt: number) => {
    const b = boss!, low = s.night ? SEALED : SPARED, sure = LOSSES[b.i] && !b.sealed ? 1 / (BOUT - 3) : 0 /* 一度敗れた最後の相手には、次の夜に必ず勝つ */, v = Math.max(sure, Math.min(1 / QUICK, 10 ** Math.min(3, strength() - BOSS_HP[b.i] + 0.25 + 0.3 * Math.max(0, tries - 1) /* 挑み直すたびに、相手の傷が深くなる */) / (BOUT - 1))); b.left -= dt;
    b.hp = b.sealed ? Math.max(b.hp - v * dt * Math.min(1, (b.hp - low) * 6), low) : b.hp - v * dt; if (b.hp <= 0) return fall(); if (b.left > 0) return;
    if (!s.night) { doomed = true; return out({ type: 'doom' }); }
    boss = null; metWith = strength(); since = 0; out({ type: 'boss', i: b.i, how: 'repel', again: b.again, left: b.hp, sealed: b.sealed, tries });
  };
  /** 必殺技と連鎖。眺めている間は、画面で薙いだ数を reap で受け取る。そうでなければ、ならした数で済ませる */
  const strikes = (dt: number) => {
    chainIn -= dt; if (!live && chainIn <= 0) reap(12, false);
    if (reapIn > 0 && (reapIn -= dt) <= 0) reap(30, true);
    if (s.ults.length && !held && reapIn <= 0 && (ultIn -= dt) <= 0) { ultIn = ULT_EVERY / (1 + 0.04 * s.ults.length); const l = s.ults, k = turnOf++ % 3 === 2 && l.length > 1 ? l[(turnOf * 5) % (l.length - 1)] : l[l.length - 1]; reapIn = 14; owing = true; out({ type: 'ult', k, first: !s.said.includes(`u${k}`) }); if (!s.said.includes(`u${k}`)) s.said.push(`u${k}`); }
  };
  /** 連鎖で薙いだ数 n を、魂に換える。big は必殺技。小さな連鎖は、間を空けてしか効かない */
  const reap = (n: number, big: boolean) => { if (big ? !owing : chainIn > 0) return false; if (big) { owing = false; reapIn = 0; } else chainIn = CHAIN_EVERY; const v = now() + L(spoilsOf(n, big)); if (live) earn(v); else gain(v); if (live) out({ type: 'spoils', n, amount: v, big }); return true; };
  const fall = () => { if (!boss) return; const { i, again } = boss; boss = null; since = 0; for (let k = 0; k < RITES.length; k++) if (open(k) && hot[k] <= 0) gauge[k] = Math.min(0.99, gauge[k] + 0.3); // 大きな相手を倒すと、どの器もぐっと満ちる
    gain(now() + L(again ? 12 : 30) + 0.05 * timesOf(1, s.night)); if (i === s.bosses) { s.bosses++; tries = 0; metWith = NONE; dirty = true; } out({ type: 'boss', i, how: 'fall', again });
    if (s.night && !s.ended) { const was = now(), more = 3 * timesOf(7, s.night) + 5 * timesOf(8, s.night), by = LEVELS.map((v) => Math.ceil((v + more) * (again ? 0.4 : 1))); [0, 1, CALL].forEach((k, j) => { s.body[k] += by[j]; s.free[k] += by[j]; s.peak[k] = Math.max(s.peak[k], s.body[k]); }); s.body[PUSH] = s.body[0]; s.body[SIGHT] = s.body[CALL]; dirty = true; learn(); out({ type: 'leap', by, times: now() - was }); } };
  /** いまの姿でいる、最初の夜と最後の夜 */
  const stretch = () => { const f = form(); let a = s.night, b = s.night; while (a > 0 && formAt(a - 1) === f) a--; while (b < PLAN.length && formAt(b + 1) === f) b++; return [a, b]; };

  return {
    /** はじめてなら true。同じ文を、二度は読ませないための印 */ once: (id: string) => !s.said.includes(id) && !!s.said.push(id),
    /** 前に手を止めて読ませてから、間が空いたか / 読ませた */ lull: (sec = LULL) => s.time - s.mused > sec, spoke() { s.mused = s.time; },
    /** はじめから。同じ入れ物のまま、何も持たない最初の夜に戻す */
    renew() { Object.assign(s, fresh()); clear(); step(0); events.length = 0; },
    /** 姿 k を脱いでから、何度転生したか。まだなら -1 */
    since: (k: number) => { let n = 0; while (n <= s.night && formAt(n) <= k) n++; return n > s.night ? -1 : s.night - n; },
    save: s, events, step, /** 離れていた秒を覚える。魂も月も動かない（長く離れたあとは、寄り道が変わる） */ miss(sec: number) { s.lost += Math.max(0, sec); }, buy, /** 手でまとめて買う */ sweep: (keys: string[], max?: number) => sweep(keys, max), cost, shown, byShade, keysOf, bodyKeys, offered, waiting, fate, odd, way, climb, full, shades, place: () => Math.max(0, place), hour,
    /** 転生の器 */
    rite: { open, points, /** 満ちるまでの秒 */ wait, can: riteUp, /** 割り振れる札があるか */ ready, gauge: (k: number) => gauge[k], hot: (k: number) => Math.max(0, hot[k]), fill: (k: number) => { gauge[k] = 1; }, any: () => RITES.some((_, k) => ready(k)) },
    /** いまの姿の中を、どこまで進んだか（0〜1。今夜の月の高さも含む） */
    reach: () => { const [a, b] = stretch(); return Math.min(1, (s.night - a + climb()) / (b - a + 1)); },
    /** 次の転生で、姿が変わるか */ last: () => formAt(s.night + 1) > form(),
    /** いまの姿で、何割まで進んだか（0〜1） */
    ripe: () => { const [a, b] = stretch(); return b > a ? (s.night - a) / (b - a) : 1; },
    /** 群れの中にある魂を取り出す / 体に触れた魂を受け取る */
    take() { const v = air; air = NONE; return v; }, earn, set live(v: boolean) { live = v; if (!v) { earn(air); air = NONE; } }, /** 最初の夜の終わり。場面を見せ終えたら呼ぶ */ awaken, get doomed() { return doomed; }, /** 確認用: 最初の夜を、いま敗れて終わらせる */ defeat() { if (!s.night) { boss = null; doomed = true; out({ type: 'doom' }); } },
    /** 画面で薙いだ数を、連鎖の魂に換える */ reap, /** 場面を見せている間は、必殺技を待たせる */ set held(v: boolean) { held = v; }, /** 転生の器を開いている間は、ひとりでに転生しない */ set reading(v: boolean) { reading = v; if (v) ripeFor = 0; }, /** 転生などの場面の間は、勢いも中ボスも大きな相手も待たせる */ set stage(v: boolean) { stage = v; }, /** 次の必殺技まで（0〜1） */ get charge() { return s.ults.length ? clamp(1 - ultIn / (ULT_EVERY / (1 + 0.04 * s.ults.length))) : 0; },
    /** 攻めの強さと、敵の体力（桁）。画面で、敵が何度で倒れるかを決める */ strength, foeHp, /** まだ倒せていない相手に、今夜挑んだ回数 */ get tries() { return tries; }, /** その必殺技・技を覚える段 */ need: (k: number, j: number) => NEED[k][j],
    get form() { return form(); }, get rate(): number { return now(); },  moons, boost, /** 中ボスを1体倒した */ slay, /** まだ倒していない中ボスの数 */ get pack() { return pack; }, /** いまの魂の倍率 */ surge: () => (s.night ? SURGE[s.tide] : 1), /** ひとりでに転生するまでの秒。待っていなければ -1 */ get rest() { return s.auto && ripeFor > 0 ? Math.max(0, REST - ripeFor) : -1; }, get boss() { return boss; }, get layer() { return layerOf(s.night); },
    horde, hurt, get vigor() { return vigor; }, titles: () => BOSSES.slice(0, s.bosses).map((b) => b.title),
    name: (key: string): Word => { const [t, a, b] = key.split(':'); return t === 'b' ? BODY[+a].name : partOf(+a, +b).name; },
  };
}
