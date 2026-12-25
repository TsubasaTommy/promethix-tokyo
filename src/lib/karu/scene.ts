/**
 * 眺める側。sim.ts の値と出来事を読み、何をどこに出すかを決めて render.ts に渡す。
 * 倒した数・魂・強さは sim.ts が正で、ここからは変えない（見つけた抜け殻など、見た目の記録だけは保存に書く）。
 */
import { AWAKE, KNEEL, LINGER, LONG, LOOSE, spanOf, steps, TURN, WAYS } from './ways';
import { END } from './wayside';
import { clamp01 } from '../env';
import { CASTING, SWING, stand } from './poses';
import { mixPose, type Pose } from './pose';
import { crowd, load } from './art';
import { BOSS, createBoss } from './boss';
import { FIEND } from './figures';
import { DECAL, decals } from './decal';
import { FACES, FATES, FORMS, BOSSES, GEMS, ODD, PLACES, from30, type Mark, type Place } from './data';
import { BASE, createHero, HERO, SPAN } from './hero';
import { grainOf, shadeOf, turnsOf, type Grain } from './grain';
import { CHIEFS } from './chiefs';
import { AGES, POINTED, SHELLS, shell } from './husks';
import { STAY } from './figures';
import { nextOmen, omenAt, type Omen, type World } from './omens';
import { adornSwing, habitPose, HABITS } from './habits';
import { ascend, behind, gait, strideOf, guard, parry, smooth, solemn, swing, track, type Move } from './moves';
import { BOSS_SHOT, cutsOf, aweShot, leadOf, shot as s0, shotOf, TITLE_SHOT, withLead, type Cut, type Shot } from './shots';
import { BURSTS, throeAt, throeIndex, throeOf, throePose, type Throe } from './throes';
import { FIRST_WARD, THROE_WARD, WAY_WARD, type Ward } from './wards';
import { createRenderer, MAX_FX, MAX_SPOUTS, MAX_STRIKES, O } from './render';
import { CURRENTS, MAX_FLOWS, WAKES } from './fluid';
import { HORDE, levelsOf, mark, type Event, type Sim } from './sim';
import { AFTER, charge, ULTRA } from './ults';
import { blow, burst, drink, FALLEN, FALLEN_CUTS, HAND, HUNG, HUNT, HUNT_CUTS, LIMP, open as unseal, RISEN, RISEN_CUTS, seep, WOKEN, WOKEN_CUTS, sever, shatter, shroud } from './rouse';
import { COLORS, FACE, FX, HEAVY, SKILLS, type FxOpt, type Kit, type RGB } from './vfx';

/** 段ごとの景色の広さ。[人数, 広がり, 届く長さ, カメラの距離, 主人公の大きさ, 群れの速さ] */
const WIDE = [[520, 17, 3.1, 7.8, 1, 5], [750, 25, 4.2, 9.8, 1.15, 5.4], [1300, 34, 5.8, 12, 1.35, 6], [2100, 43, 7.6, 14, 1.6, 6.6], [3200, 53, 9.6, 16.5, 1.9, 7.6], [4400, 63, 11.6, 18.5, 2.15, 8], [5800, 73, 14, 21, 2.5, 9], [7000, 83, 17, 23.5, 2.85, 9.8], [8500, 91, 20, 26, 3.2, 10.6], [10000, 98, 23, 29, 3.6, 11.5], [10000, 98, 27, 29, 3.6, 11.5]];
/** 勢い（0〜7）ごとの倍率。強化を打って勢いが上がるたびに、カメラが引き、間合いと人数が一気に広がる */
const SURGE = { reach: [0.72, 0.8, 0.9, 1, 1.1, 1.26, 1.44, 1.65], cam: [0.6, 0.7, 0.82, 0.95, 1.08, 1.22, 1.37, 1.55], men: [0.06, 0.13, 0.22, 0.36, 0.52, 0.72, 0.95, 1.25], pace: [0.6, 0.68, 0.75, 0.82, 0.88, 0.94, 1, 1.1], /** 群れの足の速さ */ rush: [0.62, 0.7, 0.8, 0.88, 0.95, 1.02, 1.1, 1.2] };
/** 最初の夜だけの歩み。はじめは押されて後ずさり、踏みとどまり、やがて前へ出る */
const STRIDE = [-0.16, 0, 0.45, 0.6, 0.7, 0.8, 0.9, 1];
/** 勢いごとの色。鉄 → 焼けた鉄 → 炎 → 青い炎 → 白金 */
const TEMPERED: RGB[] = [[0.95, 1.05, 1.25], [1.9, 1.15, 0.45], [2.3, 0.7, 0.16], [0.55, 1, 2.7], [2.4, 2, 1.35]];
export const HUE = ['255,180,80', '255,160,70', '255,190,80', '255,130,50', '255,90,60', '90,255,215', '205,110,255', '255,60,90', '255,240,190', '150,190,255', '255,70,76'];
/** 体から立つ気。段ごとの [高さ, 荒さ（大きいほど細かく裂ける）, 暗さ（体の後ろを沈める強さ）, 転生した直後からある強さ, 昇る粒の種類] */
const AURA = [[0.05, 1, 0.3, 0, 1], [0.065, 0.9, 0.3, 0.12, 1], [0.08, 1.1, 0.35, 0.18, 1], [0.075, 0.6, 0.5, 0.22, 1], [0.1, 1.7, 0.6, 0.28, 1], [0.12, 0.7, 0.9, 0.32, 3], [0.13, 1.1, 0.8, 0.36, 1], [0.13, 1.8, 0.75, 0.4, 1], [0.15, 0.55, 0.15, 0.44, 3], [0.17, 0.75, 0.5, 0.48, 3], [0.2, 1.6, 0.2, 0.4, 1]];
type Live = { kind: number; a: number[]; b: number[]; v: number[]; t: number; life: number; delay: number; power: number; seed: number; col: RGB; dark: number; grow: number; under: boolean; walk: boolean };
const C = Math.cos, S = Math.sin;

