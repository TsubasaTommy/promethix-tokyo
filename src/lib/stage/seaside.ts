/**
 * 海の上の絵。いつも海にいる帆船と、よくあるご質問の章の灯台、海が見えている間にときどき起こる出来事。
 *
 *   豪華客船が水平線の霞の向こうをゆく / 魚がチャプンと跳ねる / イルカが続けて跳ねる / クジラが潮を吹いて尾びれを見せる /
 *   ヨットが水平線を進む / 天灯が海から昇る / カモメの群れが横切る（夜明け）/ 熱気球が漂う（夜明け）/
 *   右下の岩に麦わら帽子の女の子が座って夜明けの太陽を眺める（夜明け・横長の画面で右の余白があるときだけ）
 *
 * ここでは「どの絵を、どこに、どの大きさで」だけを決めて frame.ts の枠（S.slots）に書く。
 * 絵は Canvas 2D で1枚の画像にまとめ（PICTURES）、layers.ts の prints() が貼る。水しぶき・潮・天灯・カモメは
 * sprites() が乱数と時刻から粒で描く。
 *
 * 調整用: URL に ?sea を付けると 1.5〜3 秒おきに起き、?sea=fish のように名前を付けるとそればかり起きる。
 * ?sea=none では何も起きない（OGP 画像の撮影用。scripts/generate-images.mjs）。
 * 起きた出来事の名前は <html data-sea-event> に出る。動きを減らす設定では、帆船と灯台のほかは出さない。
 */

import { put, S, SLOTS, type Draw, type Frame } from './frame';
import { KIND, KIND_COUNT, slotFirst } from './layers';
import { createAtlas, ellipse, line, poly, rects, type Ctx, type PrintDef } from './sprites';

/* ── 絵（部品は sprites.ts） ── */

/** 豪華客船の客室の層（下から） */
const DECKS = [47, 42.8, 38.6, 34.4, 30.2, 26, 21.8];
const ROCK = [2, 152, 6, 124, 20, 104, 40, 95, 70, 93, 98, 99, 116, 116, 122, 152];
const ENVELOPE = (c: Ctx) => {
  c.beginPath();
  c.moveTo(20, 2);
  c.bezierCurveTo(41, 2, 41, 30, 26, 40);
  c.lineTo(14, 40);
  c.bezierCurveTo(-1, 30, -1, 2, 20, 2);
  c.closePath();
};

/** 帆の輪郭の中を、右（月のある側）が明るい布に塗り、縫い目を薄く入れる */
const sail = (c: Ctx, path: () => void, x0: number, x1: number, [light, dark]: [string, string], seams: number[]) => {
  const g = c.createLinearGradient(x1, 0, x0, 26);
  g.addColorStop(0, light);
  g.addColorStop(1, dark);
  c.save();
  c.beginPath();
  path();
  c.closePath();
  c.fillStyle = g;
  c.fill();
  c.clip();
  c.strokeStyle = 'rgba(58, 48, 40, 0.2)';
  for (const y of seams) line(c, 0.45, () => { c.moveTo(x0 - 4, y + 5); c.quadraticCurveTo((x0 + x1) / 2, y + 7, x1 + 4, y); });
  c.restore();
};

/** 朝の光の中での明るさ。帆船は太陽を背にした影になり、水平線の客船は霞む */
const MORNING: Record<string, number> = { voyager: 0.55, sailboat: 0.8, ship: 0.42, balloon: 0.5, girl: 0.6 };

