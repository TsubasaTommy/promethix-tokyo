/**
 * シーンごとに、ときどき起こる見せ場（フレア）。WebGPU 版だけが使う。
 *
 * 流体（fluid.ts）に「動く熱源」を1つ足して表現する。毎フレーム次の値を uniform（ev0〜ev4）に書く:
 *   ev0 = (位置 xyz, 半径)            … 熱と流れを注ぐ場所（ワールド座標）
 *   ev1 = (噴き出す速度 xyz, 熱)       … その場所の流れをこの速度へ寄せ、温度をこの値まで上げる
 *   ev2 = (外向きの速さ, 衝撃波の半径, 浮力の増し, 強さ 0〜1)
 *         … 外向きの速さが負なら内へ吸い込む。衝撃波の半径が 0 より大きいと、中心ではなくその殻に注ぐ
 *   ev3 = (色 rgb（リニア）, 割合)       … 見せ場で生まれた炎の粒・付近の炎の体・夜空の閃光をこの色に染める
 *   ev4 = (渦の速さ, -, -, -)          … 画面に垂直な軸のまわりに渦を巻かせる（負なら逆回り）
 *
 * 各シーンに5種類あり、形が落ち着いている（スクロールで移り変わっていない）ときに 4〜7 秒に1回、
 * 直前と違う種類をランダムに選んで起こす。色はシーンの縁の色（webgpu.ts の MOODS）と同じ系統で、
 * ほかのシーンと色相が被らないようにしてある。全体の派手さは DRAMA でまとめて上げ下げできる。
 * 調整用: URL に ?flare を付けると 1〜2 秒おきに起こし、起きている間は <html data-flare> に
 * 「形の番号.種類の番号」を出す。
 */

import { linear } from './scene';

type Vec3 = [number, number, number];

/** 全種類にかける派手さの倍率（熱・半径・勢い） */
const DRAMA = { heat: 1.35, radius: 1.25, speed: 1.3 };

interface Pose {
  /** 形の中心（ワールド座標）と大きさ */
  center: Vec3;
  scale: number;
  /** モデル行列（列優先）。形の座標の点をワールドへ移すのに使う */
  model: Float32Array;
}

interface Source {
  pos: Vec3;
  vel?: Vec3;
  radius: number;
  heat: number;
  radial?: number;
  shell?: number;
  lift?: number;
  spin?: number;
}

interface Flare {
  /** 名前（確認用） */
  name: string;
  /** 続く時間（秒） */
  duration: number;
  /** 色（sRGB の 16 進） */
  color: string;
  /** 強さの包絡線（省略時は一発で立ち上がってゆっくり消える） */
  env?: (p: number) => number;
  /** 起きた瞬間に決める乱数 seed から、毎フレームの熱源を求める。p は進み具合 0〜1 */
  at(p: number, pose: Pose, seed: number): Source;
}

/* ── ベクトルと座標 ── */
const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a: Vec3): Vec3 => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
/** 形の座標の点をワールドへ */
const toWorld = (m: Float32Array, v: Vec3): Vec3 => [
  m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
  m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
  m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
];
/** GLSL の mat2(c, -s, s, c) * p と同じ回転（形の定義 shape() と揃える） */
const rot = (x: number, y: number, a: number): [number, number] => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c * x + s * y, -s * x + c * y];
};

/* ── 形の中の特徴点（shape() と同じ式） ── */
/** 1 輪と芯: 輪の上の点 */
const ringPoint = (th: number): Vec3 => {
  const [y, z] = rot(0, Math.sin(th) * 2.05, 1.15);
  const [x2, y2] = rot(Math.cos(th) * 2.05, y, -0.28);
  return [x2, y2, z];
};
/** 2 3つの火: k 番目の火の中心 */
const trioCenter = (k: number): Vec3 => {
  const ang = k * 2.0944 + 1.5708;
  return [Math.cos(ang) * 1.45, Math.sin(ang) * 1.35 - 0.15, 0];
};
/** 3 4つの星団: k 番目の星団の中心 */
const clusterCenter = (k: number): Vec3 => [Math.cos(k * 1.9 + 0.5) * 1.75, Math.sin(k * 2.4 + 0.3) * 1.5, Math.sin(k * 1.3) * 0.7];
/** 5 降りる道: 道の上の点（t = 0 が上端、1 が下端） */
const pathPoint = (t: number): Vec3 => [Math.sin(t * Math.PI * 1.4) * 0.55, (0.5 - t) * 5.2, 0];

