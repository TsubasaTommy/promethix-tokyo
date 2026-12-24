/**
 * 本物の夜空。会社が生まれた 2026年7月の、満月の夜（29日 23時35分）から翌朝の日の出まで、東京湾から見える空。
 *
 *   - 星の位置・明るさ・色と星座線は、実在の星のカタログから作った表（public/stage/stars.bin。`pnpm gen:stars`）
 *   - カメラの向きと時刻は、旅の位置 v から決まる（下の折れ線）。Hero は真南の満月、雲を抜けると北の空
 *     （北極星と、水平線をかすめる北斗七星）、最後の章は日の昇る東の空（オリオン座が先に昇っている）
 *   - 天の川も銀河の座標軸で描くので、実際の位置に出る（layers.ts の BAND）
 */

import { clamp01 } from '@/lib/env';
import { put, S, SUN, type Frame } from './frame';
import { at, type Track } from './journey';

const RAD = Math.PI / 180;
const LAT = 35.6 * RAD;
/** 23時35分の地方恒星時（度。カタログの 2000 年の座標にそろえてある）と、1時間に回る角度 */
const SIDEREAL = 305.52;
const TURN = 15.041;
/** 出発の時刻と、日の出の時刻（出発からの時間） */
const START_MIN = 23 * 60 + 35;
const DAWN = 5.2;
/** 日の出の方位（度。北から東回り） */
export const SUN_AZ = 66.4;
/** 焦点距離（画面の高さの割合）。横長・縦長 */
const FOCAL = [0.68, 0.574];

/** 出発からの時間 */
const HOURS: Track = [[0, 0], [1, 0.15], [3, 0.6], [4, 1.25], [5, 1.8], [6, 2.45], [6.4, 3.2], [6.6, 3.9], [7, 4.9]];
/** 方位（度）。途中の切り返しは、炎の中（3.4〜4）と雲の中（5.4〜5.7）で済ませる */
const AZIMUTH: Track = [[0, 175.5], [1, 190], [2, 212], [3, 226], [3.55, 226], [3.9, 163], [5.42, 166], [5.68, -8], [6, -6], [6.4, 6], [6.62, 17], [6.78, 24], [7, 57]];
/** 仰角（度）と、水平線から離れて画面の中央を正面にする度合い（宇宙） */
const PITCH: Track = [[0.1, 0], [1, 16], [2, 20], [3, 24], [3.6, 24], [4, 0]];
const FLOAT: Track = [[0.1, 0], [1, 1], [3.5, 1], [4, 0]];
/** 星の明るさ。満月のそばでは淡い */
const STARS: Track = [[0, 0.72], [1, 1.1], [2, 1.35], [3.3, 1.35], [4, 0.95], [5.3, 0.9], [5.45, 0], [5.6, 0], [5.8, 1.1], [6.5, 1.15], [6.7, 0.7], [6.86, 0.28], [7, 0.1]];
/** 星座線がひとりでに浮かぶ明るさ */
const LINES: Track = [[5.7, 0], [5.9, 0.75], [6.6, 0.75], [6.85, 0]];

/** 並びは scripts/generate-stars.mjs の FIGURES と一致させる */
const FIGURE_NAMES = [
  'オリオン座', 'おうし座', 'ぎょしゃ座', 'ふたご座', 'ペルセウス座', 'カシオペヤ座', 'ケフェウス座', 'こぐま座', '北斗七星', 'りゅう座', 'はくちょう座',
  'こと座', 'わし座', 'いるか座', 'いて座', 'さそり座', 'やぎ座', 'みずがめ座', 'みなみのうお座', 'ペガスス座', 'アンドロメダ座', 'おひつじ座',
];

type Vec3 = [number, number, number];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a: Vec3, b: Vec3, p: number, q: number): Vec3 => [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
/** 赤経・赤緯（度）→ 赤道座標の単位ベクトル */
const equatorial = (ra: number, dec: number): Vec3 => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];