const PICTURES: Record<string, PrintDef> = {
  // 航海する帆船（右へ進む。二本マストと、船尾の灯）
  voyager: {
    w: 150, h: 150, ox: 75, oy: 138,
    layers: [
      // 帆とマストを支える索
      { color: 'rgba(158, 142, 124, 0.75)', draw: (c) => line(c, 0.45, () => {
        for (const [x0, y0, x1, y1] of [[82, 9, 146, 108], [82, 9, 45, 35], [45, 35, 13, 119], [82, 26, 95, 121], [82, 26, 70, 122], [45, 50, 54, 121], [45, 50, 36, 122]]) {
          c.moveTo(x0, y0);
          c.lineTo(x1, y1);
        }
      }) },
      { color: '#77655a', draw: (c) => line(c, 1, () => { c.moveTo(80, 114.6); c.lineTo(48, 113.4); c.moveTo(43, 113.6); c.lineTo(16, 111.4); }) },
      { color: '#fff', draw: (c) => sail(c, () => { c.moveTo(81, 19); c.quadraticCurveTo(47, 66, 49, 112); c.quadraticCurveTo(66, 117, 81, 113.4); }, 48, 80, ['#fff7e6', '#d3c6ac'], [38, 53, 68, 83, 98]) },
      { color: '#fff', draw: (c) => sail(c, () => { c.moveTo(83.6, 13); c.quadraticCurveTo(118, 62, 143, 107); c.quadraticCurveTo(112, 114, 83, 111); }, 84, 143, ['#f3e8d0', '#b9ac93'], [32, 48, 64, 80, 95]) },
      { color: '#fff', draw: (c) => sail(c, () => { c.moveTo(44, 42); c.quadraticCurveTo(18, 80, 17, 110); c.quadraticCurveTo(30, 115, 44, 112); }, 17, 43, ['#e9dcc2', '#b2a58c'], [60, 74, 88, 101]) },
      { color: '#6f5d53', draw: (c) => line(c, 1.7, () => { c.moveTo(82, 8); c.lineTo(81, 124); c.moveTo(44.6, 34); c.lineTo(43.8, 124); c.moveTo(117, 121.5); c.lineTo(146, 108); }) },
      // 帆柱の先の三角旗
      { color: '#d9683a', draw: (c) => { c.beginPath(); c.moveTo(82, 5.5); c.quadraticCurveTo(89, 4, 98, 7.6); c.quadraticCurveTo(89, 8, 82, 10.6); c.closePath(); c.fill(); } },
      { color: '#4a3a3b', draw: (c) => { c.beginPath(); c.moveTo(11, 118); c.quadraticCurveTo(70, 128, 129, 117.4); c.quadraticCurveTo(118, 138, 100, 141); c.lineTo(30, 141); c.quadraticCurveTo(16, 134, 11, 118); c.closePath(); const g = c.createLinearGradient(0, 118, 0, 140); g.addColorStop(0, '#54413f'); g.addColorStop(1, '#241c25'); c.fillStyle = g; c.fill(); } },
      { color: '#e9b36a', draw: (c) => line(c, 0.9, () => { c.moveTo(12.6, 121); c.quadraticCurveTo(70, 130.6, 127, 120.4); }) },
      { color: 'rgba(233, 179, 106, 0.35)', draw: (c) => line(c, 0.5, () => { c.moveTo(15, 126); c.quadraticCurveTo(70, 135, 123, 125.4); }) },
      { color: '#ff9a45', cls: 1, draw: (c) => { ellipse(c, 12, 112.4, 2.7, 3.4); for (const [x, y] of [[50, 129.4], [62, 130], [74, 130], [86, 129.4]]) ellipse(c, x, y, 1.1, 1); } },
    ],
  },
  // 灯台のある岬（灯は layers.ts の beacon() が光らせる）
  beacon: {
    w: 132, h: 48, ox: 60, oy: 46,
    layers: [
      { color: '#141a26', draw: (c) => { c.beginPath(); c.moveTo(0, 47); c.quadraticCurveTo(12, 41, 26, 39); c.quadraticCurveTo(40, 31, 56, 30); c.quadraticCurveTo(76, 29, 88, 36); c.quadraticCurveTo(104, 39, 112, 43); c.quadraticCurveTo(122, 45, 132, 47); c.closePath(); c.fill(); } },
      { color: '#fff', draw: (c) => { const g = c.createLinearGradient(56, 0, 66, 0); g.addColorStop(0, '#b9c1cf'); g.addColorStop(1, '#ffffff'); c.fillStyle = g; poly(c, [57.4, 12, 62.6, 12, 64.4, 31, 55.6, 31]); } },
      { color: '#39424f', draw: (c) => { rects(c, [[56, 10.8, 8, 1.4], [58, 7, 4, 4]]); poly(c, [57.4, 7, 62.6, 7, 60, 4]); } },
      { color: '#aab2bf', draw: (c) => rects(c, [[67, 26, 9, 5]]) },
      { color: '#ffd58a', cls: 1, draw: (c) => rects(c, [[58.4, 7.6, 3.2, 2.8], [69, 27.6, 1.6, 1.6], [72.6, 27.6, 1.6, 1.6]]) },
    ],
  },
  // 豪華客船（左へ進む。船首が左）
  ship: {
    w: 400, h: 84, ox: 200, oy: 80,
    layers: [
      { color: '#c8402c', draw: (c) => poly(c, [286, 20, 291, 3, 311, 3, 317, 20]) },
      { color: '#232a42', draw: (c) => { poly(c, [290, 6, 291, 2, 311, 2, 312, 6]); rects(c, [[121, 8, 2.4, 12], [118, 7, 8.4, 1.8], [119.5, 13, 5.4, 1.2]]); } },
      // 上へいくほど短くなる、何層もの客室
      { color: '#ddd8ce', draw: (c) => { rects(c, DECKS.map((y, i) => [46 + i * 7, y, 340 - i * 9, 4.2])); rects(c, [[104, 18, 226, 5], [236, 14, 38, 5]]); } },
      { color: '#8f8c8a', draw: (c) => rects(c, DECKS.map((y, i) => [46 + i * 7, y + 3.5, 340 - i * 9, 0.7])) },
      { color: '#2a3352', draw: (c) => poly(c, [3, 48, 60, 51, 395, 51, 392, 84, 24, 84]) },
      { color: '#c9702f', draw: (c) => { for (let x = 96; x < 350; x += 15) c.fillRect(x, 48.6, 9, 2.6); } },
      {
        color: '#d0924a',
        cls: 1,
        draw: (c) => {
          // 窓は小さく数を多くして、遠くの大きな船に見せる。ところどころ消えている
          DECKS.forEach((y, i) => {
            for (let n = 0; n < (332 - i * 9) / 3.6; n++) if (Math.abs(Math.sin(n * 12.9898 + i * 78.233) * 43758.5453) % 1 > 0.42) c.fillRect(50 + i * 7 + n * 3.6, y + 1.3, 1.2, 1.2);
          });
          for (let x = 108; x < 326; x += 5) c.fillRect(x, 20, 2.4, 1.2);
          for (let x = 40; x < 384; x += 6) c.fillRect(x, 58, 1.1, 1.1);
        },
      },
    ],
  },
  // 岩に座って左（太陽）を眺める、麦わら帽子の女の子（後ろ姿）
  girl: {
    w: 124, h: 152, ox: 62, oy: 152,
    layers: [
      { color: '#c07a4e', draw: (c) => poly(c, ROCK, 0, -2.5) },
      { color: '#2b2532', draw: (c) => poly(c, ROCK) },
      { color: '#f0c8a6', draw: (c) => line(c, 3.2, () => { c.moveTo(47, 95); c.lineTo(39, 117); c.moveTo(51, 96); c.lineTo(45, 119); }) },
      { color: '#c0392b', draw: (c) => { ellipse(c, 39, 118, 2.4, 2.2); ellipse(c, 45, 120, 2.4, 2.2); } },
      {
        color: '#f6f1e7',
        draw: (c) => {
          c.beginPath();
          c.moveTo(50, 66);
          c.lineTo(61, 66);
          c.lineTo(68, 97);
          c.quadraticCurveTo(54, 101, 40, 96);
          c.closePath();
          c.fill();
        },
      },
      { color: '#f0c8a6', draw: (c) => line(c, 2.6, () => { c.moveTo(58, 69); c.lineTo(54, 82); c.lineTo(47, 90); }) },
      { color: '#4a2e22', draw: (c) => ellipse(c, 56, 58, 7.5, 7.5) },
      { color: '#4a2e22', cls: 2, draw: (c) => line(c, 3, () => { c.moveTo(59, 62); c.quadraticCurveTo(63, 70, 61, 79); }) },
      { color: '#dcb253', draw: (c) => ellipse(c, 56, 50, 8.5, 6.5) },
      { color: '#ecc969', draw: (c) => ellipse(c, 55, 54, 16, 3.8) },
      { color: '#d64545', draw: (c) => c.fillRect(47.5, 51, 17, 2.6) },
      { color: '#d64545', cls: 2, draw: (c) => line(c, 2.2, () => { c.moveTo(64, 52); c.quadraticCurveTo(70, 55, 76, 54); c.moveTo(64, 53); c.quadraticCurveTo(69, 59, 73, 62); }) },
    ],
  },
  // 魚（頭が左）
  fish: {
    w: 26, h: 12, ox: 13, oy: 6,
    layers: [
      { color: '#c9d4e2', draw: (c) => { ellipse(c, 11, 6, 9, 3.6); poly(c, [18, 6, 26, 1, 26, 11]); } },
      { color: '#1b2030', draw: (c) => ellipse(c, 5.5, 5, 0.9, 0.9) },
    ],
  },
  // イルカ（頭が左）
  dolphin: {
    w: 64, h: 26, ox: 32, oy: 13,
    layers: [
      {
        color: '#58708f',
        draw: (c) => {
          c.beginPath();
          c.moveTo(4, 14);
          c.quadraticCurveTo(10, 8, 24, 8);
          c.quadraticCurveTo(44, 7, 54, 12);
          c.lineTo(62, 7);
          c.lineTo(60, 14);
          c.lineTo(63, 20);
          c.lineTo(53, 16);
          c.quadraticCurveTo(36, 22, 16, 18);
          c.quadraticCurveTo(8, 17, 4, 14);
          c.closePath();
          c.fill();
          poly(c, [29, 8.5, 36, 1, 40, 8.5]);
        },
      },
      { color: '#9fb3c9', draw: (c) => ellipse(c, 24, 16, 12, 2.2) },
    ],
  },
  // クジラの尾びれ（下端が水面）
  whale: {
    w: 64, h: 40, ox: 32, oy: 40,
    layers: [
      {
        color: '#2c3650',
        draw: (c) => {
          c.beginPath();
          c.moveTo(30, 40);
          c.lineTo(29, 22);
          c.quadraticCurveTo(16, 16, 2, 5);
          c.quadraticCurveTo(17, 7, 31, 14);
          c.lineTo(32, 11);
          c.lineTo(33, 14);
          c.quadraticCurveTo(47, 7, 62, 5);
          c.quadraticCurveTo(48, 16, 35, 22);
          c.lineTo(34, 40);
          c.closePath();
          c.fill();
        },
      },
    ],
  },
  // 熱気球（縞の球皮・かご・バーナーの火）
  balloon: {
    w: 40, h: 58, ox: 20, oy: 29,
    layers: [
      ...['#e8663d', '#f6e7c9', '#d64545', '#f6e7c9', '#e8663d'].map((color, k) => ({
        color,
        draw: (c: Ctx) => {
          c.save();
          ENVELOPE(c);
          c.clip();
          c.fillRect(k * 8, 0, 8, 42);
          c.restore();
        },
      })),
      { color: '#6b5040', draw: (c) => line(c, 0.8, () => { c.moveTo(15, 40); c.lineTo(17, 50); c.moveTo(25, 40); c.lineTo(23, 50); }) },
      { color: '#8a5a3a', draw: (c) => c.fillRect(16, 50, 8, 6) },
      { color: '#ffb347', cls: 1, draw: (c) => ellipse(c, 20, 44, 1.8, 1.8) },
    ],
  },
  // ヨット
  sailboat: {
    w: 40, h: 46, ox: 20, oy: 44,
    layers: [
      { color: '#2a2433', draw: (c) => { poly(c, [4, 38, 36, 38, 31, 44, 9, 44]); c.fillRect(20, 3, 1.2, 35); } },
      { color: '#f1e7d0', draw: (c) => poly(c, [21.5, 4, 21.5, 36, 34, 36]) },
      { color: '#e6d9bd', draw: (c) => poly(c, [19, 8, 19, 36, 8, 36]) },
    ],
  },
};

