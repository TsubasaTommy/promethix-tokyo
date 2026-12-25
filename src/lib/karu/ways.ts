/**
 * 寄り道の転生。大きさ（段）ではなく、夜の終わり方が違う転生。転生の札は1枚のまま、その夜に起きていることで名前と終わり方が変わる。
 * どれも何度でもめぐってくる。もらえるもの・強さ・時間の配分は、ふだんの転生と同じ。次の夜のはじめだけ、景色に名残が出る。
 * いつ札が変わるかは sim.ts の way()。姿がはじめて変わる転生と、最初の2夜では起きない。
 */
import type { Pose } from './pose';
import type { Word } from './data';
import { gait, smooth, track } from './moves';
import { leadOf, PAUSE, type Cut, type Shot } from './shots';
import { clamp01 } from '../env';
import { FIEND, who } from './figures';
import { FX, type Kit } from './vfx';

/** 1つの寄り道にかかる秒と、姿が変わる割合 */
export const LONG = 6.6, TURN = 0.74;
/** 名残が続く秒数 */
export const LINGER = 240;
/** 転生の場面の長さ（秒）。景色（scene.ts）・題（feel.ts）・知らせ（index.ts）が、同じ時計で動く */
export interface Span { /** 寄り道の場面か */ aside: boolean; /** 静かな前置き */ lead: number; /** そのあと、終わりまで */ body: number; /** 姿が変わる所（body に対する割合） */ swap: number; /** 昔の姿をたどり始める所（姿がはじめて変わるとき） */ from: number }
/** way は寄り道の番号（ふつうの転生は -1）、calm は動きを減らす設定、staged は景色を描けているか */
export const spanOf = (layer: number, first: boolean, way: number, calm: boolean, staged = true): Span => { const aside = way >= 0 && staged && !calm, L = leadOf(layer + 1); return { aside, lead: !staged || aside ? 0 : first ? L.all : PAUSE, body: aside ? LONG : first ? 6.4 : 4.4, swap: aside ? TURN : first ? 0.6 : 0.64, from: L.from }; };

export interface Way {
  name: Word;
  /** 札が変わった時に見えたこと / 札の説明 / 終わり方 / 次の夜の名残 */
  sign: string; why: string; end: string; after: string;
  pose(form: number): (u: number) => Pose;
  /** 倒れ具合（1 で仰向け） / 歩く速さ / 体の薄れ具合 / 掛け布 */
  lie?(u: number): number; walk?(u: number): number; veil?(u: number): number; quilt?(u: number): number;
  /** 群れの様子。0 凍りつく / 2 ひざまずく / 3 道をあけてひざまずく */
  crowd: 0 | 2 | 3;
  shots: Cut[];
  /** 場面の間も、群れが動いているか / 戦っていた相手と同時に倒れるか / ひとつ前の姿に戻るか / 懐に何か増えているか（FOUND） */
  moving?: true; bout?: true; back?: true; found?: true;
  /** 次の夜の名残。群れの様子と、その秒数 / 足跡がついてくる / 群れの数の倍率 / 空から降るもの（data.ts の PLACES の fall） */
  rest?: { crowd?: [k: number, sec: number]; steps?: true; many?: number; fall?: number };
  draw(K: Kit, wide: number): void;
}
const ease = (a: number, b: number, u: number) => smooth((u - a) / (b - a));
const s = (d: number, eye: number, tilt: number, side: number, roll = 0, foot = -0.42): Shot => ({ d, eye, tilt, side, roll, foot });
/** 膝をつき、剣を立てて支える / 力を抜いて立つ / 見上げる */
export const KNEEL: Partial<Pose> = { hip: [0, -0.24, 0], hipR: [0.12, 0, 0], chestR: [0.3, 0, 0], headR: [0.5, 0, 0], hR: [-0.02, -0.02, 0.26], hL: [0.03, -0.05, 0.24], blade: [0, -1, 0.12], fR: [-0.08, 0, -0.24], fL: [0.08, 0, 0.18], two: 1 };
export const LOOSE: Partial<Pose> = { headR: [0.35, 0, 0], hR: [-0.17, -0.3, 0.02], hL: [0.17, -0.3, 0.02], blade: [-0.2, -0.6, -0.7], fR: [-0.07, 0, 0], fL: [0.07, 0, 0.04], two: 0 };
export const AWAKE: Partial<Pose> = { headR: [-0.5, 0, 0], chestR: [-0.18, 0, 0], hR: [-0.22, -0.24, 0.04], hL: [0.24, -0.12, 0.2], blade: [-0.3, -0.7, -0.5], two: 0 };
const still = (form: number) => gait(0.6, form, 0);