/* ── 強さの包絡線 ── */
/** すばやく立ち上がり、ゆっくり消える */
const burst = (p: number) => (p < 0.12 ? p / 0.12 : Math.pow(1 - (p - 0.12) / 0.88, 1.6));
/** n 回の鼓動 */
const pulse = (n: number) => (p: number) => Math.pow(Math.abs(Math.sin(p * Math.PI * n)), 2) * (1 - p * 0.35);
/** ゆっくり膨らんで、ゆっくり消える */
const swell = (p: number) => Math.pow(Math.sin(p * Math.PI), 1.4);
/** 前半で溜め、最後に弾ける（収縮 → 爆発の型） */
const charge = (p: number) => (p < 0.6 ? 0.25 + (p / 0.6) * 0.45 : 1 - Math.pow((p - 0.6) / 0.4, 1.3) * 0.999);

/**
 * 本文の列より右の、画面に映る範囲のどこか（z=0 で縦 ±3.15。横長の画面で本文の列はおよそ x < 1.2）。
 * 文字の上に強い光を置かないように、画面全体に散る見せ場はここを起点にする
 */
const randomSidePoint = (seed: number): Vec3 => [1.6 + ((seed * 7.31) % 1) * 3.0, ((seed * 3.17) % 1) * 3.6 - 1.8, 0];
const spinSign = (seed: number) => (seed < 0.5 ? 1 : -1);