/**
 * 404 の海の小舟。黒い影がひとり、穴のほうを向いて立っている（右へ進む）。
 * 影は public/stage/rider.webp（/karu の主人公の立ち姿を、黒い影と細い縁の光に焼いたもの）。届くまでは、舟だけを描く
 */
const RIDER = { src: '/stage/rider.webp', x: 28, y: 5, w: 202, h: 196 };
const skiff = (rider: ImageBitmap | null): PrintDef => ({
  w: 270, h: 232, ox: 135, oy: 212,
  layers: [
    // 向こう側の舷
    { color: '#0b0a0c', draw: (c) => { c.beginPath(); c.moveTo(18, 160); c.quadraticCurveTo(74, 186, 138, 186); c.quadraticCurveTo(206, 186, 254, 150); c.quadraticCurveTo(214, 200, 138, 202); c.quadraticCurveTo(64, 202, 18, 160); c.fill(); } },
    { color: '#fff', draw: (c) => { if (rider) c.drawImage(rider, RIDER.x, RIDER.y, RIDER.w, RIDER.h); } },
    // 手前の舷。板の継ぎ目と、縁に当たるわずかな光
    { color: '#0d0c0e', draw: (c) => { c.beginPath(); c.moveTo(12, 152); c.quadraticCurveTo(70, 194, 138, 194); c.quadraticCurveTo(208, 194, 262, 138); c.quadraticCurveTo(250, 196, 214, 226); c.lineTo(58, 226); c.quadraticCurveTo(26, 200, 12, 152); c.fill(); } },
    { color: 'rgba(120, 128, 136, 0.35)', draw: (c) => line(c, 0.7, () => { c.moveTo(22, 172); c.quadraticCurveTo(76, 206, 138, 206); c.quadraticCurveTo(206, 206, 252, 166); }) },
    { color: 'rgba(214, 224, 234, 0.85)', draw: (c) => line(c, 1.1, () => { c.moveTo(150, 194); c.quadraticCurveTo(212, 191, 262, 138); }) },
    { color: 'rgba(170, 180, 190, 0.4)', draw: (c) => line(c, 0.8, () => { c.moveTo(12, 152); c.quadraticCurveTo(70, 194, 150, 194); }) },
    // 腰の灯。まわりの光は layers.ts の aura が足す
    { color: '#ffb060', cls: 1, draw: (c) => { if (rider) ellipse(c, RIDER.x + 107, RIDER.y + 87, 3.4, 4.2); } },
  ],
});