export const WAYS: Way[] = [
  { name: ['夭折', 'ようせつ'], sign: '月が真上に来た。いま目を閉じれば、悪魔にも気づかれない。', why: '月が真上に来たばかりの夜をすぐに手放す。', end: '何も言わずに目を閉じる。悪魔が不思議そうに見下ろしている。', after: 'ゆうべ見下ろしていた悪魔が、そろって出てきた', rest: { many: 1.5 },
    pose: (f) => track([[0, {}], [0.16, KNEEL], [0.3, { ...KNEEL, headR: [0.8, 0, 0] }], [0.5, LOOSE], [TURN, LOOSE], [1, still(f)]], still(f)), lie: (u) => ease(0.3, 0.46, u) * (u < TURN ? 1 : 0), crowd: 0,
    shots: [[0, s(0.7, 0.2, 0.05, 0.16, 0.03), true], [0.36, s(0.62, 0.62, 0.42, 0, -0.08, -0.2), true], [0.56, s(0.8, 0.7, 0.46, 0, 0.05, -0.2), false]],
    draw: (K) => { who(K, FIEND.imp, 1.5, 0.5, 0.7, { life: LONG * TURN - 1.6, delay: 1.9 }); K.wait(LONG * 0.42, () => { K.fx(FX.dust, { y: 0.2, r: K.H * 1.6, asp: 0.3, life: 1.4, col: [0.05, 0.05, 0.06], dark: 1 }); K.spray(3, 70, { y: 0.3, area: K.H, up: 1.4, life: 2.6 }); }); } },
  { name: ['相討ち', 'あいうち'], sign: '月は真上にある。それでも相手が道をふさいだ。', why: '目の前の相手と同時に刃を届かせる。', end: '互いの刃が同時に届く。どちらも静かに倒れる。', after: 'ゆうべ相討ちになった相手が、少し離れて隣を歩いている', bout: true,
    pose: (f) => track([[0, {}], [0.2, { hR: [0.02, 0.24, -0.16], hL: [0.05, 0.2, -0.12], blade: [0, 0.75, -0.65], hip: [0, -0.06, -0.05], two: 1 }], [0.3, { hR: [0, -0.02, 0.36], hL: [0.03, -0.05, 0.32], blade: [0, 0.05, 1], hip: [0, -0.1, 0.12], fL: [0.07, 0, 0.3], fR: [-0.07, 0, -0.26], two: 1 }, 'cut'], [0.52, { hR: [0, -0.04, 0.34], hL: [0.03, -0.07, 0.3], blade: [0, 0, 1], hip: [0, -0.12, 0.1], fL: [0.07, 0, 0.3], fR: [-0.07, 0, -0.26], headR: [0.4, 0, 0], two: 1 }], [0.62, LOOSE], [TURN, LOOSE], [1, still(f)]], still(f)), lie: (u) => ease(0.52, 0.64, u) * (u < TURN ? 1 : 0), crowd: 0,
    shots: [[0, s(0.86, 0.14, 0, 0.34, 0.03), true], [0.29, s(0.6, 0.1, -0.03, 0.26, -0.12), true], [0.5, s(1.2, 0.4, 0.2, 0.28, 0, -0.3), true]],
    draw: (K, W) => { K.wait(LONG * 0.29, () => { K.ink(1); K.stop(0.26); K.shake(1.4); K.split(-0.35, 0.035, 0.6); for (const [x, t] of [[0, -0.3], [W, 2.8]]) K.fx(FX.cut, { x: x - K.H * 2, y: K.H * (1.2 + t * 0.4), z: 0.2, to: [x + K.H * 2, K.H * (1.2 - t * 0.4), 0.2], r: K.H * 0.8, life: 0.9, dark: 0.7 }); }); K.wait(LONG * 0.36, () => { K.grey(1, LONG * 0.16); }); } },
  { name: ['客死', 'かくし'], sign: '着いたばかりの町でまぶたが重くなる。', why: '今夜着いた、名も知らない町で眠る。', end: '知らない町で眠る。緋い布がひとりでに体を包む。', after: 'ゆうべ眠った所だけ、石畳がまだ温かい', rest: { fall: 3 },
    pose: (f) => track([[0, {}], [0.2, KNEEL], [0.42, LOOSE], [TURN, LOOSE], [1, still(f)]], still(f)), lie: (u) => ease(0.24, 0.42, u) * (u < TURN ? 1 : 0), quilt: (u) => ease(0.5, 0.6, u) * (u < TURN ? 1 : 0), crowd: 2,
    shots: [[0, s(1.15, 0.3, 0.12, 0.2), true], [0.34, s(0.66, 0.5, 0.32, 0, 0.04, -0.25), true], [0.52, s(0.58, 0.44, 0.28, 0, 0, -0.28), false]],
    draw: (K) => { K.wait(2.2, () => K.spray(3, 90, { y: 0.3, area: K.H * 0.8, up: 1.2, life: 3, col: [1.7, 0.7, 0.4] })); K.wait(2.6, () => K.light(K.H * 0.4, 0.2, K.H * 3, 0.9, 2.4, [1.7, 1.15, 0.6])); } },
  { name: ['神隠し', 'かみかくし'], sign: '留守のあいだ、体がどこにいたのか、誰も知らない。', why: '長く目を離していた体が道の途中で消える。', end: '道の途中で足跡だけが途切れている。', after: '誰もいない所に足跡だけがついてくる', moving: true, found: true, rest: { steps: true },
    pose: (f) => (u) => gait(u * 13, f, 0), walk: (u) => (u < 0.42 ? 1.3 : u < TURN ? 0 : 0.6), veil: (u) => ease(0.2, 0.42, u) * (u < TURN ? 1 : 0), crowd: 0,
    shots: [[0, s(0.92, 0.2, 0.05, 0.2), true], [0.3, s(1.05, 0.6, 0.4, 0.1, 0.03, -0.25), true], [0.56, s(0.6, 0.66, 0.46, 0, 0, -0.2), false]],
    draw: (K) => { for (let i = 0; i < 9; i++) steps(K, i * LONG * 0.05, 0.1 * i, 0.12, i, LONG * 0.8); K.wait(LONG * 0.3, () => K.spray(3, 220, { y: K.H, area: K.H * 0.8, up: 2.4, life: 2.6 })); } },
  { name: ['大往生', 'だいおうじょう'], sign: '月が真上に来ても手を止めなかった。悪魔が道の両側に並びはじめる。', why: '登りきったあとも強くなり続けた夜を、悪魔に道をあけさせて終える。', end: '道の両側に並んだ悪魔が頭を下げる。', after: '頭を下げた悪魔が朝になっても並んでいる', moving: true, rest: { crowd: [3, 14] },
    pose: (f) => (u) => (u < 0.6 ? gait(u * 8, f, 0) : track([[0.6, gait(4.8, f, 0)], [0.7, { ...LOOSE, headR: [-0.35, 0, 0] }], [TURN, LOOSE], [1, still(f)]], still(f))(u)), walk: (u) => (u < 0.6 ? 0.85 : 0), veil: (u) => ease(0.64, TURN, u) * 0.85 * (u < TURN ? 1 : 0), crowd: 3,
    shots: [[0, s(1.35, 0.5, 0.28, 0.12, 0, -0.3), true], [0.3, s(0.74, 0.12, -0.03, 0.3, 0.02, -0.46), true], [0.56, s(1.6, 0.8, 0.46, 0, 0, -0.2), true]],
    draw: (K, W) => { for (let i = 0; i < 16; i++) { const side = i % 2 ? 0.95 : 0.12, x = (Math.floor(i / 2) - 1.5) * K.H * 1.25; K.wait(0.25 + i * 0.16, () => { K.spray(3, 24, { x, y: K.H * 0.7, z: side * K.H * 1.6, area: K.H * 0.16, up: 0.7, life: 3.6, col: [1.8, 1.2, 0.6] }); if (i < 7) K.light(x, side * K.H * 1.6, K.H * 2.2, 0.9, LONG * 0.6, [1.7, 1.15, 0.6]); }); } K.wait(LONG * 0.6, () => K.spray(3, 420, { y: K.H * 0.5, area: W, up: 5, life: 3, col: [1.6, 1.25, 0.8] })); } },
  { name: ['還魂', 'かんこん'], sign: '遠くに昔歩いた町が見える。鎧が軽かったころの音を立てる。', why: '昔の町を夢で通り、ひとつ前の姿で目を覚ます。', end: '昔の町を通りすぎる。鎧がひとつ前の形を思い出す。', after: '体がひとつ前の姿を思い出している。目の赤はそのまま', back: true,
    pose: (f) => track([[0, {}], [0.2, LOOSE], [0.44, { ...AWAKE, hip: [0, 0.1, 0], fR: [-0.07, 0.12, -0.06], fL: [0.07, 0.16, 0.06] }], [TURN - 0.02, { ...AWAKE, hip: [0, 0.2, 0], fR: [-0.07, 0.22, -0.08], fL: [0.07, 0.26, 0.08] }], [1, still(f)]], still(f)), crowd: 0,
    shots: [[0, s(0.8, 0.12, -0.02, 0.24, 0.04), true], [0.34, s(1.3, 0.24, 0.05, 0.05, -0.04, -0.4), true], [0.56, s(0.62, 0.22, 0.03, 0.08, 0.06, -0.6), true]],
    draw: (K, W) => { K.grey(0.8, LONG * TURN); for (let i = 0; i < 3; i++) K.wait(LONG * (0.2 + i * 0.15), () => { K.fx(FX.ring, { y: K.H, r: W * (1.7 - i * 0.4), life: 1.1, tilt: 0.3 * (i - 1), power: 0.8 }); K.fx(FX.twin, { asp: 1.5, x: -K.H * 0.5 * (i + 1), y: K.H, z: 0.3 + i * 0.3, r: K.H, life: 2.6, vx: K.H * 0.18 * (i + 1), dark: 0.85 }); }); K.spray(4, 260, { y: K.H, area: W * 1.4, life: 2.4 }); } },
];
/** 足跡を1つ。x・z は主人公の背丈を 1 とした場所 */
export const steps = (K: Kit, delay: number, x: number, z: number, i: number, life: number) => K.wait(delay, () => { K.fx(FX.ring, { x: x * K.H, y: 0.04, z: (z + (i % 2 ? 0.1 : -0.1)) * K.H, r: K.H * 0.17, life, power: 1.1, under: true }); K.fx(FX.dust, { x: x * K.H, y: 0.1, z: z * K.H, r: K.H * 0.3, asp: 0.4, life: 0.6, col: [0.05, 0.05, 0.06], dark: 0.8 }); });
/** 神隠しから戻るたびに、懐に増えているもの */
export const FOUND = ['濡れていない傘', '知らない宿の、部屋の鍵', '自分の字で書かれた、読めない手紙', '半分だけ食べた飴', '左だけの、小さな蹄', '明日の日付の切符', '黒い毛の絡んだ紐', '底に砂の残った茶碗', '自分の歩幅で結び目のついた縄', '「また来い」と彫られた、骨の札'];