export async function createScene(canvas: HTMLCanvasElement, sim: Sim, calm: boolean, cry: (kind: string, id?: string) => void, lost: (why: string) => void) {
  const beast = createBoss(), [hero, folk, more, moon, forms] = await Promise.all([createHero(sim.form), crowd(), Promise.all([1, 2, 3].map((i) => crowd(i).catch((e) => { console.warn('[karu]', e); return null; }))) /* 群れの絵は、4組とも始める前に GPU へ載せておく */, fetch('/stage/moon.webp').then(async (r) => createImageBitmap(await r.blob())), load('fx').catch(() => null)]);
  const life = new AbortController(), stamps = decals(forms), R = await createRenderer(canvas, { foes: folk, decal: stamps, hero: hero.canvas, moon, bossSize: BOSS }, (why) => { life.abort(); lost(why); });
  if (R) more.forEach((l, i) => l && R.crowd(l, i + 1)); for (const b of [...folk, ...more.flatMap((l) => l ?? []), moon, forms]) if (b instanceof ImageBitmap) b.close(); stamps.width = stamps.height = 0; // GPU へ送り終えた絵は手放す
  if (!R) return null;
  load('fiend').then((b) => { R.figures(b); b.close(); }).catch((e) => console.warn('[karu]', e));
  const { data, fxs } = R, put = (o: number, ...v: number[]) => data.set(v, o * 4);
  let time = 0, far = 600, shown: number, P: Place, to: Place;
  let live: Live[] = [], later: { t: number; f: () => void }[] = [], strikes: number[][] = [], pulls: { x: number; z: number; r: number; v: number; t: number }[] = [];
  let lights: { x: number; z: number; r: number; p: number; t: number; life: number; c: RGB }[] = [], warps: { x: number; y: number; r: number; k: number; t: number; life: number }[] = [], spouts: number[][] = [];
  let shake = 0, white = 0, freeze = 0, ink = 0, inkWait = 0, rush = 0, split = { k: 0, a: 0, t: 1, life: 1 }, dim = { k: 0, t: 0, now: 0 }, grey = { k: 0, t: 0, now: 0 }, still = { t: 0, now: 0 }, light = { t: 0, now: 1 };
  let blows = 0, act: { f: (t: number) => Pose; t: number; len: number; hop: number; flip?: [number, number]; /** 転がる回数 */ spins?: number; /** 癖や、駆け抜ける技のとき。歩く速さ */ walk?: number; /** 癖か */ manner?: boolean } | null = null, pose: Pose = stand(0, 1), phase = 0, step = 0, speed = 0, rest = 0.6, scripted = 0, lampOut = 0, over = 0;
  /* カメラ。cam がいまの構えで、want へ寄っていく */
  let cam: Shot = { ...TITLE_SHOT }, shotN = 0, shotIn = 24, title = true, cine: { t: number; len: number; cuts: Cut[]; i: number } | null = null, open = 1, openV = 0, raised = 0, kick = 0;
  /** いまの広さ。大きな姿ほど、もとが広いので、倍率は控えめにする */
  const goal = (): number[] => { const w = WIDE[shown], t = title ? 3 : Math.min(7, sim.save.tide), soft = shown < 4 ? 1 : Math.max(0.45, 1 - (shown - 3) * 0.1), m = (l: number[]) => l[t] ** soft; return [w[0], Math.min(104, w[1] * m(SURGE.reach) ** 0.6), w[2] * m(SURGE.reach), w[3] * m(SURGE.cam), w[4], w[5] * SURGE.rush[t]]; };
  let zoom = 0, zoomV = 0, gush = 0; // カメラの引きの、ばね。gush は、広がっていく間
  /** 大群が広がるほど、目を高くして見下ろす。足もとの画面での位置は変えず、月の見える空も残す */
  const grand = (c: Shot): Shot => { const a = Math.atan(Math.max(c.tilt, Math.min(0.3, c.tilt + 0.2 * vast))) - Math.atan(c.tilt); return { ...c, d: c.d * (1 + 0.35 * vast), eye: Math.tan(Math.atan(c.eye) + a), tilt: Math.tan(Math.atan(c.tilt) + a) }; };
  const lift = () => cam.foot + (FOCUS * (cam.eye - cam.tilt)) / (1 + cam.eye * cam.tilt), sideX = (D: number) => D * cam.side * Math.min(1, canvas.width / Math.max(1, canvas.height) / 1.7);
  const rnd = (a = 0, b = 1) => a + (b - a) * Math.random();
  let near = 0, had = 0, /** GPU が間に合わないとき、描く敵の数を減らす割合 */ thin = 1, /** 大群の広がり（0〜1）。大きいほど、カメラが高く引いて、奥まで見渡す */ vast = 0; // 剣の届く所にいる人数と、前のフレームの人数
  let shot: Parameters<typeof R.draw>[0] | null = null, held0 = false, tock = 0; // 計測用（debug.snap / debug.replay）
  let go = 0, rear = 0, backCd = 0, flare = 0, fed = 0, motes = 0, /** 体の気の噴き上がり（0〜1）。技の直前に跳ね、すぐ引く */ blaze = 0; // 背後にいる人数、振り返るまでの間、気の燃え上がり、魂に触れた光
  const gem = [...GEMS[sim.place()][0]] as RGB;
  /** 場所ごとの、群れの絵の組。読めなかった組があれば、手前の組で代わりをする */
  const faceOf = () => { let w = FACES[PLACES.indexOf(to)] ?? 0; while (w > 0 && !more[Math.ceil(w) - 1]) w = Math.ceil(w) - 1; return w; };
  /** オプションで切れるもの。画面の揺れと、画面が白く光ったり裏返ったりする光 */ const feel = { shake: true, flash: true };
  let punch = 0; // カメラが一瞬寄る強さ
  const FOCUS = 2.75, focus = () => FOCUS * (1 + punch * 0.075);
  const spot = (x: number, y: number, z: number): [number, number] => { const D = W[3] * cam.d * (1 + zoom), high = D * cam.eye, tilt = cam.tilt, LIFT = lift(), k = 1 / Math.sqrt(1 + tilt * tilt), s = tilt * k, dx = x - sideX(D), dy = y - high, dz = z + D, d = Math.max(0.6, dz * k - dy * s), up = dy * k + dz * s, asp = canvas.width / canvas.height; const X = (dx * FOCUS) / d / 2, Y = -((up * FOCUS) / d + LIFT) / 2, grow = 1 + Math.abs(S(cam.roll)) * 1.75; return [((X * C(cam.roll) + Y * S(cam.roll)) * grow) / asp + 0.5, (-X * S(cam.roll) + Y * C(cam.roll)) * grow + 0.5]; };

  /** dmg は、当たったときに敵の体力を削る量（敵は 1〜12）。何もしなければ、耐えられる敵はいない */
  const kitOf = (form: number, k: number, silent: boolean, col = COLORS[form][0], sub = COLORS[form][1], dmg = 20): Kit => {
    const K: Kit = {
      R: W[2] * reach() * (silent ? 0.66 : 1), D: W[3], H: W[4] * (silent ? 0.74 : 1), col, sub, k, old: silent, rnd,
      fx(kind, o: FxOpt) { if (live.length >= MAX_FX - 8) return; const p = o.to ? [...o.to, o.asp ?? 1] : [o.yaw ?? 0, o.tilt ?? 0, o.roll ?? 0, o.asp ?? 1]; live.push({ kind, a: [o.x ?? 0, o.y ?? 0, o.z ?? 0, o.r], b: p, v: [o.vx ?? 0, o.vy ?? 0, o.vz ?? 0], t: 0, life: o.life ?? 0.5, delay: o.delay ?? 0, power: (o.power ?? 1) * k, seed: o.seed ?? rnd(), col: o.col ?? col, dark: o.dark ?? 0.3, grow: o.grow ?? 0, under: !!o.under, walk: !!o.walk }); },
      hit(x, z, r, o = {}) { if (strikes.length < MAX_STRIKES) strikes.push([x, z, r, o.dir ?? 0, o.arc ?? 7, o.lift ?? 6, (o.push ?? 6) * (1 + 0.06 * Math.min(12, marks.wind)), o.power ?? dmg]); },
      line(len, dir, w, o = {}) { if (strikes.length < MAX_STRIKES) strikes.push([o.x ?? 0, o.z ?? 0, len, dir, -w, o.lift ?? 6, o.push ?? 6, o.power ?? dmg]); },
      pull(x, z, r, v, sec) { pulls.push({ x, z, r, v, t: sec }); },
      wait(t, f) { later.push({ t, f }); },
      spray(kind, n, o) { if (spouts.length < MAX_SPOUTS) spouts.push([o.x ?? 0, o.y ?? 0.5, o.z ?? 0, Math.round(n * (silent ? 0.6 : 1)), o.vx ?? 0, o.vy ?? 0, o.vz ?? 0, o.spread ?? 1.5, ...(o.col ?? (kind === 1 ? col.map((v) => v * 1.5) : col)), kind, o.area ?? 0.2, o.out ?? 0, o.up ?? 0, o.life ?? 1.2]); },
      light(x, z, r, p, life = 0.35, c = col) { if (lights.length > 7) lights.sort((a, b) => b.t / b.life - a.t / a.life).shift(); lights.push({ x, z, r, p: p * k, t: 0, life, c }); },
      shake(v) { if (!feel.shake) return; shake = Math.max(shake, v * (silent ? 0.35 : 0.85)); if (!silent && !calm) punch = Math.max(punch, Math.min(1, v * 0.7)); },
      warp(x, y, z, r, v, life = 0.5) { if (calm) return; const [X, Y] = spot(x, y, z); if (warps.length > 3) warps.shift(); warps.push({ x: X, y: Y, r, k: v * (silent ? 0.5 : 1), t: 0, life }); },
      split(a, v, life = 0.3) { if (!silent && !calm) split = { k: v, a, t: 0, life }; },
      ink(v = 1) { if (feel.flash && !silent && !calm && inkWait <= 0) { ink = v; inkWait = 2.4; } },
      rush(v) { if (!silent && !calm) rush = Math.max(rush, v); },
      dim(v, sec) { if (!silent) dim = { ...dim, k: v, t: sec }; }, grey(v, sec) { if (!silent) grey = { ...grey, k: v, t: sec }; },
      still(sec) { if (!silent) still.t = sec; }, stop(sec) { if (!silent && !calm) freeze = Math.max(freeze, sec); }, float(sec) { light.t = Math.max(light.t, sec); },
      act(f, len, hop = 0, more = {}) { if (!silent) act = { f, t: 0, len, hop, ...more }; },
      as: (o) => kitOf(form, o.k ?? k, silent, o.col ?? col, o.sub ?? sub, dmg),
    };
    if (silent) K.act = () => {};
    return K;
  };

  /* ── 払い（wards.ts）。言葉や転生を見せている間、群れを寄せつけない ── */
  let hand: { k: Ward; t: number } = { k: 'part', t: 0 }, gust = 0, /** 着地してから、敵が来はじめるまでの秒 */ lull = 0; const swept = [0, 0, 0, 0, 0], SWEEP: Ward[] = ['flee', 'gone', 'gale', 'part', 'sink'], RISE = [2.4, 1.6, 1.7, 5, 0.8];
  const ward = (k: Ward, sec: number) => { if (calm && k === 'gale') k = 'gone'; hand = { k, t: sec }; gust = 0; if (k === 'part') bow = { k: 1, t: sec }; if (k === 'kneel') bow = { k: 2, t: sec }; };
  /** 払いの強さを、毎フレーム寄せる。場面の間は、何も決まっていなくても、間合いだけは空けさせる */
  const warding = (dt: number) => {
    hand.t -= dt; const on = hand.t > 0 ? (hand.k === 'kneel' ? 'part' : hand.k) : !title && (scripted > 0 || over || aweKind >= 0 || (act?.manner && bow.t > 0)) ? 'part' : null;
    SWEEP.forEach((k, i) => { const v = swept[i]; swept[i] = k === on ? Math.min(1, v + dt * RISE[i]) : Math.max(0, v - dt * 2.2); });
    if (swept[2] > 0.3 && (gust -= dt) <= 0) { gust = 0.5; const K = kitOf(shown, 1, false); if (hand.k === 'gale' && hand.t > 0.6) cry('ward'); K.shake(0.16); flare = Math.max(flare, 0.5); }
  };

  /* ── 転生の札のしるし ── */
  const marks = {} as Record<Mark, number>;
  const count = () => { for (const m of ['charge', 'echo', 'long', 'wind', 'halt', 'shade', 'pull', 'float', 'tile', 'stone', 'bloom', 'bolt', 'flag', 'star', 'halo', 'quake', 'cut'] as Mark[]) marks[m] = 0; for (const i of sim.save.fates) marks[FATES[i].mark]++; };
  /** 朝が来たあとの月は、少しだけ温かい色のまま残る */
  /** 札・姿・場所を、保存に合わせる */
  const seat = () => { count(); shown = sim.form; to = PLACES[sim.place()]; P = { ...to }; }; seat();
  let W = [...WIDE[sim.form]];
  const body = (i: number) => Math.log10(1 + sim.save.body[i] * 6); // 段が増えるほど、伸びはゆるやかに
  const reach = () => (0.86 + 0.26 * Math.min(1.6, body(0))) * (1 + Math.min(0.35, marks.long * 0.03));
  const pace = () => (sim.rite.hot(2) > 0 ? 1.45 : 1) * (0.74 + 0.36 * Math.min(1.8, body(1)) + shown * 0.03);
  /** 奥行きを縮めて当てる割合。小さいほど、刃が奥の列まで届く。刃の節目・勢い・姿で伸びる */
  const deep = () => 1 / (1.55 + 0.22 * Math.min(4, mark(sim.save.body[0])) + 0.07 * Math.min(7, sim.save.tide) + 0.05 * shown);
  const force = () => 0.75 + 0.35 * Math.min(1.8, body(2));

  const bought = () => levelsOf(sim.save, shown);
  /** 群れは、増えるときはぞろぞろと来る。減るとき（転生）は、すぐ */
  let folkNow = 0, /** 最初の夜の終わりに、1体だけ歩いてくる */ lone = false, /** 呪いの目が光っている強さ。最初の夜は、終わりまで 0 */ glare = 0; const folks = (dt: number) => { if (lone) return (folkNow = 1); if (title || (lull -= dt) > 0) return (folkNow = 0); /* 題の間と、降り立ってすぐは、誰もいない */ const v = sim.horde(); return (folkNow = v < folkNow ? v : Math.min(v, folkNow + dt * (1 + v * 0.5))); };
  const grain = (): Grain => ({ ...grainOf(sim.save, shown), ...(sim.save.night || shown ? (glare > 0 ? { eye: 'cursed' } : {}) : { eye: glare > 0 ? 'cursed' : 'shut' }) });

  /** ふだんの一振りに、しるしのぶんの出来事を足す。多すぎないように、一振りに3つまで */
  const beat: Partial<Record<Mark, (K: Kit, n: number, r: number) => void>> = {
    echo: (K, n, r) => K.wait(0.16, () => { K.fx(FX.slash, { y: K.H, r: r * 0.92, yaw: FACE + 0.3, tilt: -0.3, life: 0.4, power: 0.6 }); K.hit(0, 0, r * 0.92, { dir: FACE, arc: 1.3, lift: 5 }); if (n > 8) K.wait(0.14, () => K.fx(FX.slash, { y: K.H * 0.7, r, yaw: FACE - 0.3, tilt: 0.35, life: 0.4, power: 0.5 })); }),
    charge: (K, _n, r) => { const [x, z] = [C(FACE) * r * 1.8, S(FACE) * r * 1.8]; K.fx(FX.beam, { y: K.H * 0.8, to: [x, K.H * 0.8, z], r: K.H * 0.35, life: 0.35, power: 0.7 }); K.line(r * 1.8, FACE, r * 0.16, { lift: 5, push: 11 }); },
    pull: (K, _n, r) => K.pull(C(FACE) * r * 0.5, S(FACE) * r * 0.5, r * 1.8, -9, 0.4),
    float: (K) => K.float(0.8),
    tile: (K, n, r) => { for (let i = 0; i < 2 + Math.min(5, n / 3); i++) { const a = FACE + rnd(-0.6, 0.6), d = rnd(0.5, 1.4) * r, x = C(a) * d, z = S(a) * d; K.fx(FX.art, { x, y: K.H * 4, z, r: K.H * 0.5, seed: DECAL.rock, roll: rnd(0, 6), life: 0.5, vy: -K.H * 9, dark: 1, delay: i * 0.05, col: [0.2, 0.2, 0.25] }); K.wait(0.42 + i * 0.05, () => { K.fx(FX.ring, { x, y: 0.05, z, r: K.H, life: 0.3 }); K.hit(x, z, K.R * 0.18, { lift: 7 }); }); } },
    stone: (K) => K.still(0.35),
    halt: (K) => { K.still(0.25); K.fx(FX.ring, { y: K.H, r: K.R * 0.9, life: 0.5, power: 0.35 }); },
    bloom: (K, n, r) => { for (let i = 0; i < 2 + Math.min(4, n / 3); i++) { const a = FACE + rnd(-0.6, 0.6), d = rnd(0.5, 1.3) * r, x = C(a) * d, z = S(a) * d, y = K.H * rnd(2, 3.6), c = COLORS[Math.floor(rnd(0, 9.9))][0]; K.wait(0.2 + i * 0.09, () => { K.spray(1, 46, { x, y, z, out: 7, up: 5, spread: 5, life: 0.9, col: c }); K.fx(FX.art, { x, y, z, r: K.H * 0.8, seed: DECAL.flower, life: 0.5, col: c, dark: 0, grow: 1.2, power: 0.8 }); }); } },
    bolt: (K, n, r) => { for (let i = 0; i < 1 + Math.min(4, n / 4); i++) { const a = FACE + rnd(-0.6, 0.6), d = rnd(0.4, 1.3) * r, x = C(a) * d, z = S(a) * d; K.fx(FX.bolt, { x: x + rnd(-2, 2), y: K.H * 5, z, to: [x, 0, z], r: K.H * 0.7, life: 0.35, delay: i * 0.04, dark: 0.3 }); K.hit(x, z, K.R * 0.2, { lift: 9 }); K.light(x, z, r * 0.6, 1.3, 0.15); } },
    star: (K, n, r) => { let x = 0, y = K.H * 2, z = 0; for (let i = 0; i < 3 + Math.min(4, n / 5); i++) { const a = FACE + rnd(-0.5, 0.5), d = r * (0.35 + i * 0.25), X = C(a) * d, Z = S(a) * d, Y = K.H * rnd(1.4, 3.4); K.fx(FX.thread, { x, y, z, to: [X, Y, Z], r: 0.16 * K.H, asp: 3, life: 0.9, delay: i * 0.05, power: 0.8 }); K.hit(X, Z, K.R * 0.15, { lift: 6 }); x = X; y = Y; z = Z; } },
    halo: (K) => K.fx(FX.rays, { y: K.H * 1.35, z: 0.8, r: K.H * 2.6, tilt: Math.PI / 2, life: 0.7, power: 0.45, dark: 0 }),
    quake: (K, _n, r) => { K.fx(FX.crack, { x: C(FACE) * r * 0.5, z: S(FACE) * r * 0.5, r: r * 0.6, life: 1.6, under: true, seed: rnd(0, 3) }); K.shake(0.4); },
    cut: (K, _n, r) => { const [x, z] = [C(FACE) * r * 0.7, S(FACE) * r * 0.7], a = rnd(-0.7, 0.7); K.fx(FX.cut, { x: x - C(a) * r * 0.7, y: K.H - S(a) * r * 0.25, z, to: [x + C(a) * r * 0.7, K.H + S(a) * r * 0.25, z], r: K.H * 0.3, life: 0.5, delay: 0.12 }); },
    shade: (K, n, r) => { for (let i = 0; i < 1 + Math.min(4, Math.floor(n / 5)); i++) { const a = rnd(-0.1, 1.3), d = r * rnd(1.1, 2.2), x = C(a) * d, z = S(a) * d; K.wait(rnd(0, 0.4), () => { K.fx(FX.twin, { asp: 1.5, x, y: K.H, z, r: K.H, life: 0.8, dark: 0.9, power: 0.8 }); K.fx(FX.slash, { x, y: K.H * 0.8, z, r: K.R * 0.42, yaw: rnd(0, 6), life: 0.4, power: 0.6 }); K.hit(x, z, K.R * 0.4, { lift: 6 }); }); } },
  };
  const adorn = (K: Kit, r: number) => { const l = (Object.keys(beat) as Mark[]).filter((m) => marks[m] > 0); for (let i = 0; i < Math.min(3, 1 + Math.floor(sim.save.fates.length / 25)) && l.length; i++) { const m = l.splice(Math.floor(rnd(0, l.length)), 1)[0]; if (Math.random() < 0.75) beat[m]!(K.as({ k: 0.75 }), marks[m], r); } };

  /** いまの歩み（1 がふつう）。最初の夜は、押されて後ずさるところから始まる */
  const step0 = () => (title ? 1 : (sim.save.night ? SURGE.pace : STRIDE)[Math.min(7, sim.save.tide)]), wary = () => !title && sim.save.tide < 2 && shown < 3;

  /* ── ふだんの剣。刃と手数の節目（5・10・16・24段）を越えるたびに、一振りそのものが変わる ── */
  const edge = () => Math.min(4, mark(sim.save.body[0])), quick = () => Math.min(4, mark(sim.save.body[1]));
  const honed = (K: Kit): Kit => (shown < 2 ? K.as({ col: TEMPERED[edge()] }) : K);
  /** 刃の節目のぶん。1 斬撃が飛ぶ / 2 三つに分かれて飛ぶ / 3 炎の道が走る / 4 三日月が群れを割る */
  const flying = (K0: Kit, r: number) => {
    const e = edge(); if (!e) return; const K = honed(K0), n = e > 1 ? 3 : 1, v = r * 3.4, w = r * (0.42 + e * 0.09);
    for (let i = 0; i < n; i++) { const a = FACE + (i - (n - 1) / 2) * 0.36, big = e > 3 && i === 1; K.fx(big ? FX.moon : FX.slash, { x: C(a) * r * 0.5, y: K.H * 0.8, z: S(a) * r * 0.5, r: w * (big ? 1.7 : 1), yaw: a, tilt: big ? 0 : 0.5, life: 0.62, dark: 0.8, vx: C(a) * v, vz: S(a) * v, grow: 0.7, power: 0.9 }); for (let j = 1; j < 6; j++) K.wait(j * 0.1, () => { const d = r * 0.5 + j * 0.1 * v; K.hit(C(a) * d, S(a) * d, w * (big ? 1.7 : 1), { dir: a, lift: 6, push: 9 }); if (e > 2 && i === 1) { K.fx(FX.blast, { x: C(a) * d, y: K.H * 0.45, z: S(a) * d, r: K.H * (0.55 + j * 0.07), life: 0.6, seed: j * 1.7, dark: 0.8 }); K.spray(1, 16, { x: C(a) * d, y: 0.2, z: S(a) * d, area: K.H * 0.4, up: 8, out: 2, life: 0.8 }); K.fx(FX.fire, { x: C(a) * d, z: S(a) * d, r: K.H * 0.9, life: 1.3, under: true, seed: j }); } }); }
    if (e > 2) K.light(C(FACE) * r, S(FACE) * r, r * 1.5, 2, 0.4);
  };
  /** 手数の節目のぶん。残像が遅れて斬る */
  const ghosts = (K0: Kit, r: number) => { const K = honed(K0); for (let i = 0; i < quick(); i++) K.wait(0.07 + i * 0.075, () => { K.fx(FX.twin, { asp: 1.5, x: K.H * (0.35 + i * 0.4), y: K.H * 1.02, z: 0.25 + i * 0.1, r: K.H * 1.05, life: 0.3, dark: 0.95, power: 0.45, vx: K.H * 1.4, col: [0.3, 0.31, 0.38] }); K.fx(FX.slash, { x: K.H * (0.3 + i * 0.35), y: K.H * (0.75 + (i % 2) * 0.4), r: r * (0.95 + i * 0.08), yaw: 0.05, tilt: 1.25 - i * 0.35, roll: i % 2 ? 0.5 : -0.4, life: 0.3, power: 0.65, dark: 0.5 }); K.hit(0, 0, r * (0.95 + i * 0.08), { dir: FACE, arc: 1.2, lift: 5 }); }); };
  /* 敵の打ち込みを受ける。踏み込んで来た者がいて手が空いていれば、剣で弾くか、身をかわす。強くなるほど、弾いた相手が遠くまで飛ぶ */
  let parryIn = 0;
  const receive = (n: number) => {
    if (!n || parryIn > 0 || act || busy()) return; parryIn = rnd(1.1, 2.2) * (1 + sim.save.tide * 0.35); const K = honed(kitOf(shown, 1, false)), dodge = Math.random() < 0.35, t = sim.save.tide;
    act = { f: parry(shown, dodge), t: 0, len: dodge ? 0.5 : 0.42, hop: dodge ? 0.35 * K.H : 0, walk: dodge ? -3.2 : t ? 0 : -1.6 };
    later.push({ t: dodge ? 0.02 : 0.06, f: () => { if (dodge) { K.fx(FX.twin, { asp: 1.5, x: 0, y: K.H, z: 0.2, r: K.H, life: 0.4, dark: 0.95, power: 0.5, col: [0.4, 0.42, 0.5] }); K.fx(FX.dust, { y: 0.2, r: K.H * 0.8, asp: 0.4, life: 0.6, col: [0.05, 0.05, 0.06], dark: 0.8 }); cry('dodge'); } else { const x = K.H * 0.62, y = K.H * 1.1; K.fx(FX.spark, { x, y, z: -0.2, r: K.H * 1.25, life: 0.24, roll: rnd(0, 1) }); K.fx(FX.ring, { x, y, z: -0.2, r: K.H * 0.9, yaw: FACE + 1.57, tilt: 1.57, life: 0.26 }); K.spray(1, 46, { x, y, vx: 4, out: 7, up: 5, life: 0.5 }); K.stop(0.05); K.shake(0.35); K.light(x, 0, K.H * 2, 1.8, 0.2); K.pull(0, 0, K.H * (1.6 + t * 0.2), 9 + t * 2, 0.16); cry('clang'); } } });
  };
  /* 体力。打ち込まれた数（GPU が数える）だけ減り、尽きると押し切られて、勢いが最初に戻る。棒は足もとに、減っている間だけ出る */
  let struck = 0, flood = 0; const bar = document.querySelector<HTMLElement>('[data-vigor]')!;
  const suffer = (dt: number) => {
    /* 雪崩。強くなるほど、すごい勢いで押し寄せる。まわりが空くと、すぐに次の波が来る */
    const want = sim.save.night && !calm && !staged() && aweKind < 0 && hand.t <= 0 && lull <= 0 ? (0.55 + 0.45 * clamp01(sim.save.night / 8)) * Math.max(0.5 + 0.5 * S(time * 0.45), clamp01(1 - near / (10 + shown * 4))) : 0; flood += (want * (boss ? 0.6 : 1) - flood) * Math.min(1, dt * (want < flood ? 1.2 : 2.5));
    const open0 = !calm && !staged() && !strikeNow && aweKind < 0 && !act?.manner; if (struck && open0) sim.hurt(Math.min(struck * 0.012, dt * 0.046 + 0.002)); struck = 0; const close0 = open0 ? lords.filter((l) => l[3] > 0 && Math.hypot(l[0], l[2]) < 3.2 * W[4] + size).length : 0; if (close0) sim.hurt(dt * 0.01 * Math.min(4, close0));
    const v = sim.vigor, [X, Y] = spot(0, -0.12 * W[4], 0); bar.classList.toggle('is-on', v < 0.995 && open0); bar.classList.toggle('is-low', v < 0.35); bar.style.setProperty('--p', v.toFixed(3)); bar.style.transform = `translate(-50%, 0) translate(${(X * innerWidth).toFixed(1)}px, ${(Y * innerHeight).toFixed(1)}px)`;
  };
  /** 押し切られた。膝をつきかけて後ろへ滑り、まわりの敵が勝ち誇って迫る。戦いは止めない */
  const broken = () => {
    if (scripted) return; const K = kitOf(shown, 1.1, false), X = K.as({ col: [2.2, 0.16, 0.06] }), hurl = parry(shown, false), low = track([[0, KNEEL], [0.7, KNEEL], [1, {}]], guard(0.4, shown, 0, true));
    act = { f: (u) => (u < 0.2 ? hurl(u * 2.5) : low((u - 0.2) / 0.8)), t: 0, len: 1.9, hop: 0, walk: -4.5 }; gush = 1.6; flare = 0; K.stop(0.14); K.shake(1.6); K.grey(1, 0.9); K.dim(0.5, 1.2); K.warp(0, K.H, 0, 1.1, 1.5, 0.6);
    X.fx(FX.slash, { x: K.H, y: K.H, z: 0.4, r: K.H * 3, yaw: Math.PI + 0.3, tilt: 0.5, life: 0.5, dark: 0.9, power: 1.3 }); X.fx(FX.ring, { y: 0.08, r: K.H * 6, life: 0.7, power: 1.2 }); K.fx(FX.crack, { r: K.H * 2.6, life: 2.4, under: true, seed: 1 }); K.spray(1, 160, { y: K.H, vx: -8, up: 6, out: 4, life: 0.9 }); cry('slam'); cry('break');
  };
  /** 勢いが上がった。一瞬だけ寄ってから、カメラがいっきに引き、まわりの全員が吹き飛ぶ */
  const swell = (n: number) => {
    if (scripted) return; const K = honed(kitOf(shown, 1.2, false)); gush = 1.6; if (!calm) { zoom = -0.24; zoomV = -0.6; }
    K.stop(0.13); later.push({ t: 0.012, f: () => { const r = W[2]; zoomV = 4.2; flare = 1.3; kick = 0.8; white = Math.max(white, 0.32 + n * 0.03); K.rush(1); K.shake(1.2); K.ink(n > 3 ? 0.7 : 0); K.warp(0, K.H * 0.7, 0, 1.6, 1.9, 0.8); K.light(0, 0, r * 3, 3, 0.9);
      for (let i = 0; i < 2 + Math.ceil(n / 2); i++) { K.fx(FX.ring, { y: 0.1 + i * K.H * 0.25, r: r * (2 + i * 0.7), life: 0.8, delay: i * 0.08, power: 1.3, tilt: i * 0.12, dark: 0.4 }); K.wait(i * 0.1, () => K.hit(0, 0, r * (1.2 + i * 0.6), { lift: 10 + n, push: 14 + n })); }
      K.fx(FX.crack, { r: r * 1.1, life: 2.6, under: true, seed: n % 3 }); K.fx(FX.pillar, { y: K.H * 3.6, r: K.H * (0.9 + n * 0.08), asp: 3.2, life: 0.9, power: 1.2 }); K.spray(1, 220 + n * 40, { y: K.H * 0.8, out: r * 2.4, up: 10, life: 1.2 }); K.spray(3, 60, { y: 0.3, area: r, up: 5, life: 2 }); } });
  };

  /** 足が着いた。土ぼこりと、低い足音 */
  const tread = (K: Kit) => { const x = K.H * 0.42; K.shake(0.05 + shown * 0.012); K.fx(FX.dust, { x, y: K.H * 0.1, z: -0.1, r: K.H * 0.42, asp: 0.42, life: 0.75, vx: -K.H * 0.3, col: [0.05, 0.05, 0.06], dark: 0.75, grow: 0.7 }); K.spray(1, 3 + shown, { x, y: 0.06, area: K.H * 0.16, up: 1.6, out: 1.4, life: 0.3 }); cry('tread', String(shown)); };

  /* ── 斬る ── */
  const face = (K: Kit, r: number, k = 1) => { K.shake(0.18 + 0.12 * k); K.light(C(FACE) * r * 0.45, S(FACE) * r * 0.45, r * 0.8, 1.5 * k, 0.22); K.stop(0.066 - Math.min(0.02, shown * 0.004)); for (let i = 0; i < 3; i++) K.fx(FX.spark, { x: C(FACE + rnd(-0.6, 0.6)) * r * rnd(0.4, 0.9), y: K.H * rnd(0.5, 1.2), z: S(FACE + rnd(-0.4, 0.6)) * r * rnd(0.4, 0.9), r: K.H * rnd(0.6, 1), life: 0.2, delay: i * 0.02, roll: rnd(0, 1) }); K.spray(1, 34 + shown * 9, { x: C(FACE) * r * 0.5, y: K.H * 0.7, z: S(FACE) * r * 0.5, area: r * 0.4, vx: C(FACE) * 7, vz: S(FACE) * 7, out: 4, up: 6, life: 0.6 }); };
  /** 手応え。同じ振りでも、当たり方がときどき変わる: 0 ふつう 1 打ち上げ 2 吹き飛ばし 3 叩き伏せ 4 会心（刃の段で増える） */
  const TEMPER = [[1, 1, 1], [1.05, 2.1, 0.35], [1.1, 0.55, 2.4], [1.05, 0.22, 0.3], [1.3, 1.5, 1.7]];
  let calmHits = 0;
  const temper = () => { const lucky = 0.05 + 0.09 * Math.min(1, body(0) / 2.3); if (++calmHits > 3 && Math.random() < lucky) { calmHits = 0; return 4; } const v = Math.random(); return v < 0.52 ? 0 : v < 0.7 ? 1 : v < 0.86 ? 2 : 3; };
  const tell = (K: Kit, t: number, r: number) => {
    const x = C(FACE) * r * 0.6, z = S(FACE) * r * 0.6;
    if (t === 1) { K.fx(FX.pillar, { x, y: K.H * 1.7, z, r: K.H * 0.34, asp: 3.4, life: 0.34, power: 0.55 }); K.spray(1, 34, { x, y: 0.3, z, area: K.H * 0.5, up: 13, out: 1.5, life: 0.7 }); }
    if (t === 2) { K.fx(FX.ring, { x, y: K.H * 0.8, z, r: K.H * 1.5, yaw: FACE + 1.57, tilt: 1.57, life: 0.36, power: 0.8 }); K.fx(FX.dust, { x: x * 1.3, y: K.H * 0.3, z: z * 1.3, r: K.H * 0.9, asp: 0.5, life: 0.7, vx: K.R * 0.9, col: [0.05, 0.05, 0.06], dark: 0.8, grow: 0.7 }); K.spray(1, 34, { x, y: K.H * 0.7, z, vx: K.R * 2.6, vz: K.R * 1.2, spread: 2, life: 0.5 }); }
    if (t === 3) { K.fx(FX.crack, { x, z, r: K.H * 1.3, life: 1.8, under: true, seed: rnd(0, 3) }); K.fx(FX.ring, { x, y: 0.06, z, r: K.H * 1.9, life: 0.4, dark: 0.5 }); K.shake(0.34); K.stop(0.03); }
    if (t === 4) {
      const a = rnd(-0.5, 0.5), l = r * 1.15; K.stop(0.12); K.shake(0.8); K.rush(0.65); K.split(a, 0.022, 0.32); flare = Math.min(1.3, flare + 0.5); kick = 0.6; K.light(x, z, r * 1.6, 2.8, 0.4);
      K.fx(FX.cut, { x: x - C(a) * l, y: K.H - S(a) * l * 0.4, z, to: [x + C(a) * l, K.H + S(a) * l * 0.4, z], r: K.H * 0.34, life: 0.55, power: 1.3 }); K.fx(FX.spark, { x, y: K.H, z, r: K.H * 2.4, life: 0.26, roll: rnd(0, 1) }); K.fx(FX.ring, { x, y: K.H * 0.8, z, r: r * 1.1, life: 0.5, tilt: a * 0.6, power: 1.1 }); K.spray(1, 170, { x, y: K.H * 0.8, z, out: r * 1.5, up: 8, life: 0.8, col: [2, 1.6, 0.9] }); cry('slam');
    }
  };
  /** 振りを1つ始める。型は moves.ts、当たりと光はここ。どの振りも、足もとのまわりを小さく薙ぐ */
  const strike = (K9: Kit, m: Move) => {
    const K0 = honed(K9);
    const how = m.hits.some(([, c]) => c === 'back') ? 0 : temper(), [far0, up0, away] = TEMPER[how], K: Kit = { ...K0, hit: (x, z, r, o = {}) => K0.hit(x, z, r * far0, { ...o, lift: (o.lift ?? 6) * up0, push: (o.push ?? 6) * away }) };
    const T = m.len / pace(), r = K.R, f = force(), last = m.hits.length - 1; act = { f: m.pose, t: 0, len: T, hop: m.hop ?? 0, flip: calm ? undefined : m.flip };
    m.hits.forEach(([at, cut], i) => {
      K.wait(T * at - 0.05, () => {
        if (cut === 'down') K.fx(FX.slash, { x: 0.2, y: K.H * 0.95, r: r * 1.05, yaw: 0.05, tilt: 1.3, roll: -0.2, life: 0.38, dark: 0.95 });
        if (cut === 'up') K.fx(FX.slash, { x: 0.3, y: K.H, r: r * 1.04, yaw: 0.1, tilt: 1.12, roll: 0.35, life: 0.42, dark: 0.95 });
        if (cut === 'slam') K.fx(FX.slash, { x: r * 0.1, y: K.H * 0.9, r: r * 0.95, yaw: 0.05, tilt: 1.45, roll: -0.25, life: 0.36, dark: 0.95 });
        if (cut === 'around') K.fx(FX.slash, { y: (0.8 + i * 0.3) * K.H, r: r * 1.12, yaw: i * 2.7, tilt: i ? 0.2 : 0.42, life: 0.42, dark: 0.95 });
        if (cut === 'back') { K.fx(FX.slash, { y: 0.85 * K.H, r: r * 1.05, yaw: FACE + Math.PI, tilt: 0.3, life: 0.45, dark: 0.95 }); K.fx(FX.slash, { y: 0.6 * K.H, r: r * 0.8, yaw: FACE + 2.2, tilt: 0.18, life: 0.4, delay: 0.05, power: 0.6 }); }
      });
      K.wait(T * at, () => {
        K.hit(0, 0, r * 0.4, { lift: 6 * f, push: 6 * f }); const L = r * 1.5, x = C(FACE) * r * 0.55, z = S(FACE) * r * 0.55;
        if (cut === 'down') K.hit(0, 0, r, { dir: FACE, arc: 1.15 + shown * 0.08, lift: 5 * f, push: 7 * f });
        if (cut === 'up') K.hit(0, 0, r, { dir: FACE, arc: 1.05, lift: 11 * f, push: 4 * f });
        if (cut === 'around') K.hit(0, 0, r, { lift: 5 * f, push: 8 * f });
        if (cut === 'back') { K.hit(0, 0, r, { lift: 7 * f, push: 9 * f }); K.shake(0.3); }
        if (cut === 'thrust') { K.fx(FX.beam, { y: K.H * 0.95, to: [C(FACE) * L, K.H * 0.95, S(FACE) * L], r: K.H * 0.34, life: 0.3, dark: 0.5 }); K.fx(FX.ring, { x: C(FACE) * 1.2, y: K.H, z: S(FACE) * 1.2, r: K.H * 1.5, yaw: FACE + 1.57, tilt: 1.57, life: 0.3 }); K.line(L, FACE, r * 0.24, { lift: 4, push: 12 * f }); }
        if (cut === 'slam') { K.fx(FX.crack, { x, z, r: r * 0.75, life: 2, under: true, seed: rnd(0, 3) }); K.fx(FX.ring, { x, y: 0.08, z, r: r * 1.15, life: 0.45, dark: 0.4 }); K.fx(FX.dust, { x, y: 0.5, z, r: r * 0.7, asp: 0.6, life: 0.9, col: [0.05, 0.05, 0.06], dark: 1 }); K.hit(x, z, r * 0.9, { lift: 10 * f, push: 6 }); K.shake(0.5); }
        if (cut !== 'back') K.fx(FX.slash, { x: r * 0.5, y: K.H * 0.55, z: (r / deep()) * 0.42, r: r * 0.8, yaw: 1.25, tilt: 0.16, life: 0.34, dark: 0.7, power: 0.7, vz: (r / deep()) * 1.5, grow: 0.8 }); // 奥の列へ抜ける刃
        face(K, cut === 'thrust' ? L * 0.7 : r, cut === 'slam' ? 1.1 : cut === 'around' ? 0.8 : 1); if (i === last && cut !== 'back') { flying(K, r); ghosts(K, r); tell(K, how, r); adorn(K, r); adornSwing(K, sim.save.gains, ++blows, r, () => cry('knell')); } cry(cut === 'slam' ? 'slam' : 'swing');
      });
    });
  };

  /* ── 技 ── */
  const cd: number[][] = FORMS.map((f) => f.skills.map((_, j) => 1 + j * 1.4));
  let heavy = 0, backWait = 2, onCast: (k: number, j: number) => void = () => {};
  const ct = (k: number, j: number) => { const l = sim.save.best[k][j]; return FORMS[k].skills[j].ct * (0.55 + 0.45 / (1 + l / 14)) * (k < shown ? 2.6 : 1.9); };
  /** 技と技のあいだ。続けて出すと目が慣れるので、間に剣を挟む */ let breath = 0; const GAP = 4.2, GAP_HEAVY = 7;
  /** まとめて薙いだ数。大きな技のあとの少しの間だけ数えて、連鎖の魂に換える（sim.reap） */ let chain = { n: 0, t: 0 };
  const wide = (k: number, j: number) => 1 + 0.17 * Math.min(4, mark(sim.save.best[k][j])) + 0.12 * Math.min(1, Math.log10(1 + sim.save.best[k][j]));
  const cast = (k: number, j: number, silent: boolean) => { const id = FORMS[k].skills[j].id, m = Math.min(4, mark(sim.save.best[k][j])), K1 = kitOf(k, silent ? 0.62 : 1.05, silent, undefined, undefined, silent ? 1 : HEAVY.has(id) ? 6 : 3), K2 = k < 2 ? K1.as({ col: TEMPERED[m] }) : K1; SKILLS[id](K2, m, wide(k, j)); if (!silent) blaze = Math.max(blaze, HEAVY.has(id) ? 1 : 0.4); if (!silent && m) garnish(K2, m); cd[k][j] = ct(k, j); if (HEAVY.has(id)) heavy = 3; if (!silent) { if (boss?.i === KING && k === SELF) { echo = j; boss.next = Math.min(boss.next, 1.7); } breath = HEAVY.has(id) ? GAP_HEAVY : GAP; chain = { n: 0, t: 2.4 }; onCast(k, j); cry('cast', id); } };
  /** 技の節目のぶんの、共通の飾り。1 足もとの紋 / 2 背の光 / 3 炎の柱が囲む / 4 画面が裏返る */
  const garnish = (K: Kit, m: number) => {
    K.fx(FX.sigil, { y: 0.05, r: K.H * (1.3 + m * 0.35), life: 0.9, under: true, power: 0.6 + m * 0.15 }); if (m > 1) K.fx(FX.rays, { y: K.H * 1.1, z: 0.8, r: K.H * (1.8 + m * 0.5), tilt: 1.57, life: 0.7, power: 0.5, dark: 0 });
    if (m > 2) for (let i = 0; i < 5; i++) K.wait(0.15 + i * 0.07, () => { const a = -0.3 + i * 0.42, d = K.R * 0.95, x = C(a) * d, z = Math.max(0.3, S(a) * d); K.fx(FX.pillar, { x, y: K.H * 1.6, z, r: K.H * 0.42, asp: 3.2, life: 0.5 }); K.hit(x, z, K.R * 0.28, { lift: 11 }); }); if (m > 3) K.wait(0.5, () => { K.ink(0.8); K.stop(0.06); K.fx(FX.ring, { y: K.H, r: K.R * 2.2, life: 0.7, power: 1.3 }); });
  };
  /** いちばん新しい段は構えて放つ。前の段の技は、少し弱い光で、体の動きと関係なく重なる */
  const choose = () => {
    if (breath > 0) return null;
    let best: [number, number] | null = null, low = 0;
    for (let k = shown; k >= Math.max(0, shown - 1); k--) for (let j = 0; j < 5; j++) if (sim.save.best[k][j] && cd[k][j] <= 0 && !(heavy > 0 && HEAVY.has(FORMS[k].skills[j].id)) && cd[k][j] < low + (k === shown ? 0.001 : -4)) { low = cd[k][j]; best = [k, j]; }
    return best;
  };
  const chorus = () => { const l: [number, number][] = []; for (let k = 0; k < shown; k++) for (let j = 0; j < 5; j++) if (sim.save.best[k][j] && cd[k][j] <= 0 && !HEAVY.has(FORMS[k].skills[j].id)) l.push([k, j]); if (l.length) cast(...l[Math.floor(rnd(0, l.length))], true); };

  /* ── 必殺技（ults.ts）。溜めて、帯を走らせ、薙いだ数をまとめて魂に換える ── */
  let strikeNow: { k: number; t: number; lead: number; all: number; kills: number } | null = null, onUlt: (k: number, /** 帯を出している秒 */ sec: number) => void = () => {};
  const ult = (k: number) => {
    const U = ULTRA[k], all = U.lead + U.len, K = kitOf(k, 1.15, false, COLORS[k][0], COLORS[k][1], 50), big = Math.min(1, k / 6), far = k > 1 ? 1.4 : k ? 1.15 : 1; /* 引くほど、群れは粒になる。技の大きさも、同じだけ広げる */ if (scripted || strikeNow) return;
    later = later.filter((l) => l.t <= 0); pulls = []; chain = { n: 0, t: 0 }; habitNow = -1; strikeNow = { k, t: 0, lead: U.lead, all, kills: 0 }; aweKind = aweKind === MEET ? aweKind : -1; surge.t = 0;
    const hold = (u: number) => { const q = u * U.lead; return U.hold[0](U.hold[1] * Math.min(1, q / 0.3)); }, base = kitOf(k, 1, false);
    act = { f: (u) => { const t = u * all; return t < U.lead ? hold(t / U.lead) : U.act[0](Math.min(1, U.hold[1] + ((t - U.lead) / U.act[1]) * (1 - U.hold[1]))); }, t: 0, len: all, hop: 0, walk: 0 };
    if (!calm) cine = { t: 0, len: all, cuts: U.shots.map(([at, v, snap]): Cut => [Math.max(0, (at + U.lead) / all), at < 0 ? (shown > 5 ? { ...v, d: v.d * 1.1 } : v) : { ...v, d: v.d * far }, snap]), i: -1 };
    charge(base, big, U.lead); cry('gather'); K.wait(U.lead - 0.34, () => cry('tide')); K.wait(U.lead - 1.22, () => onUlt(k, 1.24));
    K.wait(U.lead, () => { blaze = 0; flare = 1.2; cry('cast', FORMS[k].skills[4].id); U.play(K, W[3] * far); });
  };
  /** 必殺技の進み。溜めの間は、体の気を噴き上げ続ける */
  const striking = (dt: number) => {
    breath = Math.max(breath, strikeNow ? 2.5 : 0); if ((chain.t -= dt) <= 0 && chain.t > -dt * 1.5 && chain.n >= (shown ? 14 : 3)) sim.reap(chain.n, false);
    const u = strikeNow; if (!u) return; u.t += dt; if (scripted) { strikeNow = null; return; } if (u.t < u.lead) { blaze = Math.max(blaze, Math.min(1, u.t / 0.25)); flare = Math.max(flare, 0.4 + 0.8 * (u.t / u.lead)); }
    if (u.t >= u.all + AFTER) { strikeNow = null; sim.reap(u.kills, true); }
  };

  /* ── 大きな相手 ── */
  let boss: { i: number; t: number; x: number; z: number; s: number; full: number; flash: number; gone: number; broken: number; next: number; /** 押し返して、去っていく */ away: number; /** 倒れてから、主人公が進んだ距離 */ left: number; /** 斬られて2つになり、ずれていく（gpu.wgsl の bossF） */ slip?: number } | null = null;
  const come = (i: number) => { const b = BOSSES[i]; boss = { i, t: 0, x: 0, z: 0, s: 1, full: i === KING ? W[3] * 0.95 : Math.min(b.size * W[4] * 1.35, W[3] * 0.62), flash: 1, gone: 0, broken: 0, next: 2, away: 0, left: 0 }; void beast.draw(i, 0, `rgb(${HUE[shown]})`).then(() => { if (boss?.i === i) R.boss(beast.canvas); }); beast.want(i + 1 < BOSSES.length ? i + 1 : i); const K = kitOf(shown, 1, false); K.still(0.9); K.dim(0.5, 1.2); K.shake(1); K.fx(FX.ring, { x: W[2] * 0.8, y: 0.1, z: 2, r: W[2] * 1.6, life: 1 }); ward('flee', 3); /* 群れの方が、先に逃げ出す */ cry('boss'); };
  /* ── 最後の相手は、主人公と同じ技・同じ必殺技を、向かい合わせに使う ── */
  const KING = BOSSES.length - 1, SELF = FORMS.length - 1; let onKing: (sec: number) => void = () => {}, echo = 0, /** 敗れる場面の、残り秒 */ losing = 0;
  /** 左右を裏返した道具。相手の足もとから、こちらへ向けて放つ。群れには当てず、体も動かさない */
  const mirrored = (K: Kit, bx: number): Kit => ({
    ...K, act() {}, hit() {}, line() {}, pull() {}, as: (o) => mirrored(K.as(o), bx),
    fx: (kind, o) => K.fx(kind, { ...o, x: bx - (o.x ?? 0), vx: -(o.vx ?? 0), roll: -(o.roll ?? 0), yaw: Math.PI - (o.yaw ?? 0), ...(o.to ? { to: [bx - o.to[0], o.to[1], o.to[2]] as [number, number, number] } : {}) }),
    spray: (kind, n, o) => K.spray(kind, n, { ...o, x: bx - (o.x ?? 0), vx: -(o.vx ?? 0) }), light: (x, z, r, p, life, c) => K.light(bx - x, z, r, p, life, c), warp: (x, y, z, r, k, life) => K.warp(bx - x, y, z, r, k, life),
  });
  /** 直前に主人公が放ったのと同じ技を、返してくる */
  const answer = (b: { x: number }) => { const j = echo % 5, id = FORMS[SELF].skills[j].id; echo++; flare = Math.max(flare, 0.4); SKILLS[id](mirrored(kitOf(SELF, 0.95, false), b.x), 1, 1); cry('cast', id); };
  /** 敗れる。相手の必殺技は、主人公と同じもの。帯が走り、夜がめくれ、膝をつく */
  const beaten = () => {
    if (!boss || boss.gone) return; const b = boss, LEAD = 1.3, U = ULTRA[SELF], T = LEAD + 2.05, K = kitOf(SELF, 1.15, false), M = mirrored(K, b.x), all = LEAD + U.len + 1.2; later = []; strikeNow = null; chain = { n: 0, t: 0 }; scripted = all; losing = all; aweKind = -1; ward('flee', all);
    act = { f: () => guard(0.4, shown, 0, true), t: 0, len: T, hop: 0, walk: 0 }; if (!calm) cine = { t: 0, len: all, cuts: [[0, s0(1.3, 0.12, -0.05, 0.12, 0.03, -0.46), true], [LEAD / all, s0(2.1, 0.2, -0.05, 0.22, 0, -0.42), true], [T / all, s0(1.12, 0.1, -0.06, 0.36, 0.05, -0.52), true], [(T + 0.4) / all, s0(1.26, 0.12, -0.05, 0.3, 0.02, -0.48), false]], i: -1 };
    charge(mirrored(kitOf(SELF, 1, false), b.x), 1, LEAD); cry('gather'); onKing(LEAD - 0.06); K.wait(LEAD, () => { cry('cast', FORMS[SELF].skills[4].id); U.play(M, W[3] * 1.4); });
    K.wait(T, () => { const low = track([[0, {}], [0.08, KNEEL], [0.75, KNEEL], [1, {}]], gait(0.6, shown, 0)); act = { f: low, t: 0, len: all - T, hop: 0, walk: -2.5 }; blaze = 0; flare = 0; K.fx(FX.crack, { r: K.H * 3.4, life: 3, under: true, seed: 1 }); K.spray(1, 200, { y: K.H, vx: -9, up: 7, out: 4, life: 1 }); cry('slam'); cry('break'); });
    K.wait(all - 1, () => { b.away = 0.001; });
  };
  /* ── 死と目覚め（rouse.ts）。話のすぐあと、大きな相手に殺され（slay → doom）、憎しみで目を覚ます（wake）。最初の夜の終わりにも敗れて死に（doom）、呪いに起こされて、ひと太刀で斬る（rise）。途中の暗い画面と言葉は、合図（onRouse）を受けた awake.ts が出す ── */
  let onRouse: (beat: Beat) => void = () => {}, /** 体が倒れている割合・宙に浮いている高さと、寄せる先 */ prone = { now: 0, to: 0, v: 4 }, lift0 = { now: 0, to: 0 };
  const hush = (T: number, cuts: Cut[]) => { act = null; cine = calm ? null : { t: 0, len: T, cuts, i: -1 }; scripted = T; later = []; strikeNow = null; chain = { n: 0, t: 0 }; aweKind = -1; habitNow = -1; blaze = flare = 0; lull = 999; ward('gone', T); };
  const slay = () => {
    const T = 2.6; hero.rest(); hush(T + 1, []); come(0); hand = { k: 'gone', t: 99 }; glare = 0; prone.now = prone.to = 0; const b0 = boss!, base = guard(0.4, shown, 0, true); act = { f: track([[0, { ...LOOSE, headR: [0.3, 0, 0] }], [0.4, { ...LOOSE, headR: [0.1, 0, 0] }], [0.62, {}], [1, {}]], base), t: 0, len: T + 1, hop: 0, walk: 0 }; b0.next = 99;
    if (!calm) cine = { t: 0, len: T, cuts: [[0, s0(1.7, 0.06, -0.1, 0.4, 0, -0.62), true], [0.03, s0(1.45, 0.06, -0.1, 0.36, 0, -0.6), false]], i: -1 }; later.push({ t: T, f: doom });
  };
  /** 目が覚める。相手はもういない。集まってきた魂の中で、体を起こし、自分の手を見る */
  const wake = () => {
    const U = WOKEN, T = U.end, K = kitOf(shown, 1.1, false), base = gait(0.6, shown, 0), H = K.H; hush(T + 30, []); if (!calm) cine = { t: 0, len: T, cuts: WOKEN_CUTS, i: -1 }; grey.t = dim.t = 0; still.t = 0; shake = 0; live = []; boss = null; prone.now = prone.to = 1; hand = { k: 'gone', t: T + 9 };
    act = { f: track([[0, LIMP], [(U.kneel - 0.01) / T, LIMP], [U.kneel / T, { ...KNEEL, headR: [0.9, 0, 0] }], [(U.stand - 0.3) / T, { ...KNEEL, headR: [0.6, 0, 0] }], [(U.stand + 1.1) / T, { ...LOOSE, headR: [0.4, 0, 0] }], [(U.hand - 0.1) / T, { ...LOOSE, headR: [0.2, 0, 0] }], [(U.hand + 0.9) / T, HAND], [(T - 1) / T, HAND], [1, { ...LOOSE, chestR: [0.32, 0, 0], headR: [0.72, 0, 0] }]], base), t: 0, len: T + 30, hop: 0, walk: 0 }; const pose0 = act.f; act.f = (u) => pose0(Math.min(1, (u * (T + 30)) / T));
    K.dim(0.55, U.kneel); seep(K, U.stand + 0.6); cry('gather'); K.wait(U.kneel, () => { prone.now = prone.to = 0; glare = 0.8; hero.glint(4); K.shake(0.4); K.fx(FX.dust, { y: 0.2, r: H, asp: 0.5, life: 1.6, col: [0.06, 0.06, 0.07], dark: 1, grow: 0.5 }); cry('mind', '1'); });
    K.wait(U.stand, () => cry('breath')); K.wait(U.hand, () => { glare = 0; onRouse('hush'); }); K.wait(T, () => onRouse('woke'));
  };
  const doom = () => {
    hero.rest(); const F = FALLEN, T = F.dark, K = kitOf(shown, 1.1, false), base = guard(0.4, shown, 0, true), b = boss; hush(T + 30, []); /* 暗い画面が明けるまで、このまま */ cine = calm ? null : { t: 0, len: T, cuts: FALLEN_CUTS, i: -1 }; for (const l of live) l.t = Math.max(l.t, 0.8);
    const hurl = parry(shown, false), x = () => b?.x ?? W[4] * 4, size = b?.full ?? W[4] * 4, f = track([[0, {}], [(F.broke - 0.1) / T, {}], [(F.broke + 0.25) / T, KNEEL], [(F.blow - 0.05) / T, { ...KNEEL, headR: [-0.3, 0, 0] }], [(F.blow + 0.12) / T, { ...AWAKE, chestR: [-0.5, 0, 0], headR: [-0.7, 0, 0] }], [(F.down + 0.4) / T, LIMP], [1, LIMP]], base);
    act = { f: (u) => { const t = u * (T + 30) - F.hit; return t > 0 && t < 0.7 ? hurl(t / 1.4) : f(Math.min(1, (u * (T + 30)) / T)); }, t: 0, len: T + 30, hop: 0, walk: 0 };
    K.wait(F.hit, () => { if (b) b.flash = 1; blow(K, x(), size, false); if (act) act.walk = -5; cry('slam'); cry('clang'); }); K.wait(F.hit + 0.5, () => { if (act) act.walk = 0; });
    K.wait(F.broke, () => { if (b) b.flash = 1; blow(K, x(), size, false); shatter(K); if (act) act.walk = -6; cry('break'); }); K.wait(F.broke + 0.35, () => { if (act) act.walk = 0; });
    K.wait(F.raise, () => { if (b) b.flash = 1; const X = K.as({ col: [2.2, 0.16, 0.06] }); K.still(F.blow - F.raise); K.dim(0.6, F.blow - F.raise); X.fx(FX.sigil, { y: 0.05, r: W[4] * 3, life: 1.5, under: true }); X.fx(FX.rays, { x: x(), y: size * 0.7, z: 1, r: size, tilt: 1.57, life: 1.5, power: 0.7 }); for (let i = 0; i < 8; i++) K.wait(i * 0.16, () => { K.spray(4, 90, { x: x(), y: size * 0.7, area: size, life: 0.8, col: [2, 0.2, 0.1] }); K.shake(0.08 + i * 0.05); }); cry('gather'); });
    K.wait(F.blow, () => { onRouse('silent'); blow(K, x(), size, true); cry('slam'); cry('fall'); if (act) act.walk = -5; }); K.wait(F.blow + 0.22, () => { prone.to = 1; prone.v = 9; }); K.wait(F.blow + 0.3, () => { if (act) act.walk = 0; K.shake(0.8); K.fx(FX.dust, { y: 0.2, r: W[4] * 1.6, asp: 0.5, life: 2, col: [0.06, 0.06, 0.07], dark: 1, grow: 0.5 }); cry('slam'); });
    K.wait(F.down, () => { K.grey(1, 40); K.dim(0.45, 40); onRouse('limp'); }); K.wait(T, () => onRouse('dark'));
  };
  /** 起き上がる。暗い画面が明けるのと同時に、awake.ts が呼ぶ */
  const rise = () => {
    const R0 = RISEN, T = R0.end, K = kitOf(shown, 1.15, false), base = gait(0.6, shown, 0), H = K.H; hush(T + 30, []); cine = calm ? null : { t: 0, len: T, cuts: RISEN_CUTS, i: -1 }; grey.t = dim.t = 0; prone.now = prone.to = 1; live = []; if (!boss) come(0); const b = boss!, size = b.full; b.t = 9; still.t = 0; shake = 0;
    const go = CASTING.shukuchi, set = (t: number) => go(0.2 * Math.min(1, t / 0.3)), rest = track([[0, LIMP], [(R0.stand - 1) / T, LIMP], [(R0.stand + 0.3) / T, HUNG], [(R0.eye - 0.05) / T, HUNG], [(R0.eye + 0.15) / T, { ...AWAKE, headR: [-0.25, 0, 0] }], [R0.gather / T, AWAKE], [(R0.slash + 1.95) / T, { ...LOOSE, headR: [0.2, 0, 0] }], [(R0.still + 1) / T, LOOSE], [(R0.hand - 0.4) / T, LOOSE], [(R0.hand + 0.5) / T, HAND], [(T - 0.6) / T, HAND], [1, HAND]], base);
    act = { f: (u) => { const t = u * (T + 30); return t > R0.gather && t < R0.slash ? set(t - R0.gather) : t >= R0.slash && t < R0.slash + 1.9 ? go(0.2 + ((t - R0.slash) / 1.9) * 0.8) : rest(Math.min(1, t / T)); }, t: 0, len: T + 30, hop: 0, walk: 0 };
    shroud(K, R0.gather - 0.2, R0.stand); cry('gather'); K.wait(R0.stand - 1.6, () => cry('tide', '3')); K.wait(R0.stand - 0.5, () => { /* カメラが切り替わると、もう吊り上げられている */ prone.now = prone.to = 0; lift0.now = 0.34; lift0.to = 0.55; });
    K.wait(R0.stand + 0.5, () => { lift0.to = 0; }); K.wait(R0.eye, () => { glare = 1; hero.glint(4); unseal(K); cry('mind', '1'); });
    K.wait(R0.gather, () => { charge(kitOf(0, 1.1, false, [0.34, 0.012, 0.012], [0.2, 0.006, 0.01]), 0.8, R0.slash - R0.gather); cry('gather'); }); K.wait(R0.gather + 0.3, () => onRouse('cut'));
    K.wait(R0.slash, () => { blaze = 0; cry('cast', 'senjin'); sever(K, b.x, size, R0.split - R0.slash); });
    K.wait(R0.split, () => { b.slip = 0.001; b.flash = 1; cry('break'); cry('fall'); }); K.wait(R0.drop, () => { K.shake(1.3); K.fx(FX.crack, { x: b.x, r: size, life: 6, under: true, seed: 2 }); K.fx(FX.dust, { x: b.x, y: 0.4, r: size * 0.9, asp: 0.5, life: 2.4, col: [0.05, 0.05, 0.06], dark: 1, grow: 0.4 }); cry('slam'); b.gone = 0.001; drink(K, b.x, size, 3.4); });
    K.wait(R0.still, () => { K.still(T - R0.still); onRouse('hush'); }); K.wait(R0.hand, () => { flare = 0.5; hero.glint(4); K.fx(FX.ring, { y: H, r: H * 1.6, life: 1.2, power: 0.5 }); }); K.wait(T, () => onRouse('learn'));
  };
  /** 1体だけが来る。目が光り、気が弾けて、夜がもう一度始まる */
  const hunt = () => {
    const U = HUNT, T = U.end, K = kitOf(shown, 1.2, false), base = gait(0.6, shown, 0); hush(T, HUNT_CUTS); boss = null; lone = true; glare = 0.6; hand = { k: 'part', t: 0 };
    act = { f: track([[0, { ...LOOSE, headR: [0.4, 0, 0] }], [(U.look - 0.1) / T, { ...LOOSE, headR: [0.4, 0, 0] }], [(U.look + 0.7) / T, { ...LOOSE, headR: [-0.05, 0, 0] }], [(U.burst - 0.25) / T, { ...LOOSE, chestR: [0.25, 0, 0], headR: [0.1, 0, 0] }], [(U.burst + 0.1) / T, { ...AWAKE, chestR: [-0.36, 0, 0], headR: [-0.55, 0, 0] }], [(U.flood - 0.4) / T, { ...AWAKE, headR: [-0.1, 0, 0] }], [1, {}]], base), t: 0, len: T, hop: 0, walk: 0 };
    K.dim(0.35, U.burst); for (let i = 0; i < 7; i++) K.wait(0.4 + i * 0.75, () => cry('tread', String(i % 3))); K.wait(U.look, () => cry('breath'));
    K.wait(U.glare, () => { glare = 1.6; hero.glint(4); K.light(0, 0, K.H * 2, 1.2, 1.6, [1.7, 0.06, 0.05]); K.dim(0.85, U.burst - U.glare); cry('mind', '2'); }); for (let i = 0; i < 16; i++) K.wait(U.glare + i * 0.1, () => { hero.glint(4); K.shake(0.03 + i * 0.03); K.spray(4, 20 + i * 12, { y: K.H, area: K.H * 3, life: 0.8, col: [1.6, 0.07, 0.05] }); });
    K.wait(U.burst, () => { shown = 1; const N = kitOf(0, 1.2, false); burst(N, W[2] * 1.6); blaze = 1; flare = 1.4; open = 0; openV = 9; white = 0.6; hero.glint(4); N.hit(0, 0, W[2] * 6, { lift: 13, push: 15, power: 99 }); lone = false; cry('tide', '7'); cry('break'); cry('rebirth'); onRouse('burst'); });
    K.wait(U.burst + 0.1, () => { for (let i = 0; i < 24; i++) K.wait(i * 0.08, () => { blaze = Math.max(blaze, 1 - i / 26); }); }); K.wait(U.flood, () => { lull = 0; swell(3); hand.t = 0; onRouse('flood'); }); K.wait(T - 0.05, () => { glare = 0; onRouse('done'); });
  };
  /** 押し返された。腕のひと薙ぎで主人公が後ろへ滑り、相手は霧の中へ戻っていく */
  const repel = () => {
    if (!boss || boss.gone) return; const b = boss, K = kitOf(shown, 1.1, false), c: RGB = [2.2, 0.16, 0.06], X = K.as({ col: c }), hurl = parry(shown, false), back = guard(0.4, shown, 0, true); b.away = 0.001; b.flash = 1;
    act = { f: (u) => (u < 0.3 ? hurl(u / 0.3 * 0.5) : back), t: 0, len: 1.7, hop: 0, walk: -5.5 }; K.stop(0.14); K.shake(1.5); K.ink(0.8); K.warp(0, K.H, 0, 1.1, 1.5, 0.6); K.dim(0.5, 1.4);
    X.fx(FX.slash, { x: b.x * 0.4, y: K.H, z: 0.4, r: b.s * 0.8, yaw: Math.PI + 0.3, tilt: 0.5, life: 0.5, dark: 0.9, power: 1.3 }); X.fx(FX.ring, { x: K.H, y: 0.08, r: K.H * 5, life: 0.7, power: 1.2 }); X.fx(FX.spark, { x: K.H * 0.6, y: K.H, r: K.H * 2.6, life: 0.3 }); K.fx(FX.crack, { x: K.H, r: K.H * 2.6, life: 2.6, under: true, seed: 1 });
    for (let i = 0; i < 6; i++) K.wait(i * 0.14, () => { K.fx(FX.dust, { x: K.H * 0.5, y: 0.25, r: K.H * 0.9, asp: 0.45, life: 0.9, vx: K.H, col: [0.05, 0.05, 0.06], dark: 1, grow: 0.7 }); K.spray(1, 26, { x: K.H * 0.4, y: 0.08, vx: 5, up: 4, out: 2, life: 0.5 }); }); cry('slam'); cry('break');
  };
  const fall = () => {
    if (!boss) return; const b = boss, K = kitOf(shown, 1.2, false), y = b.s * 0.55; b.gone = 0.001;
    K.ink(1); K.stop(0.16); K.split(-0.7, 0.03, 0.5); K.shake(1.6); K.warp(b.x, y, b.z, 1.2, 1.6); K.fx(FX.cut, { x: b.x + b.s, y: b.s * 1.2, z: b.z, to: [b.x - b.s, 0, b.z], r: W[4] * 1.2, life: 0.9, power: 1.4, dark: 0.6 });
    K.fx(FX.blast, { x: b.x, y, z: b.z, r: b.s * 0.7, life: 1.1 }); K.fx(FX.rays, { x: b.x, y, z: b.z, r: b.s * 1.3, tilt: 1.57, life: 1.2 }); K.fx(FX.ring, { x: b.x, y: 0.1, z: b.z, r: b.s * 2, life: 0.9 }); K.hit(b.x, b.z, W[2] * 1.6, { lift: 12, push: 13 });
    for (let j = 0; j < 7; j++) K.wait(j * 0.12, () => K.spray(0, 150, { x: b.x, y: y * rnd(0.4, 1.5), z: b.z, area: b.s * 0.35, out: 4, up: 6, life: 2 })); K.light(b.x, b.z, b.s * 2, 3, 1); cry('fall');
  };

  /* ── 転生。はじめに戦いを止めて静まり、そのあと姿が変わる。姿がはじめて変わるときは、いままでの姿を最初から順にたどって立ち上がる。月は、姿が変わる瞬間まで真上にとどまり、そこで落ちる ── */
  let zenith = false, was = -1; // was: たどっている昔の姿が、いまのどれだけ手前か（0 が最初の姿。-1 はいまの姿）
  /** 昔の姿に戻す。体に増えた飾りも、そのころの数に減らす。-1 でいまの姿 */
  const recall = (i: number) => { look = i; was = i < 0 ? -1 : shown ? i / shown : 1; };
  const then = (g: Grain): Grain => (was < 0 ? g : { ...g, form: look, lv: g.lv.map((v) => Math.floor(v * was)), arts: Math.floor(g.arts * was), cards: Math.floor(g.cards * was), craft: Math.floor(g.craft * was), nights: Math.floor(g.nights * was), learned: Math.floor(g.learned * was) });
  /** いま溜めているもの。体の中のものが、流れになって外へ出ている */
  /** 寄りすぎて、兜が画面の外へ出ないようにする。翼や尾のある姿は、さらに引く */
  const framed = (s: Shot): Shot => { const d = Math.max(0.72, s.d) * (shown > 5 ? 1.3 : shown > 1 ? 1.12 : 1); return { ...s, d, foot: d < 0.95 ? Math.min(-0.62, s.foot) : s.foot }; };
  let throe: { d: Throe; t: number; lead: number; G: number; k: number; col: RGB; sub: RGB } | null = null, spill = 0, forced = -1;
  const end = (layer: number, form: number, first: boolean, over: number) => {
    const n = shown + 1, L = leadOf(n), { lead, body, swap } = spanOf(shown, first, -1, calm), all = lead + body, night = sim.save.night, rise = ascend(shown, 0.6), base = gait(0.6, shown, 0), d = calm ? null : forced >= 0 ? throeAt(forced) : throeOf(layer, night, first), held = d && throePose(d, shown), G = body * swap, look0 = first ? KNEEL : [AWAKE, KNEEL, LOOSE, AWAKE][night % 4];
    const calmly = track(first ? [[0, {}], [0.9 / lead, KNEEL], [L.from / lead, { ...KNEEL, headR: [0.75, 0, 0] }], [(L.from + n * L.step) / lead, { ...AWAKE, headR: [-0.3, 0, 0] }], [1, AWAKE]] : [[0, {}], [0.4, look0], [1, look0]], base);
    later = []; for (const l of live) l.t = Math.max(l.t, 0.8); zenith = true; scripted = all; act = { f: (u) => { const t = u * all; return t < lead ? calmly(t / lead) : held && t - lead < G ? held((t - lead) / G) : rise((t - lead) / body); }, t: 0, len: all, hop: 0 }; boss = null; recall(-1); cine = { t: 0, len: all, cuts: withLead(d ? [...d.cuts.map((c): Cut => [c[0] * swap, framed(c[1]), c[2]]), ...cutsOf(layer, night, first).filter((c) => c[0] >= 0.55).map((c, i): Cut => [i ? Math.max(c[0], swap + 0.12) : swap - 0.02, { ...c[1], d: Math.max(1.12, c[1].d), foot: Math.max(-0.48, c[1].foot) }, c[2]])] : cutsOf(layer, night, first), lead, body, night, first, L.from, shown > 5), i: -1 };
    { const w = d ? THROE_WARD[throeIndex(d)] : FIRST_WARD[layer], k = first ? FIRST_WARD[layer] : w, sec = (first ? lead + G + 6 : all - 0.4); if (k === 'gale' && first) { ward('part', lead); later.push({ t: lead - 0.2, f: () => ward('gale', sec - lead) }); } else ward(k, sec); } // 終わり方の言葉と溜め方に合わせて、群れを払う
    const Q = kitOf(shown, 1, false); Q.still(lead + 0.1); Q.dim(first ? 0.42 : 0.3, lead); cry('breath'); if (!first) { Q.stop(0.14); Q.shake(0.9); } Q.light(0, 0, Q.H * 5, 0.8, lead, [0.75, 0.9, 1.25]); // 月の光だけが当たる
    if (first) { for (let i = 0; i < n; i++) Q.wait(L.from + i * L.step, () => { const q = kitOf(i, 0.8, false); recall(i); flare = 0.5; white = Math.max(white, 0.03); cry('past', String(i)); q.shake(0.25); q.fx(FX.ring, { y: 0.08, r: q.H * 3, life: 0.9, power: 0.7, under: true }); q.spray(3, 60, { y: q.H * 0.8, area: q.H * 0.8, up: 3, life: 1.8 }); }); }
    else if (shown) Q.wait(0.62, () => { recall(night % shown); white = Math.max(white, 0.1); cry('past', String(look)); Q.wait(0.42, () => recall(-1)); }); // 昔の姿が、一瞬だけ重なる
    Q.wait(lead, () => { recall(-1); turnOver(layer, form, first, body, G, over, d, throe); });
    const pair = [COLORS[shown][0], COLORS[(layer + night) % 11][1], COLORS[(shown + 5) % 11][0]][night % 3], force = Math.min(1.7, 0.85 + shown * 0.035 + (over - 1) * 0.1) * (first ? 1.15 : 1);
    throe = d && { d, t: 0, lead, G, k: force, col: COLORS[Math.min(10, layer + 1)][0], sub: pair };
  };
  const turnOver = (layer: number, form: number, first: boolean, T: number, swap: number, over: number, d: Throe | null, now: typeof throe) => {
    const K = d && now ? kitOf(Math.min(10, layer), 1.2, false, now.col, now.sub) : kitOf(Math.min(10, layer), 1.2, false), night = sim.save.night; cry('gather'); cry(first ? 'rebirth' : 'turn');
    K.still(T * 0.8); K.dim(0.5, T * 0.6);
    const seq: (() => void)[] = [
      () => { for (let i = 0; i < 9; i++) K.wait(i * 0.12, () => K.spray(0, 130, { y: 0.6, x: W[2] * 0.6, z: 1.5, area: W[2] * 1.4, up: 5, life: 2.2 })); },
      () => { K.wait(swap - 0.5, () => K.fx(FX.cut, { x: -2, y: K.H * 0.9, z: 0, to: [W[2] * 2, K.H, 2], r: K.H, life: 1.1, dark: 0.8 })); K.grey(1, swap); },
      () => { for (let i = 0; i < 4; i++) K.wait(i * swap * 0.24, () => { K.fx(FX.ring, { y: K.H * 0.9, r: W[2] * (1 + i * 0.3), life: 0.7, tilt: 0.1 }); K.fx(FX.sigil, { y: 0.05, r: K.H * (1.4 + i * 0.5), life: 1.4, under: true }); K.shake(0.5); }); },
      () => { for (let i = 0; i < 3; i++) K.fx(FX.twin, { asp: -1.5, x: -0.4, y: K.H, z: 0.2 + i * 0.3, r: K.H * 1.1, life: T * 0.9, vx: -W[2] * 0.22 * (i + 1), dark: 1, delay: i * 0.2 }); },
      () => { K.float(T); for (let i = 0; i < 12; i++) K.fx(FX.art, { x: W[2] * rnd(-0.2, 1.8), y: K.H * rnd(1, 2.4), z: W[2] * rnd(0.3, 1.2), r: K.H * rnd(0.8, 1.8), seed: i % 3 ? DECAL.pillar : DECAL.gate, life: T * 0.9, vy: -K.H * 1.3, dark: 1, delay: i * 0.05 }); K.shake(1); K.wait(0.5, () => K.shake(1)); },
      () => { K.spray(2, 420, { y: K.H, area: K.H, out: W[2] * 0.8, up: 8, life: 3.5 }); for (const s of [0, Math.PI]) K.fx(FX.art, { x: s ? -K.H * 1.7 : K.H * 1.7, y: K.H * 2.2, z: 0.4, r: K.H * 2, seed: DECAL.wing, roll: s ? 1.4 : 0, life: T * 0.9, dark: 0.8 }); },
      () => { K.fx(FX.eclipse, { x: W[2] * 0.5, y: K.H * 3.4, z: W[2] * 0.5, r: K.H * 4, life: T, power: 1.3 }); K.dim(0.95, T * 0.7); },
      () => { for (let i = 0; i < 26; i++) { const a = rnd(-0.2, 1.4), d = rnd(0.2, 1.6) * W[2], x = C(a) * d, z = S(a) * d; K.wait(i * swap * 0.034, () => { K.fx(FX.beam, { x: x + K.H * 4, y: K.H * 7, z: z + 2, to: [x, 0, z], r: K.H * 0.4, life: 0.5 }); K.fx(FX.ring, { x, y: 0.1, z, r: K.H * 2, life: 0.4, delay: 0.14 }); K.shake(0.4); }); } },
      () => { K.fx(FX.hole, { x: 0, y: K.H * 1.2, z: 0.6, r: K.H * 3.2, life: T * 0.8, power: 1.3 }); K.warp(0, K.H, 0, 0.3, -1, swap); K.pull(0, 0, 200, -40, swap); for (let i = 0; i < 10; i++) K.wait(i * swap * 0.09, () => K.spray(4, 160, { y: K.H, area: W[2] * 2, life: 1.6 })); },
      () => { K.grey(1, T * 0.8); K.dim(1, T * 0.6); K.fx(FX.pit, { y: K.H * 1.2, z: 0.4, r: K.H * 2.6, tilt: 1.57, life: T * 0.8, power: 1.4 }); },
    ];
    if (!d || (d.swell < 1 && (first || night % 3 === 0))) seq[layer]?.();
    if (d && now) { d.draw(K, swap, W[2], now.k); if (d.quake[1]) for (let t = 0; t < swap; t += 0.09) K.wait(t, () => K.shake(d.quake[0] + (d.quake[1] - d.quake[0]) * (t / swap) ** 2)); }
    // 呪いに呼ばれて、散った魂が四方から体へ戻ってくる
    for (let i = 0; i < 9; i++) K.wait(swap * (0.3 + i * 0.07), () => K.spray(4, 40 + i * 14, { y: K.H, area: W[2] * (2 - i * 0.1), life: 1.2, col: gem.map((v) => v * 0.9) as RGB }));
    // 溜め。光が体へ吸い込まれ、足もとの紋が重なり、画面が震えていく
    if (!d) for (let i = 0; i < (first ? 14 : 5); i++) K.wait((i / (first ? 14 : 5)) * swap * 0.92, () => { const u = i / (first ? 14 : 5); K.spray(4, 60 + 160 * u, { y: K.H, area: W[2] * (1.8 - u), life: 1.1, col: K.col }); K.fx(FX.ring, { y: K.H * (0.3 + u), r: W[2] * (1.6 - u * 1.3), life: 0.5, tilt: u * 0.6, power: 0.5 + u, dark: 0.4 }); K.shake(0.15 + u * 0.7); flare = Math.min(1.3, flare + 0.16); if (first && i % 4 === 1) K.fx(FX.sigil, { y: 0.05, r: K.H * (1.2 + u * 2.4), life: 1.6, under: true, power: 0.7 + u }); });
    if (first) { K.wait(swap - 0.16, () => { K.ink(1); K.stop(0.22); K.split(-0.6, 0.05, 0.7); }); }
    K.wait(swap, () => { zenith = false; white = first ? 1.1 : 0.55; shown = form; flare = 1.3; open = 0; openV = 9; onForm(form); K.ink(first ? 0.6 : 0); K.shake(first ? 1.8 : 0.9); K.rush(first ? 1.2 : 0.6); if (first) for (let i = 0; i < 4; i++) K.wait(0.12 + i * 0.2, () => { const q = kitOf(form, 1.1, false); q.fx(FX.ring, { y: q.H * (0.2 + i * 0.5), r: W[2] * (1.4 + i * 0.5), life: 0.9, tilt: (i - 1.5) * 0.35, power: 1.2 }); q.fx(FX.pillar, { x: C(FACE + i * 1.57) * W[2] * 0.7, y: q.H * 3.4, z: 1 + Math.abs(S(FACE + i * 1.57)) * W[2] * 0.5, r: q.H * 0.8, asp: 3.4, life: 0.8 }); q.hit(0, 0, W[2] * (1.2 + i * 0.5), { lift: 12, push: 10 }); q.spray(2, 160, { y: q.H * 1.2, area: q.H, out: W[2] * 0.7, up: 6, life: 2.6 }); q.shake(0.9); }); K.warp(0, K.H, 0, 1.6, 2, 0.9); const k = kitOf(form, 1.2, false); k.fx(FX.ring, { y: 0.1, r: W[2] * 2.6, life: 1.1, power: 1.4 }); k.fx(FX.pillar, { y: k.H * 4, r: k.H * 1.4, asp: 3, life: 1.1, power: 1.2 }); k.hit(0, 0, W[2] * 2.4, { lift: 11, push: 12 }); k.spray(1, 320, { y: 1, out: W[2] * 1.6, up: 10, life: 1.2 }); if (first) k.fx(FX.sigil, { y: 0.05, r: k.H * 3, life: 2.6, under: true, power: 1.3 });
      if (d && now) { const b = kitOf(form, 1.2, false, now.col, now.sub); K.shake(1.6); K.warp(0, K.H, 0, 1.4, 2, 0.8); BURSTS[(night * 3 + layer) % BURSTS.length](b, W[2], now.k); }
      // まとめて越えた夜のぶん、月が一つずつ落ちて弾ける
      for (let i = 1; i < Math.min(9, over); i++) K.wait(0.25 + i * 0.17, () => { const q = kitOf(form, 1.1, false), x = W[2] * (0.5 * i - 1), z = 1 + (i % 3) * W[2] * 0.3; q.fx(FX.beam, { x: x + q.H * 3, y: q.H * 8, z, to: [x, 0, z], r: q.H * 0.5, life: 0.5, col: [1.1, 1.35, 1.9] }); q.fx(FX.blast, { x, y: q.H * 0.5, z, r: q.H * 1.4, life: 0.6 }); q.fx(FX.ring, { x, y: 0.1, z, r: W[2] * 1.3, life: 0.8 }); q.hit(x, z, W[2], { lift: 11, push: 9 }); q.shake(0.9); }); });
  };
  /* ── 寄り道の転生（ways.ts）。場面をゆっくり見せ、次の夜のはじめに名残を残す ── */
  let aside: { i: number; t: number } | null = null, bow = { k: 0, t: 0 }, rest0 = { i: -1, t: 0 }, look = -1, stepIn = 0, stepN = 0;
  const detour = (i: number, form: number) => {
    throe = null; const w = WAYS[i], swap = LONG * TURN, K = kitOf(shown, 1.1, false), foe = boss; later = []; for (const l of live) l.t = Math.max(l.t, 0.8); /* 前の技の光は、場面に残さない */ scripted = LONG; act = { f: w.pose(shown), t: 0, len: LONG, hop: 0 }; zenith = true; cine = { t: 0, len: LONG, cuts: w.shots.map((c): Cut => [c[0], c[1].tilt < 0.15 ? framed(c[1]) : c[1], c[2]]), i: -1 }; aside = { i, t: 0 }; bow = { k: w.crowd, t: swap }; recall(-1); rest0 = { i: -1, t: 0 }; hand = { k: WAY_WARD[i] === 'kneel' ? 'part' : WAY_WARD[i], t: LONG - 0.3 }; cry('gather');
    if (!w.bout) boss = null; if (!w.moving) K.still(swap); K.dim(0.35, swap); w.draw(K, W[2]);
    if (w.bout && foe) K.wait(LONG * 0.55, fall); if (w.back) K.wait(swap - 1.1, () => { look = Math.max(0, form - 1); flare = 1.2; });
    K.wait(swap, () => { zenith = false; white = 0.6; shown = form; flare = 1; onForm(form); cry('turn'); K.shake(0.7); const k = kitOf(form, 1.1, false); k.fx(FX.ring, { y: 0.1, r: W[2] * 2.2, life: 1.2, power: 1.1 }); k.fx(FX.pillar, { y: k.H * 4, r: k.H, asp: 3, life: 0.9 }); k.hit(0, 0, W[2] * 1.8, { lift: 9, push: 12 }); k.spray(1, 240, { y: 1, out: W[2] * 1.4, up: 9, life: 1.2 });
      rest0 = { i, t: LINGER }; if (w.rest?.crowd) bow = { k: w.rest.crowd[0], t: w.rest.crowd[1] };  });
  };
  const linger = (dt: number) => {
    bow.t -= dt; if (aside && (aside.t += dt / LONG) >= 1) aside = null; if (rest0.i >= 0 && (rest0.t -= dt) <= 0) { rest0.i = -1; look = -1; }
    if (WAYS[rest0.i]?.rest?.steps && !scripted && !calm && (stepIn -= dt) <= 0) { stepIn = 0.42; steps(kitOf(shown, 1, false), 0, 0.9, 1.1, stepN++, 2.6); }
  };
  /* ── 遠景の絵。場所が変わるときは、いちど霧に沈めてから取り替える ── */
  let farOf = -1, farNow = 0, farNext: { i: number; b: ImageBitmap | null } | null = null;
  const vista = (i: number, raw: number) => {
    if (farNext?.i !== i && farOf !== i) { const n = (farNext = { i, b: null as ImageBitmap | null }); load(`bg/${String(i).padStart(2, '0')}`, 'none').then((b) => { n.b = b; }).catch((e) => console.warn('[karu]', e)); }
    if (farNext?.b && farNow < 0.02) { R.far(farNext.b); farNext.b.close(); farOf = farNext.i; farNext = null; }
    farNow += ((farOf === i ? 1 : 0) - farNow) * Math.min(1, raw * (farOf === i ? 1.6 : 4)); return farNow;
  };
  let onForm: (f: number) => void = () => {};
  /* ── 月。今夜、強化に使った魂のぶんだけ昇る。打つたびにひと揺れして、動いたことが目に見える ── */
  let shine: number[] = Array(8).fill(0); const luna = { at: sim.climb(), v: 0 }; /** 大きな月のほかに並ぶ月の数 */ let extra = 0;
  const moonAt = (raw: number) => { const dt = Math.min(raw, 0.05), to = zenith ? Math.max(luna.at, sim.climb()) : sim.climb(); if (calm) return (luna.at = to); luna.v += ((to - luna.at) * 26 - luna.v * 6.5) * dt; return (luna.at = Math.max(0, Math.min(1.12, luna.at + luna.v * dt))); };

  /** 魔王が倒れたあと。その魂がすべて体へ流れ込み、黒い気が噴き出して、真っ暗になる。問いと答え（mind.ts）のあと、結末の話（movie.ts の FINALE）へ渡す */
  const ending = () => {
    over = scripted = END.scene; boss = null; live = []; later = []; ward('gone', END.scene); const K = kitOf(SELF, 1.1, false), H = K.H, low = track([[0, {}], [0.07, KNEEL], [0.24, KNEEL], [0.3, { ...AWAKE, headR: [-0.5, 0, 0] }], [1, AWAKE]], gait(0.6, shown, 0));
    act = { f: low, t: 0, len: END.scene, hop: 0 }; if (!calm) cine = { t: 0, len: END.scene, cuts: [[0, s0(1.05, 0.18, 0.02, 0.2, 0.02, -0.5), false], [3.6 / END.scene, s0(1.5, 0.3, 0.08, 0.1, 0, -0.4), true], [4.8 / END.scene, s0(0.92, 0.12, -0.01, 0.4, 0, -0.52), false]], i: -1 }; K.still(END.scene); K.dim(0.5, 3.6); cry('gather');
    for (let i = 0; i < 26; i++) K.wait(0.3 + i * 0.12, () => { K.spray(4, 90 + i * 8, { y: H, area: W[2] * (2.2 - i * 0.05), life: 1.1, col: i % 3 ? [1.9, 0.16, 0.12] : [1.3, 1.25, 1.5] }); K.shake(0.06 + i * 0.02); blaze = Math.max(blaze, i / 30); });
    K.wait(3.6, () => {
      K.ink(1); K.stop(0.2); K.shake(2.2); K.warp(0, H, 0, 1.6, 2.2, 1); cry('tide', '7'); cry('break'); blaze = 1; flare = 1.4; K.dim(1, END.scene); for (let i = 0; i < 5; i++) K.fx(FX.ring, { y: 0.1 + i * H * 0.3, r: H * (6 + i * 3), life: 1.1, delay: i * 0.1, tilt: i * 0.1, dark: 0.8 });
      for (let i = 0; i < 40; i++) { const a = rnd(0, 6.283); K.fx(FX.dust, { x: C(a) * H * 0.4, y: H * rnd(0.3, 1.6), z: S(a) * 0.4, r: H * rnd(0.3, 0.9), life: rnd(1.6, 3), vx: C(a) * H * rnd(1, 4), vy: H * rnd(0.4, 2), vz: S(a) * H, col: [0.02, 0.001, 0.003], dark: 2, grow: 0.8 }); }
    });
  };

  /** 強化を打った手応え。足もとから衝撃波が走り、まわりを薙ぐ。続けて打つほど広がる。step は節目を越えたとき */
  const wave = (n: number, step: boolean) => { if (scripted) return; flare = Math.min(1.2, flare + (step ? 1.1 : 0.12)); const K = kitOf(shown, step ? 1.15 : 0.85, false); K.wait(0, () => {
    const r = step ? W[2] * 1.9 : K.R * (0.7 + Math.min(1.1, n * 0.06)); K.hit(0, 0, r, { lift: step ? 12 : 7, push: step ? 14 : 9 }); K.light(0, 0, r * 1.3, step ? 2.4 : 1.3, step ? 0.6 : 0.22); K.fx(FX.ring, { y: 0.08, r: r * 1.5, life: step ? 0.7 : 0.42, power: step ? 1.3 : 0.8, dark: 0.4 }); K.spray(1, step ? 300 : 70, { y: K.H * 0.7, out: r * (step ? 1.6 : 1.9), up: 7, life: step ? 1.1 : 0.6 }); K.shake(step ? 1.1 : 0.3);
    if (step) { K.stop(0.09); K.rush(0.8); K.warp(0, K.H * 0.7, 0, 1.2, 1.4, 0.6); K.fx(FX.crack, { r: r * 0.7, life: 2, under: true, seed: rnd(0, 3) }); K.fx(FX.pillar, { y: K.H * 3.4, r: K.H * 1.1, asp: 3, life: 0.7 }); K.fx(FX.ring, { y: 0.08, r: r * 2.1, life: 0.95, delay: 0.09 }); }
  }); };
  /* ── 転生の器。満ちたときに起こること（rites.ts と同じ並び） ── */
  const place = (a = 0.3, b = 1.5, wide = 0.75): [number, number] => { const t = FACE + rnd(-wide, wide), d = rnd(a, b) * W[2]; return [C(t) * d, S(t) * d]; };
  const RITE: ((K: Kit, n: number, sec: number) => void)[] = [
    (K, n, sec) => { raised = sec; for (let i = 0; i < 10 + n; i++) K.wait(i * 0.07, () => { const x = -rnd(0.4, 3) * K.H, z = rnd(-0.2, 1.6) * K.H * 1.4; K.fx(FX.figure, { seed: [0, 3, 5, 6, 9][i % 5], x, y: K.H * 0.8, z, r: K.H * 0.8, life: 1.6, vx: K.R * 0.9, dark: 0.85, col: [1.5, 1.45, 1.25] }); K.spray(1, 16, { x, y: 0.1, z, up: 8, out: 2, life: 0.7, col: [1.6, 1.5, 1.2] }); }); K.wait(0.7, () => { K.line(K.R * 2.4, FACE, K.R * 0.7, { lift: 8, push: 13 }); K.shake(0.7); }); },
    (K, n) => { const t = sim.titles(); onShout(t.length ? t[Math.floor(rnd(0, t.length))] : '名を捨てた者', 1 + n * 0.03); for (let i = 0; i < 6; i++) K.wait(0.35 + i * 0.09, () => { const d = K.R * (0.4 + i * 0.35); K.hit(C(FACE) * d, S(FACE) * d, K.R * 0.55, { lift: 9, push: 12 }); K.fx(FX.ring, { x: C(FACE) * d, y: K.H, z: S(FACE) * d, r: K.R * 0.6, yaw: FACE + 1.57, tilt: 1.57, life: 0.4, dark: 0.3 }); K.shake(0.4); }); K.rush(0.7); },
    (K, _n, sec) => { flare = 1.2; K.rush(1); K.shake(0.8); K.fx(FX.ring, { y: 0.1, r: W[2] * 1.7, life: 0.7 }); K.fx(FX.pillar, { y: K.H * 3.4, r: K.H, asp: 3, life: 0.8 }); for (let i = 0; i < sec * 3; i++) K.wait(i / 3, () => { K.spray(1, 34, { y: K.H * 0.6, area: K.H * 0.6, up: 9, out: 5, life: 0.7 }); }); },
    (K, n, sec) => { for (let i = 0; i < 6 + n; i++) K.wait((i / (6 + n)) * sec * 0.7, () => { const s = i % 2 ? 1 : -1, z = rnd(0.1, 1.5) * K.H * 1.6, x = s > 0 ? -K.R * 0.6 : K.R * 1.7; K.fx(FX.twin, { asp: 1.5 * s, x, y: K.H, z, r: K.H, life: 0.9, vx: s * K.R * 2.3, dark: 1 }); K.wait(0.3, () => { const X = x + s * K.R * 0.9; K.fx(FX.slash, { x: X, y: K.H * 0.8, z, r: K.R * 0.55, yaw: s > 0 ? 0.3 : 2.8, tilt: 0.4, life: 0.4, dark: 0.9 }); K.hit(X, z, K.R * 0.55, { lift: 7, push: 8 }); }); }); },
    (K, n) => { K.float(1.6); K.shake(1); for (let i = 0; i < 8 + Math.min(10, n); i++) K.wait(i * 0.08, () => { const [x, z] = place(0.35, 1.8), r = K.H * rnd(0.9, 2.1); K.fx(FX.art, { x, y: -r * 0.4, z, r, seed: [DECAL.pillar, DECAL.gate, DECAL.bell][i % 3], life: 1.8, vy: K.H * 6, dark: 1 }); K.hit(x, z, r * 1.2, { lift: 14, push: 3 }); K.fx(FX.crack, { x, z, r: r * 1.3, life: 1.8, under: true, seed: rnd(0, 3) }); K.shake(0.4); }); },
    (K, n) => { const T = 1.9; act = { f: ascend(shown, 0.55), t: 0, len: T, hop: 3.4 * K.H }; openV = 6; for (let i = 0; i < 5; i++) K.wait(0.3 + i * 0.1, () => K.spray(2, 60, { y: K.H * 2.4, area: K.H, out: 6, up: 3, life: 2.4 })); K.wait(T * 0.52, () => { const r = K.R * (1.4 + n * 0.03); K.stop(0.1); K.shake(1.6); K.rush(0.9); K.warp(0, K.H * 0.5, 0, 1.3, 1.6, 0.7); K.fx(FX.crack, { r, life: 2.6, under: true, seed: 1 }); K.fx(FX.ring, { y: 0.08, r: r * 1.7, life: 0.8, power: 1.4 }); K.fx(FX.blast, { y: K.H * 0.6, r: r * 0.6, life: 0.6 }); K.hit(0, 0, r * 1.5, { lift: 13, push: 13 }); K.light(0, 0, r * 2, 2.6, 0.7); }); },
    (K, n, sec) => { K.dim(0.92, sec * 0.8); K.fx(FX.eclipse, { x: W[2] * 0.6, y: K.H * 3.3, z: W[2] * 0.6, r: K.H * 2.6, life: sec * 0.8, power: 1.2 }); for (let i = 0; i < 8 + n; i++) K.wait(0.5 + (i / (8 + n)) * sec * 0.7, () => { const [x, z] = place(0.3, 1.7), a = rnd(-0.8, 0.8), l = K.R * 0.5; K.fx(FX.cut, { x: x - C(a) * l, y: K.H - S(a) * l * 0.4, z, to: [x + C(a) * l, K.H + S(a) * l * 0.4, z], r: K.H * 0.3, life: 0.5 }); K.hit(x, z, K.R * 0.45, { lift: 6 }); }); },
    (K, n, sec) => { for (let i = 0; i < 14 + n * 2; i++) K.wait((i / (14 + n * 2)) * sec * 0.75, () => { const [x, z] = place(0.2, 1.9); K.fx(FX.beam, { x: x + K.H * 4, y: K.H * 7, z: z + 2, to: [x, 0, z], r: K.H * 0.36, life: 0.45 }); K.wait(0.13, () => { K.fx(FX.ring, { x, y: 0.1, z, r: K.H * 1.7, life: 0.4 }); K.fx(FX.blast, { x, y: K.H * 0.4, z, r: K.H * 0.8, life: 0.4 }); K.hit(x, z, K.R * 0.42, { lift: 11, push: 8 }); K.shake(0.35); }); }); },
    (K, n) => { const x = W[2] * 0.75, z = W[2] * 0.45, T = 1.5; K.fx(FX.hole, { x, y: K.H * 1.3, z, r: K.H * 2.1, life: T, power: 1.3 }); K.warp(x, K.H * 1.3, z, 0.22, -0.9, T); K.pull(x, z, W[2] * 3, -26, T); K.wait(T, () => { white = 0.5; const r = W[2] * (1 + n * 0.03); K.fx(FX.blast, { x, y: K.H, z, r: r * 0.7, life: 0.9, power: 1.4 }); for (let i = 0; i < 3; i++) K.fx(FX.ring, { x, y: K.H * (0.2 + i * 0.6), z, r: r * (1.3 + i * 0.4), life: 0.9, tilt: (i - 1) * 0.4 }); K.hit(x, z, r * 1.6, { lift: 13, push: 15 }); K.spray(1, 300, { x, y: K.H, z, out: r * 1.6, up: 10, life: 1.2 }); K.shake(1.7); K.stop(0.1); }); },
    (K) => { K.ink(0.9); K.grey(1, 1.1); K.split(0.4, 0.04, 0.6); K.wait(0.5, () => { white = 0.4; K.shake(1.2); K.fx(FX.sigil, { y: 0.05, r: W[2] * 1.5, life: 2.2, under: true, power: 1.2 }); K.hit(0, 0, W[2] * 2, { lift: 12, push: 9 }); }); },
  ];
  let riteT = 0; const held: typeof later = []; // 儀の続いている秒数 / 群れが畏れている間に起きた儀。終わりにまとめて放つ
  let onShout: (t: string, k: number) => void = () => {};
  const react = (e: Event) => {
    if (e.type === 'rite' && !scripted) { const n = sim.save.rites[e.k].reduce((a, b) => a + b, 0) / 4, k = Math.min(10, e.k + 1); (aweKind > 0 ? held : later).push({ t: e.k * 0.05, f: () => { if (scripted) return; riteT = Math.max(riteT, Math.min(6, e.sec)); RITE[e.k](kitOf(shown, 1, false, COLORS[k][0], COLORS[k][1]), n, e.sec); kick = 1; cry('rite', String(e.k)); } }); }
    if (e.type === 'pour') { const k = Math.min(10, e.k + 1), K = kitOf(shown, 1, false, COLORS[k][0], COLORS[k][1]); flare = Math.min(1.2, flare + 0.5); if (e.k === 5) openV += 4; K.wait(0, () => { K.fx(FX.sigil, { y: 0.05, r: K.H * 1.8, life: 0.9, under: true }); K.fx(FX.ring, { y: 0.08, r: K.R * 1.3, life: 0.5 }); K.hit(0, 0, K.R * 0.8, { lift: 8, push: 9 }); }); }
    if (e.type === 'boss' && !over) later.push({ t: 0, f: () => (e.how === 'come' ? come(e.i) : e.how === 'repel' ? (e.i === KING && !calm ? beaten() : repel()) : fall()) }); // 打撃と粒は frame の中でだけ効く。来るのも倒れるのも、起きた順に
    if (e.type === 'place') to = PLACES[e.i];
    if (e.type === 'doom') later.push({ t: 0, f: doom });
    if (e.type === 'rebirth' && e.awake) { count(); if (!scripted) { shown = e.form; onForm(e.form); } } else if (e.type === 'rebirth') { if (e.way >= 0 && !calm) detour(e.way, e.form); else { recall(-1); rest0.t = 0; end(e.layer, e.form, e.first, e.over); } }
    if (e.type === 'fate') { count(); const K = kitOf(shown, 1, false), m = FATES[e.i].mark; K.fx(FX.sigil, { y: 0.05, r: K.H * 2.2, life: 1.3, under: true }); K.wait(0, () => beat[m]?.(K, marks[m], K.R * 1.2)); wave(8, true); }
    if (e.type === 'learn' && e.part < 5) { cd[e.kind][e.part] = breath = heavy = 0; } // 覚えた技は、すぐに見せる
    if (e.type === 'hone' && e.kind === shown) cd[e.kind][e.part] = 0;
    if (e.type === 'ult' && !scripted) later.push({ t: 0, f: () => ult(e.k) });
    if (e.type === 'learn' && e.part >= 5) kitOf(shown, 1, false).fx(FX.rays, { y: W[4] * 1.2, z: 0.8, r: W[4] * 3, tilt: 1.57, life: 1 });
    if (e.type === 'buy' && e.mark && e.felt && e.key[0] === 's') { const K = kitOf(+e.key.split(':')[1], 1, true); K.fx(FX.ring, { y: 0.1, r: K.R, life: 0.7 }); }
    if (e.type === 'rush') later.push({ t: 0, f: () => summon(e.n) });
    if (e.type === 'broken') broken();
    if (e.type === 'tide') { swell(e.level); cry('tide', String(e.level)); }
    if (e.type === 'gain') { owed.push(e.i); if (owed.length > 2) owed.shift(); }
    if (e.type === 'end') ending();
  };

  /* ── 兆し。落ち着いて戦っている間に、ときどき起こす。大きな相手や転生の間は待つ ── */
  let omenIn = 70, omenLast = -1, fleeT = 0, surge = { k: 1, t: 0, now: 1 }, onOmen: (o: Omen) => void = () => {};
  const world: World = { flee(sec) { fleeT = sec; }, surge(k, sec) { surge.k = k; surge.t = sec; }, bright(v) { white = Math.max(white, v); }, toll() { cry('turn'); } };
  const omen = (i: number) => { const o = omenAt(i); omenLast = i; omenIn = rnd(55, 105); onOmen(o); later.push({ t: 0.5, f: () => { if (scripted) return; cry('omen', String(i)); o.f(kitOf(shown, 0.8, false), world); } }); };
  /* 群れの畏れ。強くなるほど、群れの方が変わる。0 = いっせいに凍りつき、それから押し寄せる / 1 = 行く手をあける / 2 = ひざまずく / 3 = 道をあけて、その両側でひざまずく */
  let aweIn = 95, aweLast = -1, aweKind = -1, aweT = 0; const awe = [0, 0, 0, 0];
  /** 抜け殻の前で、足をゆるめているとき。順番には入らず、leave() が始める */
  const MEET = 4;
  /** 畏れの種類ごと。続く秒 / どの姿から起こるか / 主人公の歩く速さ / 翼の開き / 群れの [ひざまずく, 道をあける, 凍りつく, 目を伏せる] の強さ（null は、ふだんの姿ごとの値） */
  const AWES: { sec: number; from: number; walk: number; open: number; goal: (number | null)[] }[] = [
    { sec: 1.6, from: 1, walk: 0.45, open: -0.22, goal: [null, 0, 1, 0] }, { sec: 5.5, from: 2, walk: 0.75, open: 0.16, goal: [null, 1, 0, 2.2] }, { sec: 5.5, from: 4, walk: 0.75, open: 0.16, goal: [0.92, 0.5, 0, 2.2] },
    { sec: 7, from: 6, walk: 0.75, open: 0.16, goal: [0.95, 1, 0, 2.2] }, { sec: STAY - 0.4, from: Infinity, walk: 0.22, open: 0.16, goal: [0, 1, 0, 2.2] },
  ];
  /** 題・転生・終わりなど、場面を見せている間 / それに加えて、戦いに余裕のない間。勝手に起こるものは待つ */
  const staged = () => !!(title || scripted || cine || over), busy = () => calm || staged() || !!boss || aweKind >= 0;
  const revere = (k: number) => { aweKind = aweLast = k; aweT = AWES[k].sec; const c: RGB = COLORS[shown][0]; later.push({ t: 0, f: () => { const K = kitOf(shown, 1, false); if (k === 0) { K.stop(0.1); K.fx(FX.ring, { x: 0, y: 0.06, r: W[2] * 1.5, life: 1.1, power: 0.7, under: true, col: c }); } else { K.fx(FX.ring, { x: 0, y: 0.06, r: W[2] * 2.4, life: 1.6, power: 0.8, under: true, col: c }); K.light(0, 0.5, W[2] * 2, 1.2, 1.4, c); } } }); };
  const reverence = (dt: number) => {
    riteT -= dt; const quiet = calm || staged() || boss || had < 60;
    if (aweKind >= 0 && ((aweT -= dt) <= 0 || boss || cine || scripted)) { if (!quiet && aweKind !== MEET) { // 溜めていた技を、いちどに放つ
        if (aweKind === 0) { surge.k = 1.25; surge.t = 5; } heavy = 0; rest = 0; for (let i = 0; i < Math.min(6, shown); i++) later.push({ t: 0.05 + i * 0.13, f: chorus }); const K = kitOf(shown, 1, false); K.rush(0.6); K.shake(0.7); } later.push(...held.splice(0).slice(-3));
      if (aweKind === MEET && aweT > 1.5 && huskAt) sim.save.husks[huskAt[0]] = huskAt[1]; // 大きな相手に割り込まれたら、また今度会う
      aweKind = -1; aweIn = rnd(80, 150); }
    else if (aweKind < 0 && !quiet && shown > 0 && !chiefly() && (aweIn -= dt) <= 0 && (riteT <= 0 || aweIn < -20) && !act) { const can = [...AWES.keys()].filter((k) => shown >= AWES[k].from && k !== aweLast); if (can.length) revere(can[Math.floor(Math.random() * can.length)]); else aweIn = 60; }
    const kind = bow.t > 0 ? bow.k : aweKind;
    const always = title || calm || had < 60 ? 0 : 0.22 * clamp01((shown - 3) / 6), goal = AWES[kind]?.goal ?? [null, 0, 0, 0];
    for (let i = 0; i < 4; i++) awe[i] += ((goal[i] ?? always) - awe[i]) * Math.min(1, dt * [2.4, 3, 14, 4][i]);
  };
  const portent = (dt: number) => { fleeT -= dt; surge.t -= dt; surge.now += ((surge.t > 0 ? surge.k : 1) - surge.now) * Math.min(1, dt * 1.5); if (busy()) return; if ((omenIn -= dt) <= 0) omen(nextOmen(PLACES.indexOf(to), sim.save.night, omenLast, Math.random(), Math.random())); };

  /* ── 道ばたに残るもの。手を止めるのは、姿ごとのはじめの段だけ ── */
  /* 抜け殻。絵は、要るときに、その姿の主人公をもう1人描いて灰色に写す */
  const moulds: number[] = [], making = new Set<number>(); let huskAt: [number, number] | null = null, huskIn = 45, onShell: (k: number, n: number) => void = () => {};
  const mould = async (k: number) => {
    if (making.has(k)) return; making.add(k);
    try {
      const h = await createHero(k, false); await new Promise((r) => setTimeout(r, 1500)); const g0 = { ...grain(), form: k }; for (let i = 0; i < 24; i++) { if (i % 2) await new Promise(requestAnimationFrame); /* 1度に描くと、画面が止まる */ h.draw(stand(i * 0.03, k), 0.033, i * 0.03, 0.2, k, 0, '0,0,0', 0, 0, { ripe: 1, big: 1, spread: 0.9, grain: g0, speed: 0 }); }
      const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d', { willReadFrequently: true })!, q = (HERO / SPAN) * 4.2; g.drawImage(h.canvas, HERO / 2 - q / 2, HERO - (BASE / SPAN) * HERO + q / 64 - q, q, q, 0, 0, 512, 512);
      const I = g.getImageData(0, 0, 512, 512), d = I.data; for (let i = 0; i < d.length; i += 4) { const v = Math.min(255, (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) * 1.5 + 14); d[i] = d[i + 1] = d[i + 2] = v; } g.putImageData(I, 0, 0);
      const slot = moulds.length < 4 ? moulds.length : moulds.findIndex((v) => v !== huskAt?.[0]); moulds[slot] = k; R.shell(c, slot); making.clear();
    } catch (e) { console.warn('[karu]', e); setTimeout(() => making.delete(k), 30000); }
  };
  /** 次に出す抜け殻。新しい段があればそれを、無ければ、見たことのあるものを */
  const nextHusk = (): [number, number, boolean] | null => { const l: [number, number, boolean][] = []; for (let k = 0; k < Math.min(shown, SHELLS.length); k++) { const h = sim.since(k); if (h < 0) continue; const n = sim.save.husks[k] ?? 0; if (n < AGES.length && h >= AGES[n]) return [k, n, true]; if (n) l.push([k, n - 1, false]); } return l.length ? l[Math.floor(Math.random() * l.length)] : null; };
  const leave = (k: number, n: number, fresh: boolean) => {
    huskAt = [k, n]; if (fresh) { aweKind = MEET; aweT = AWES[MEET].sec; ward('gone', aweT - 0.6); onShell(k, n); cry('husk'); }
    later.push({ t: 0, f: () => { const slot = moulds.indexOf(k); if (slot >= 0) shell(kitOf(shown, 1, false), n, WIDE[k][4], 16 + slot, (fresh ? 3.6 : 6.4) * W[4], (fresh ? 1.3 : 3.4) * W[4], fresh ? STAY : 24, COLORS[k][0]); } });
  };
  let nextShell: [number, number, boolean] | null = null;
  const husks = () => {
    if (!shown || huskIn > 0) return; nextShell ??= nextHusk(); if (!nextShell) { huskIn = 60; return; } const [k, n, fresh] = nextShell; if (moulds.indexOf(k) < 0) return void mould(k);
    if (fresh) { for (let i = sim.save.husks.length; i <= k; i++) sim.save.husks[i] = 0; sim.save.husks[k] = n + 1; } const stop = fresh && !n && sim.lull(); if (stop) sim.spoke(); leave(k, n, stop); if (fresh && !stop) onShell(k, n); /* 手を止めるのは、はじめの段だけ。あとは戦いながら、言葉だけを添える */ nextShell = null; huskIn = rnd(80, 140);
  };
  /* 矢印。差された所のまわりだけ、群れの様子が変わる。倒す数には関わらない */
  const mouse = { x: -1, y: -1, t: 99 }; let onPointed: (t: string) => void = () => {}, seenFor = 0, markIn = 0;
  addEventListener('pointermove', (e) => { mouse.x = e.clientX / innerWidth; mouse.y = e.clientY / innerHeight; mouse.t = (e.target as Element | null)?.closest?.('button, [role=dialog]') ? 99 : 0; }, { passive: true, signal: life.signal });
  const pointed = (raw: number): [number, number, number] => {
    mouse.t += raw; if (mouse.t > 7 || mouse.y > 0.74 || calm || staged() || had < 12) return [0, 0, 0]; const h = sim.hour(), k = POINTED.filter((v) => h >= v[0]).length; if (!k) return [0, 0, 0];
    const D = W[3] * cam.d * (1 + zoom), high = D * cam.eye - W[4] * 0.8, q = 1 / Math.sqrt(1 + cam.tilt * cam.tilt), s = cam.tilt * q, grow = 1 + Math.abs(S(cam.roll)) * 1.75, X0 = ((mouse.x - 0.5) * canvas.width) / canvas.height / grow, Y0 = (mouse.y - 0.5) / grow, X = X0 * C(cam.roll) - Y0 * S(cam.roll), Y = X0 * S(cam.roll) + Y0 * C(cam.roll), v = -(2 * Y + lift()) / focus(), low = s - v * q;
    const dz = low < 0.02 ? 1e9 : (high * (q + v * s)) / low, x = (2 * X * (dz * q + high * s)) / focus() + sideX(D), z = dz - D; if (X < 0 && Math.hypot(X - (spot(0, 0, 0)[0] - 0.5) * (canvas.width / canvas.height), 0) < 0.16) return [0, 0, 0]; // 主人公の上では、何も起きない
    if (sim.save.pointed < k && (seenFor += raw) > 1.2) { seenFor = 0; sim.save.pointed = k; onPointed(POINTED[k - 1][1]); }
    if (z < D * 3 && z > -D * 0.5 && (markIn -= raw) <= 0) { markIn = 0.3; kitOf(shown, 1, false).light(x, z, W[4] * 2.6, 0.8, 0.75, [1.25, 1.15, 0.95]); } // 差した所が、ほのかに明るい
    return [X, -Y, k];
  };
  let waiting = false; // 題や知らせを読ませている間。必殺技を待たせる
  let talking = false; // 心の声や雑談が出ているか。抜け殻の言葉と重ねない
  const wayside = (dt: number) => {
    if (talking || busy() || chiefly() > 0 || (huskIn -= dt, act) || had > 60 && riteT > 0 && huskIn > -20) return;
    husks();
  };

  /* ── 群れの長（中ボス）。sim.ts の波で、いっぺんに最大8体まで来る。名と体力の札が、それぞれの頭の上について回る ── */
  const CROWD = 8, tags = (() => { const first = document.querySelector<HTMLElement>('[data-chief]')!; return Array.from({ length: CROWD }, (_, i) => { if (!i) return first; const n = first.cloneNode() as HTMLElement; first.after(n); return n; }); })();
  /** 番号ごとの、いる長（CHIEFS の番号。いなければ -1）・出てからの秒・最後に見えた所と体力 */
  const chiefs = tags.map(() => ({ i: -1, t: 0, at: [0, 0, 0, 0] })); let calling = 0, callKind = 0, callSet = 0, chiefHp = 1, lords: number[][] = [], fellNow = 0, onChief: (i: number, how: 'come' | 'fall') => void = () => {};
  const chiefly = () => chiefs.reduce((n, c) => n + +(c.i >= 0), 0);
  /** 長の大きさ（ふつうの敵が 1）。主人公が大きくなるほど、長も大きい。TOP は、絵の中の頭の高さ */
  const TOP = [0.88, 0.68, 1, 0.94, 0.98, 0.84]; let size = 2;
  /** n 体を呼ぶ。種類は、場所の顔ぶれから1つずつずらす */
  const summon = (n: number) => {
    const free = chiefs.flatMap((c, k) => (c.i < 0 ? [k] : [])).slice(0, n); if (!free.length) return; const v = FACES[PLACES.indexOf(to)] ?? 0, sets = [...new Set([Math.floor(v), Math.ceil(v)])].filter((q) => !q || !!more[q - 1]);
    callSet = sets[Math.floor(Math.random() * sets.length)] ?? 0; callKind = Math.floor(Math.random() * 6); calling = 0; chiefHp = 5 + Math.min(4, shown >> 1); size = Math.min(5.5, Math.max(1.9, 1.35 * W[4]));
    for (const k of free) { const i = callSet * 6 + ((callKind + k) % 6); calling |= 1 << k; Object.assign(chiefs[k], { i, t: 0, at: [0, 0, 0, 0] }); tags[k].innerHTML = `<b>${CHIEFS[i].name[0]}</b><i></i>`; } onChief(chiefs[free[0]].i, 'come');
    const K = kitOf(shown, 1, false); K.shake(0.5 + n * 0.08); K.rush(0.5); K.fx(FX.ring, { x: W[2], y: 0.1, z: 2, r: W[2] * 1.5, life: 0.8 });
  };
  const command = (dt: number) => chiefs.forEach((c, k) => {
    const tag = tags[k]; if (c.i < 0) return; c.t += dt; const now = lords[k] ?? [0, 0, 0, 0];
    if (now[3] > 0 && c.t > 0.1) { c.at = now; const [X, Y] = spot(now[0], now[1] + 2.15 * size * TOP[c.i % 6] + 0.15, now[2]), on = Y < 0.9 && X > 0.2 && X < 0.94 && aweKind < 0; /* 左上の数字と主人公には重ねない */ tag.style.transform = `translate(-50%, -100%) translate(${(X * innerWidth).toFixed(1)}px, ${(Math.max(0.09, Y) * innerHeight).toFixed(1)}px)`; tag.style.setProperty('--p', String(now[3] / chiefHp)); tag.classList.toggle('is-on', on && !scripted); }
    else if (c.at[3] > 0 && fellNow > 0) { fellNow--; felled(k); } else if (c.t > 1.5 && now[3] <= 0) { c.i = -1; tag.classList.remove('is-on'); } // 倒さないうちに消えた（転生など）
  });
  const felled = (k: number) => {
    const c = chiefs[k], i = c.i, [x, y, z] = c.at; c.i = -1; tags[k].classList.remove('is-on'); onChief(i, 'fall');
    later.push({ t: 0, f: () => { const K = kitOf(shown, 1, false), h = K.H; K.stop(0.05); K.shake(0.7); K.rush(0.3); K.warp(x, h, z, 0.7, 0.8, 0.4); K.fx(FX.crack, { x, z, r: h * 2.2, life: 1.6, under: true, seed: rnd(0, 3) }); K.fx(FX.ring, { x, y: 0.08, z, r: h * 4.4, life: 0.7, power: 1.2 }); K.fx(FX.rays, { x, y: y + h * 1.4, z, r: h * 2.4, tilt: Math.PI / 2, life: 0.7, dark: 0, col: gem }); K.spray(3, 60, { x, y: h, z, area: h, up: 5, life: 2.2, col: gem }); K.light(x, z, W[2] * 1.4, 2.2, 0.5, gem); K.hit(x, z, h * 2.6, { lift: 9, push: 10 }); } });
  };

  /* ── 癖。ひとりでに身についたもの（habits.ts）が、戦いの合間に出る。増えたばかりのものは、すぐに1度見せる ── */
  let habitIn = 30, habitNow = -1, habitLast = -1, onHabit: (i: number) => void = () => {}; const owed: number[] = [];
  const habit = (i: number) => { const q = HABITS[i]; if (!q) return; habitNow = habitLast = i; act = { f: (u) => habitPose(q, u, gait(phase, shown, time)), t: 0, len: q.len, hop: 0, walk: q.walk, manner: true }; if (q.crowd) bow = { k: q.crowd, t: q.len }; const K = kitOf(shown, 1, false); later.push({ t: 0, f: () => { q.draw?.(K, W[2]); onHabit(i); cry('habit', String(i)); } }); };
  const manners = (dt: number) => {
    if (habitNow >= 0 && !act?.manner) habitNow = -1; habitIn -= dt; if (busy() || act || riteT > 0 || (habitIn > 0 && !owed.length)) return;
    const n = owed.shift() ?? -1, l = Object.keys(HABITS).map(Number).filter((k) => k < sim.save.gains && k !== habitLast); habitIn = rnd(24, 44); if (n >= 0 && HABITS[n]) habit(n); else if (l.length) habit(l[Math.floor(Math.random() * l.length)]);
  };

  /* ── 描く ── */
  /** 画質の調整。4秒ごとに、遅れた枚数で細かさを上げ下げする。上げて遅れたら、次に試すまでを倍に延ばす */
  let late = 0, checked = 0, calmFor = 0, trial = 12, lampX = 0.4, lampY = 0.5;
  /* 流体へ渡すもの。場所ごとの性格と、技の光とは別に力を出しているもの（主人公・剣・大きな相手・灯・ポインタ） */
  let cur = CURRENTS[sim.place()], wet = 1; const mixAt = [...cur.flow, ...cur.look, ...cur.mist];
  const stir = (from: number, raw: number): number => {
    const goal = CURRENTS[PLACES.indexOf(to)] ?? cur; if (goal !== cur) { wet -= raw * 1.6; if (wet <= 0) { wet = 0; cur = goal; } } else wet = Math.min(1, wet + raw * 0.8);
    [...cur.flow, ...cur.look, ...cur.mist].forEach((v, i) => { mixAt[i] = i === 5 ? v : mixAt[i] + (v - mixAt[i]) * Math.min(1, raw * 2); }); const m = mixAt, l = sim.save.body[4] * 8, eye = Math.min(1 + 0.5 * Math.log(1 + l / 6), had > 2000 ? 1.8 : 4);
    put(O.flow, m[0], m[1], m[2], m[3]); put(O.flow2, m[4], m[5], m[6], m[7]); put(O.flow3, m[8], m[9], m[10], (WAKES[shown] ?? WAKES[0])[2] * (0.7 + 0.6 * Math.min(1.7, flare + fed))); put(O.flow4, eye, 1 + 0.12 * Math.log(1 + l / 5), calm ? 0 : wet, spill); if (calm) return 0;
    let n = 0; const out = (x: number, y: number, z: number, r: number, vx: number, vy: number, spin: number, glow: number, smoke: number, c: number[], heat: number, /** 湧き出す強さ */ grow = 0) => { if (n < MAX_FLOWS) fxs.set([x, y, z, r, vx, vy, grow, spin, 0, 40, glow, smoke, c[0], c[1], c[2], heat], (from + n++) * 16); };
    const H = W[4], w = WAKES[shown] ?? WAKES[0], c = COLORS[shown][0];
    if (throe && throe.t > throe.lead) { const e = throe, q = (e.t - e.lead) / e.G, fade = q < 1 ? 1 : Math.exp(-(q - 1) * 3.4); e.d.flow((j) => out((j.x ?? 0) * H, (j.y ?? 1) * H, (j.z ?? 0) * H, (j.r ?? 0.5) * H, (j.vx ?? 0) * fade, (j.vy ?? 0) * fade, (j.spin ?? 0) * fade, (j.glow ?? 0) * fade, (j.smoke ?? 0) * fade, j.col ?? e.col, (j.heat ?? 0) * fade, (j.grow ?? 0) * fade), { q, t: e.t, col: e.col, sub: e.sub, k: e.k }); }
    out(-0.25 * H, H * (w[1] < 0 ? 0.35 : 1.15), 0, H * w[4], -0.10, w[1], w[0] * 0.05, 0, 0, c, w[3]); // 体の気を運ぶ流れ。色は、姿の形から出る（fluid.wgsl の dyeF）
    if (blaze > 0.02) out(0, H * 0.9, 0, H * 1.5, 0, 2.6 * blaze, 0, 0, 0, c, 1.6 * blaze, 20 * blaze); // 技の直前の噴き上がり
    if (shown > 5) for (const s of [-1, 1]) out(-0.5 * H + s * H * 0.9, H * 2, 0.2, H * 0.6, s * 0.12, w[1] * 1.3, s * w[0] * 0.04, 0, 0, c, w[3] * 0.6); // 翼や輪のあたり
    for (const q of strikes) if (q[7] > 0 && n < 14) { const a = q[3], r = Math.max(0.6, q[2]); out(q[0] + C(a) * r * 0.45, H * 0.9, q[1] + S(a) * r * 0.45, Math.min(r * 0.6, H * 5), C(a) * 1.5, 0.12 * q[5] * 0.4, (n % 2 ? 1 : -1) * 0.06, 0, 0, c, 0); } // 刃と技の当たり
    if (boss) out(boss.x, boss.s * 0.8, boss.z, boss.s * 1.1, -0.18, -0.06, 0.08 * S(time * 0.7), 0, 0, c, 0); // 大きな相手が押しのける空気
    const mx = (mouse.x * 2 - 1), my = 1 - mouse.y * 2 - data[O.tone * 4 + 3], vx = (mouse.x - mouse0[0]) / Math.max(raw, 0.004), vy = (mouse0[1] - mouse.y) / Math.max(raw, 0.004); mouse0 = [mouse.x, mouse.y]; // ポインタで、流れをかき混ぜられる
    if (mouse.t < 0.2 && Math.abs(vx) + Math.abs(vy) > 0.05) { const f = data[O.view * 4 + 1], a = data[O.view * 4], t = data[O.cam * 4 + 3], k = 1 / Math.sqrt(1 + t * t), s = t * k, Z = data[O.cam * 4 + 2], dy = (Z * ((my * k) / f - s)) / (k + (my * s) / f), dep = Z * k - dy * s; out(data[O.cam * 4] + (mx * a * dep) / f, data[O.cam * 4 + 1] + dy, 0, (0.09 * 2 * dep) / f, Math.max(-1.5, Math.min(1.5, vx * a * 0.5)), Math.max(-1.5, Math.min(1.5, vy * 0.5)), 0, 0, 0, c, 0); }
    return n;
  };
  let mouse0: [number, number] = [0, 0];
  /** 描く光。地面のものと、それ以外 */ const low: Live[] = [], high: Live[] = [];
  const frame = (raw: number) => {
    const s = sim.save, odd = ODD[sim.odd()]?.id ?? ''; let dt = Math.min(raw, 0.05) * (calm && (!scripted || title) ? 0.5 : 1); /* 動きを減らす設定では戦いだけを遅くする。転生と終わりは、文字と同じ時計で進める */ if (freeze > 0) { freeze -= raw; dt *= 0.06; }
    time += dt; inkWait -= raw; scripted = Math.max(0, scripted - dt); losing = Math.max(0, losing - dt); over = Math.max(0, over - dt); heavy -= dt; parryIn -= dt; backWait -= dt; backCd -= dt; flare *= Math.exp(-dt * 1.5); blaze = Math.max(blaze * Math.exp(-dt * 2.4), swept[2] * 0.5); fed *= Math.exp(-dt * 5);
    // 重いときは解像度を下げ、軽ければ戻す
    if (raw > 0.023 && raw < 0.2) late += raw; if ((checked += raw) > 4) { const bad = late / checked; checked = late = 0; const spent = R.gpu[0] + R.gpu[1] + R.gpu[2]; if (bad > 0.05 && spent > 0 && spent < 7) { /* GPU は空いている。読み込みなどのもたつきなので、画質を下げても速くならない */ } else if (bad > 0.05 && had > 20000 && thin > 0.25) { thin *= 0.7; calmFor = 0; /* 大群の数から先に減らし、絵の細かさは残す */ } else if (bad > 0.05) { if (R.scale > 0.6) R.scale = Math.max(0.6, R.scale - (bad > 0.4 ? 0.2 : 0.1)); if (calmFor < 0) trial = Math.min(200, trial * 2); calmFor = 0; } else if (R.scale < 1 && (calmFor = Math.max(0, calmFor) + 4) >= trial) { R.scale = Math.min(1, R.scale + 0.1); calmFor = -8; } else if (thin < 1 && (calmFor = Math.max(0, calmFor) + 4) >= trial) { thin = Math.min(1, thin / 0.7); calmFor = -8; } }
    R.fluid.level = R.scale < 0.85 ? 0 : 1;
    strikes = []; spouts = []; for (const p of pulls) { p.t -= dt; if (strikes.length < 6) strikes.push([p.x, p.z, p.r, 0, 7, 0, p.v, 0]); } pulls = pulls.filter((p) => p.t > 0);
    const due = later.filter((l) => (l.t -= dt) <= 0); if (due.length) { later = later.filter((l) => l.t > 0); due.forEach((l) => l.f()); }
    if (throe) { throe.t += dt; const q = (throe.t - throe.lead) / throe.G; spill += ((q < 0 || q > 1.25 ? 0 : throe.d.swell * Math.min(1, 0.25 + q)) - spill) * Math.min(1, raw * 6); if (q > 2.2) throe = null; } else if (spill) spill = spill < 0.01 ? 0 : spill * Math.exp(-raw * 3);
    striking(dt); linger(dt); warding(dt); portent(dt); command(dt); suffer(dt); reverence(dt); wayside(dt); manners(dt); for (const l of live) if (l.walk && l.kind === FX.figure && strikes.length < 8) strikes.push([l.a[0], l.a[2], W[4] * 1.9, 0, 7, 0, 7, 0]); // 抜け殻のまわりには、寄りつかない
   
    sim.stage = staged() || lull > 0; sim.held = staged() || !!strikeNow || aweKind >= 0 || hand.t > 0 || lull > 0 || !!act?.manner || waiting;
    /* 広さと場所 */
    if (title) scripted = Math.max(scripted, 0.1); const e = Math.min(1, raw * 1.3); gush -= raw; { const q = Math.min(1, raw * (gush > 0 ? 4.5 : 1.3)); goal().forEach((v, i) => (W[i] += (v - W[i]) * q)); } if (!calm) { zoomV += (-zoom * 60 - zoomV * 9) * Math.min(0.03, raw); zoom += zoomV * Math.min(0.03, raw); }
    for (const k of ['top', 'low', 'fog', 'moon'] as const) P[k] = P[k].map((v, i) => v + (to[k][i] - v) * e) as RGB; for (const k of ['mr', 'mx', 'my', 'warm'] as const) P[k] += (to[k] - P[k]) * e;
    if (P.name !== to.name && Math.abs(P.my - to.my) < 0.02 && Math.abs(P.mx - to.mx) < 0.02) P = { ...to }; const G = P.name === to.name ? P : { ...P, sky: to.sky, town: to.town, ground: to.ground, fall: to.fall };
    /* カメラ */
    if (cine) { cine.t += dt; if (cine.t >= cine.len) cine = null; else while (cine.i + 1 < cine.cuts.length && cine.t / cine.len >= cine.cuts[cine.i + 1][0]) { const c = cine.cuts[++cine.i]; if (c[2] && !calm) cam = { ...c[1] }; } }
    if ((shotIn -= raw) <= 0 && !boss) { shotN++; shotIn = shotN % 3 === 2 ? 15 : 26; }
    { const w = title ? TITLE_SHOT : cine && cine.i >= 0 && !calm ? cine.cuts[cine.i][1] : boss && !boss.gone ? BOSS_SHOT : aweKind >= 0 && !calm ? aweShot(shown, aweKind) : grand(shotOf(shown, s.night, shotN)), q = Math.min(1, raw * (cine ? 1.1 : title ? 3 : aweKind >= 0 ? 1.7 : 0.9)); for (const k of ['d', 'eye', 'tilt', 'side', 'roll', 'foot'] as const) cam[k] += ((calm && k === 'roll' ? 0 : w[k]) - cam[k]) * q; }
    kick *= Math.exp(-raw * 3); raised -= dt; prone.now += Math.max(-prone.v * dt, Math.min(prone.v * dt, prone.to - prone.now)); lift0.now += (lift0.to + (lift0.to ? 0.05 * S(time * 5) : 0) - lift0.now) * Math.min(1, dt * (lift0.to ? 1.6 : 7)); if (glare) flare = Math.max(flare, 0.25 * glare);
    /* 主人公 */
    const K = kitOf(shown, 1, false, undefined, undefined, 1); breath -= dt; // ふだんの一振りは、体力を1だけ削る
    for (const r of cd) for (let j = 0; j < 5; j++) r[j] -= dt;
    if (act) { act.t += dt; if (act.t >= act.len) { act = null; rest = (shown ? 0.16 : 0.34) / pace(); } } else if (!scripted && aweKind < 0 && (rest -= dt) <= 0 && (boss || (hand.t <= 0 && (had > 60 || near > 0)))) {
      const c = choose(); if (c) { step++; cast(c[0], c[1], false); } else { const known = shown ? 5 : 2 + Math.min(3, Math.floor((s.body[0] + s.body[1]) / 3)); if (rear > (had < 30 ? 1 : 8) && backCd <= 0) { backCd = had < 30 ? 2.4 : 5; strike(K, behind(shown)); } else strike(K, swing(shown, step++, known)); }
    }
    if (!scripted && aweKind < 0 && backWait <= 0 && shown && (boss || hand.t <= 0) && (had > 60 || near)) { backWait = Math.max(2.2, 5 - shown * 0.28); if (!strikeNow) chorus(); }
    const tale = aside ? WAYS[aside.i] : null, big = 1 + shown * 0.16, wants = tale ? (tale.walk?.(aside!.t) ?? 0) * 0.6 * big : scripted ? 0 : (act ? (act.walk ?? 0.2) * (act.manner ? 0.5 : 1) : AWES[aweKind]?.walk ?? 0.9 * step0()) * big * (s.best[0][6] ? 1.1 : 1); speed += (wants - speed) * Math.min(1, dt * 4);
    /* 歩み。足が着くたびに体の重みで止まりかけ、押し出してまた進む。進む幅と足の運びは同じ拍なので、足は滑らない */
    { const beat0 = Math.floor(phase / Math.PI), heft = 1 - 0.42 * C(2 * (phase - 0.4)); go = speed * dt * heft; phase += (go * strideOf(shown)) / (0.3 + W[4] * 0.7); far += go; if (Math.floor(phase / Math.PI) !== beat0 && !act && !scripted && strideOf(shown) > 0 && shown !== 8 && shown !== 9 && speed > 0.12 && speed < 4 * big) tread(K); }
    openV += ((cine && shown === sim.form && cine.t / cine.len < 0.6 ? 0.25 : 1 + (act?.hop ? 0.12 : 0) + (AWES[aweKind]?.open ?? 0)) - open) * 42 * dt - openV * 6.5 * dt; open = Math.max(0, open + openV * dt); // 翼は、ばねで開く
    const u = act ? act.t / act.len : 0, want = act ? act.f(u) : scripted ? stand(time, 2) : aweKind >= 0 ? solemn(phase, shown, time) : wary() ? guard(phase, shown, time, step0() < 0) : gait(phase, shown, time); pose = mixPose({ ...pose, turn: want.turn }, want, act ? Math.min(1, dt * (u < 0.16 ? 24 : 60)) : Math.min(1, dt * (aweKind >= 0 ? 5 : 14))); pose.turn = want.turn % 6.2832;
    const fl = act?.flip, fu = fl ? clamp01((u - fl[0]) / (fl[1] - fl[0])) : 0, roll = -6.2832 * (act?.spins ? act.spins * fu : smooth(fu));
    const hop = act?.hop ? Math.max(0, S(clamp01((u - 0.16) / 0.36) * Math.PI)) * act.hop : lift0.now * W[4], h = hero.draw(pose, Math.max(dt, 0.001), time, 0.5 + speed * 0.1 + (act ? 0.4 : 0), look >= 0 ? look : shown, was < 0 ? s.bosses : Math.floor(s.bosses * was), lampOut ? '0,0,0' : prone.now > 0.5 ? '0,0,0' : (was < 0 ? shown : look) === SELF ? '255,196,118' : HUE[was < 0 ? shown : look], roll, act && !act.manner && !lampOut && !cine ? clamp01(u * 8) * clamp01((1 - u) * 5) : 0, { ripe: sim.ripe(), big: 0.72 + 0.28 * sim.ripe() + Math.min(0.3, s.rites[5][0] * 0.016), spread: open, grain: then(grain()), speed: speed / W[4], quirk: { own: was < 0 ? s.gains : Math.floor(s.gains * was), night: s.night, i: act && habitNow >= 0 ? habitNow : -1, u } }); if (prone.now > 0.5) hero.lay();
    if (tale) { const g = hero.canvas.getContext('2d')!, v = tale.veil?.(aside!.t) ?? 0; g.setTransform(1, 0, 0, 1, 0, 0); if (v > 0) { const l = g.createLinearGradient(0, HERO * 0.78, 0, HERO * 0.25), e = v * 1.4; l.addColorStop(Math.max(0, e - 0.4), `rgba(0,0,0,${Math.min(1, v * 1.3)})`); l.addColorStop(Math.min(1, e), `rgba(0,0,0,${v >= 1 ? 1 : 0})`); g.globalCompositeOperation = 'destination-out'; g.fillStyle = l; g.fillRect(0, 0, HERO, HERO); g.globalCompositeOperation = 'source-over'; } }
    const at = (p: [number, number]): [number, number] => [(p[0] / HERO - 0.5) * SPAN * W[4], ((1 - p[1] / HERO) * SPAN - BASE) * W[4] + hop], turnAt = (p: [number, number]): [number, number] => { const y0 = 1.05 * W[4] + hop, y = p[1] - y0; return [p[0] * C(roll) - y * S(roll), p[0] * S(roll) + y * C(roll) + y0]; }, [lx, ly] = turnAt(at(h.lamp)); [lampX, lampY] = spot(lx, ly, -0.3);
    /* 気。その夜に買った段で濃くなり、節目で燃え上がる。粒に触れると、粒の色に光る */
    const au = AURA[shown], power = lampOut || over || (tale && aside!.t < TURN) ? 0 : Math.min(1.5, au[3] + 0.42 * clamp01((Math.log10(1 + bought() * 5) - 0.9) / 1.5) + flare * 0.7 + (act ? 0.08 : 0)) * (was < 0 ? 1 : 0.15 + 0.85 * was), g0 = GEMS[PLACES.indexOf(to)]; g0[0].forEach((v, i) => (gem[i] += (v - gem[i]) * e));
    if (!calm && !scripted && (motes -= dt) <= 0 && power > 0.1) { motes = 0.09; K.spray(au[4], Math.round(1 + power * 6), { y: K.H * 0.15, z: -0.2, area: K.H * 0.55, up: au[4] === 3 ? 2 : 5.5, spread: 0.5, life: 0.75, col: (COLORS[shown][0].map((v) => v * 1.2)) as RGB }); }
    /* 大きな相手。終わりの間に来たときや、景色を作り直したときは、落ち着いてから立たせる */
    if (sim.boss && !boss && !staged()) come(sim.boss.i);
    if (boss) {
      const b = boss, fight = sim.boss; b.t += dt; b.flash *= Math.exp(-dt * 6); const inn = 1 - Math.pow(1 - clamp01(b.t / 1.1), 3), sway = S(b.t * 0.9) * W[2] * 0.08; b.z = 0.9 * W[4]; b.s = b.full; while (b.s > 1 && spot(b.x, b.s * 1.04, b.z)[1] < (b.i === KING && losing <= 0 ? 0.13 : 0.05)) b.s *= 0.97; /* 角の先まで画面に収める */ if (b.gone) b.left += go; b.x = 1.35 * W[4] + b.s * 0.5 + (1 - inn) * W[2] * 1.6 + Math.abs(sway) * 0.6 - b.left * 0.86; b.z -= b.left * 0.5; // いつも主人公の正面。体の幅のぶんだけ、必ず間をあける。倒れたあとは、地面と一緒に後ろへ流れて置いていかれる
      if (b.i === KING && !b.away && !b.gone && fight && !strikeNow && !scripted) { if ((b.next -= dt) <= 0) { b.next = rnd(4.6, 6); answer(b); } } else if (b.i === KING) b.next = Math.max(b.next, 1.2);
      if (b.away) { b.away += dt; b.x += b.away ** 2 * W[2] * 1.1; if (b.away > 1.9) boss = null; } else if (b.slip && !b.gone) b.slip += dt * (0.05 + b.slip * 1.5); else if (b.gone) { if (b.slip) b.slip = Math.min(1.2, b.slip + dt * 0.4); b.gone += dt / (b.slip ? 2.4 : 1.5); if (b.gone >= 1) boss = null; } else {
        if (strikes.some((q) => q[7] > 0) && b.flash < 0.25) { b.flash = 1; K.fx(FX.spark, { x: b.x - b.s * 0.15, y: b.s * rnd(0.3, 0.8), z: b.z - 0.3, r: W[4] * rnd(1.2, 2), life: 0.25, roll: rnd(0, 1) }); K.spray(1, 50, { x: b.x - 0.5, y: b.s * 0.5, z: b.z, out: 8, up: 8, life: 0.7 }); }
        if (fight && !b.broken && fight.hp < 0.5) { b.broken = 1; void beast.draw(b.i, 1, `rgb(${HUE[shown]})`).then(() => { if (boss === b) R.boss(beast.canvas); }); b.flash = 1; K.shake(1.3); K.ink(0.7); K.stop(0.1); K.fx(FX.blast, { x: b.x, y: b.s * 0.85, z: b.z, r: b.s * 0.45, life: 0.8 }); for (let i = 0; i < 9; i++) K.fx(FX.art, { x: b.x, y: b.s * 0.85, z: b.z, r: W[4] * rnd(0.3, 0.7), seed: DECAL.rock, roll: rnd(0, 6), vx: rnd(-9, 9), vy: rnd(2, 9), life: 1, dark: 1 }); cry('break'); }
        if (b.i !== KING && !scripted && (b.next -= dt) <= 0) { b.next = rnd(2.2, 3.4); K.wait(0.1, () => { const c: RGB = [2.2, 0.16, 0.06], x = W[2] * 0.12, X = K.as({ col: c, k: 0.9 }); X.fx(FX.sigil, { x, y: 0.05, r: W[4] * 2.4, life: 0.8, under: true }); X.wait(0.6, () => { X.fx(FX.pillar, { x, y: W[4] * 2.2, r: W[4] * 0.7, asp: 3.4, life: 0.5 }); X.fx(FX.ring, { x, y: 0.05, r: W[4] * 3.4, life: 0.5 }); X.shake(0.8); X.fx(FX.spark, { x: 0.4, y: W[4], r: W[4] * 2.4, life: 0.35 }); }); }); }
      }
    }
    /* 画面 */
    shake *= Math.exp(-raw * 7); punch *= Math.exp(-raw * 8); white *= Math.exp(-raw * 5.5); ink = Math.max(0, ink - raw * 11); rush *= Math.exp(-raw * 6); split.t += raw / split.life;
    dim.t -= dt; dim.now += ((dim.t > 0 ? dim.k : odd === 'dark' ? 0.45 : 0) - dim.now) * Math.min(1, raw * (dim.t > 0 ? 9 : 5)); grey.t -= dt; grey.now += ((grey.t > 0 ? grey.k : odd === 'snow' ? 0.45 : 0) - grey.now) * Math.min(1, raw * 12); still.t -= dt; still.now += ((still.t > 0 ? 1 : 0) - still.now) * Math.min(1, raw * 16); light.t -= dt; light.now += ((light.t > 0 ? 0.16 : odd === 'slow' ? 0.45 : 1) - light.now) * Math.min(1, raw * 8);
    const D = W[3] * cam.d * (1 + zoom), asp = canvas.width / Math.max(1, canvas.height), sp = split.t < 1 ? split.k * Math.pow(1 - split.t, 0.5) * (split.t < 0.06 ? split.t / 0.06 : 1) : 0, red = odd === 'red', n = Math.floor(Math.min(HORDE, folks(dt) * thin * (odd === 'many' ? 1.4 : 1) * (shown ? WAYS[rest0.i]?.rest?.many ?? 1 : 1) * (had < 30 ? 1 : surge.now))), few = clamp01((n - 8) / 90), tint = COLORS[shown][0];
    /* 敵の体力。攻めの強さが追いつくほど、少ない手数で倒れる（1 なら一撃） */ const tough = Math.max(1, Math.min(6, 1 + (1.5 - (sim.strength() - sim.foeHp())) * 1.2));
    const afraid = clamp01((sim.hour() - from30(11.8)) / (from30(15.2) - from30(11.8))) * 0.9, scared = Math.max(afraid, had < 30 ? 0 : 0.75 * clamp01(fleeT));
    put(O.cam, sideX(D), D * cam.eye, D, cam.tilt); put(O.cine, calm ? 0 : cam.roll + kick * 0.03 * S(time * 9), had, W[2] * reach() * 0.92, faceOf()); put(O.chief, calling, callKind, callSet, chiefHp); calling = 0; put(O.lord, 0, 0, 0, size); chiefs.forEach((c, k) => { const l = lords[k]; put(O.lords + k, l?.[0] ?? 0, l?.[2] ?? 0, c.i >= 0 && l?.[3] > 0 ? 1.1 * size : 0, 0); }); had = n; put(O.awe, awe[0], awe[1], awe[2], awe[3]); put(O.view, asp, focus(), time, dt); put(O.hero, lx, ly, -0.3, far); 
    { /* 近くで1体ずつ戦う敵のほかは、画面の奥まで埋める大群（gpu.wgsl の tide）。数が増えるほど遠くまで広がり、霧が晴れ、刃も遠くまで届く */
      const close = Math.floor(Math.min(n, 9000, 1.15 * W[1] ** 2)), rest1 = n - close, big1 = clamp01(Math.log10(Math.max(1, n) / 1500) / 2.3), z0 = W[1] * 0.3, slope = (1.12 * asp) / focus(), end = Math.max(z0 + 5, Math.sqrt(rest1 / ((0.7 + 0.9 * big1) * slope) + (z0 + D) ** 2) - D); vast += (big1 - vast) * Math.min(1, raw * 0.8);
      put(O.sea, close, z0, end, Math.max(0.2, Math.min(1, (W[2] * reach()) / (0.15 * end)))); put(O.sea2, Math.min(1, 160 / end), Math.min(1, 900 / Math.max(1, rest1)), strikes.reduce((v, q) => (q[7] > 0 ? Math.max(v, Math.hypot(q[0], q[1]) + q[2] + 1) : v), 0), Math.min(1, 1500 / Math.max(1, rest1))); put(O.flood, flood, strikeNow ? 0 /* 必殺技は、ひとりも残さない */ : Math.min(0.88, 1.35 * flood), 0, 0); }
    put(O.crowd, n, W[1] * (0.36 + 0.64 * few), W[5] * (red ? 1.5 : 1) * (scripted && !lone ? 0.3 : 1), go);
    put(O.tint, ...tint, calm ? 0 : Math.min(1.8, shake)); put(O.tint2, ...COLORS[shown][1], Math.min(0.12, marks.flag * 0.006) + Math.min(0.08, s.rites[0][0] * 0.005) + (raised > 0 ? 0.12 : 0)); put(O.misc, strikes.length, time * 13.7, tough, feel.flash ? Math.min(1, white) : Math.min(0.06, white));
    put(O.top, ...P.top, G.sky); put(O.low, ...P.low, G.town); put(O.fog, ...P.fog, G.ground); put(O.moon, ...(red ? [1.1, 0.22, 0.14] : P.moon), P.mr); { const n = s.night, r = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1; put(O.dusk, moonAt(raw), n ? Math.sin(n * 0.83) * 1.75 : 0, n ? (r - 0.5) * 0.26 : 0, (n % 97) + 1); } put(O.moons, extra += (0 - extra) * Math.min(1, raw * 3), swept[4], 0, blaze); put(O.ward, ...swept.slice(0, 4)); put(O.mind, ...shine.slice(0, 4)); put(O.mind2, ...shine.slice(4, 8)); put(O.shade, lampOut ? 0 : shadeOf(grain()), ...pointed(raw)); put(O.sky, P.mx, P.my, G.fall, lampOut ? 0 : P.warm);
    put(O.ex, scared, light.now, still.now, W[4]); put(O.cut, ink, rush, sp, split.a); put(O.tone, rush, grey.now, dim.now, lift());
    put(O.boss, boss?.x ?? 0, boss?.z ?? W[2] * 0.62, boss?.s ?? 1, boss?.slip ?? 0); put(O.boss2, boss?.flash ?? 0, boss?.gone ?? 0, hop, time);
    put(O.gem, ...gem, g0[2] * 10 + g0[1]); put(O.body, 0, W[4] * 1.02 + hop, -0.35, W[4] * 0.42); put(O.aura, ...(COLORS[shown][0].map((v, i) => v + gem[i] * fed * 0.4) as RGB), Math.min(1.7, power + fed * 0.2)); put(O.aura2, au[0] * (0.7 + 0.5 * power), au[1], au[2], roll);
    warps = warps.filter((w) => (w.t += raw / w.life) < 1); for (let i = 0; i < 4; i++) { const w = warps[i]; if (w) put(O.warp + i, w.x, w.y, w.k > 0 ? w.r * (1 - Math.pow(1 - w.t, 2)) : w.r, w.k * (w.k > 0 ? 1 - w.t : Math.min(1, w.t * 6, (1 - w.t) * 8))); else put(O.warp + i, 0, 0, 0, 0); }
    lights = lights.filter((l) => (l.t += dt) < l.life); for (let i = 0; i < 8; i++) { const l = lights[i]; if (l) { const f = l.p * Math.pow(1 - l.t / l.life, 0.7); put(O.light + i * 2, l.x, W[4] * 1.7, l.z, l.r); put(O.light + i * 2 + 1, l.c[0] * f, l.c[1] * f, l.c[2] * f, 0); } else { put(O.light + i * 2, i ? 0 : W[2] * 0.85, W[4] * 1.7, i ? 0 : W[2] * 0.4, 0); put(O.light + i * 2 + 1, 0, 0, 0, 0); } }
    let sum = 0; for (let i = 0; i < MAX_SPOUTS; i++) { const q = spouts[i]; if (q) { sum += q[3]; data.set(q, (O.spout + i * 4) * 4); data[(O.spout + i * 4) * 4 + 3] = sum; } else data[(O.spout + i * 4) * 4 + 3] = sum; }
    data[(O.light + 1) * 4 + 3] = vista(PLACES.indexOf(to), raw); data[(O.light + 3) * 4 + 3] = 0.62; data[(O.light + 5) * 4 + 3] = 0; data[(O.light + 7) * 4 + 3] = deep(); data[(O.light + 9) * 4 + 3] = scripted || aweKind >= 0 || calm ? 0 : 1; data[(O.light + 15) * 4 + 3] = calm ? 0.2 : R.scale < 0.85 ? 0.45 : 1; data[(O.light + 11) * 4 + 3] = boss || strikeNow ? 0 : 0.3 * clamp01(tough - 1.3);
    strikes.forEach((q, i) => data.set(q, (O.strike + i * 2) * 4));
    /* 光の一覧。地面のものを先に、残りを奥から */
    const aged = (l: Live) => { if (l.delay > 0) { l.delay -= dt; return true; } l.t += dt / l.life; const w = go, g = l.under || l.walk; if (l.walk && l.a[0] < W[4] * 1.1) l.t = Math.max(l.t, 0.86); l.a[0] += l.v[0] * dt - (g ? w * 0.86 : 0); l.a[1] += l.v[1] * dt; l.a[2] += l.v[2] * dt - (g ? w * 0.5 : 0); if (l.kind === FX.art && l.v[1] > 0 && l.seed === DECAL.rock) l.v[1] -= 16 * dt; if (l.kind === FX.art && (l.seed === DECAL.pillar || l.seed === DECAL.gate) && l.v[1] > 0 && l.a[1] > l.a[3] * 0.86) l.v[1] = 0; if (l.kind === FX.art && l.v[1] < -20 && l.a[1] < l.a[3] * 0.9) { l.a[1] = l.a[3] * 0.9; l.v[1] = 0; } if (l.grow) l.a[3] *= 1 + l.grow * dt; return l.t < 1; }; { let n = 0; for (const l of live) if (aged(l)) live[n++] = l; live.length = n; }
    low.length = high.length = 0; for (const l of live) if (l.delay <= 0) (l.under ? low : high).push(l); high.sort((a, b) => b.a[2] - a.a[2]); const all = Math.min(MAX_FX, low.length + high.length);
    for (let i = 0; i < all; i++) { const l = i < low.length ? low[i] : high[i - low.length], o = i * 16; fxs.set(l.a, o); fxs.set(l.b, o + 4); fxs[o + 8] = l.t; fxs[o + 9] = l.kind; fxs[o + 10] = l.power; fxs[o + 11] = l.seed; fxs.set(l.col, o + 12); fxs[o + 15] = l.dark; }
    data[O.moons * 4 + 2] = all; data[(O.light + 13) * 4 + 3] = Math.min(low.length, MAX_FX);
    const fall0 = odd === 'rain' ? 1 : odd === 'snow' ? 2 : odd === 'petal' ? 3 : WAYS[rest0.i]?.rest?.fall ?? G.fall; data[O.sky * 4 + 2] = fall0;
    shot = { foes: n, under: Math.min(low.length, MAX_FX), fx: all, flows: stir(all, raw), spout: sum, fall: fall0 && !calm ? 900 : 0, boss: !!boss }; if (!held0) R.draw(shot);
  };
  return {
    frame, react, wave, glint: hero.glint, turns: () => turnsOf(grain()).filter((id) => sim.save.night || !id.startsWith('4.')) /* 目の変化は、目覚めてから */, tally() { const t = R.tally(); rear = t.rear; near = t.near; lords = t.lords; fellNow = chiefly() ? fellNow + t.felled : 0; /* 倒れた数は、体力が 0 と読めるより1枚早く届く */ receive(t.blows); struck += t.blows; if (strikeNow) strikeNow.kills += t.kills; else if (chain.t > 0) chain.n += t.kills; if (t.got) fed = Math.min(1, fed + 0.12 + t.got * 0.012); return t; },
    /** 心の声（mind.ts）の、文字の絵と、映し方の値 */ words: (c: HTMLCanvasElement) => R.words(c), set shine(v: number[]) { shine = v; }, /** 強化を打った。月がひと揺れ昇る */ lift(k: number) { luna.v = Math.min(0.5, luna.v + k); },
    /** はじめから遊び直す。前の札・姿・場所を消す */ anew() { seat(); W = goal(); },
    /** 場面を見せている間 */ get still() { return staged(); }, get fighting() { return !!boss && !boss.gone; },
    /** 抜け殻の前で、手を止めている間 */ get meeting() { return aweKind === MEET; }, set talking(v: boolean) { talking = v; }, set waiting(v: boolean) { waiting = v; }, /** 必殺技の最中 */ get striking() { return !!strikeNow || losing > 0; }, set onUlt(f: typeof onUlt) { onUlt = f; }, /** 最後の相手の、必殺技の帯 */ set onKing(f: typeof onKing) { onKing = f; }, set onShell(f: typeof onShell) { onShell = f; }, set onPointed(f: typeof onPointed) { onPointed = f; },
    set onHabit(f: typeof onHabit) { onHabit = f; }, /** 群れが畏れて、主人公が手を止めている */ get awed() { return aweKind >= 0; }, /** 頭の上の、画面での場所（0〜1）と、粒の色 */ get crown() { return spot(0, W[4] * 2.35, -0.35); }, get gemHue() { const m = Math.max(...gem); return gem.map((v) => Math.round(Math.min(1, 0.25 + (v / m) * 0.75) * 255)).join(','); },
    set onShout(f: typeof onShout) { onShout = f; }, set title(v: boolean) { title = v; if (!v) { scripted = 0; shotIn = 26; } }, get cine() { return !!cine; },
    set onCast(f: typeof onCast) { onCast = f; }, set onForm(f: (n: number) => void) { onForm = f; }, set onChief(f: typeof onChief) { onChief = f; }, set onOmen(f: (o: Omen) => void) { onOmen = f; }, get over() { return over; },
    /** 死と目覚め。合図を受け取り、暗い画面が明けたら wake か rise、絵が済んだら hunt を呼ぶ */ set onRouse(f: typeof onRouse) { onRouse = f; }, slay, wake, rise, hunt, /** 揺れと強い光 */ feel, ward, /** 群れを払っている間 */ get warded() { return hand.t > 0; },
    /**
     * はじめての夜の始まり。敵はまだいない。うつむいて立つ体から、黒い気が噴き出し、顔を上げて歩き出す。
     * 気が噴く秒と、歩き出す秒を返す（言葉は index.ts が重ねる）
     */
    awaken() {
      const T = 8.2, at = 2.1, go = 6.3, K = kitOf(0, 1.1, false), base = gait(0.6, 0, 0), H = K.H; boss = null; prone.now = prone.to = glare = 0; grey.t = dim.t = still.t = 0; hand.t = 0; const rage: RGB = [1.6, 0.06, 0.05], X = K.as({ col: rage, sub: [0.9, 0.05, 0.12] }); act = null; live = []; later = []; lull = T + 1.2; scripted = go; blaze = 0; flare = 0;
      const low: Partial<Pose> = { ...LOOSE, hip: [0, -0.05, 0], chestR: [0.32, 0, 0], headR: [0.72, 0, 0] }, f = track([[0, low], [(at - 0.25) / T, low], [(at + 0.12) / T, { ...AWAKE, chestR: [-0.34, 0, 0], headR: [-0.62, 0, 0] }], [(at + 1.2) / T, { ...AWAKE, headR: [-0.2, 0, 0] }], [(go - 0.8) / T, { ...LOOSE, headR: [0.12, 0, 0] }], [go / T, {}], [1, {}]], base); act = { f, t: 0, len: go, hop: 0 };
      if (!calm) cine = { t: 0, len: T, cuts: [[0, s0(0.5, 0.2, 0.02, 0.1, 0, -0.78), true], [0.02, s0(0.56, 0.16, 0, 0.12, 0.02, -0.7), false], [at / T, s0(0.86, 0.09, -0.04, 0.2, -0.05, -0.5), true], [(at + 1) / T, s0(1.02, 0.12, -0.02, 0.26, 0, -0.46), false], [(go - 0.4) / T, { ...shotOf(0, 0, 0) }, false]], i: -1 }; K.dim(0.72, at); K.wait(0.5, () => cry('breath'));
      for (let i = 0; i < 9; i++) K.wait(0.7 + i * 0.15, () => { K.fx(FX.dust, { x: rnd(-0.4, 0.4) * H, y: H * 0.3, z: rnd(-0.2, 0.5), r: H * 0.4, asp: 1.2, life: 1, vy: H * 0.9, col: [0.01, 0.002, 0.004], dark: 1.9, grow: 0.8 }); X.spray(1, 6 + i * 4, { y: 0.1, area: H * 0.4, up: 3 + i * 0.4, life: 0.9 }); K.shake(0.04 + i * 0.03); blaze = Math.max(blaze, 0.1 + i * 0.03); });
      K.wait(at, () => { // 噴き出す
        K.ink(1); K.stop(0.12); K.shake(2); K.rush(1); K.warp(0, H, 0, 1.5, 2.1, 0.9); cry('tide', '7'); cry('break'); X.light(0, 0, H * 6, 0.9, 1.1); K.dim(0.45, 3.4);
        K.fx(FX.crack, { r: H * 3.4, life: 5, under: true, seed: 1, dark: 1 }); for (let i = 0; i < 5; i++) X.fx(FX.ring, { y: 0.08 + i * H * 0.2, r: H * (5 + i * 3), life: 0.9, delay: i * 0.09, power: 1.2, tilt: i * 0.08, dark: 0.8 }); for (let i = 0; i < 9; i++) K.fx(FX.dust, { x: rnd(-1.6, 1.9) * H, y: H * rnd(0.6, 1.9), z: 2 + i * 0.1, r: H * rnd(1.6, 2.6), life: 3.8 + rnd(0, 0.8), vx: rnd(-0.2, 0.2) * H, col: [0.09, 0.002, 0.004], dark: 0.7, grow: 0.12 }); // 赤い靄。黒い気の形が、ここに浮かぶ
        X.spray(1, 200, { y: H * 0.8, out: H * 8, up: 12, spread: 3, life: 1.6 }); for (let i = 0; i < 70; i++) { const a = rnd(0, 6.283), v = H * rnd(1.5, 7); K.fx(FX.dust, { x: C(a) * 0.3, y: H * rnd(0.3, 1.6), z: -0.2 + S(a) * 0.3, r: H * rnd(0.05, 0.16), asp: 1, life: rnd(1, 2.4), vx: C(a) * v, vy: H * rnd(0.3, 4), vz: S(a) * v * 0.3, col: [0, 0, 0], dark: 2 }); }
        for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; K.fx(FX.dust, { x: C(a) * H * 0.6, y: H * 0.6, z: S(a) * H * 0.4, r: H * 0.9, asp: 0.9, life: 1.9, vx: C(a) * H * 4, vy: H * rnd(0.4, 1.4), vz: S(a) * H * 2, col: [0.008, 0.001, 0.004], dark: 1.9, grow: 1 }); }
      });
      const V = K.as({ col: [0.07, 0.001, 0.004], sub: [0.05, 0.001, 0.004] }); for (let i = 0; i < 34; i++) K.wait(at + 0.05 + i * 0.085, () => { const u = 1 - i / 34, a = rnd(0, 6.283); blaze = Math.max(blaze, 0.35 + 0.65 * u); flare = Math.max(flare, 0.5 + 0.8 * u); for (let j = 0; j < 2; j++) { const b = a + j * 3, r = H * (0.7 + 0.8 * u), asp = rnd(1.6, 2.4); V.fx(FX.flame, { x: C(b) * H * (0.35 + 0.3 * u), y: r * asp * 0.92, z: 0.3 + S(b) * 0.2, r, asp, life: 0.7, seed: rnd(0, 9), under: true, dark: 1, power: 0.9 }); } for (let j = 0; j < 3; j++) K.fx(FX.dust, { x: rnd(-0.8, 0.8) * H, y: H * rnd(0.2, 1.6), z: -0.2, r: H * rnd(0.03, 0.1), asp: 1, life: 1.4, vx: rnd(-1.4, 1.4) * H, vy: H * rnd(1.5, 5), col: [0, 0, 0], dark: 2 }); K.fx(FX.dust, { x: C(a) * H * 0.6, y: H * 0.8, z: 0.5, r: H * (0.6 + 0.8 * u), asp: 1.3, life: 1.1, vy: H * (1.6 + 2.6 * u), col: [0.006, 0.001, 0.003], dark: 1.9, grow: 0.9 }); X.spray(1, Math.round(6 + 30 * u), { y: 0.1, area: H * 0.6, up: 6 + 13 * u, out: 2, life: 1 }); K.shake(0.35 * u); });
      return { at, go };
    },
    /** 空から着地する。灯の画面での場所（0〜1）と、足が着くまでの秒を返す */
    arrive() {
      const T = 1.1, sec = T * 0.56, K = kitOf(shown, 1.15, false); K.act(SWING.slam, T); scripted = T; lull = T + 1.6; K.still(sec);
      K.wait(sec, () => { const r = K.R * 1.5; white = 0.7; K.shake(1.6); K.warp(0, K.H * 0.6, 0, 1.4, 1.8, 0.8); K.fx(FX.crack, { r: r * 1.1, life: 3, under: true, seed: 1 }); K.fx(FX.ring, { y: 0.08, r: r * 2.2, life: 0.8, power: 1.3 }); K.fx(FX.dust, { y: 0.5, r: r * 1.1, asp: 0.6, life: 1.2, col: [0.06, 0.06, 0.07], dark: 1 }); K.spray(1, 260, { y: 0.4, out: 12, up: 9, life: 1.2 }); K.light(0, 0, r * 2, 2.4, 0.9); K.hit(0, 0, r * 1.6, { lift: 11, push: 12 }); cry('cast', 'kabuto'); });
      return { x: lampX, y: lampY, sec };
    },
    /** 確認用 */
    debug: { off: R.off, get gpu() { return [...R.gpu]; }, get scale() { return R.scale; }, get thin() { return thin; }, get chiefs() { return chiefs.map((c, k) => (c.i < 0 ? '' : `${k}:${c.t.toFixed(0)}s(${(lords[k] ?? []).map((v) => Math.round(v)).join()})`)).filter(Boolean).join(' '); }, get press() { return `${near}n ${flood.toFixed(1)}`; },
      /** いまの1フレームぶんの値を取り出す */ snap: () => ({ data: [...data], fxs: [...fxs.subarray(0, (shot?.fx ?? 0) * 16)], shot }),
      /** 同じ1フレームを n 回描いて、1回あたりのミリ秒を返す。進みは止める */
      async replay(q: { data: number[]; fxs: number[]; shot: NonNullable<typeof shot> }, n: number, dt = 0) { held0 = true; const put = () => { data.set(q.data); data[O.view * 4 + 2] += (tock += dt); data[O.view * 4 + 3] = dt; data[O.crowd * 4 + 3] = 0; q.shot.flows ??= 0; fxs.set(q.fxs); }; put(); R.draw(q.shot); await R.settled(); const t = performance.now(); for (let i = 0; i < n; i++) { put(); R.draw(q.shot); if (i % 4 === 3) await R.settled(); } await R.settled(); return (performance.now() - t) / n; }, resume() { held0 = false; }, /** 画質を決め打ちする */ quality(v: number) { trial = 1e9; calmFor = 0; R.scale = v; R.fluid.level = v < 0.85 ? 0 : 1; },
      /** 次からの転生で、溜め方を決め打ちする（-1 でもとに戻す） */ throe: (i: number) => { forced = i; },
      ward, swept: () => [...swept], habit: (i: number) => { act = null; habit(i); }, way: (i: number) => { if (WAYS[i].bout && !boss) come(0); detour(i, shown); }, cast: (k: number, j: number) => { act = null; heavy = 0; cast(k, j, false); }, form(f: number) { shown = f; W = goal(); }, tide(n: number) { sim.save.tide = n; swell(n); }, place(i: number) { to = PLACES[i]; P = { ...to }; }, come, fall, repel, beaten: () => { later.push({ t: 0, f: beaten }); }, answer: () => { if (boss) answer(boss); }, ult: (k: number) => { act = null; later.push({ t: 0, f: () => ult(k) }); }, end, ending, omen, summon, revere, husk: async (k: number, n: number, fresh = true) => { while (moulds.indexOf(k) < 0) { void mould(k); await new Promise((r) => setTimeout(r, 200)); } leave(k, n, fresh); }, tell: (t: number) => { act = null; later.push({ t: 0, f: () => { const K = kitOf(shown, 1, false), [a, b, c] = TEMPER[t]; K.hit(0, 0, K.R * a, { dir: FACE, arc: 1.4, lift: 6 * b, push: 7 * c }); tell(K, t, K.R); } }); }, rite: (k: number) => react({ type: 'rite', k, sec: 8, first: true }), shot(n: number) { cine = null; shotN = n; shotIn = 99; cam = { ...shotOf(shown, 0, n) }; }, cam: () => cam, move(i: number) { act = null; later = []; rest = 9; strike(kitOf(shown, 1, false), i < 0 ? behind(shown) : swing(shown, i, 5)); }, walk() { act = null; rest = 9; for (const r of cd) r.fill(9); }, lose: () => R.lose(), rest: (v: number) => { rest = v; }, stat: () => ({ gpu: R.gpu.map((v) => +v.toFixed(2)), fx: live.length, scale: R.scale, late: +late.toFixed(3), n: data[O.crowd * 4], shown, rear, near }) },
  };
}
/** 最初の夜の終わりの合図。曲を止める / 動けない / まぶたが落ちる / 帯 / 静けさ / 力を知る絵 / 気が弾ける / 群れが来る / 終わり */
export type Beat = 'silent' | 'limp' | 'dark' | 'woke' | 'cut' | 'hush' | 'learn' | 'burst' | 'flood' | 'done';
export type Scene = NonNullable<Awaited<ReturnType<typeof createScene>>>;
