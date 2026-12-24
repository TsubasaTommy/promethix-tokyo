/**
 * 眺める側。sim.ts の値と出来事を読み、何をどこに出すかを決めて render.ts に渡す。
 * 倒した数・燠・強さは sim.ts が正で、ここからは変えない（見つけた抜け殻など、見た目の記録だけは保存に書く）。
 */
import { AWAKE, KNEEL, LINGER, LONG, LOOSE, quilt, spanOf, steps, TURN, WAYS } from './ways';
import { END } from './wayside';
import { clamp01 } from '../env';
import { SWING, stand } from './poses';
import { mixPose, type Pose } from './pose';
import { crowd, load } from './art';
import { BOSS, createBoss } from './boss';
import { FIEND } from './figures';
import { DECAL, decals } from './decal';
import { FACES, FATES, FORMS, BOSSES, GEMS, ODD, PLACES, from30, type Mark, type Place } from './data';
import { BASE, createHero, HERO, SPAN } from './hero';
import { grainOf, shadeOf, turnsOf, type Grain } from './grain';
import { CHIEFS, nextChief } from './chiefs';
import { AGES, POINTED, SHELLS, shell } from './husks';
import { STAY } from './figures';
import { nextOmen, omenAt, type Omen, type World } from './omens';
import { adornSwing, habitPose, HABITS } from './habits';
import { ascend, behind, gait, strideOf, guard, parry, smooth, solemn, swing, track, type Move } from './moves';
import { BOSS_SHOT, cutsOf, aweShot, leadOf, shotOf, TITLE_SHOT, withLead, type Cut, type Shot } from './shots';
import { BURSTS, throeAt, throeIndex, throeOf, throePose, type Throe } from './throes';
import { FIRST_WARD, THROE_WARD, WAY_WARD, type Ward } from './wards';
import { createRenderer, MAX_FX, MAX_SPOUTS, MAX_STRIKES, O } from './render';
import { CURRENTS, MAX_FLOWS, WAKES } from './fluid';
import { called, levelsOf, mark, type Event, type Sim } from './sim';
import { COLORS, FACE, FX, HEAVY, SKILLS, type FxOpt, type Kit, type RGB } from './vfx';

/** 段ごとの景色の広さ。[人数, 広がり, 届く長さ, カメラの距離, 主人公の大きさ, 群れの速さ] */
const WIDE = [[520, 17, 3.1, 7.8, 1, 5], [750, 25, 4.2, 9.8, 1.15, 5.4], [1300, 34, 5.8, 12, 1.35, 6], [2100, 43, 7.6, 14, 1.6, 6.6], [3200, 53, 9.6, 16.5, 1.9, 7.6], [4400, 63, 11.6, 18.5, 2.15, 8], [5800, 73, 14, 21, 2.5, 9], [7000, 83, 17, 23.5, 2.85, 9.8], [8500, 91, 20, 26, 3.2, 10.6], [10000, 98, 23, 29, 3.6, 11.5], [10000, 98, 27, 29, 3.6, 11.5]];
/** 勢い（0〜7）ごとの倍率。強化を打って勢いが上がるたびに、カメラが引き、間合いと人数が一気に広がる */
const SURGE = { reach: [0.72, 0.8, 0.9, 1, 1.1, 1.26, 1.44, 1.65], cam: [0.6, 0.7, 0.82, 0.95, 1.08, 1.22, 1.37, 1.55], men: [0.06, 0.13, 0.22, 0.36, 0.52, 0.72, 0.95, 1.25], pace: [0.6, 0.68, 0.75, 0.82, 0.88, 0.94, 1, 1.1], /** 群れの足の速さ */ rush: [0.62, 0.7, 0.8, 0.88, 0.95, 1.02, 1.1, 1.2] };
/** 最初の夜だけの歩み。はじめは押されて後ずさり、踏みとどまり、やがて前へ出る */
const STRIDE = [-0.16, 0, 0.45, 0.6, 0.7, 0.8, 0.9, 1];
/** 勢いごとの色。鉄 → 焼けた鉄 → 炎 → 青い炎 → 白金 */
const TEMPERED: RGB[] = [[0.95, 1.05, 1.25], [1.9, 1.15, 0.45], [2.3, 0.7, 0.16], [0.55, 1, 2.7], [2.4, 2, 1.35]];
export const HUE = ['255,180,80', '255,160,70', '255,190,80', '255,130,50', '255,90,60', '90,255,215', '205,110,255', '255,60,90', '255,240,190', '150,190,255', '255,255,255'];
/** 体から立つ気。段ごとの [高さ, 荒さ（大きいほど細かく裂ける）, 暗さ（体の後ろを沈める強さ）, 転生した直後からある強さ, 昇る粒の種類] */
const AURA = [[0.05, 1, 0.3, 0, 1], [0.065, 0.9, 0.3, 0.12, 1], [0.08, 1.1, 0.35, 0.18, 1], [0.075, 0.6, 0.5, 0.22, 1], [0.1, 1.7, 0.6, 0.28, 1], [0.12, 0.7, 0.9, 0.32, 3], [0.13, 1.1, 0.8, 0.36, 1], [0.13, 1.8, 0.75, 0.4, 1], [0.15, 0.55, 0.15, 0.44, 3], [0.17, 0.75, 0.5, 0.48, 3], [0.2, 0.9, 0, 0.34, 3]];
type Live = { kind: number; a: number[]; b: number[]; v: number[]; t: number; life: number; delay: number; power: number; seed: number; col: RGB; dark: number; grow: number; under: boolean; walk: boolean };
const C = Math.cos, S = Math.sin;