/** 銀河の軸: 中心の向き、銀経 90° の向き、北極の向き */
const GAL_X = equatorial(266.405, -28.936);
const GAL_Z = equatorial(192.859, 27.128);
const GAL_Y: Vec3 = [GAL_Z[1] * GAL_X[2] - GAL_Z[2] * GAL_X[1], GAL_Z[2] * GAL_X[0] - GAL_Z[0] * GAL_X[2], GAL_Z[0] * GAL_X[1] - GAL_Z[1] * GAL_X[0]];

export interface StarTable {
  /** シェーダーに渡す表（layers.ts の datum()） */
  data: Frame;
  stars: number;
  lines: number;
  /** 星座の中心の向き */
  centers: Vec3[];
}
export async function loadStars(): Promise<StarTable | null> {
  try {
    const res = await fetch('/stage/stars.bin');
    if (!res.ok) return null;
    const raw = new Uint16Array(await res.arrayBuffer());
    const [stars, lines, figures] = raw;
    const data = new Float32Array((1 + stars + lines * 2) * 4);
    data.set([stars, lines, figures, 0]);
    for (let i = 0; i < stars; i++) {
      const [ra, dec, look] = raw.subarray(4 + i * 3);
      // 等級（0.01 刻みの整数）と色（小数部）を1つの値に詰める
      const mag = Math.round((look >> 8) * 100 / 32);
      data.set([...equatorial((ra / 65535) * 360, (dec / 65535) * 180 - 90), mag + (look & 255) / 256], (1 + i) * 4);
    }
    const centers = Array.from({ length: figures }, (): Vec3 => [0, 0, 0]);
    for (let i = 0; i < lines; i++) {
      const [a, b, figure] = raw.subarray(4 + stars * 3 + i * 3);
      for (const [k, id] of [a, b].entries()) {
        const v = data.subarray((1 + id) * 4, (1 + id) * 4 + 3);
        data.set(v, (1 + stars + i * 2 + k) * 4);
        data[(1 + stars + i * 2 + k) * 4 + 3] = k ? i : figure;
        for (let c = 0; c < 3; c++) centers[figure][c] += v[c];
      }
    }
    for (const c of centers) {
      const len = Math.hypot(...c) || 1;
      for (let k = 0; k < 3; k++) c[k] /= len;
    }
    return { data, stars, lines, centers };
  } catch {
    return null;
  }
}

const DIGITS = [...'〇一二三四五六七八九'];
/** 0〜59 を漢数字にする */
const kanji = (n: number) => (n >= 20 ? DIGITS[Math.floor(n / 10)] : '') + (n >= 10 ? '十' : '') + (n % 10 || n === 0 ? DIGITS[n % 10] : '');
/** 旅の時刻。「午後十一時三十五分」から「午前四時四十七分　日の出」まで */
export function nightClock(v: number, sunrise: number): string {
  const h = at(HOURS, v);
  const risen = sunrise > 0.97;
  const total = Math.floor(START_MIN + (risen ? DAWN : h + (DAWN - h) * sunrise) * 60 + 0.01) % 1440;
  const hour = Math.floor(total / 60);
  const name = `${hour < 12 ? '午前' : '午後'}${kanji(hour % 12)}時${kanji(total % 60)}分`;
  return risen ? `${name}　日の出` : name;
}