/** 掛け布。ひとりでに体を包む緋い布。主人公の絵（立った姿）の上に描く */
export const quilt = (g: CanvasRenderingContext2D, size: number, k: number, time: number) => {
  const u = size / 1280, C = ['#4a1418', '#54181b', '#431216', '#5c1c1e', '#4e161a', '#3c1014'], N = 9, M = 5; g.save(); g.globalAlpha = Math.min(1, k * 1.6);
  // a は体の厚みの向き（倒れると上）、b は頭から足へ。真ん中ほど体で持ち上がり、端は石畳へ垂れる
  const at = (a: number, b: number): [number, number] => { const v = b / N, dome = Math.sin(clamp01(v * 0.94 + 0.03) * Math.PI) ** 0.45, y = a / M; return [(596 + y * (26 + 92 * dome) + Math.sin(b * 1.9 + a) * 2.4 + (1 - k) * 40) * u, (690 + b * 31 + Math.sin(a * 1.7 + time * 0.7) * 2) * u]; };
  for (let a = 0; a < M; a++) for (let b = 0; b < N; b++) { const p = [at(a, b), at(a + 1, b), at(a + 1, b + 1), at(a, b + 1)]; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = C[(a * 5 + b * 7 + a * b) % 6]; g.fill(); g.strokeStyle = C[(a * 5 + b * 7 + a * b) % 6]; g.lineWidth = u; g.stroke(); }
  g.strokeStyle = 'rgba(206,180,134,.34)'; g.lineWidth = 1.2 * u; g.setLineDash([4 * u, 4 * u]); g.beginPath(); for (let a = 1; a < M; a++) for (let b = 0; b <= N; b++) b ? g.lineTo(...at(a, b)) : g.moveTo(...at(a, b)); for (let b = 1; b < N; b++) for (let a = 0; a <= M; a++) a ? g.lineTo(...at(a, b)) : g.moveTo(...at(a, b)); g.stroke(); g.setLineDash([]);
  // 縁の明かりと、ひだの影
  g.lineCap = 'round'; for (let i = 0; i < 6; i++) { const b = 1 + i * 1.4, q = g.createLinearGradient(...at(0, b), ...at(M, b)); q.addColorStop(0, 'rgba(2,3,8,.75)'); q.addColorStop(1, 'rgba(2,3,8,0)'); g.strokeStyle = q; g.lineWidth = (9 + (i % 3) * 5) * u; g.beginPath(); g.moveTo(...at(0, b)); g.quadraticCurveTo(...at(M * 0.5, b + 0.5), ...at(M, b + 0.1)); g.stroke(); }
  g.strokeStyle = 'rgba(255,214,150,.5)'; g.lineWidth = 2.2 * u; g.beginPath(); for (let b = 0; b <= N; b++) b ? g.lineTo(...at(M, b)) : g.moveTo(...at(M, b)); g.stroke(); g.restore();
};