export async function createScene(canvas: HTMLCanvasElement, sim: Sim, calm: boolean, cry: (kind: string, id?: string) => void, lost: (why: string) => void) {
  const beast = createBoss(), [hero, folk, moon, forms] = await Promise.all([createHero(sim.form), crowd(), fetch('/stage/moon.webp').then(async (r) => createImageBitmap(await r.blob())), load('fx').catch(() => null)]);
  const life = new AbortController(), stamps = decals(forms), R = await createRenderer(canvas, { foes: folk, decal: stamps, hero: hero.canvas, moon, bossSize: BOSS }, (why) => { life.abort(); lost(why); });
  for (const b of [...folk, moon, forms]) if (b instanceof ImageBitmap) b.close(); stamps.width = stamps.height = 0; // GPU へ送り終えた絵は手放す
  if (!R) return null;
  load('fiend').then((b) => { R.figures(b); b.close(); }).catch((e) => console.warn('[karu]', e));
  const { data, fxs } = R, put = (o: number, ...v: number[]) => data.set(v, o * 4);
  let time = 0, far = 600, shown: number, P: Place, to: Place, /** 終わりの場面で、月が太陽へ昇る高さ（0 なら、いつもの月）*/ rising: number, /** 朝の色の混ざり具合 */ sun: number;
  let live: Live[] = [], later: { t: number; f: () => void }[] = [], strikes: number[][] = [], pulls: { x: number; z: number; r: number; v: number; t: number }[] = [];
  let lights: { x: number; z: number; r: number; p: number; t: number; life: number; c: RGB }[] = [], warps: { x: number; y: number; r: number; k: number; t: number; life: number }[] = [], spouts: number[][] = [];
  let shake = 0, white = 0, freeze = 0, ink = 0, inkWait = 0, rush = 0, split = { k: 0, a: 0, t: 1, life: 1 }, dim = { k: 0, t: 0, now: 0 }, grey = { k: 0, t: 0, now: 0 }, still = { t: 0, now: 0 }, light = { t: 0, now: 1 };
  let blows = 0, act: { f: (t: number) => Pose; t: number; len: number; hop: number; flip?: [number, number]; /** 転がる回数 */ spins?: number; /** 癖や、駆け抜ける技のとき。歩く速さ */ walk?: number; /** 癖か */ manner?: boolean } | null = null, pose: Pose = stand(0, 1), phase = 0, step = 0, speed = 0, rest = 0.6, scripted = 0, lampOut = 0, over = 0;
  /* カメラ。cam がいまの構えで、want へ寄っていく */
  let cam: Shot = { ...TITLE_SHOT }, shotN = 0, shotIn = 24, title = true, cine: { t: number; len: number; cuts: Cut[]; i: number } | null = null, open = 1, openV = 0, raised = 0, kick = 0;
  /** いまの広さ。大きな姿ほど、もとが広いので、倍率は控えめにする */
  const goal = (): number[] => { const w = WIDE[shown], t = title ? 3 : Math.min(7, sim.save.tide), soft = shown < 4 ? 1 : Math.max(0.45, 1 - (shown - 3) * 0.1), m = (l: number[]) => l[t] ** soft; return [w[0], Math.min(104, w[1] * m(SURGE.reach) ** 0.6), w[2] * m(SURGE.reach), w[3] * m(SURGE.cam), w[4], w[5] * SURGE.rush[t]]; };
  let zoom = 0, zoomV = 0, gush = 0; // カメラの引きの、ばね。gush は、広がっていく間
  const lift = () => cam.foot + (FOCUS * (cam.eye - cam.tilt)) / (1 + cam.eye * cam.tilt), sideX = (D: number) => D * cam.side * Math.min(1, canvas.width / Math.max(1, canvas.height) / 1.7);
  const rnd = (a = 0, b = 1) => a + (b - a) * Math.random();
  let near = 0, had = 0; // 剣の届く所にいる人数と、前のフレームの人数
  let shot: Parameters<typeof R.draw>[0] | null = null, held0 = false; // 計測用（debug.snap / debug.replay）
  let go = 0, rear = 0, backCd = 0, flare = 0, fed = 0, motes = 0; // 背後にいる人数、振り返るまでの間、気の燃え上がり、燠に触れた光
  const gem = [...GEMS[sim.place()][0]] as RGB;
  /* 群れの絵の組。要るようになったら読み、届くまでは手前の組で代わりをする */
  const faces = [true, false, false, false], asked = new Set<number>();
  const faceOf = () => { const v = FACES[PLACES.indexOf(to)] ?? 0, need = Math.ceil(v); for (let i = 1; i <= need; i++) if (!asked.has(i)) { asked.add(i); crowd(i).then((l) => { R.crowd(l, i); for (const b of l) b.close(); faces[i] = true; }).catch((e) => { setTimeout(() => asked.delete(i), 30000); console.warn('[karu]', e); }); } let w = v; while (w > 0 && !faces[Math.ceil(w)]) w = Math.ceil(w) - 1; return w; };
  /** オプションで切れるもの。画面の揺れと、画面が白く光ったり裏返ったりする光 */ const feel = { shake: true, flash: true };
  let punch = 0; // カメラが一瞬寄る強さ
  const FOCUS = 2.75, focus = () => FOCUS * (1 + punch * 0.075);
  const spot = (x: number, y: number, z: number): [number, number] => { const D = W[3] * cam.d * (1 + zoom), high = D * cam.eye, tilt = cam.tilt, LIFT = lift(), k = 1 / Math.sqrt(1 + tilt * tilt), s = tilt * k, dx = x - sideX(D), dy = y - high, dz = z + D, d = Math.max(0.6, dz * k - dy * s), up = dy * k + dz * s, asp = canvas.width / canvas.height; const X = (dx * FOCUS) / d / 2, Y = -((up * FOCUS) / d + LIFT) / 2, grow = 1 + Math.abs(S(cam.roll)) * 1.75; return [((X * C(cam.roll) + Y * S(cam.roll)) * grow) / asp + 0.5, (-X * S(cam.roll) + Y * C(cam.roll)) * grow + 0.5]; };

  const kitOf = (form: number, k: number, silent: boolean, col = COLORS[form][0], sub = COLORS[form][1]): Kit => {
    const K: Kit = {
      R: W[2] * reach() * (silent ? 0.66 : 1), D: W[3], H: W[4] * (silent ? 0.74 : 1), col, sub, k, old: silent, rnd,
      fx(kind, o: FxOpt) { if (live.length >= MAX_FX - 8) return; const p = o.to ? [...o.to, o.asp ?? 1] : [o.yaw ?? 0, o.tilt ?? 0, o.roll ?? 0, o.asp ?? 1]; live.push({ kind, a: [o.x ?? 0, o.y ?? 0, o.z ?? 0, o.r], b: p, v: [o.vx ?? 0, o.vy ?? 0, o.vz ?? 0], t: 0, life: o.life ?? 0.5, delay: o.delay ?? 0, power: (o.power ?? 1) * k, seed: o.seed ?? rnd(), col: o.col ?? col, dark: o.dark ?? 0.3, grow: o.grow ?? 0, under: !!o.under, walk: !!o.walk }); },
      hit(x, z, r, o = {}) { if (strikes.length < MAX_STRIKES) strikes.push([x, z, r, o.dir ?? 0, o.arc ?? 7, o.lift ?? 6, (o.push ?? 6) * (1 + 0.06 * Math.min(12, marks.wind)), o.power ?? 3]); },
      line(len, dir, w, o = {}) { if (strikes.length < MAX_STRIKES) strikes.push([o.x ?? 0, o.z ?? 0, len, dir, -w, o.lift ?? 6, o.push ?? 6, o.power ?? 3]); },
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
      as: (o) => kitOf(form, o.k ?? k, silent, o.col ?? col, o.sub ?? sub),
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
  const warmth = () => (sim.save.ended ? 0.22 : 0);
  /** 札・姿・場所・朝の名残を、保存に合わせる */
  const seat = () => { count(); shown = sim.form; to = PLACES[sim.place()]; P = { ...to }; rising = 0; sun = warmth(); }; seat();
  let W = [...WIDE[sim.form]];
  const body = (i: number) => Math.log10(1 + sim.save.body[i]); // 段が増えるほど、伸びはゆるやかに
  const reach = () => (0.86 + 0.26 * Math.min(1.6, body(0))) * (1 + Math.min(0.35, marks.long * 0.03));
  const pace = () => (sim.rite.hot(2) > 0 ? 1.45 : 1) * (0.74 + 0.36 * Math.min(1.8, body(1)) + shown * 0.03);
  /** 奥行きを縮めて当てる割合。小さいほど、刃が奥の列まで届く。刃の節目・勢い・姿で伸びる */
  const deep = () => 1 / (1.55 + 0.22 * Math.min(4, mark(sim.save.body[0])) + 0.07 * Math.min(7, sim.save.tide) + 0.05 * shown);
  const force = () => 0.75 + 0.35 * Math.min(1.8, body(2));

  /** 最初の夜は1体から。強化を打つほど、通りの奥から悪魔が出てくる。[その夜に打った段, 数] */
  const COME = [[0, 1], [5, 2], [11, 3], [18, 5], [28, 9], [42, 16], [65, 32], [100, 60], [150, 110], [230, 190], [340, 330], [450, 560]];
  const bought = () => levelsOf(sim.save, shown);
  const folk0 = () => { const b = bought(), n = sim.save.night; if (shown) return WIDE[shown][0] * SURGE.men[Math.min(7, sim.save.tide)] * (0.7 + 0.3 * clamp01(Math.log10(1 + b) / 2)); let i = 0; while (i < COME.length - 2 && b >= COME[i + 1][0]) i++; const [a, c] = [COME[i], COME[i + 1]], v = a[1] + (c[1] - a[1]) * clamp01((b - a[0]) / (c[0] - a[0])); return Math.max(v, n ? 6 : 1); };
  /** 群れは、増えるときはぞろぞろと来る。減るとき（転生）は、すぐ */
  let folkNow = 0; const folks = (dt: number) => { if (title || (lull -= dt) > 0) return (folkNow = 0); /* 題の間と、降り立ってすぐは、誰もいない */ const v = folk0() + called(sim.save.body[3], shown); return (folkNow = v < folkNow ? v : Math.min(v, folkNow + dt * (1 + v * 0.5))); };
  const grain = (): Grain => grainOf(sim.save, shown);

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

  /* ── ふだんの剣。刃と手数の節目（10・25・50・100段）を越えるたびに、一振りそのものが変わる ── */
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
  const ct = (k: number, j: number) => { const l = sim.save.best[k][j]; return (FORMS[k].skills[j].ct * (0.55 + 0.45 / (1 + l / 60))) * (k < shown ? 1.6 : 1); };
  const wide = (k: number, j: number) => 1 + 0.17 * Math.min(4, mark(sim.save.best[k][j])) + 0.12 * Math.min(1, Math.log10(1 + sim.save.best[k][j]));
  const cast = (k: number, j: number, silent: boolean) => { const id = FORMS[k].skills[j].id, m = Math.min(4, mark(sim.save.best[k][j])), K1 = kitOf(k, silent ? 0.62 : 1.05, silent), K2 = k < 2 ? K1.as({ col: TEMPERED[m] }) : K1; SKILLS[id](K2, m, wide(k, j)); if (!silent && m) garnish(K2, m); cd[k][j] = ct(k, j); if (HEAVY.has(id)) heavy = 3; if (!silent) { onCast(k, j); cry('cast', id); } };
  /** 技の節目のぶんの、共通の飾り。1 足もとの紋 / 2 背の光 / 3 炎の柱が囲む / 4 画面が裏返る */
  const garnish = (K: Kit, m: number) => {
    K.fx(FX.sigil, { y: 0.05, r: K.H * (1.3 + m * 0.35), life: 0.9, under: true, power: 0.6 + m * 0.15 }); if (m > 1) K.fx(FX.rays, { y: K.H * 1.1, z: 0.8, r: K.H * (1.8 + m * 0.5), tilt: 1.57, life: 0.7, power: 0.5, dark: 0 });
    if (m > 2) for (let i = 0; i < 5; i++) K.wait(0.15 + i * 0.07, () => { const a = -0.3 + i * 0.42, d = K.R * 0.95, x = C(a) * d, z = Math.max(0.3, S(a) * d); K.fx(FX.pillar, { x, y: K.H * 1.6, z, r: K.H * 0.42, asp: 3.2, life: 0.5 }); K.hit(x, z, K.R * 0.28, { lift: 11 }); }); if (m > 3) K.wait(0.5, () => { K.ink(0.8); K.stop(0.06); K.fx(FX.ring, { y: K.H, r: K.R * 2.2, life: 0.7, power: 1.3 }); });
  };
  /** いちばん新しい段は構えて放つ。前の段の技は、少し弱い光で、体の動きと関係なく重なる */
  const choose = () => {
    let best: [number, number] | null = null, low = 0;
    for (let k = shown; k >= Math.max(0, shown - 1); k--) for (let j = 0; j < 5; j++) if (sim.save.best[k][j] && cd[k][j] <= 0 && !(heavy > 0 && HEAVY.has(FORMS[k].skills[j].id)) && cd[k][j] < low + (k === shown ? 0.001 : -4)) { low = cd[k][j]; best = [k, j]; }
    return best;
  };
  const chorus = () => { const l: [number, number][] = []; for (let k = 0; k < shown; k++) for (let j = 0; j < 5; j++) if (sim.save.best[k][j] && cd[k][j] <= 0 && !HEAVY.has(FORMS[k].skills[j].id)) l.push([k, j]); if (l.length) cast(...l[Math.floor(rnd(0, l.length))], true); };

  /* ── 大きな相手 ── */
  let parade = 0; // 節目で放つ技の、次の番
  let boss: { i: number; t: number; x: number; z: number; s: number; full: number; flash: number; gone: number; broken: number; next: number } | null = null;
  const come = (i: number) => { const b = BOSSES[i]; boss = { i, t: 0, x: 0, z: 0, s: 1, full: Math.min(b.size * W[4] * 1.35, W[3] * 0.62), flash: 1, gone: 0, broken: 0, next: 2 }; void beast.draw(i, 0, `rgb(${HUE[shown]})`).then(() => { if (boss?.i === i) R.boss(beast.canvas); }); beast.want(i + 1 < BOSSES.length ? i + 1 : i); const K = kitOf(shown, 1, false); K.still(0.9); K.dim(0.5, 1.2); K.shake(1); K.fx(FX.ring, { x: W[2] * 0.8, y: 0.1, z: 2, r: W[2] * 1.6, life: 1 }); ward('flee', 3); /* 群れの方が、先に逃げ出す */ cry('boss'); };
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
    // 溜め。光が体へ吸い込まれ、足もとの紋が重なり、画面が震えていく
    if (!d) for (let i = 0; i < (first ? 14 : 5); i++) K.wait((i / (first ? 14 : 5)) * swap * 0.92, () => { const u = i / (first ? 14 : 5); K.spray(4, 60 + 160 * u, { y: K.H, area: W[2] * (1.8 - u), life: 1.1, col: K.col }); K.fx(FX.ring, { y: K.H * (0.3 + u), r: W[2] * (1.6 - u * 1.3), life: 0.5, tilt: u * 0.6, power: 0.5 + u, dark: 0.4 }); K.shake(0.15 + u * 0.7); flare = Math.min(1.3, flare + 0.16); if (first && i % 4 === 1) K.fx(FX.sigil, { y: 0.05, r: K.H * (1.2 + u * 2.4), life: 1.6, under: true, power: 0.7 + u }); });
    if (first) { K.wait(swap - 0.16, () => { K.ink(1); K.stop(0.22); K.split(-0.6, 0.05, 0.7); }); }
    K.wait(swap, () => { zenith = false; white = first ? 1.1 : 0.55; shown = form; flare = 1.3; open = 0; openV = 9; onForm(form); K.ink(first ? 0.6 : 0); K.shake(first ? 1.8 : 0.9); K.rush(first ? 1.2 : 0.6); if (first) for (let i = 0; i < 4; i++) K.wait(0.12 + i * 0.2, () => { const q = kitOf(form, 1.1, false); q.fx(FX.ring, { y: q.H * (0.2 + i * 0.5), r: W[2] * (1.4 + i * 0.5), life: 0.9, tilt: (i - 1.5) * 0.35, power: 1.2 }); q.fx(FX.pillar, { x: C(FACE + i * 1.57) * W[2] * 0.7, y: q.H * 3.4, z: 1 + Math.abs(S(FACE + i * 1.57)) * W[2] * 0.5, r: q.H * 0.8, asp: 3.4, life: 0.8 }); q.hit(0, 0, W[2] * (1.2 + i * 0.5), { lift: 12, push: 10 }); q.spray(2, 160, { y: q.H * 1.2, area: q.H, out: W[2] * 0.7, up: 6, life: 2.6 }); q.shake(0.9); }); K.warp(0, K.H, 0, 1.6, 2, 0.9); const k = kitOf(form, 1.2, false); k.fx(FX.ring, { y: 0.1, r: W[2] * 2.6, life: 1.1, power: 1.4 }); k.fx(FX.pillar, { y: k.H * 4, r: k.H * 1.4, asp: 3, life: 1.1, power: 1.2 }); k.hit(0, 0, W[2] * 2.4, { lift: 11, push: 12 }); k.spray(1, 320, { y: 1, out: W[2] * 1.6, up: 10, life: 1.2 }); if (first) k.fx(FX.sigil, { y: 0.05, r: k.H * 3, life: 2.6, under: true, power: 1.3 });
      if (d && now) { const b = kitOf(form, 1.2, false, now.col, now.sub); K.shake(1.6); K.warp(0, K.H, 0, 1.4, 2, 0.8); BURSTS[(night * 3 + layer) % BURSTS.length](b, W[2], now.k); }
      // まとめて越えた夜のぶん、月が一つずつ落ちて弾ける
      for (let i = 1; i < Math.min(9, over); i++) K.wait(0.25 + i * 0.17, () => { const q = kitOf(form, 1.1, false), x = W[2] * (0.5 * i - 1), z = 1 + (i % 3) * W[2] * 0.3; q.fx(FX.beam, { x: x + q.H * 3, y: q.H * 8, z, to: [x, 0, z], r: q.H * 0.5, life: 0.5, col: [1.1, 1.35, 1.9] }); q.fx(FX.blast, { x, y: q.H * 0.5, z, r: q.H * 1.4, life: 0.6 }); q.fx(FX.ring, { x, y: 0.1, z, r: W[2] * 1.3, life: 0.8 }); q.hit(x, z, W[2], { lift: 11, push: 9 }); q.shake(0.9); }); });
  };
  /* ── 寄り道の転生（ways.ts）。場面をゆっくり見せ、次の夜のはじめに名残を残す ── */
  let aside: { i: number; t: number } | null = null, bow = { k: 0, t: 0 }, rest0 = { i: -1, t: 0 }, mate: { i: number; t: number; s: number } | null = null, look = -1, stepIn = 0, stepN = 0;
  const detour = (i: number, form: number) => {
    throe = null; const w = WAYS[i], swap = LONG * TURN, K = kitOf(shown, 1.1, false), foe = boss; later = []; for (const l of live) l.t = Math.max(l.t, 0.8); /* 前の技の光は、場面に残さない */ scripted = LONG; act = { f: w.pose(shown), t: 0, len: LONG, hop: 0 }; zenith = true; cine = { t: 0, len: LONG, cuts: w.shots.map((c): Cut => [c[0], c[1].tilt < 0.15 ? framed(c[1]) : c[1], c[2]]), i: -1 }; aside = { i, t: 0 }; bow = { k: w.crowd, t: swap }; recall(-1); mate = null; rest0 = { i: -1, t: 0 }; hand = { k: WAY_WARD[i] === 'kneel' ? 'part' : WAY_WARD[i], t: LONG - 0.3 }; cry('gather');
    if (!w.bout) boss = null; if (!w.moving) K.still(swap); K.dim(0.35, swap); w.draw(K, W[2]);
    if (w.bout && foe) K.wait(LONG * 0.55, fall); if (w.back) K.wait(swap - 1.1, () => { look = Math.max(0, form - 1); flare = 1.2; });
    K.wait(swap, () => { zenith = false; white = 0.6; shown = form; flare = 1; onForm(form); cry('turn'); K.shake(0.7); const k = kitOf(form, 1.1, false); k.fx(FX.ring, { y: 0.1, r: W[2] * 2.2, life: 1.2, power: 1.1 }); k.fx(FX.pillar, { y: k.H * 4, r: k.H, asp: 3, life: 0.9 }); k.hit(0, 0, W[2] * 1.8, { lift: 9, push: 12 }); k.spray(1, 240, { y: 1, out: W[2] * 1.4, up: 9, life: 1.2 });
      rest0 = { i, t: LINGER }; if (w.rest?.crowd) bow = { k: w.rest.crowd[0], t: w.rest.crowd[1] }; if (w.bout && foe) { const m = (mate = { i: foe.i, t: -1, s: BOSSES[foe.i].size }); K.wait(2.4, () => void beast.draw(m.i, 0, `rgb(${HUE[shown]})`).then(() => { if (mate === m && !boss) { R.boss(beast.canvas); m.t = 0; } })); } });
  };
  const linger = (dt: number) => {
    bow.t -= dt; if (aside && (aside.t += dt / LONG) >= 1) aside = null; if (rest0.i >= 0 && (rest0.t -= dt) <= 0) { rest0.i = -1; look = -1; }
    if (mate && mate.t >= 0) { mate.t += dt; if (mate.t > LINGER * 0.6) mate = null; } if (boss && !boss.gone) mate = null;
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
  /* ── 月。今夜、強化に使った燠のぶんだけ昇る。打つたびにひと揺れして、動いたことが目に見える ── */
  let shine: number[] = Array(8).fill(0); const luna = { at: sim.climb(), v: 0 }; /** 大きな月のほかに並ぶ月の数 */ let extra = 0;
  const moonAt = (raw: number) => { const dt = Math.min(raw, 0.05), to = rising || (zenith ? Math.max(luna.at, sim.climb()) : sim.climb()); if (calm) return (luna.at = to); luna.v += ((to - luna.at) * (rising ? 1.1 : 26) - luna.v * (rising ? 2 : 6.5)) * dt; return (luna.at = Math.max(0, Math.min(1.12, luna.at + luna.v * dt))); };

  /** 玉座に座る。暗くなり、燃やした命が空へ帰って、奪われた月が太陽に戻る。朝の中に、倒した魔王と同じ姿の影が座っている */
  const ending = () => { over = scripted = END.scene; act = null; boss = null; live = []; later = []; ward('gone', END.scene); const K = kitOf(10, 1, false); K.still(17); K.grey(1, 8.4); K.wait(1.2, () => { lampOut = 1; cry('fall'); }); K.dim(1, 8.6); K.wait(7.6, () => { rising = 1; cry('turn'); }); for (let i = 0; i < 26; i++) K.wait(2.2 + i * 0.32, () => K.spray(3, 120, { x: W[2] * 0.7, y: 0.6, z: 2, area: W[2] * 1.7, up: 4, life: 4, col: [1.5, 1.25, 0.8] })); K.wait(9.4, () => K.fx(FX.figure, { x: W[2] * 0.5, y: K.H * 1.75, z: W[2] * 0.6, r: K.H * 1.9, seed: FIEND.giant, life: 10.5, power: 0.9, col: [1.5, 1.05, 0.55] })); K.wait(19, () => { lampOut = 0; white = 0.5; }); };
  /* 終わりに、月が太陽へ戻る */
  const DAY: RGB[] = [[0.07, 0.11, 0.22], [0.62, 0.3, 0.11], [0.42, 0.21, 0.09], [5.2, 3.3, 1.5]], day = (v: readonly number[], i: number) => v.map((x, c) => x + (DAY[i][c] - x) * sun) as RGB;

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
    if (e.type === 'boss' && !over) later.push({ t: 0, f: () => (e.how === 'come' ? come(e.i) : fall()) }); // 打撃と粒は frame の中でだけ効く。来るのも倒れるのも、起きた順に
    if (e.type === 'place') to = PLACES[e.i];
    if (e.type === 'rebirth') { if (e.way >= 0 && !calm) detour(e.way, e.form); else { recall(-1); mate = null; rest0.t = 0; end(e.layer, e.form, e.first, e.over); } }
    if (e.type === 'fate') { count(); const K = kitOf(shown, 1, false), m = FATES[e.i].mark; K.fx(FX.sigil, { y: 0.05, r: K.H * 2.2, life: 1.3, under: true }); K.wait(0, () => beat[m]?.(K, marks[m], K.R * 1.2)); wave(8, true); }
    if (e.type === 'learn' && e.part < 5) cd[e.kind][e.part] = 0;
    if (e.type === 'learn' && e.part >= 5) kitOf(shown, 1, false).fx(FX.rays, { y: W[4] * 1.2, z: 0.8, r: W[4] * 3, tilt: 1.57, life: 1 });
    if (e.type === 'buy' && e.mark && e.felt && e.key[0] === 's') { const [, k, j] = e.key.split(':').map(Number); if (j < 5) { if (k === shown && !scripted && aweKind < 0 && !boss) { parade = Math.max(time + 0.05, parade); later.push({ t: parade - time, f: () => { if (scripted) return; act = null; heavy = 0; cast(k, j, false); } }); parade += 0.55; /* まとめて節目を越えたら、順に見せる */ } else cd[k][j] = 0; } const K = kitOf(k, 1, true); K.fx(FX.ring, { y: 0.1, r: K.R, life: 0.7 }); }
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
    else if (aweKind < 0 && !quiet && shown > 0 && chiefNow < 0 && (aweIn -= dt) <= 0 && (riteT <= 0 || aweIn < -20) && !act) { const can = [...AWES.keys()].filter((k) => shown >= AWES[k].from && k !== aweLast); if (can.length) revere(can[Math.floor(Math.random() * can.length)]); else aweIn = 60; }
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
  let talking = false; // 心の声や雑談が出ているか。抜け殻の言葉と重ねない
  const wayside = (dt: number) => {
    if (talking || busy() || chiefNow >= 0 || (huskIn -= dt, act) || had > 60 && riteT > 0 && huskIn > -20) return;
    husks();
  };

  /* ── 群れの長。ときどき1体だけ混ざり、名と体力の札が頭の上について回る ── */
  const tag = document.querySelector<HTMLElement>('[data-chief]')!; let chiefIn = 45, chiefNow = -1, chiefLast = -1, chiefT = 0, chiefHp = 1, calling = 0, lord = [0, 0, 0, 0], onChief: (i: number, how: 'come' | 'fall') => void = () => {};
  /** 長の大きさ（ふつうの敵が 1）。主人公が大きくなるほど、長も大きい。TOP は、絵の中の頭の高さ */
  const lordSize = () => Math.min(5.5, Math.max(1.9, 1.35 * W[4]) * (chiefNow % 6 === 1 ? 1.15 : 1)), TOP = [0.88, 0.68, 1, 0.94, 0.98, 0.84]; let size = 2;
  const summon = (i: number) => { chiefNow = chiefLast = i; chiefT = 0; calling = 1; chiefHp = 7 + Math.min(9, shown + 2 * Math.min(1, sim.save.chiefs[i])); lord = [0, 0, 0, 0]; size = lordSize(); tag.innerHTML = `<b>${CHIEFS[i].name[0]}</b><i></i>`; onChief(i, 'come'); };
  const command = (dt: number) => {
    if (chiefNow < 0) { if (busy() || had < 6) return; if ((chiefIn -= dt) <= 0) { const v = FACES[PLACES.indexOf(to)] ?? 0; summon(nextChief([...new Set([Math.floor(v), Math.ceil(v)])].filter((s) => faces[s]), sim.save.chiefs, chiefLast, Math.random(), Math.random())); } return; }
    chiefT += dt; const [x, y, z, hp] = lord;
    if (hp > 0) { const [X, Y] = spot(x, y + 2.15 * size * TOP[chiefNow % 6] + 0.15, z), on = Y < 0.9 && X > 0.27 && X < 0.9 && aweKind < 0; /* 左上の数字と主人公には重ねない */ tag.style.transform = `translate(-50%, -100%) translate(${(X * innerWidth).toFixed(1)}px, ${(Math.max(0.09, Y) * innerHeight).toFixed(1)}px)`; tag.style.setProperty('--p', String(hp / chiefHp)); tag.classList.toggle('is-on', on && !scripted); }
    else if (chiefT > 1.5) { chiefNow = -1; chiefIn = rnd(60, 110); tag.classList.remove('is-on'); } // 倒さないうちに消えた（転生など）
  };
  const felled = () => {
    if (chiefNow < 0) return; const i = chiefNow, [x, y, z] = lord; chiefNow = -1; chiefIn = rnd(120, 210); tag.classList.remove('is-on'); onChief(i, 'fall'); fleeT = 2.6;
    later.push({ t: 0, f: () => { const K = kitOf(shown, 1, false), h = K.H; K.stop(0.16); K.shake(1); K.rush(0.6); K.warp(x, h, z, 0.9, 1.1, 0.5); K.fx(FX.crack, { x, z, r: h * 2.6, life: 2.4, under: true, seed: rnd(0, 3) }); K.fx(FX.ring, { x, y: 0.08, z, r: h * 5, life: 0.8, power: 1.2 }); K.fx(FX.rays, { x, y: y + h * 1.4, z, r: h * 2.6, tilt: Math.PI / 2, life: 0.8, dark: 0, col: gem }); K.spray(3, 90, { x, y: h, z, area: h, up: 5, life: 2.2, col: gem }); K.light(x, z, W[2] * 1.4, 2.6, 0.7, gem); } });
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
    [...cur.flow, ...cur.look, ...cur.mist].forEach((v, i) => { mixAt[i] = i === 5 ? v : mixAt[i] + (v - mixAt[i]) * Math.min(1, raw * 2); }); const m = mixAt, l = sim.save.body[4], eye = Math.min(1 + 0.5 * Math.log(1 + l / 6), had > 2000 ? 1.8 : 4);
    put(O.flow, m[0], m[1], m[2], m[3]); put(O.flow2, m[4], m[5], m[6], m[7]); put(O.flow3, m[8], m[9], m[10], m[11] * (boss ? 1.5 : 1)); put(O.flow4, eye, 1 + 0.12 * Math.log(1 + l / 5), calm ? 0 : wet, Math.max(spill, swept[2] * 0.75)); if (calm) return 0;
    let n = 0; const out = (x: number, y: number, z: number, r: number, vx: number, vy: number, spin: number, glow: number, smoke: number, c: number[], heat: number, /** 湧き出す強さ */ grow = 0) => { if (n < MAX_FLOWS) fxs.set([x, y, z, r, vx, vy, grow, spin, 0, 40, glow, smoke, c[0], c[1], c[2], heat], (from + n++) * 16); };
    const H = W[4], w = WAKES[shown] ?? WAKES[0], c = COLORS[shown][0], g = 0.7 + 0.5 * Math.min(1.7, flare + fed), beat = 0.75 + 0.25 * S(time * 2.3);
    if (throe && throe.t > throe.lead) { const e = throe, q = (e.t - e.lead) / e.G, fade = q < 1 ? 1 : Math.exp(-(q - 1) * 3.4); e.d.flow((j) => out((j.x ?? 0) * H, (j.y ?? 1) * H, (j.z ?? 0) * H, (j.r ?? 0.5) * H, (j.vx ?? 0) * fade, (j.vy ?? 0) * fade, (j.spin ?? 0) * fade, (j.glow ?? 0) * fade, (j.smoke ?? 0) * fade, j.col ?? e.col, (j.heat ?? 0) * fade, (j.grow ?? 0) * fade), { q, t: e.t, col: e.col, sub: e.sub, k: e.k }); }
    out(-0.25 * H, H * (w[1] < 0 ? 0.35 : 1.15), 0, H * w[5], -0.10, w[1], w[0] * 0.05, w[2] * g * beat, w[3], c, w[4]); // 体から流れ出る気
    if (shown > 5) for (const s of [-1, 1]) out(-0.5 * H + s * H * 0.9, H * 2, 0.2, H * 0.6, s * 0.12, w[1] * 1.3, s * w[0] * 0.04, w[2] * 0.6 * g, w[3] * 0.6, c, w[4] * 0.6); // 翼や輪のあたり
    for (const q of strikes) if (q[7] > 0 && n < 14) { const a = q[3], r = Math.max(0.6, q[2]); out(q[0] + C(a) * r * 0.45, H * 0.9, q[1] + S(a) * r * 0.45, Math.min(r * 0.6, H * 5), C(a) * 1.5, 0.12 * q[5] * 0.4, (n % 2 ? 1 : -1) * 0.06, 0.35, 0.5, tintOf(c), 0.15); } // 刃と技の当たり
    if (boss) out(boss.x, boss.s * 0.8, boss.z, boss.s * 1.1, -0.18, -0.06, 0.08 * S(time * 0.7), 0.12 + boss.flash * 0.8, 1.1, boss.flash > 0.3 ? c : [0.12, 0.1, 0.16], 0); // 大きな相手のまとう闇
    for (const i of lights) if (n < 20) { const f = i.p * (1 - i.t / i.life); out(i.x, H * 0.6, i.z, Math.min(i.r * 0.35, H * 3), 0, 0.15, 0, f * 0.10, 0, i.c, f * 0.25); }
    const mx = (mouse.x * 2 - 1), my = 1 - mouse.y * 2 - data[O.tone * 4 + 3], vx = (mouse.x - mouse0[0]) / Math.max(raw, 0.004), vy = (mouse0[1] - mouse.y) / Math.max(raw, 0.004); mouse0 = [mouse.x, mouse.y]; // ポインタで、流れをかき混ぜられる
    if (mouse.t < 0.2 && Math.abs(vx) + Math.abs(vy) > 0.05) { const f = data[O.view * 4 + 1], a = data[O.view * 4], t = data[O.cam * 4 + 3], k = 1 / Math.sqrt(1 + t * t), s = t * k, Z = data[O.cam * 4 + 2], dy = (Z * ((my * k) / f - s)) / (k + (my * s) / f), dep = Z * k - dy * s; out(data[O.cam * 4] + (mx * a * dep) / f, data[O.cam * 4 + 1] + dy, 0, (0.09 * 2 * dep) / f, Math.max(-1.5, Math.min(1.5, vx * a * 0.5)), Math.max(-1.5, Math.min(1.5, vy * 0.5)), 0, 0.25, 0.1, c, 0); }
    return n;
  };
  let mouse0: [number, number] = [0, 0]; const tintOf = (c: number[]) => c.map((v, i) => v * 0.7 + COLORS[shown][1][i] * 0.3);
  const frame = (raw: number) => {
    const s = sim.save, odd = ODD[sim.odd()]?.id ?? ''; let dt = Math.min(raw, 0.05) * (calm && (!scripted || title) ? 0.5 : 1); /* 動きを減らす設定では戦いだけを遅くする。転生と終わりは、文字と同じ時計で進める */ if (freeze > 0) { freeze -= raw; dt *= 0.06; }
    time += dt; inkWait -= raw; scripted = Math.max(0, scripted - dt); over = Math.max(0, over - dt); heavy -= dt; parryIn -= dt; backWait -= dt; backCd -= dt; flare *= Math.exp(-dt * 1.5); fed *= Math.exp(-dt * 5);
    // 重いときは解像度を下げ、軽ければ戻す
    if (raw > 0.023 && raw < 0.2) late += raw; if ((checked += raw) > 4) { const bad = late / checked; checked = late = 0; if (bad > 0.05) { if (R.scale > 0.6) R.scale = Math.max(0.6, R.scale - (bad > 0.4 ? 0.2 : 0.1)); if (calmFor < 0) trial = Math.min(200, trial * 2); calmFor = 0; } else if (R.scale < 1 && (calmFor = Math.max(0, calmFor) + 4) >= trial) { R.scale = Math.min(1, R.scale + 0.1); calmFor = -8; } }
    R.fluid.level = R.scale < 0.85 ? 0 : 1;
    strikes = []; spouts = []; for (const p of pulls) { p.t -= dt; if (strikes.length < 6) strikes.push([p.x, p.z, p.r, 0, 7, 0, p.v, 0]); } pulls = pulls.filter((p) => p.t > 0);
    const due = later.filter((l) => (l.t -= dt) <= 0); if (due.length) { later = later.filter((l) => l.t > 0); due.forEach((l) => l.f()); }
    if (throe) { throe.t += dt; const q = (throe.t - throe.lead) / throe.G; spill += ((q < 0 || q > 1.25 ? 0 : throe.d.swell * Math.min(1, 0.25 + q)) - spill) * Math.min(1, raw * 6); if (q > 2.2) throe = null; } else if (spill) spill = spill < 0.01 ? 0 : spill * Math.exp(-raw * 3);
    linger(dt); warding(dt); portent(dt); command(dt); reverence(dt); wayside(dt); manners(dt); for (const l of live) if (l.walk && l.kind === FX.figure && strikes.length < 8) strikes.push([l.a[0], l.a[2], W[4] * 1.9, 0, 7, 0, 7, 0]); // 抜け殻のまわりには、寄りつかない
   
    /* 広さと場所 */
    if (title) scripted = Math.max(scripted, 0.1); const e = Math.min(1, raw * 1.3); gush -= raw; { const q = Math.min(1, raw * (gush > 0 ? 4.5 : 1.3)); goal().forEach((v, i) => (W[i] += (v - W[i]) * q)); } if (!calm) { zoomV += (-zoom * 60 - zoomV * 9) * Math.min(0.03, raw); zoom += zoomV * Math.min(0.03, raw); }
    for (const k of ['top', 'low', 'fog', 'moon'] as const) P[k] = P[k].map((v, i) => v + (to[k][i] - v) * e) as RGB; for (const k of ['mr', 'mx', 'my', 'warm'] as const) P[k] += (to[k] - P[k]) * e;
    if (P.name !== to.name && Math.abs(P.my - to.my) < 0.02 && Math.abs(P.mx - to.mx) < 0.02) P = { ...to }; const G = P.name === to.name ? P : { ...P, sky: to.sky, town: to.town, ground: to.ground, fall: to.fall };
    /* カメラ */
    if (cine) { cine.t += dt; if (cine.t >= cine.len) cine = null; else while (cine.i + 1 < cine.cuts.length && cine.t / cine.len >= cine.cuts[cine.i + 1][0]) { const c = cine.cuts[++cine.i]; if (c[2] && !calm) cam = { ...c[1] }; } }
    if ((shotIn -= raw) <= 0 && !boss) { shotN++; shotIn = shotN % 3 === 2 ? 15 : 26; }
    { const w = title ? TITLE_SHOT : cine && cine.i >= 0 && !calm ? cine.cuts[cine.i][1] : boss && !boss.gone ? BOSS_SHOT : aweKind >= 0 && !calm ? aweShot(shown, aweKind) : shotOf(shown, s.night, shotN), q = Math.min(1, raw * (cine ? 1.1 : title ? 3 : aweKind >= 0 ? 1.7 : 0.9)); for (const k of ['d', 'eye', 'tilt', 'side', 'roll', 'foot'] as const) cam[k] += ((calm && k === 'roll' ? 0 : w[k]) - cam[k]) * q; }
    kick *= Math.exp(-raw * 3); raised -= dt;
    /* 主人公 */
    const K = kitOf(shown, 1, false);
    for (const r of cd) for (let j = 0; j < 5; j++) r[j] -= dt;
    if (act) { act.t += dt; if (act.t >= act.len) { act = null; rest = (shown ? 0.16 : 0.34) / pace(); } } else if (!scripted && aweKind < 0 && (rest -= dt) <= 0 && (boss || (hand.t <= 0 && (had > 60 || near > 0)))) {
      const c = choose(), learned = s.best.flat().filter(Boolean).length; if (c && (step % 2 === 1 || !learned)) { step++; cast(c[0], c[1], false); } else { const known = shown ? 5 : 2 + Math.min(3, Math.floor((s.body[0] + s.body[1]) / 7)); if (rear > (had < 30 ? 1 : 8) && backCd <= 0) { backCd = had < 30 ? 2.4 : 5; strike(K, behind(shown)); } else strike(K, swing(shown, step++, known)); }
    }
    if (!scripted && aweKind < 0 && backWait <= 0 && shown && (boss || hand.t <= 0) && (had > 60 || near)) { backWait = Math.max(0.75, 2.4 - shown * 0.2); chorus(); }
    const tale = aside ? WAYS[aside.i] : null, big = 1 + shown * 0.16, wants = tale ? (tale.walk?.(aside!.t) ?? 0) * 0.6 * big : scripted ? 0 : (act ? (act.walk ?? 0.2) * (act.manner ? 0.5 : 1) : AWES[aweKind]?.walk ?? 0.9 * step0()) * big * (s.best[0][6] ? 1.1 : 1); speed += (wants - speed) * Math.min(1, dt * 4);
    /* 歩み。足が着くたびに体の重みで止まりかけ、押し出してまた進む。進む幅と足の運びは同じ拍なので、足は滑らない */
    { const beat0 = Math.floor(phase / Math.PI), heft = 1 - 0.42 * C(2 * (phase - 0.4)); go = speed * dt * heft; phase += (go * strideOf(shown)) / (0.3 + W[4] * 0.7); far += go; if (Math.floor(phase / Math.PI) !== beat0 && !act && !scripted && strideOf(shown) > 0 && shown !== 8 && shown !== 9 && speed > 0.12 && speed < 4 * big) tread(K); }
    openV += ((cine && shown === sim.form && cine.t / cine.len < 0.6 ? 0.25 : 1 + (act?.hop ? 0.12 : 0) + (AWES[aweKind]?.open ?? 0)) - open) * 42 * dt - openV * 6.5 * dt; open = Math.max(0, open + openV * dt); // 翼は、ばねで開く
    const u = act ? act.t / act.len : 0, want = act ? act.f(u) : scripted ? stand(time, 2) : aweKind >= 0 ? solemn(phase, shown, time) : wary() ? guard(phase, shown, time, step0() < 0) : gait(phase, shown, time); pose = mixPose({ ...pose, turn: want.turn }, want, act ? Math.min(1, dt * (u < 0.16 ? 24 : 60)) : Math.min(1, dt * (aweKind >= 0 ? 5 : 14))); pose.turn = want.turn % 6.2832;
    const fl = act?.flip, fu = fl ? clamp01((u - fl[0]) / (fl[1] - fl[0])) : 0, lying = tale?.lie?.(aside!.t) ?? 0, roll = -6.2832 * (act?.spins ? act.spins * fu : smooth(fu)) + 1.5 * lying;
    const hop = act?.hop ? Math.max(0, S(clamp01((u - 0.16) / 0.36) * Math.PI)) * act.hop : -0.84 * W[4] * lying, h = hero.draw(pose, Math.max(dt, 0.001), time, 0.5 + speed * 0.1 + (act ? 0.4 : 0), look >= 0 ? look : shown, was < 0 ? s.bosses : Math.floor(s.bosses * was), lampOut ? '0,0,0' : HUE[was < 0 ? shown : look], roll, act && !act.manner && !lampOut && !cine ? clamp01(u * 8) * clamp01((1 - u) * 5) : 0, { ripe: sim.ripe(), big: 0.72 + 0.28 * sim.ripe() + Math.min(0.3, s.rites[5][0] * 0.016), spread: open, grain: then(grain()), speed: speed / W[4], quirk: { own: was < 0 ? s.gains : Math.floor(s.gains * was), night: s.night, i: act && habitNow >= 0 ? habitNow : -1, u } });
    if (tale) { const g = hero.canvas.getContext('2d')!, q = tale.quilt?.(aside!.t) ?? 0, v = tale.veil?.(aside!.t) ?? 0; g.setTransform(1, 0, 0, 1, 0, 0); if (q > 0) quilt(g, HERO, q, time); if (v > 0) { const l = g.createLinearGradient(0, HERO * 0.78, 0, HERO * 0.25), e = v * 1.4; l.addColorStop(Math.max(0, e - 0.4), `rgba(0,0,0,${Math.min(1, v * 1.3)})`); l.addColorStop(Math.min(1, e), `rgba(0,0,0,${v >= 1 ? 1 : 0})`); g.globalCompositeOperation = 'destination-out'; g.fillStyle = l; g.fillRect(0, 0, HERO, HERO); g.globalCompositeOperation = 'source-over'; } }
    const at = (p: [number, number]): [number, number] => [(p[0] / HERO - 0.5) * SPAN * W[4], ((1 - p[1] / HERO) * SPAN - BASE) * W[4] + hop], turnAt = (p: [number, number]): [number, number] => { const y0 = 1.05 * W[4] + hop, y = p[1] - y0; return [p[0] * C(roll) - y * S(roll), p[0] * S(roll) + y * C(roll) + y0]; }, [lx, ly] = turnAt(at(h.lamp)); [lampX, lampY] = spot(lx, ly, -0.3);
    /* 気。その夜に買った段で濃くなり、節目で燃え上がる。粒に触れると、粒の色に光る */
    const au = AURA[shown], power = lampOut || over || (tale && aside!.t < TURN) ? 0 : Math.min(1.5, au[3] + 0.42 * clamp01((Math.log10(1 + bought()) - 0.9) / 1.5) + flare * 0.7 + (act ? 0.08 : 0)) * (was < 0 ? 1 : 0.15 + 0.85 * was), g0 = GEMS[PLACES.indexOf(to)]; g0[0].forEach((v, i) => (gem[i] += (v - gem[i]) * e));
    if (!calm && !scripted && (motes -= dt) <= 0 && power > 0.1) { motes = 0.09; K.spray(au[4], Math.round(1 + power * 6), { y: K.H * 0.15, z: -0.2, area: K.H * 0.55, up: au[4] === 3 ? 2 : 5.5, spread: 0.5, life: 0.75, col: (COLORS[shown][0].map((v) => v * 1.2)) as RGB }); }
    /* 大きな相手。終わりの間に来たときや、景色を作り直したときは、落ち着いてから立たせる */
    if (sim.boss && !boss && !staged()) come(sim.boss.i);
    if (boss) {
      const b = boss, fight = sim.boss; b.t += dt; b.flash *= Math.exp(-dt * 6); const inn = 1 - Math.pow(1 - clamp01(b.t / 1.1), 3), sway = S(b.t * 0.9) * W[2] * 0.08; b.z = 0.9 * W[4]; b.s = b.full; while (b.s > 1 && spot(b.x, b.s * 1.04, b.z)[1] < 0.05) b.s *= 0.97; /* 角の先まで画面に収める */ b.x = 1.35 * W[4] + b.s * 0.5 + (1 - inn) * W[2] * 1.6 + Math.abs(sway) * 0.6; // いつも主人公の正面。体の幅のぶんだけ、必ず間をあける
      if (b.gone) { b.gone += dt / 1.5; if (b.gone >= 1) boss = null; } else {
        if (strikes.some((q) => q[7] > 0) && b.flash < 0.25) { b.flash = 1; K.fx(FX.spark, { x: b.x - b.s * 0.15, y: b.s * rnd(0.3, 0.8), z: b.z - 0.3, r: W[4] * rnd(1.2, 2), life: 0.25, roll: rnd(0, 1) }); K.spray(1, 50, { x: b.x - 0.5, y: b.s * 0.5, z: b.z, out: 8, up: 8, life: 0.7 }); }
        if (fight && !b.broken && fight.left < fight.len * 0.5) { b.broken = 1; void beast.draw(b.i, 1, `rgb(${HUE[shown]})`).then(() => { if (boss === b) R.boss(beast.canvas); }); b.flash = 1; K.shake(1.3); K.ink(0.7); K.stop(0.1); K.fx(FX.blast, { x: b.x, y: b.s * 0.85, z: b.z, r: b.s * 0.45, life: 0.8 }); for (let i = 0; i < 9; i++) K.fx(FX.art, { x: b.x, y: b.s * 0.85, z: b.z, r: W[4] * rnd(0.3, 0.7), seed: DECAL.rock, roll: rnd(0, 6), vx: rnd(-9, 9), vy: rnd(2, 9), life: 1, dark: 1 }); cry('break'); }
        if ((b.next -= dt) <= 0) { b.next = rnd(2.2, 3.4); K.wait(0.1, () => { const c: RGB = [2.2, 0.16, 0.06], x = W[2] * 0.12, X = K.as({ col: c, k: 0.9 }); X.fx(FX.sigil, { x, y: 0.05, r: W[4] * 2.4, life: 0.8, under: true }); X.wait(0.6, () => { X.fx(FX.pillar, { x, y: W[4] * 2.2, r: W[4] * 0.7, asp: 3.4, life: 0.5 }); X.fx(FX.ring, { x, y: 0.05, r: W[4] * 3.4, life: 0.5 }); X.shake(0.8); X.fx(FX.spark, { x: 0.4, y: W[4], r: W[4] * 2.4, life: 0.35 }); }); }); }
      }
    }
    /* 画面 */
    shake *= Math.exp(-raw * 7); punch *= Math.exp(-raw * 8); white *= Math.exp(-raw * 5.5); ink = Math.max(0, ink - raw * 11); rush *= Math.exp(-raw * 6); split.t += raw / split.life;
    dim.t -= dt; dim.now += ((dim.t > 0 ? dim.k : odd === 'dark' ? 0.45 : 0) - dim.now) * Math.min(1, raw * (dim.t > 0 ? 9 : 5)); grey.t -= dt; grey.now += ((grey.t > 0 ? grey.k : odd === 'snow' ? 0.45 : 0) - grey.now) * Math.min(1, raw * 12); still.t -= dt; still.now += ((still.t > 0 ? 1 : 0) - still.now) * Math.min(1, raw * 16); light.t -= dt; light.now += ((light.t > 0 ? 0.16 : odd === 'slow' ? 0.45 : 1) - light.now) * Math.min(1, raw * 8);
    const D = W[3] * cam.d * (1 + zoom), asp = canvas.width / Math.max(1, canvas.height), sp = split.t < 1 ? split.k * Math.pow(1 - split.t, 0.5) * (split.t < 0.06 ? split.t / 0.06 : 1) : 0, red = odd === 'red', n = Math.floor(Math.min(10000, folks(dt) * (shown ? 0.72 + 0.28 * Math.min(1, body(3)) : 1) * (odd === 'many' ? 1.4 : 1) * (shown ? WAYS[rest0.i]?.rest?.many ?? 1 : 1) * (had < 30 ? 1 : surge.now))), few = clamp01((n - 8) / 90), tint = COLORS[shown][0];
    const afraid = clamp01((sim.hour() - from30(11.8)) / (from30(15.2) - from30(11.8))) * 0.9, scared = Math.max(afraid, had < 30 ? 0 : 0.75 * clamp01(fleeT));
    put(O.cam, sideX(D), D * cam.eye, D, cam.tilt); put(O.cine, calm ? 0 : cam.roll + kick * 0.03 * S(time * 9), had, W[2] * reach() * 0.92, faceOf()); put(O.chief, calling, Math.max(0, chiefNow) % 6, Math.max(0, Math.floor(chiefNow / 6)), chiefHp); calling = 0; put(O.lord, lord[0], lord[2], chiefNow >= 0 && lord[3] > 0 ? 1.7 * size : 0, size); had = n; put(O.awe, awe[0], awe[1], awe[2], awe[3]); put(O.view, asp, focus(), time, dt); put(O.hero, lx, ly, -0.3, far); put(O.crowd, n, W[1] * (0.36 + 0.64 * few), W[5] * (red ? 1.5 : 1) * (scripted ? 0.3 : 1), go);
    put(O.tint, ...tint, calm ? 0 : Math.min(1.8, shake)); put(O.tint2, ...COLORS[shown][1], Math.min(0.12, marks.flag * 0.006) + Math.min(0.08, s.rites[0][0] * 0.005) + (raised > 0 ? 0.12 : 0)); put(O.misc, strikes.length, time * 13.7, 1 + (boss || shown > 3 ? 0 : [0.62, 0.5, 0.38, 0.26, 0.16, 0.08, 0, 0][Math.min(7, s.tide)] * (s.night ? 0.6 : 1)), feel.flash ? Math.min(1, white) : Math.min(0.06, white));
    sun += ((rising || warmth()) - sun) * Math.min(1, raw * 0.42); put(O.top, ...day(P.top, 0), G.sky); put(O.low, ...day(P.low, 1), G.town); put(O.fog, ...day(P.fog, 2), G.ground); put(O.moon, ...day(red ? [1.1, 0.22, 0.14] : P.moon, 3), P.mr); { const n = s.night, r = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1; put(O.dusk, moonAt(raw), n ? Math.sin(n * 0.83) * 1.75 : 0, n ? (r - 0.5) * 0.26 : 0, (n % 97) + 1); } put(O.moons, extra += ((sim.moons() ? sim.moons() - 1 + (sim.more() ? sim.waxing() : 0) : 0) - extra) * Math.min(1, raw * 3), swept[4], 0, 0); put(O.ward, ...swept.slice(0, 4)); put(O.mind, ...shine.slice(0, 4)); put(O.mind2, ...shine.slice(4, 8)); put(O.shade, lampOut ? 0 : shadeOf(grain()), ...pointed(raw)); put(O.sky, P.mx, P.my, G.fall, lampOut ? 0 : P.warm);
    put(O.ex, scared, light.now, still.now, W[4]); put(O.cut, ink, rush, sp, split.a); put(O.tone, rush, grey.now, dim.now, lift());
    const pal = !boss && mate && mate.t >= 0 ? mate : null, ps = pal ? pal.s * W[4] * 1.05 : 1; // 相討ちの相手。奥の列の手前を、同じ速さで歩く
    put(O.boss, boss?.x ?? (pal ? W[2] * 0.34 + S(time * 0.3) * W[2] * 0.06 : 0), boss?.z ?? W[2] * 0.62, boss?.s ?? ps, boss || pal ? 1 : 0); put(O.boss2, boss?.flash ?? 0, boss?.gone ?? (pal ? Math.max(0, 1 - pal.t / 2, 1 + (pal.t - LINGER * 0.6) / 2) : 0), hop, time);
    put(O.gem, ...gem, g0[2] * 10 + g0[1]); put(O.body, 0, W[4] * 1.02 + hop, -0.35, W[4] * 0.42); put(O.aura, ...(COLORS[shown][0].map((v, i) => v + gem[i] * fed * 0.4) as RGB), Math.min(1.7, power + fed * 0.2)); put(O.aura2, au[0] * (0.7 + 0.5 * power), au[1], au[2], roll);
    warps = warps.filter((w) => (w.t += raw / w.life) < 1); for (let i = 0; i < 4; i++) { const w = warps[i]; if (w) put(O.warp + i, w.x, w.y, w.k > 0 ? w.r * (1 - Math.pow(1 - w.t, 2)) : w.r, w.k * (w.k > 0 ? 1 - w.t : Math.min(1, w.t * 6, (1 - w.t) * 8))); else put(O.warp + i, 0, 0, 0, 0); }
    lights = lights.filter((l) => (l.t += dt) < l.life); for (let i = 0; i < 8; i++) { const l = lights[i]; if (l) { const f = l.p * Math.pow(1 - l.t / l.life, 0.7); put(O.light + i * 2, l.x, W[4] * 1.7, l.z, l.r); put(O.light + i * 2 + 1, l.c[0] * f, l.c[1] * f, l.c[2] * f, 0); } else { put(O.light + i * 2, i ? 0 : W[2] * 0.85, W[4] * 1.7, i ? 0 : W[2] * 0.4, 0); put(O.light + i * 2 + 1, 0, 0, 0, 0); } }
    let sum = 0; for (let i = 0; i < MAX_SPOUTS; i++) { const q = spouts[i]; if (q) { sum += q[3]; const v = [...q]; v[3] = sum; data.set(v, (O.spout + i * 4) * 4); } else data[(O.spout + i * 4) * 4 + 3] = sum; }
    data[(O.light + 1) * 4 + 3] = vista(PLACES.indexOf(to), raw); data[(O.light + 3) * 4 + 3] = 0.62; data[(O.light + 5) * 4 + 3] = sun; data[(O.light + 7) * 4 + 3] = deep(); data[(O.light + 9) * 4 + 3] = scripted || aweKind >= 0 || calm ? 0 : 1;
    strikes.forEach((q, i) => data.set(q, (O.strike + i * 2) * 4));
    /* 光の一覧。地面のものを先に、残りを奥から */
    live = live.filter((l) => { if (l.delay > 0) { l.delay -= dt; return true; } l.t += dt / l.life; const w = go, g = l.under || l.walk; if (l.walk && l.a[0] < W[4] * 1.1) l.t = Math.max(l.t, 0.86); l.a[0] += l.v[0] * dt - (g ? w * 0.86 : 0); l.a[1] += l.v[1] * dt; l.a[2] += l.v[2] * dt - (g ? w * 0.5 : 0); if (l.kind === FX.art && l.v[1] > 0 && l.seed === DECAL.rock) l.v[1] -= 16 * dt; if (l.kind === FX.art && (l.seed === DECAL.pillar || l.seed === DECAL.gate) && l.v[1] > 0 && l.a[1] > l.a[3] * 0.86) l.v[1] = 0; if (l.kind === FX.art && l.v[1] < -20 && l.a[1] < l.a[3] * 0.9) { l.a[1] = l.a[3] * 0.9; l.v[1] = 0; } if (l.grow) l.a[3] *= 1 + l.grow * dt; return l.t < 1; });
    const vis = live.filter((l) => l.delay <= 0), low = vis.filter((l) => l.under), high = vis.filter((l) => !l.under).sort((a, b) => b.a[2] - a.a[2]), all = [...low, ...high].slice(0, MAX_FX);
    all.forEach((l, i) => fxs.set([...l.a, ...l.b, l.t, l.kind, l.power, l.seed, ...l.col, l.dark], i * 16));
    const fall0 = odd === 'rain' ? 1 : odd === 'snow' ? 2 : odd === 'petal' ? 3 : WAYS[rest0.i]?.rest?.fall ?? G.fall; data[O.sky * 4 + 2] = fall0;
    shot = { foes: n, under: Math.min(low.length, MAX_FX), fx: all.length, flows: stir(all.length, raw), spout: sum, fall: fall0 && !calm ? 900 : 0, boss: !!boss || !!pal }; if (!held0) R.draw(shot);
  };
  return {
    frame, react, wave, glint: hero.glint, turns: () => turnsOf(grain()), tally() { const t = R.tally(); rear = t.rear; near = t.near; lord = t.lord; receive(t.blows); if (t.felled) felled(); if (t.got) fed = Math.min(1, fed + 0.12 + t.got * 0.012); return t; },
    /** 終わりの画面を閉じた。昇った太陽が、また月へ帰る */ dusk() { rising = 0; },
    /** 心の声（mind.ts）の、文字の絵と、映し方の値 */ words: (c: HTMLCanvasElement) => R.words(c), set shine(v: number[]) { shine = v; }, /** 強化を打った。月がひと揺れ昇る */ lift(k: number) { luna.v = Math.min(0.5, luna.v + k); },
    /** はじめから遊び直す。前の札・姿・場所・朝の名残を消す */ anew() { seat(); W = goal(); },
    /** 場面を見せている間 */ get still() { return staged(); }, get fighting() { return !!boss && !boss.gone; },
    /** 抜け殻の前で、手を止めている間 */ get meeting() { return aweKind === MEET; }, set talking(v: boolean) { talking = v; }, set onShell(f: typeof onShell) { onShell = f; }, set onPointed(f: typeof onPointed) { onPointed = f; },
    set onHabit(f: typeof onHabit) { onHabit = f; }, /** 群れが畏れて、主人公が手を止めている */ get awed() { return aweKind >= 0; }, /** 頭の上の、画面での場所（0〜1）と、粒の色 */ get crown() { return spot(0, W[4] * 2.35, -0.35); }, get gemHue() { const m = Math.max(...gem); return gem.map((v) => Math.round(Math.min(1, 0.25 + (v / m) * 0.75) * 255)).join(','); },
    set onShout(f: typeof onShout) { onShout = f; }, set title(v: boolean) { title = v; if (!v) { scripted = 0; shotIn = 26; } }, get cine() { return !!cine; },
    set onCast(f: typeof onCast) { onCast = f; }, set onForm(f: (n: number) => void) { onForm = f; }, set onChief(f: typeof onChief) { onChief = f; }, set onOmen(f: (o: Omen) => void) { onOmen = f; }, get over() { return over; },
    /** 揺れと強い光 */ feel, ward, /** 群れを払っている間 */ get warded() { return hand.t > 0; },
    /** 空から着地する。灯の画面での場所（0〜1）と、足が着くまでの秒を返す */
    arrive() {
      const T = 1.1, sec = T * 0.56, K = kitOf(shown, 1.15, false); K.act(SWING.slam, T); scripted = T; lull = T + 1.6; K.still(sec);
      K.wait(sec, () => { const r = K.R * 1.5; white = 0.7; K.shake(1.6); K.warp(0, K.H * 0.6, 0, 1.4, 1.8, 0.8); K.fx(FX.crack, { r: r * 1.1, life: 3, under: true, seed: 1 }); K.fx(FX.ring, { y: 0.08, r: r * 2.2, life: 0.8, power: 1.3 }); K.fx(FX.dust, { y: 0.5, r: r * 1.1, asp: 0.6, life: 1.2, col: [0.06, 0.06, 0.07], dark: 1 }); K.spray(1, 260, { y: 0.4, out: 12, up: 9, life: 1.2 }); K.light(0, 0, r * 2, 2.4, 0.9); K.hit(0, 0, r * 1.6, { lift: 11, push: 12 }); cry('cast', 'kabuto'); });
      return { x: lampX, y: lampY, sec };
    },
    /** 確認用 */
    debug: { off: R.off,
      /** いまの1フレームぶんの値を取り出す */ snap: () => ({ data: [...data], fxs: [...fxs.subarray(0, (shot?.fx ?? 0) * 16)], shot }),
      /** 同じ1フレームを n 回描いて、1回あたりのミリ秒を返す。進みは止める */
      async replay(q: { data: number[]; fxs: number[]; shot: NonNullable<typeof shot> }, n: number) { held0 = true; const put = () => { data.set(q.data); data[O.view * 4 + 3] = 0; data[O.crowd * 4 + 3] = 0; q.shot.flows ??= 0; fxs.set(q.fxs); }; put(); R.draw(q.shot); await R.settled(); const t = performance.now(); for (let i = 0; i < n; i++) { put(); R.draw(q.shot); if (i % 4 === 3) await R.settled(); } await R.settled(); return (performance.now() - t) / n; }, resume() { held0 = false; },
      /** 次からの転生で、溜め方を決め打ちする（-1 でもとに戻す） */ throe: (i: number) => { forced = i; },
      ward, swept: () => [...swept], habit: (i: number) => { act = null; habit(i); }, way: (i: number) => { if (WAYS[i].bout && !boss) come(0); detour(i, shown); }, cast: (k: number, j: number) => { act = null; heavy = 0; cast(k, j, false); }, form(f: number) { shown = f; W = goal(); }, tide(n: number) { sim.save.tide = n; swell(n); }, place(i: number) { to = PLACES[i]; P = { ...to }; }, come, fall, end, ending, omen, summon, revere, husk: async (k: number, n: number, fresh = true) => { while (moulds.indexOf(k) < 0) { void mould(k); await new Promise((r) => setTimeout(r, 200)); } leave(k, n, fresh); }, tell: (t: number) => { act = null; later.push({ t: 0, f: () => { const K = kitOf(shown, 1, false), [a, b, c] = TEMPER[t]; K.hit(0, 0, K.R * a, { dir: FACE, arc: 1.4, lift: 6 * b, push: 7 * c }); tell(K, t, K.R); } }); }, rite: (k: number) => react({ type: 'rite', k, sec: 8, first: true }), shot(n: number) { cine = null; shotN = n; shotIn = 99; cam = { ...shotOf(shown, 0, n) }; }, cam: () => cam, move(i: number) { act = null; later = []; rest = 9; strike(kitOf(shown, 1, false), i < 0 ? behind(shown) : swing(shown, i, 5)); }, walk() { act = null; rest = 9; for (const r of cd) r.fill(9); }, lose: () => R.lose(), rest: (v: number) => { rest = v; }, stat: () => ({ gpu: R.gpu.map((v) => +v.toFixed(2)), fx: live.length, scale: R.scale, late: +late.toFixed(3), n: data[O.crowd * 4], shown, rear, near }) },
  };
}
export type Scene = NonNullable<Awaited<ReturnType<typeof createScene>>>;