/* ── 出来事 ── */
interface Env {
  w: number;
  h: number;
  horizon: number;
  rise: number;
  wide: boolean;
  /** 右の余白（CSS px。フッターの本文の列の右端から画面の右端まで） */
  gutter: number;
  /** 旅の終わりの海（dawn.ts）にいるか。false なら Hero か 404 の海 */
  ending: boolean;
}
interface SlotState {
  picture: string | null;
  kind: number;
  x: number;
  y: number;
  scale: number;
  alpha: number;
  rot: number;
  flip: number;
  t: number;
  water: number;
  seed: number;
}
interface Happening {
  name: string;
  t: number;
  slots: number[];
  /** 進める。false を返したら終わり */
  step(dt: number, env: Env, s: SlotState[]): boolean;
}
export interface SeaState {
  width: number;
  height: number;
  time: number;
  dt: number;
  /** 動きを減らす設定 */
  still: boolean;
  horizon: number;
  sunrise: number;
  /** 旅の終わりの海か（船が水面に映る。最初の海とは、客船の現れる場所も違う） */
  ending: boolean;
  /** 海の見える度合い 0〜1 */
  sea: number;
  /** 帆船の x と大きさ（0 なら出さない）。404 の小舟は、水面の高さと濃さも決めて渡す */
  boat: [number, number, number?, number?];
  /** 灯台の x と明るさ（0 なら出さない） */
  beacon: [number, number];
}
/** 灯台の灯の、水面からの高さ（CSS px） */
export const BEACON_LAMP = 37;
/** 豪華客船が見えている秒数 */
const SHIP_TIME = 46;