export function createSky(frame: Frame) {
  let right: Vec3 = [1, 0, 0];
  let up: Vec3 = [0, 1, 0];
  let ahead: Vec3 = [0, 0, 1];
  let focal = 0.68;
  let centerY = 0.5;
  let aspect = 1;
  let azimuth = 0;

  /** 赤道座標の向き → 画面の割合。背中側なら null */
  const project = (e: Vec3): [number, number] | null => {
    const z = dot(e, ahead);
    return z < 0.12 ? null : [0.5 + ((dot(e, right) / z) * focal) / aspect, centerY + (dot(e, up) / z) * focal];
  };

  return {
    /** v の時刻と向きに空を合わせ、frame に書く。px, py は -1〜1 のポインタ、light は星の明るさに掛ける値 */
    update(v: number, o: { aspect: number; horizon: number; sunrise: number; px: number; py: number; light: number }): void {
      aspect = o.aspect;
      const wide = aspect >= 0.95;
      focal = FOCAL[wide ? 0 : 1];
      const h = at(HOURS, v);
      const lst = (SIDEREAL + (h + (DAWN - h) * o.sunrise) * TURN) * RAD;
      // 縦長の Hero は月が左に寄るので、そのぶん向きをずらす
      const lean = wide ? 0 : 10.4 * (1 - clamp01(v));
      const dawn = SUN_AZ - Math.atan(((SUN.x - 0.5) * aspect) / focal) / RAD;
      const free = 0.25 + 0.75 * clamp01(v * 2);
      const from = at(AZIMUTH, v) + lean + o.px * 0.9 * free;
      const az = (from + (dawn - from) * o.sunrise) * RAD;
      azimuth = az;
      const pitch = (at(PITCH, v) + o.py * 0.6 * free) * RAD;
      const float = at(FLOAT, v);
      centerY = o.horizon + (0.5 - o.horizon) * float;

      const zenith: Vec3 = [Math.cos(LAT) * Math.cos(lst), Math.cos(LAT) * Math.sin(lst), Math.sin(LAT)];
      const north: Vec3 = [-Math.sin(LAT) * Math.cos(lst), -Math.sin(LAT) * Math.sin(lst), Math.cos(LAT)];
      const east: Vec3 = [-Math.sin(lst), Math.cos(lst), 0];
      const level = mix(north, east, Math.cos(az), Math.sin(az));
      right = mix(north, east, -Math.sin(az), Math.cos(az));
      ahead = mix(level, zenith, Math.cos(pitch), Math.sin(pitch));
      up = mix(level, zenith, -Math.sin(pitch), Math.cos(pitch));
      put(frame, S.right, ...right, focal);
      put(frame, S.up, ...up, centerY);
      put(frame, S.ahead, ...ahead, at(LINES, v) * (1 - o.sunrise));

      // 天の川: 銀河の軸をカメラの座標に直す。銀経は画面の中央のもの
      const middle = mix(up, ahead, (0.5 - centerY) / focal, 1);
      const cam = (g: Vec3): Vec3 => [dot(g, right), dot(g, up), dot(g, ahead)];
      put(frame, S.galX, ...cam(GAL_X), Math.atan2(dot(middle, GAL_Y), dot(middle, GAL_X)));
      // 細かい星屑は平らに敷き、向きに合わせてずらす
      put(frame, S.galY, ...cam(GAL_Y), (-az * focal) / aspect);
      put(frame, S.galZ, ...cam(GAL_Z), centerY - pitch * focal);
      frame[S.light * 4 + 2] = at(STARS, v) * o.light * (1 - o.sunrise);
    },
    /** 正面から見た方位（ラジアン） */
    turnTo: (deg: number): number => deg * RAD - azimuth,
    /** 方位（度）の水平線が、画面の横のどこに来るか。背中側なら画面の外 */
    bearing(deg: number): number {
      const turn = deg * RAD - azimuth;
      return Math.cos(turn) < 0.1 ? -9 : 0.5 + (Math.tan(turn) * focal) / aspect;
    },
    /** 画面の割合 (x, y) の近くにある星座。y が low より下（海の中）のものは選ばない */
    figureAt(table: StarTable, x: number, y: number, low: number): { index: number; name: string } | null {
      let best: { index: number; name: string } | null = null;
      let near = 0.21;
      table.centers.forEach((c, index) => {
        const p = project(c);
        if (!p || p[1] < low + 0.03 || p[1] > 0.97 || Math.abs(p[0] - 0.5) > 0.47) return;
        const d = Math.hypot((p[0] - x) * aspect, p[1] - y);
        if (d < near) {
          near = d;
          best = { index, name: FIGURE_NAMES[index] };
        }
      });
      return best;
    },
  };
}