/** 形の番号順（ember-shapes.ts）。各シーン5種類 */
const FLARES: Flare[][] = [
  // 0 太陽（橙〜淡い黄）。太陽は画面の右寄りなので、噴き出す向きは画面の内側（上〜左）へ寄せる
  [
    {
      name: 'フレア',
      duration: 3.0,
      color: '#ffe08a',
      at(p, { center, scale }, seed) {
        const a = (0.28 + seed * 0.55) * Math.PI + (p - 0.5) * 0.8;
        const dir: Vec3 = [Math.cos(a), Math.sin(a), 0.15];
        return { pos: add(center, dir, 1.2 * scale), vel: mul(dir, 14), radius: 0.6 * scale, heat: 1.8, radial: 3 };
      },
    },
    {
      name: 'プロミネンスの弧',
      duration: 3.4,
      color: '#ffb04a',
      env: swell,
      at(p, { center, scale }, seed) {
        // 表面の2点を結ぶ弧の上を熱源が渡る。弧の頂点は太陽の半径の2倍の高さ
        const a = (0.35 + seed * 0.3) * Math.PI + (p - 0.5) * 1.6;
        const r = (1.2 + Math.sin(p * Math.PI) * 1.2) * scale;
        const pos = add(center, [Math.cos(a) * r, Math.sin(a) * r, 0.2]);
        const out = Math.cos(p * Math.PI) * 3;
        const tangent = norm([-Math.sin(a) * r + Math.cos(a) * out, Math.cos(a) * r + Math.sin(a) * out, 0]);
        return { pos, vel: mul(tangent, 7), radius: 0.5 * scale, heat: 1.6 };
      },
    },
    {
      name: 'コロナ質量放出',
      duration: 2.4,
      color: '#fff1c4',
      at(p, { center, scale }) {
        return { pos: center, radius: 0.5 * scale, heat: 0.95, radial: 9, shell: (1.3 + p * 4.5) * scale };
      },
    },
    {
      name: '黒点の収縮と爆発',
      duration: 2.8,
      color: '#ff8a3d',
      env: charge,
      at(p, { center, scale }) {
        if (p < 0.6) return { pos: center, radius: 0.5 * scale, heat: 0.9, radial: -5, shell: (3.2 - (p / 0.6) * 2.0) * scale };
        return { pos: center, radius: 0.9 * scale, heat: 2.0, radial: 14 };
      },
    },
    {
      name: '太陽風の渦',
      duration: 3.6,
      color: '#ffd36b',
      env: swell,
      at(p, { center, scale }, seed) {
        const sg = spinSign(seed);
        const a = seed * 6.28 + p * Math.PI * 2.2 * sg;
        const r = 1.7 * scale;
        return {
          pos: add(center, [Math.cos(a) * r, Math.sin(a) * r, 0]),
          vel: mul([-Math.sin(a) * sg, Math.cos(a) * sg, 0], 7),
          radius: 0.5 * scale,
          heat: 1.4,
          radial: 3,
          spin: 4 * sg,
        };
      },
    },
  ],
  // 1 輪と芯（金）
  [
    {
      name: '衝撃波',
      duration: 1.8,
      color: '#ffe066',
      at(p, { center, scale }) {
        return { pos: center, radius: 0.45, heat: 1.0, radial: 8, shell: (0.6 + p * 6.5) * scale };
      },
    },
    {
      name: '二重の波紋',
      duration: 2.6,
      color: '#ffd23f',
      env: pulse(2),
      at(p, { center, scale }) {
        return { pos: center, radius: 0.4, heat: 1.0, radial: 7, shell: (0.5 + ((p * 2) % 1) * 5.5) * scale };
      },
    },
    {
      name: '輪を駆け巡る光',
      duration: 3.0,
      color: '#fff0a0',
      env: swell,
      at(p, { model }, seed) {
        const th = seed * 6.28 + p * Math.PI * 3;
        const pos = toWorld(model, ringPoint(th));
        const ahead = toWorld(model, ringPoint(th + 0.05));
        return { pos, vel: mul(norm(add(ahead, pos, -1)), 9), radius: 0.45, heat: 1.7 };
      },
    },
    {
      name: '芯の閃光',
      duration: 1.6,
      color: '#ffffff',
      at(_p, { center, scale }) {
        return { pos: center, radius: 0.7 * scale, heat: 2.0, radial: 11 };
      },
    },
    {
      name: '光が集まって弾ける',
      duration: 3.0,
      color: '#ffc94a',
      env: charge,
      at(p, { center, scale }) {
        if (p < 0.6) return { pos: center, radius: 0.5, heat: 0.8, radial: -6, shell: (5.5 - (p / 0.6) * 4.8) * scale };
        return { pos: center, radius: 0.6 * scale, heat: 1.9, radial: 12, shell: (0.4 + (p - 0.6) * 12) * scale };
      },
    },
  ],
  // 2 3つの火（深紅）
  [
    {
      name: '噴き上がり',
      duration: 2.6,
      color: '#ff3355',
      at(_p, { center, scale }) {
        return { pos: add(center, [0, -0.3, 0], scale), vel: [0, 8, 0], radius: 1.7 * scale, heat: 1.0, lift: 2.6 };
      },
    },
    {
      name: '炎の竜巻',
      duration: 3.4,
      color: '#ff1f3d',
      env: swell,
      at(_p, { center, scale }, seed) {
        return { pos: center, vel: [0, 4, 0], radius: 2.0 * scale, heat: 0.9, lift: 1.2, spin: 7 * spinSign(seed) };
      },
    },
    {
      name: '火から火へ跳ぶ',
      duration: 2.7,
      color: '#ff5a36',
      env: pulse(3),
      at(p, { model, scale }, seed) {
        const k = (Math.floor(p * 3) + Math.floor(seed * 3)) % 3;
        return { pos: toWorld(model, trioCenter(k)), vel: [0, 12, 0], radius: 0.6 * scale, heat: 1.8, radial: 3 };
      },
    },
    {
      name: '深紅の輪',
      duration: 2.0,
      color: '#ff2a6a',
      at(p, { center, scale }) {
        return { pos: center, radius: 0.5, heat: 1.2, radial: 9, shell: (0.8 + p * 6.5) * scale };
      },
    },
    {
      name: '横なぎの炎',
      duration: 2.2,
      color: '#ff4040',
      at(p, { center, scale }, seed) {
        const sg = spinSign(seed);
        return { pos: add(center, [sg * (-3 + p * 6), Math.sin(p * Math.PI) * 0.8 - 0.2, 0], scale), vel: [sg * 11, 2, 0], radius: 0.7 * scale, heat: 1.5 };
      },
    },
  ],
  // 3 星団（菫〜桃）
  [
    {
      name: '超新星',
      duration: 2.0,
      color: '#ff5ad1',
      at(_p, { model, scale }, seed) {
        return { pos: toWorld(model, clusterCenter(Math.floor(seed * 4))), radius: 0.8 * scale, heat: 1.8, radial: 12 };
      },
    },
    {
      name: '星団を渡る光の橋',
      duration: 2.8,
      color: '#c77dff',
      env: swell,
      at(p, { model, scale }, seed) {
        const k = Math.floor(seed * 4);
        const a = toWorld(model, clusterCenter(k));
        const b = toWorld(model, clusterCenter((k + 1) % 4));
        return { pos: add(a, add(b, a, -1), p), vel: mul(norm(add(b, a, -1)), 9), radius: 0.45 * scale, heat: 1.6 };
      },
    },
    {
      name: 'パルサーの鼓動',
      duration: 3.0,
      color: '#e0a3ff',
      env: pulse(4),
      at(_p, { model, scale }, seed) {
        return { pos: toWorld(model, clusterCenter(Math.floor(seed * 4))), radius: 0.55 * scale, heat: 1.6, radial: 9 };
      },
    },
    {
      name: '星雲の収縮',
      duration: 3.2,
      color: '#9b5cff',
      env: charge,
      at(p, { center, scale }) {
        if (p < 0.6) return { pos: center, radius: 0.6, heat: 0.7, radial: -6, shell: (6 - (p / 0.6) * 5.2) * scale };
        return { pos: center, radius: 0.9 * scale, heat: 1.9, radial: 13 };
      },
    },
    {
      name: '銀河の渦',
      duration: 3.8,
      color: '#b36bff',
      env: swell,
      at(_p, { center, scale }, seed) {
        return { pos: center, radius: 3.0 * scale, heat: 0.6, radial: 1.5, spin: 5 * spinSign(seed) };
      },
    },
  ],
  // 4 軌道（青緑）
  [
    {
      name: '彗星',
      duration: 3.2,
      color: '#7ff3ff',
      at(p, { center, scale }, seed) {
        const a = seed * Math.PI * 2 + p * Math.PI * 1.3;
        const r = 3.4 * scale;
        const pos = add(center, [Math.cos(a) * r, Math.sin(a) * r * 0.6, Math.sin(a) * 0.8]);
        return { pos, vel: mul([-Math.sin(a), Math.cos(a) * 0.6, Math.cos(a) * 0.3], 8), radius: 0.4 * scale, heat: 1.5 };
      },
    },
    {
      name: 'スイングバイ',
      duration: 2.8,
      color: '#3de8ff',
      at(p, { center, scale }, seed) {
        // 遠くから中心へ飛び込み、くるりと回って飛び去る
        const a = seed * 6.28 + p * Math.PI * 2.2;
        const r = (0.8 + Math.pow(Math.abs(p - 0.5) * 2, 1.5) * 3.6) * scale;
        const pos = add(center, [Math.cos(a) * r, Math.sin(a) * r * 0.7, 0]);
        return { pos, vel: mul([-Math.sin(a), Math.cos(a) * 0.7, 0], 10), radius: 0.4 * scale, heat: 1.6 };
      },
    },
    {
      name: '軌道の波紋',
      duration: 2.4,
      color: '#1fd6ff',
      env: pulse(2),
      at(p, { center, scale }) {
        return { pos: center, radius: 0.4, heat: 1.0, radial: 7, shell: (1.0 + ((p * 2) % 1) * 4) * scale };
      },
    },
    {
      name: '流星',
      duration: 1.6,
      color: '#b8fbff',
      at(p, { center }, seed) {
        // 画面の上のほうを斜めに横切る
        const from: Vec3 = [center[0] + 2.5 - seed * 2, 3.2, 0.5];
        const dir = norm([-1.6, -1, 0]);
        return { pos: add(from, dir, p * 7), vel: mul(dir, 13), radius: 0.35, heat: 1.7 };
      },
    },
    {
      name: 'ジャイロの渦',
      duration: 3.4,
      color: '#5cf2e0',
      env: swell,
      at(_p, { center, scale }, seed) {
        return { pos: center, radius: 2.4 * scale, heat: 0.7, spin: 9 * spinSign(seed) };
      },
    },
  ],
  // 5 降りる道（紅紫）
  [
    {
      name: '火の奔流',
      duration: 2.6,
      color: '#ff6ad5',
      at(p, { center, scale }) {
        return { pos: add(center, [0, 2.6 - p * 1.2, 0], scale), vel: [0, -11, 0], radius: 0.6 * scale, heat: 1.5 };
      },
    },
    {
      name: '灯の連鎖',
      duration: 3.0,
      color: '#ff3fb4',
      env: pulse(5),
      at(p, { model, scale }) {
        const k = Math.min(4, Math.floor(p * 5));
        return { pos: toWorld(model, pathPoint((k + 0.5) / 5)), radius: 0.5 * scale, heat: 1.7, radial: 8 };
      },
    },
    {
      name: '逆流して昇る炎',
      duration: 2.6,
      color: '#ff8ae0',
      at(p, { model, scale }) {
        return { pos: toWorld(model, pathPoint(1 - p)), vel: [0, 12, 0], radius: 0.55 * scale, heat: 1.5 };
      },
    },
    {
      name: '道をうねる蛇',
      duration: 3.2,
      color: '#ff4fa0',
      env: swell,
      at(p, { model, scale }) {
        const pos = toWorld(model, pathPoint(p));
        const ahead = toWorld(model, pathPoint(Math.min(1, p + 0.02)));
        const side: Vec3 = [Math.sin(p * Math.PI * 6) * 6, 0, 0];
        return { pos, vel: add(mul(norm(add(ahead, pos, -1)), 8), side), radius: 0.45 * scale, heat: 1.6 };
      },
    },
    {
      name: '道からの波紋',
      duration: 2.2,
      color: '#ff5ac8',
      at(p, { model, scale }, seed) {
        return { pos: toWorld(model, pathPoint(0.2 + seed * 0.6)), radius: 0.45, heat: 1.1, radial: 8, shell: (0.4 + p * 5) * scale };
      },
    },
  ],
  // 6 火の粉（黄緑〜ミント）
  [
    {
      name: '突風',
      duration: 3.0,
      color: '#7dffb0',
      at(p, _pose, seed) {
        const sg = spinSign(seed);
        return { pos: [sg * (-7 + p * 14), (seed * 2 - 1) * 1.5, 0], vel: [sg * 10, 2, 0], radius: 1.5, heat: 0.5 };
      },
    },
    {
      name: '蛍の渦',
      duration: 3.6,
      color: '#b6ff5c',
      env: swell,
      at(_p, _pose, seed) {
        return { pos: randomSidePoint(seed), radius: 2.2, heat: 0.65, spin: 5 * spinSign(seed) };
      },
    },
    {
      name: '立ちのぼる灯籠',
      duration: 3.8,
      color: '#e4ff8a',
      env: swell,
      at(p, _pose, seed) {
        const x = 1.8 + ((seed * 5.3) % 1) * 2.8;
        return { pos: [x + Math.sin(p * 9) * 0.3, -3.2 + p * 6, 0], vel: [0, 3.5, 0], radius: 0.65, heat: 0.6 };
      },
    },
    {
      name: '水面の波紋',
      duration: 2.6,
      color: '#9dffc8',
      env: pulse(2),
      at(p, _pose, seed) {
        return { pos: randomSidePoint(seed), radius: 0.5, heat: 0.7, radial: 6, shell: 0.3 + ((p * 2) % 1) * 4 };
      },
    },
    {
      name: '八の字の舞',
      duration: 4.0,
      color: '#c8ff6a',
      env: swell,
      at(p, _pose, seed) {
        const t = seed * 6.28 + p * Math.PI * 2;
        const pos: Vec3 = [3.2 + Math.sin(t) * 1.8, Math.sin(t * 2) * 1.4, 0];
        return { pos, vel: mul(norm([Math.cos(t) * 1.8, Math.cos(t * 2) * 2.8, 0]), 8), radius: 0.6, heat: 0.8 };
      },
    },
  ],
  // 7 炎（白熱）
  [
    {
      name: '噴火',
      duration: 2.6,
      color: '#ffffff',
      at(_p, { center, scale }) {
        return { pos: add(center, [0, -1.3, 0], scale), vel: [0, 14, 0], radius: 0.65 * scale, heat: 1.8, lift: 1.2 };
      },
    },
    {
      name: '火炎竜巻',
      duration: 3.4,
      color: '#fff3dc',
      env: swell,
      at(_p, { center, scale }, seed) {
        return { pos: add(center, [0, 0.3, 0], scale), vel: [0, 5, 0], radius: 1.6 * scale, heat: 1.2, lift: 1.5, spin: 9 * spinSign(seed) };
      },
    },
    {
      name: '不死鳥',
      duration: 3.0,
      color: '#fffbe8',
      at(p, { center, scale }) {
        // 足元から舞い上がり、左右へ翼を広げる
        return { pos: add(center, [0, -1.2 + p * 3.6, 0], scale), vel: [0, 10, 0], radius: 0.8 * scale, heat: 1.7, radial: 8 };
      },
    },
    {
      name: '炎の輪',
      duration: 2.2,
      color: '#ffe9c2',
      at(p, { center, scale }) {
        return { pos: add(center, [0, -1.0, 0], scale), radius: 0.5, heat: 1.2, radial: 9, shell: (0.5 + p * 5) * scale };
      },
    },
    {
      name: '鼓動',
      duration: 3.0,
      color: '#ffffff',
      env: pulse(3),
      at(_p, { center, scale }) {
        return { pos: center, radius: 0.9 * scale, heat: 1.7, radial: 10, lift: 0.6 };
      },
    },
  ],
];
const COLORS = FLARES.map((list) => list.map((f) => linear(f.color)));

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function createFlares() {
  const debug = new URLSearchParams(location.search).has('flare');
  const interval = (): number => (debug ? rand(1, 2) : rand(4, 7));
  const mark = (v: string) => {
    if (debug) document.documentElement.dataset.flare = v;
  };
  let shape = -1;
  let variant = -1;
  const last = FLARES.map(() => -1);
  let elapsed = 0;
  let seed = 0;
  let nextAt = debug ? 2 : rand(4, 6);
  let clock = 0;

  return {
    /**
     * 1フレームぶん進めて、out[offset..offset+20) に ev0〜ev4 を書く。
     * state は形の番号（小数は移行中）、model は列優先のモデル行列。
     */
    update(dt: number, state: number, model: Float32Array, enabled: boolean, out: Float32Array, offset: number) {
      clock += dt;
      const here = Math.round(state);
      const settled = Math.abs(state - here) < 0.25;
      if (shape < 0) {
        if (!enabled || !settled) {
          // 形が移り変わっている間は始めない。落ち着いてから少し待つ
          nextAt = Math.max(nextAt, clock + 1.5);
        } else if (clock >= nextAt && FLARES[here]) {
          const list = FLARES[here];
          // 直前と同じ種類は避ける
          let v = Math.floor(Math.random() * list.length);
          if (v === last[here]) v = (v + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
          shape = here;
          variant = v;
          last[here] = v;
          elapsed = 0;
          seed = Math.random();
          mark(`${shape}.${variant}`);
        }
      }

      // ev3（色）は前回の値を残す。見せ場で生まれた炎の粒が、消えるまでその色を保てるように
      out.fill(0, offset, offset + 12);
      out.fill(0, offset + 16, offset + 20);
      if (shape < 0) return;

      const flare = FLARES[shape][variant];
      elapsed += dt;
      const p = Math.min(1, elapsed / flare.duration);
      const pose: Pose = { center: [model[12], model[13], model[14]], scale: Math.hypot(model[0], model[1], model[2]), model };
      const s = flare.at(p, pose, seed);
      const env = enabled ? (flare.env ?? burst)(p) : 0;
      const vel = mul(s.vel ?? [0, 0, 0], DRAMA.speed);
      out.set(
        [
          ...s.pos, s.radius * DRAMA.radius,
          ...vel, s.heat * DRAMA.heat,
          (s.radial ?? 0) * DRAMA.speed, s.shell ?? 0, s.lift ?? 0, env,
          ...COLORS[shape][variant], 0.9,
          (s.spin ?? 0) * DRAMA.speed, 0, 0, 0,
        ],
        offset
      );

      if (p >= 1) {
        shape = -1;
        nextAt = clock + interval();
        mark('-1');
      }
    },
  };
}