/** useImage = 絵をまとめた画像を描画側へ渡す。splash = 海に波紋を立てる（x, y は画面の割合）。nightmare = 404 の海（小舟だけがいる） */
export function createSeaside(useImage: (image: OffscreenCanvas) => void, splash: (x: number, y: number, strength: number) => void, nightmare: boolean) {
  const { image, prints } = createAtlas(nightmare ? { skiff: skiff(null) } : PICTURES);
  useImage(image);
  if (nightmare) {
    fetch(RIDER.src).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`${r.status}`)))).then((b) => createImageBitmap(b))
      .then((rider) => useImage(createAtlas({ skiff: skiff(rider) }).image)).catch((e) => console.warn('[stage] 小舟の影を読み込めない', e));
  }

  const blank = (): SlotState => ({ picture: null, kind: -1, x: 0, y: 0, scale: 1, alpha: 0, rot: 0, flip: 1, t: 0, water: -1, seed: 0 });
  const slots: SlotState[] = Array.from({ length: SLOTS }, blank);
  const used = new Array<boolean>(SLOTS).fill(false);
  const order = slots.map((_, k) => k);
  const take = (): number => {
    const k = used.indexOf(false);
    if (k >= 0) {
      used[k] = true;
      slots[k] = { ...blank(), seed: Math.random() };
    }
    return k;
  };
  const free = (k: number) => {
    if (k >= 0) {
      used[k] = false;
      slots[k] = blank();
    }
  };

  /* 出来事の作り方 */
  const rand = (a: number, b: number) => a + Math.random() * (b - a);
  const seaY = (env: Env, v: number) => env.horizon * (1 - Math.pow(v, 1.7));
  /** 水しぶき（チャプン）と海の波紋 */
  const splashAt = (x: number, y: number, scale: number, strength: number): Happening | null => {
    splash(x, y, strength);
    const k = take();
    if (k < 0) return null;
    Object.assign(slots[k], { kind: KIND.splash, x, y, scale, alpha: 1, water: y });
    return {
      name: 'splash',
      t: 0,
      slots: [k],
      step(dt) {
        this.t += dt;
        slots[k].t = this.t;
        return this.t < 0.9;
      },
    };
  };
  const extra: Happening[] = [];

  /** 跳ねる生き物（魚・イルカ）。p = 0〜1 で弧を描いて海に戻る */
  const jumper = (picture: string, env: Env, x0: number, v: number, dir: number, dist: number, height: number, dur: number, delay: number, scale: number): Happening | null => {
    const k = take();
    if (k < 0) return null;
    const y0 = seaY(env, v);
    Object.assign(slots[k], { picture, kind: KIND.print, scale, water: y0, flip: dir < 0 ? 1 : -1, alpha: 0 });
    let landed = false;
    return {
      name: picture,
      t: -delay,
      slots: [k],
      step(dt, e) {
        this.t += dt;
        const s = slots[k];
        if (this.t < 0) return true;
        const p = Math.min(1, this.t / dur);
        if (!s.alpha) splash(x0, y0, 0.5 * scale);
        s.alpha = 1;
        s.x = x0 + (dir * dist * scale * p) / e.w;
        s.y = y0 + (height * scale * 4 * p * (1 - p)) / e.h;
        const dy = height * 4 * (1 - 2 * p);
        s.rot = Math.atan2(dir < 0 ? -dy : dy, dist);
        if (p >= 1 && !landed) {
          landed = true;
          const sp = splashAt(s.x, y0, scale, 1.4 * scale);
          if (sp) extra.push(sp);
        }
        return p < 1;
      },
    };
  };

  const MAKERS: Record<string, { weight: number; ok: (e: Env) => boolean; make: (e: Env) => Happening[] }> = {
    ship: {
      weight: 2,
      ok: (e) => (e.ending || e.wide) && !running('ship'),
      make: (e) => {
        if (running('ship')) return [];
        const k = take();
        if (k < 0) return [];
        // 水平線の霞の向こうに現れ、ゆっくり進んで、また霞に消える。Hero では縦書きの見出しを、日の出では太陽をよける
        const x = e.ending ? (e.wide ? 0.87 : 0.92) : 0.75 - 200 / e.w;
        Object.assign(slots[k], { picture: 'ship', kind: KIND.print, scale: e.wide ? 1 : 0.46, x });
        return [
          {
            name: 'ship',
            t: 0,
            slots: [k],
            step(dt, env) {
              this.t += dt;
              const s = slots[k];
              s.x -= dt * 0.003;
              s.y = env.horizon - 2 / env.h;
              s.water = env.horizon;
              // 遠い空気ごしなので、後ろの空が少し透ける
              s.alpha = 0.74 * Math.min(1, this.t / 4, (SHIP_TIME - this.t) / 6);
              return this.t < SHIP_TIME;
            },
          },
        ];
      },
    },
    sailboat: {
      weight: 1.2,
      ok: () => !running('sailboat'),
      make: (e) => {
        const k = take();
        if (k < 0) return [];
        const scale = e.wide ? 0.9 : 0.6;
        const v = rand(0.04, 0.09);
        Object.assign(slots[k], { picture: 'sailboat', kind: KIND.print, scale, alpha: 1, x: -0.05 });
        return [
          {
            name: 'sailboat',
            t: 0,
            slots: [k],
            step(dt, env) {
              this.t += dt;
              const s = slots[k];
              s.x += dt * 0.016;
              s.y = seaY(env, v);
              s.water = s.y - 1.5 / env.h;
              s.rot = Math.sin(this.t * 1.3) * 0.05;
              return s.x < 1.08;
            },
          },
        ];
      },
    },
    fish: {
      weight: 3,
      ok: () => true,
      make: (e) => {
        const v = rand(0.35, 0.7);
        const x = e.wide ? rand(0.6, 0.94) : rand(0.15, 0.85);
        const h = jumper('fish', e, x, v, Math.random() < 0.5 ? -1 : 1, 42, 30, 0.85, 0, (0.45 + 1.2 * v) * (e.wide ? 1 : 0.8));
        return h ? [h] : [];
      },
    },
    dolphins: {
      weight: 1.5,
      ok: () => !running('dolphin'),
      make: (e) => {
        const v = rand(0.3, 0.5);
        const dir = Math.random() < 0.5 ? -1 : 1;
        const x = e.wide ? rand(0.66, 0.86) : rand(0.3, 0.7);
        const scale = (0.45 + 1.1 * v) * (e.wide ? 1 : 0.75);
        const out: Happening[] = [];
        for (let i = 0; i < 3; i++) {
          const h = jumper('dolphin', e, x + (dir * i * 34 * scale) / e.w, v + i * 0.015, dir, 80, 34, 1.25, i * 0.45, scale);
          if (h) out.push(h);
        }
        return out;
      },
    },
    whale: {
      weight: 1.2,
      ok: () => !running('whale'),
      make: (e) => {
        const v = rand(0.2, 0.35);
        const x = e.wide ? rand(0.68, 0.9) : rand(0.25, 0.75);
        const y0 = seaY(e, v);
        const scale = (0.6 + 1.2 * v) * (e.wide ? 1 : 0.75);
        const spout = take();
        const tail = take();
        if (spout < 0 || tail < 0) {
          free(spout);
          free(tail);
          return [];
        }
        Object.assign(slots[spout], { kind: KIND.spout, x, y: y0, scale, alpha: 1, water: y0 });
        Object.assign(slots[tail], { picture: 'whale', kind: KIND.print, x: x + (30 * scale) / e.w, y: y0, scale, alpha: 0, water: y0 });
        let splashed = false;
        return [
          {
            name: 'whale',
            t: 0,
            slots: [spout, tail],
            step(dt) {
              this.t += dt;
              slots[spout].t = this.t;
              const q = (this.t - 1.6) / 4;
              const s = slots[tail];
              if (q > 0 && q < 1) {
                s.alpha = 1;
                s.y = y0 + ((-38 + 40 * Math.sin(q * Math.PI)) * scale) / e.h;
                s.rot = Math.sin(q * Math.PI) * 0.12 - 0.06;
              } else s.alpha = 0;
              if (q > 0.85 && !splashed) {
                splashed = true;
                const sp = splashAt(s.x, y0, scale * 1.4, 2);
                if (sp) extra.push(sp);
              }
              return q < 1.1;
            },
          },
        ];
      },
    },
    lanterns: {
      weight: 1.2,
      ok: () => !running('lanterns'),
      make: (e) => {
        const k = take();
        if (k < 0) return [];
        const x = e.wide ? 0.8 : 0.5;
        Object.assign(slots[k], { kind: KIND.lanterns, x, y: seaY(e, 0.35), scale: e.wide ? 1 : 0.7, alpha: 1 });
        return [
          {
            name: 'lanterns',
            t: 0,
            slots: [k],
            step(dt) {
              this.t += dt;
              slots[k].t = this.t;
              return this.t < 23;
            },
          },
        ];
      },
    },
    gulls: {
      weight: 1.5,
      ok: (e) => e.rise > 0.4 && !running('gulls'),
      make: (e) => {
        const k = take();
        if (k < 0) return [];
        const y = e.wide ? rand(0.6, 0.8) : rand(0.86, 0.94);
        Object.assign(slots[k], { kind: KIND.gulls, x: 1.08, y, scale: e.wide ? 1 : 0.75, alpha: 1 });
        return [
          {
            name: 'gulls',
            t: 0,
            slots: [k],
            step(dt, env) {
              this.t += dt;
              const s = slots[k];
              s.x -= dt * 0.045;
              s.y = y + Math.sin(this.t * 0.9) * 0.01;
              // 横長の画面では本文の列にかかる前に遠ざかって消える
              s.alpha = env.wide ? Math.min(1, Math.max(0, (s.x - 0.5) / 0.12)) : 1;
              return env.wide ? s.x > 0.5 : s.x > -0.2;
            },
          },
        ];
      },
    },
    balloon: {
      weight: 1,
      ok: (e) => e.rise > 0.4 && !running('balloon'),
      make: (e) => {
        const k = take();
        if (k < 0) return [];
        const scale = e.wide ? 1 : 0.65;
        Object.assign(slots[k], { picture: 'balloon', kind: KIND.print, scale, alpha: 0, x: e.wide ? 1.04 : 1.08, y: e.wide ? 0.68 : 0.9 });
        return [
          {
            name: 'balloon',
            t: 0,
            slots: [k],
            step(dt, env) {
              this.t += dt;
              const s = slots[k];
              s.x -= dt * (env.wide ? 0.009 : 0.03);
              s.y += dt * (env.wide ? 0.004 : 0);
              s.rot = Math.sin(this.t * 0.7) * 0.05;
              s.alpha = Math.min(1, this.t / 2) * (env.wide ? Math.min(1, Math.max(0, (s.x - 0.6) / 0.06)) : 1);
              return env.wide ? s.x > 0.6 : s.x > -0.1;
            },
          },
        ];
      },
    },
    girl: {
      weight: 2.5,
      ok: (e) => e.wide && e.rise > 0.5 && e.gutter >= 128 && !running('girl'),
      make: () => {
        const k = take();
        if (k < 0) return [];
        const stay = rand(28, 40);
        Object.assign(slots[k], { picture: 'girl', kind: KIND.print, scale: 1, alpha: 0 });
        return [
          {
            name: 'girl',
            t: 0,
            slots: [k],
            step(dt, env) {
              this.t += dt;
              const s = slots[k];
              s.x = 1 - (62 + 6) / env.w;
              s.y = 0;
              // 夜明けの間だけそこにいる（ページの最後から離れたら帰る）
              const out = this.t > stay || env.rise < 0.3 || env.gutter < 128;
              if (out) s.alpha = Math.max(0, s.alpha - dt / 2);
              else s.alpha = Math.min(1, s.alpha + dt / 2);
              return !(out && s.alpha <= 0);
            },
          },
        ];
      },
    },
  };

  const active: Happening[] = [];
  // 帆船は出来事とは別に、いつも海にいる（位置と大きさは scene.ts が決める）
  let boat = -1;
  let beacon = -1;
  const running = (name: string) => active.some((h) => h.name === name || h.name.startsWith(name));
  const params = new URLSearchParams(location.search);
  const debug = params.has('sea');
  const forced = params.get('sea') || '';
  let next = 0;
  let clock = 0;

  const spawn = (env: Env) => {
    if (forced === 'none' || nightmare) return;
    const names = forced && MAKERS[forced] ? [forced] : Object.keys(MAKERS).filter((n) => MAKERS[n].ok(env));
    if (!names.length) return;
    const total = names.reduce((s, n) => s + MAKERS[n].weight, 0);
    let r = Math.random() * total;
    const name = names.find((n) => (r -= MAKERS[n].weight) <= 0) ?? names[0];
    const made = MAKERS[name].make(env);
    active.push(...made);
    if (debug && made.length) document.documentElement.dataset.seaEvent = name;
  };

  // 右の余白（フッターの本文の列の右端から画面の右端まで）。レイアウトはリサイズのときだけ測る
  const footer = document.querySelector<HTMLElement>('.site-footer .container');
  let gutter = 0;
  const measure = () => {
    if (!footer) return;
    const r = footer.getBoundingClientRect();
    gutter = innerWidth - (r.right - parseFloat(getComputedStyle(footer).paddingRight || '0'));
  };
  measure();
  const ro = new ResizeObserver(measure);
  if (footer) ro.observe(footer);
  const clear = () => {
    active.splice(0).forEach((h) => h.slots.forEach(free));
    extra.splice(0).forEach((h) => h.slots.forEach(free));
  };

  /** 枠を frame に書き、描くものの一覧に足す */
  const write = (frame: Frame, draws: Draw[], reflect: boolean) => {
    // 水面の位置が高い（遠い）ものから描き、手前のものを上に重ねる
    order.sort((a, b) => slots[b].water - slots[a].water);
    for (const k of order) {
      const s = slots[k];
      if (!used[k] || s.alpha <= 0) continue;
      const at = S.slots + k * 5;
      put(frame, at, s.x, s.y, s.scale, s.alpha);
      put(frame, at + 1, s.rot, s.flip, s.kind, s.t);
      const print = s.kind === KIND.print ? prints.get(s.picture ?? '') : null;
      put(frame, at + 2, s.water, s.seed, print?.extra ?? 0, MORNING[s.picture ?? ''] ?? 0.7);
      if (print) {
        put(frame, at + 3, ...print.box);
        put(frame, at + 4, ...print.rect);
        if (s.picture === 'skiff' || (reflect && (s.picture === 'voyager' || s.picture === 'ship'))) draws.push({ layer: 'prints', count: 1, first: k + 256 });
        draws.push({ layer: 'prints', count: 1, first: k });
      } else if (KIND_COUNT[s.kind]) draws.push({ layer: 'sprites', count: KIND_COUNT[s.kind], first: slotFirst(k) });
    }
  };

  return {
    update(o: SeaState, frame: Frame, draws: Draw[]): void {
      const env: Env = { w: o.width, h: o.height, horizon: o.horizon, rise: o.sunrise, wide: o.width / o.height > 1, gutter, ending: o.ending };
      if (o.boat[1] <= 0 && boat >= 0) {
        free(boat);
        boat = -1;
      }
      if (o.boat[1] > 0) {
        if (boat < 0) boat = take();
        const s = slots[boat];
        const sway = o.still ? 0 : o.time;
        const y = o.boat[2] ?? seaY(env, 0.1);
        Object.assign(s, {
          picture: nightmare ? 'skiff' : 'voyager', kind: KIND.print, x: o.boat[0], scale: o.boat[1], alpha: o.sea * Math.min(1, o.horizon / 0.1) * (o.boat[3] ?? 1),
          y: y + (Math.sin(sway * 0.9) * 1.6 * o.boat[1]) / env.h, water: y - 1 / env.h, rot: nightmare ? Math.sin(sway * 0.55) * 0.018 : Math.sin(sway * 0.7) * 0.022,
        });
      }
      if (o.beacon[1] <= 0 && beacon >= 0) {
        free(beacon);
        beacon = -1;
      }
      if (o.beacon[1] > 0) {
        if (beacon < 0) beacon = take();
        if (beacon >= 0) Object.assign(slots[beacon], { picture: 'beacon', kind: KIND.print, x: o.beacon[0], y: o.horizon, water: o.horizon - 0.5 / env.h, alpha: o.beacon[1], scale: env.wide ? 1 : 0.7 });
      }
      if (o.still || o.horizon < 0.04 || o.sea < 0.9) {
        if (active.length) clear();
        next = 0;
      } else {
        clock += o.dt;
        if (!next) next = clock + (debug ? 1 : 2.5);
        // 同時に起きるのは 3 つまで（長い出来事が続いていても、ほかが起きる余地を残す）
        if (clock >= next) {
          next = clock + (debug ? rand(1.5, 3) : rand(4, 10));
          if (active.length < 3 || debug) spawn(env);
        }
        for (const list of [active, extra]) {
          for (let i = list.length - 1; i >= 0; i--) {
            if (!list[i].step(o.dt, env, slots)) {
              list[i].slots.forEach(free);
              list.splice(i, 1);
            }
          }
        }
      }
      write(frame, draws, o.ending);
    },
    destroy(): void {
      ro.disconnect();
    },
  };
}
