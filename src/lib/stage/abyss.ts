/**
 * 404 ページの悪夢（[data-moonless] のあるページだけ）。海図にない、霧に沈んだ聖堂の街に、石の「4 ◯ 4」が立っている。
 *
 *   押すまでは、色のない夜 → 押す（かキー入力）と、窓の灯が消え、赤い月が昇って石の輪にはまる →
 *   月は内側から朽ちて穴になり、景色から赤さが引く。穴の奥には、門がどこまでも続いている
 *
 * 正体は見せない。奥に立つものは、見ようとする（ポインタを穴に重ねる）と消え、見ていない間に近づく。穴を押すと灯りが
 * 消え、戻ったときにはもっと近い。いちばん近づいたあとでもう一度押すと、穴からいなくなり、街の岸に立っている。
 * 霧の向こうの細い尖塔のいくつかは、月が昇ると歩き出す（strider）。
 *
 * 海には、黒い影がひとり立つ小舟がいる。穴が開くと手前へ寄ってきて、画面はゲームの題になる（404.astro の NEW GAME）。
 * 始めると、小舟は穴の中へ入っていく（stage:sail）。
 *
 * 街の形は Canvas 2D で1枚の明るさの画像に描き（drawRuins）、このページでは使わない地球の画像の枠で渡す。
 * 画像は上半分が遠くの街、下半分が手前の街、左上の空いた所が石の「404」（MARK）。
 * 0 = 何もない / 0.35 前後 = 石 / 1 = 灯のともった窓。
 * 空・月・街・霧と水鏡は ABYSS_CORE の1枚で描き、その上に点描の海（layers.ts の sea）・小舟（seaside.ts）・影の気配（layers.ts の aura）が乗る。
 */

import { clamp01 } from '@/lib/env';
import { put, S, type Frame } from './frame';
import { line, poly, type Ctx } from './sprites';

/* ── 街の絵 ── */
/** 街の絵の横幅が、画面の高さの何倍にあたるか（横長・縦長の画面） */
const SPAN = [1.9, 1.2];
/** 画像の一辺（px）。1層は横 SIZE・縦 SIZE / 2 */
const SIZE = 2048;
/** 石の「404」の絵の幅と高さ、輪の穴の半径（px。画像の左上に置く） */
const MARK = { w: 860, h: 340, hole: 126 };
const [STONE, LIT, SHADE, GLASS] = ['#5a5a5a', '#747474', '#434343', '#ffffff'];

/** 決まった並びの乱数（読み込むたびに街の形が変わらないように） */
const dice = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const lancet = (c: Ctx, x: number, y: number, w: number, h: number, color: string) => {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x - w / 2, y);
  c.lineTo(x - w / 2, y - h + w);
  c.quadraticCurveTo(x - w / 2, y - h + w * 0.3, x, y - h);
  c.quadraticCurveTo(x + w / 2, y - h + w * 0.3, x + w / 2, y - h + w);
  c.lineTo(x + w / 2, y);
  c.closePath();
  c.fill();
};
/** 尖塔。縁に石の飾りの突起が並び、先に十字が立つ */
const spire = (c: Ctx, x: number, y: number, w: number, h: number, cross = true) => {
  c.fillStyle = STONE;
  poly(c, [x - w / 2, y, x, y - h, x + w / 2, y]);
  c.fillStyle = LIT;
  poly(c, [x + w * 0.06, y, x, y - h, x + w / 2, y]);
  c.fillStyle = STONE;
  const n = Math.floor(h / Math.max(7, w * 0.24));
  for (let i = 1; i < n; i++) {
    const k = i / n;
    const r = Math.max(1.1, w * 0.05 * (1 - k * 0.6));
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(x + (s * w * (1 - k)) / 2 + s * r * 0.5, y - h * k, r, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.strokeStyle = STONE;
  const s = Math.max(5, w * 0.26);
  if (cross) line(c, Math.max(1.3, w * 0.035), () => { c.moveTo(x, y - h + 4); c.lineTo(x, y - h - s); c.moveTo(x - s * 0.3, y - h - s * 0.66); c.lineTo(x + s * 0.3, y - h - s * 0.66); });
};
const pinnacle = (c: Ctx, x: number, y: number, w: number, h: number) => {
  c.fillStyle = STONE;
  c.fillRect(x - w / 2, y - h * 0.42, w, h * 0.42);
  spire(c, x, y - h * 0.42, w * 1.25, h * 0.58, false);
};
/** 塔。上の段ほど細く、段ごとに尖頭の窓が並ぶ */
const tower = (c: Ctx, x: number, y: number, w: number, h: number, top: number, rand: () => number, broken = false) => {
  const floors = Math.max(2, Math.round(h / (w * 0.95)));
  let bottom = y;
  for (let f = 0; f < floors; f++) {
    const fh = h / floors;
    const fw = w * (1 - f * (0.16 / floors));
    c.fillStyle = STONE;
    c.fillRect(x - fw / 2, bottom - fh - 1, fw, fh + 2);
    c.fillStyle = LIT;
    c.fillRect(x + fw * 0.3, bottom - fh, fw * 0.2, fh);
    c.fillStyle = SHADE;
    c.fillRect(x - fw * 0.5, bottom - fh, fw * 0.07, fh);
    // 控え壁の角
    c.fillStyle = STONE;
    for (const s of [-1, 1]) poly(c, [x + (s * fw) / 2, bottom, x + s * (fw / 2 + w * 0.09), bottom, x + s * (fw / 2 + w * 0.05), bottom - fh * 0.82, x + (s * fw) / 2, bottom - fh * 0.94]);
    const n = w > 60 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const wx = x + ((i + 0.5) / n - 0.5) * fw * 0.8;
      lancet(c, wx, bottom - fh * 0.14, (fw / n) * 0.44, fh * 0.68, SHADE);
      if (rand() < 0.2) lancet(c, wx, bottom - fh * 0.18, (fw / n) * 0.22, fh * 0.56, GLASS);
    }
    c.fillStyle = LIT;
    c.fillRect(x - fw / 2 - w * 0.05, bottom - fh - 2, fw + w * 0.1, Math.max(2, w * 0.035));
    bottom -= fh;
  }
  const tw = w * 0.84;
  if (broken) {
    c.fillStyle = STONE;
    poly(c, [x - tw / 2, bottom, x - tw * 0.46, bottom - top * 0.2, x - tw * 0.2, bottom - top * 0.13, x - tw * 0.05, bottom - top * 0.34, x + tw * 0.12, bottom - top * 0.1, x + tw * 0.3, bottom - top * 0.17, x + tw / 2, bottom]);
    return;
  }
  spire(c, x, bottom, tw * 0.86, top);
  for (const s of [-1, 1]) {
    pinnacle(c, x + (s * tw) / 2, bottom, w * 0.15, top * 0.42);
    pinnacle(c, x + s * tw * 0.27, bottom, w * 0.1, top * 0.25);
  }
};
/** 飛び梁。身廊の壁から外の柱へ、弧を描いて下りる */
const buttress = (c: Ctx, x0: number, x1: number, y: number, h: number) => {
  c.strokeStyle = STONE;
  for (const k of [1, 0.7]) line(c, 5, () => { c.moveTo(x0, y - h * k); c.quadraticCurveTo((x0 + x1) / 2 + (x1 - x0) * 0.2, y - h * k, x1, y - h * k * 0.62); });
  pinnacle(c, x1, y - h * 0.5, 13, h * 0.42);
  c.fillStyle = STONE;
  c.fillRect(x1 - 8, y - h * 0.62, 16, h * 0.62);
};
/** 聖堂の正面。2本の塔の間に、切妻・バラ窓・三つの扉口 */
const cathedral = (c: Ctx, x: number, y: number, s: number, rand: () => number) => {
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) buttress(c, x + side * (150 + i * 14) * s, x + side * (205 + i * 42) * s, y, (250 - i * 34) * s);
  c.fillStyle = STONE;
  poly(c, [x - 90 * s, y, x - 90 * s, y - 290 * s, x, y - 415 * s, x + 90 * s, y - 290 * s, x + 90 * s, y]);
  spire(c, x, y - 380 * s, 44 * s, 250 * s);
  const [cy, r] = [y - 262 * s, 52 * s];
  c.fillStyle = SHADE;
  c.beginPath();
  c.arc(x, cy, r * 1.18, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = GLASS;
  c.beginPath();
  c.arc(x, cy, r, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = STONE;
  line(c, 3.4 * s, () => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      c.moveTo(x, cy);
      c.lineTo(x + Math.cos(a) * r, cy + Math.sin(a) * r);
      c.moveTo(x + Math.cos(a) * r * 0.78 + r * 0.17, cy + Math.sin(a) * r * 0.78);
      c.arc(x + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78, r * 0.17, 0, Math.PI * 2);
    }
    c.moveTo(x + r * 0.4, cy);
    c.arc(x, cy, r * 0.4, 0, Math.PI * 2);
  });
  for (let i = -3; i <= 3; i++) lancet(c, x + i * 22 * s, y - 150 * s, 13 * s, 46 * s, i % 2 ? SHADE : LIT);
  for (const i of [-1, 0, 1]) {
    lancet(c, x + i * 54 * s, y, 44 * s, (i ? 92 : 126) * s, LIT);
    lancet(c, x + i * 54 * s, y, 30 * s, (i ? 76 : 106) * s, SHADE);
  }
  for (const side of [-1, 1]) tower(c, x + side * 126 * s, y, 84 * s, 400 * s, 250 * s, rand);
};
/** 祈る石像。頭巾をかぶり、胸の前で手を組む。顔はない */
const mourner = (c: Ctx, x: number, y: number, h: number) => {
  const w = h * 0.34;
  c.fillStyle = STONE;
  c.beginPath();
  c.moveTo(x - w, y);
  c.quadraticCurveTo(x - w * 0.86, y - h * 0.62, x - w * 0.34, y - h * 0.74);
  c.quadraticCurveTo(x - w * 0.42, y - h * 0.98, x + w * 0.05, y - h);
  c.quadraticCurveTo(x + w * 0.46, y - h * 0.95, x + w * 0.38, y - h * 0.74);
  c.quadraticCurveTo(x + w * 0.86, y - h * 0.62, x + w, y);
  c.closePath();
  c.fill();
  c.fillStyle = SHADE;
  c.beginPath();
  c.ellipse(x + w * 0.05, y - h * 0.83, w * 0.21, h * 0.095, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = LIT;
  line(c, 2, () => {
    for (const k of [-0.55, -0.24, 0.3, 0.62]) { c.moveTo(x + w * k * 0.5, y - h * 0.6); c.quadraticCurveTo(x + w * k, y - h * 0.3, x + w * k * 1.2, y); }
  });
  c.fillStyle = LIT;
  poly(c, [x - w * 0.13, y - h * 0.44, x + w * 0.03, y - h * 0.68, x + w * 0.19, y - h * 0.44]);
};
/** 急な屋根の家並み */
const houses = (c: Ctx, from: number, to: number, y: number, h: number, rand: () => number) => {
  for (let x = from; x < to; ) {
    const w = 26 + rand() * 44;
    const b = h * (0.4 + rand() * 0.6);
    const r = w * (0.7 + rand() * 0.8);
    c.fillStyle = STONE;
    poly(c, [x - 3, y, x - 3, y - b, x + w / 2, y - b - r, x + w + 3, y - b, x + w + 3, y]);
    c.fillStyle = LIT;
    poly(c, [x + w / 2, y - b, x + w / 2, y - b - r, x + w + 3, y - b]);
    c.fillStyle = STONE;
    c.fillRect(x + w * 0.7, y - b - r * 0.95, 5, r * 0.6);
    if (rand() < 0.45) lancet(c, x + w * (0.25 + rand() * 0.4), y - b * 0.5, 6, 15, rand() < 0.6 ? GLASS : SHADE);
    x += w * 0.86;
  }
};
const tilted = (c: Ctx, x: number, y: number, angle: number, draw: () => void) => {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.translate(-x, -y);
  draw();
  c.restore();
};
/** 石の「4」。縦の柱は尖塔、斜めは飛び梁、横は梁。broken は崩れかけたほう */
const four = (c: Ctx, x: number, y: number, broken: boolean) => {
  const [sx, top, bar] = [x + 176, y - 292, y - 104];
  // 斜めの梁と、外側の縁に並ぶ突起
  c.fillStyle = STONE;
  poly(c, [sx - 22, top + 2, sx + 14, top + 2, sx + 14, top + 44, x + 50, bar - 12, x + 4, bar - 12]);
  for (let i = 1; i < 11; i++) {
    const k = i / 11;
    const [px, py] = [sx - 22 + (x + 4 - sx + 22) * k, top + 2 + (bar - 14 - top) * k];
    poly(c, [px - 2, py - 7, px - 11, py - 7, px + 1, py + 7]);
  }
  c.strokeStyle = SHADE;
  line(c, 2, () => { c.moveTo(sx - 12, top + 30); c.lineTo(x + 30, bar - 18); });
  // 横の梁
  c.fillStyle = STONE;
  c.fillRect(x, bar - 16, 250, 34);
  c.fillStyle = LIT;
  c.fillRect(x - 3, bar - 18, 256, 4);
  for (let i = 0; i < 12; i++) lancet(c, x + 14 + i * 20.4, bar + 13, 8, 21, SHADE);
  // 梁の間の細い格子
  c.strokeStyle = STONE;
  line(c, 3, () => { for (const k of broken ? [0.34, 0.8] : [0.28, 0.52, 0.76]) { const gx = x + 40 + (sx - x - 40) * k; c.moveTo(gx, bar - 14); c.lineTo(gx, bar - 20 - (bar - top - 46) * k); } });
  // 柱
  c.fillStyle = STONE;
  poly(c, [sx - 30, y + 4, sx - 24, bar + 14, sx - 19, top, sx + 19, top, sx + 24, bar + 14, sx + 30, y + 4]);
  c.fillStyle = LIT;
  poly(c, [sx + 12, y, sx + 10, top + 6, sx + 18, top + 6, sx + 26, y]);
  for (const [ly, lh] of [[bar - 26, 62], [bar - 100, 60], [y - 14, 58]]) lancet(c, sx - 3, ly, 14, lh, SHADE);
  spire(c, sx, top + 2, 42, 34, false);
  for (const [px, ph] of broken ? [[x + 7, 34]] : [[x + 7, 34], [x + 243, 40]]) pinnacle(c, px, bar - 14, 11, ph);
  // 垂れた鎖
  c.strokeStyle = STONE;
  line(c, 1.8, () => { for (const [cx, l] of broken ? [[x + 22, 62], [x + 74, 30], [x + 234, 74]] : [[x + 40, 44], [x + 226, 34]]) { c.moveTo(cx, bar + 16); c.lineTo(cx + 2, bar + 16 + l); } });
  if (broken) {
    c.fillStyle = '#000';
    poly(c, [x + 252, bar - 30, x + 252, bar + 2, x + 238, bar - 6, x + 230, bar - 20]);
    poly(c, [sx + 34, y - 60, sx + 17, y - 48, sx + 21, y - 30, sx + 34, y - 26]);
    poly(c, [x + 84, bar - 122, x + 102, bar - 98, x + 86, bar - 92, x + 64, bar - 96]);
  }
};
/** 石の輪。くさび形の石を積み、外側に棘が並ぶ */
const stoneRing = (c: Ctx, x: number, y: number) => {
  const { hole } = MARK;
  c.strokeStyle = STONE;
  c.fillStyle = STONE;
  line(c, 30, () => c.arc(x, y, hole + 15, 0, Math.PI * 2));
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2;
    const at = (r: number, b: number) => [x + Math.cos(a + b) * r, y + Math.sin(a + b) * r];
    if (i !== 19 && i !== 7) poly(c, [...at(hole + 28, -0.05), ...at(hole + (i % 2 ? 36 : 42), 0), ...at(hole + 28, 0.05)]);
  }
  c.strokeStyle = SHADE;
  line(c, 2, () => {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      c.moveTo(x + Math.cos(a) * (hole + 4), y + Math.sin(a) * (hole + 4));
      c.lineTo(x + Math.cos(a) * (hole + 28), y + Math.sin(a) * (hole + 28));
    }
  });
  c.strokeStyle = LIT;
  for (const r of [3, 21]) line(c, 3, () => c.arc(x, y, hole + r, 0, Math.PI * 2));
  // 欠けた石
  c.fillStyle = '#000';
  poly(c, [x + 100, y - 110, x + 138, y - 138, x + 150, y - 86, x + 116, y - 94]);
};
/** 街の画像を作る。small ではスマホ向けに半分の大きさ */
export function drawRuins(small: boolean): OffscreenCanvas {
  const px = small ? SIZE / 2 : SIZE;
  const image = new OffscreenCanvas(px, px);
  const c = image.getContext('2d');
  if (!c) return image;
  const layer = (top: number, draw: (y: number) => void) => {
    c.setTransform(px / SIZE, 0, 0, px / SIZE, 0, 0);
    c.beginPath();
    c.rect(0, top, SIZE, SIZE / 2);
    c.save();
    c.clip();
    draw(top + SIZE / 2);
    c.restore();
  };
  c.fillStyle = '#000';
  c.fillRect(0, 0, px, px);
  layer(0, (y) => {
    const rand = dice(11);
    for (const [x, w, h, top] of [[60, 60, 330, 240], [210, 44, 260, 170], [430, 54, 300, 260], [560, 34, 200, 150], [700, 44, 170, 130], [1360, 40, 170, 140], [1500, 56, 250, 210], [1680, 40, 220, 170], [1830, 66, 330, 250], [1980, 46, 250, 190]]) tower(c, x, y, w, h, top, rand);
    cathedral(c, 1024, y, 0.42, rand);
    houses(c, -20, 2060, y, 74, rand);
  });
  layer(0, () => {
    four(c, 6, MARK.h - 2, false);
    stoneRing(c, MARK.w / 2, MARK.h / 2);
    four(c, MARK.w - 260, MARK.h - 2, true);
  });
  layer(SIZE / 2, (y) => {
    const rand = dice(29);
    // 石の「4」の前は、低い家並みだけにして、数字の形を隠さない
    houses(c, 400, 500, y, 48, rand);
    cathedral(c, 236, y + 6, 0.98, rand);
    mourner(c, 566, y + 12, 124);
    tilted(c, 775, y, -0.3, () => spire(c, 775, y + 30, 30, 104));
    tilted(c, 1190, y, 0.22, () => spire(c, 1190, y + 26, 26, 92));
    houses(c, 1530, 2060, y, 92, rand);
    tower(c, 1606, y, 58, 230, 180, () => 1); // 見出しの裏なので、窓は灯さない
    tower(c, 1770, y, 84, 330, 230, rand, true);
    tower(c, 1955, y, 96, 400, 270, rand);
    mourner(c, 1262, y + 12, 104);
  });
  return image;
}

/* ── 時間の進み ── */
/** 月が昇りきるまで・朽ち始める・穴になりきる（押してからの秒） */
const RISE = 5.2;
const ROTS = 6.2;
const HOLLOW = 11.5;
/** 小舟が手前へ寄ってくる秒（穴になりきってから） */
const COMES = 7;
/** 始めたあと、小舟が穴へ入るまでの秒（plunge.ts と合わせる） */
export const SAIL = 2.1;
/** 奥のものが近づく速さ（1秒あたり。姿の見えない間だけ進む）と、穴を押したときに近づく量 */
const CREEP = 0.011;
const LURED = 0.24;

const smooth = (t: number) => t * t * (3 - 2 * t);
const part = (t: number, from: number, to: number) => smooth(clamp01((t - from) / (to - from)));

export interface AbyssState {
  dt: number;
  time: number;
  aspect: number;
  /** 画面の高さ（CSS px） */
  height: number;
  horizon: number;
  pointer: { x: number; y: number; on: number };
}
export interface Omen {
  /** 月（穴）の位置と、水面に落ちる光の明るさ */
  x: number;
  y: number;
  light: number;
  /** 景色の赤さ 0〜1。月が穴になると、色が抜けてゆく */
  red: number;
  /** 小舟の x, 倍率, 水面の高さ, 濃さ */
  boat: [number, number, number, number];
}
/** 穴は、はじめから開いている（落ちてくる場面はない。動きを減らす設定では、動かないまま） */
export function createAbyss(still: boolean) {
  let since = HOLLOW + 2;
  /** 奥の灯りが消えてからの秒 */
  let dark = 99;
  /** 奥にいるものの、近さと見えている度合い。1 まで近づくと、穴からいなくなる */
  let near = still ? 0.3 : 0;
  let seen = still ? 1 : 0;
  let gone = false;
  /** 穴へ向かい始めてからの秒（負なら、まだ） */
  let away = -1;
  const lean: [number, number] = [0, 0];
  const hole = { x: 0.5, y: 0.5, r: 0.1, aspect: 1 };
  const over = (x: number, y: number, k: number) => Math.hypot((x - hole.x) * hole.aspect, y - hole.y) < hole.r * k;

  return {
    get asleep() {
      return since < 0;
    },
    /** 穴が開ききったか */
    get open() {
      return since > HOLLOW + 1;
    },
    wake(): void {
      if (since < 0) since = 0;
    },
    /** 小舟を穴へ向かわせる / 元の所へ戻す（戻るボタンで帰ってきたとき） */
    sail(on: boolean): void {
      away = on ? 0 : -1;
    },
    /** 穴を押された。奥の灯りが消え、また灯ったときには、何かが近づいている */
    poke(x: number, y: number): void {
      if (since < HOLLOW || dark < 3 || !over(x, y, 1.2)) return;
      dark = 0;
      if (near >= 1) gone = true;
      near = Math.min(1, near + LURED);
    },
    /** 進めて frame に書く */
    update(o: AbyssState, frame: Frame): Omen {
      const wide = o.aspect >= 0.95;
      // 石の「404」の高さ（画面の高さの割合）と、絵の 1px の長さ。縦長の画面では横幅いっぱいに
      const tall = wide ? Math.min(0.4, o.aspect * 0.25) : o.aspect * 0.37;
      const unit = tall / MARK.h;
      Object.assign(hole, { x: wide ? 0.47 : 0.5, y: o.horizon + tall * 0.5, r: MARK.hole * unit, aspect: o.aspect });
      if (since >= 0) since += o.dt;
      const t = since;
      const rise = part(t, 0, RISE);
      const hollow = part(t, ROTS, HOLLOW);
      const from = o.horizon - hole.r * 1.2;
      const y = from + (hole.y - from) * rise;

      // 見ようとすると、いなくなる。タッチの画面では、ときどき消える
      const watched = o.pointer.on > 0.25 ? over(o.pointer.x, o.pointer.y, 1.35) : o.time % 17 > 10;
      if (!still) {
        const show = !watched && !gone && t > HOLLOW + 1.5 && dark > 3.2 ? 1 : 0;
        seen += (show - seen) * (1 - Math.exp(-o.dt * (show ? 0.45 : 5)));
        if (t > HOLLOW && seen < 0.1 && !gone) near = Math.min(1, near + o.dt * CREEP);
        for (const i of [0, 1]) {
          const goal = o.pointer.on * ((i ? o.pointer.y : o.pointer.x) * 2 - 1);
          lean[i] += (goal - lean[i]) * (1 - Math.exp(-o.dt * 1.6));
        }
      }
      dark += o.dt;
      // 消えた灯りは、2回またたいてから戻る
      const lamp = dark > 3.6 ? 1 : dark < 2.4 ? 0 : dark < 2.55 || (dark > 2.95 && dark < 3.05) ? 0.5 : part(dark, 3.2, 3.6) * 0.9;

      // 鼓動。どくん、と2つ続けて打つ
      const beat = still ? 0 : (o.time * 0.62) % 1;
      const pulse = Math.exp(-Math.pow((beat - 0.12) / 0.06, 2)) + 0.6 * Math.exp(-Math.pow((beat - 0.32) / 0.07, 2));
      // 小舟。はじめは岸の近くにいて、穴が開くと手前へ寄ってくる。始めると、穴の口へ吸い込まれていく
      if (away >= 0) away += o.dt;
      const come = still ? 0 : part(t, HOLLOW, HOLLOW + COMES);
      const sail = clamp01(away / SAIL);
      const go = sail * sail * (1.6 - 0.6 * sail);
      const mixed = (a: number, b: number, k: number) => a + (b - a) * k;
      const full = Math.min(o.height, (o.height * o.aspect) / 0.62) / 900;
      const x0 = mixed(hole.x - (212 * unit) / o.aspect, wide ? 0.255 : 0.4, come);
      const y0 = o.horizon * mixed(0.98, wide ? 0.36 : 0.52, come);
      const s0 = 0.32 * full * Math.pow(1.02 / 0.32, come);
      const lift = part(go, 0.55, 1);
      const boat: Omen['boat'] = [mixed(x0, hole.x, Math.min(1, go * 1.15)), s0 * Math.pow((0.07 * full) / s0, go), mixed(mixed(y0, o.horizon * 0.98, part(go, 0, 0.6)), hole.y - hole.r * 0.45, lift), 1 - part(go, 0.86, 1)];
      const bob = still ? 0 : (Math.sin(o.time * 0.9) * 1.6 * boat[1]) / o.height;
      // 影の足もとは、舟の原点から上へ 34px・左へ 8px（seaside.ts の RIDER）
      put(frame, S.rider, boat[0] - (8 * boat[1]) / (o.height * o.aspect), boat[2] + bob + (34 * boat[1]) / o.height, (176 * boat[1]) / o.height, still ? 0 : (0.35 + 0.65 * come) * boat[3]);
      put(frame, S.abyss, hole.x, y, hole.r, rise);
      put(frame, S.maw, lean[0], lean[1], hollow, pulse * Math.min(1, Math.max(0, t) / 3));
      put(frame, S.dread, Math.max(0, t), SPAN[wide ? 0 : 1], lamp, still ? 1 : clamp01(o.time / 2.6));
      put(frame, S.guest, gone ? 2 : near, seen, sail >= 1 ? 1 : 0, unit);
      return {
        x: hole.x, y,
        light: rise * (0.8 + 0.2 * pulse) * (1 - 0.62 * hollow) * (hollow > 0.5 ? 0.4 + 0.6 * lamp : 1),
        red: rise * (1 - 0.8 * hollow),
        boat,
      };
    },
  };
}

/* ── シェーダー ── */
/** 前提: noise3() / moonTex() / earthTex()（= 街の画像） */
export const ABYSS_CORE = /* wgsl */ `
fn murk(p: vec2f, t: f32) -> f32 {
  let a: vec3f = noise3(vec3f(p * vec2f(0.3, 0.62) + vec2f(t * 0.006, 0.0), t * 0.004));
  let b: vec3f = noise3(vec3f(p * vec2f(0.85, 1.7) + a.xy * 0.3 - vec2f(t * 0.011, 0.0), 0.4 + t * 0.006));
  return a.x * 0.62 + b.x * 0.38;
}
// 赤い月。d は月の中の位置（半径 1）
fn redMoon(d: vec2f, r2: f32) -> vec3f {
  let n: vec3f = vec3f(d, sqrt(max(1.0 - r2, 0.0)));
  let uv: vec2f = vec2f(clamp(atan2(n.x, n.z) / 4.5379 + 0.5, 0.002, 0.998), clamp(0.5 - asin(clamp(n.y, -1.0, 1.0)) / PI, 0.004, 0.996) / 1.5);
  let lod: f32 = max(log2(moonPx() / 4.5379 / max(S_abyss.z * J_misc.w, 1.0)), 0.0);
  var tone: f32 = 0.5;
  if (J_misc.z > 0.5) { tone = pow(moonTex(uv, lod), 2.6) * 1.15; }
  return mix(vec3f(0.05, 0.003, 0.004), vec3f(0.6, 0.045, 0.022), tone) * (1.0 - 0.6 * r2 * r2) * (1.0 + 0.16 * S_maw.w);
}
// 奥に立っているもの。q は足元を原点にした位置。輪郭ははっきりさせない
fn someone(q: vec2f, soft: f32) -> f32 {
  let y: f32 = q.y;
  if (y < -0.05 || y > 1.35) { return 0.0; }
  let sway: f32 = 0.012 * sin(S_view.z * 0.5) * y;
  let x: f32 = abs(q.x - sway - 0.03 * smoothstep(0.9, 1.25, y));
  // 細く長い体と、膝まで届く腕
  let body: f32 = mix(0.062, 0.115, smoothstep(0.2, 1.0, y)) * smoothstep(1.13, 0.98, y) + 0.018;
  let arm: f32 = abs(x - mix(0.165, 0.118, smoothstep(0.3, 0.98, y))) - 0.016;
  var s: f32 = x - body * step(y, 1.13);
  if (y > 0.28 && y < 1.02) { s = min(s, arm); }
  let head: vec2f = vec2f(x / 0.056, (y - 1.2) / 0.105);
  s = min(s, (length(head) - 1.0) * 0.056);
  return (1.0 - smoothstep(-soft, soft, s)) * smoothstep(-0.05, 0.12, y);
}
// 穴の中。尖頭の門が、どこまでも奥へ続いている。奥ほど淡く明るみ、門ごとにわずかに捻れている
fn hollow(d: vec2f) -> vec3f {
  let go: f32 = S_view.z * 0.085;
  let step0: f32 = fract(go);
  let lean: vec2f = S_maw.xy * vec2f(0.34, 0.24) + vec2f(0.05 * sin(S_view.z * 0.11), 0.03 * sin(S_view.z * 0.17));
  let glow: vec3f = vec3f(0.26, 0.31, 0.31) * S_dread.z * (0.8 + 0.3 * S_maw.w);
  let near: f32 = S_guest.x;
  let zf: f32 = mix(9.5, 2.5, sqrt(clamp(near, 0.0, 1.0)));
  var col: vec3f = vec3f(0.0);
  var open: f32 = 1.0;
  var met: f32 = 0.0;
  for (var i: i32 = 0; i < 16; i++) {
    let z: f32 = 0.82 + (f32(i) + 1.0 - step0) * (0.62 + 0.05 * f32(i));
    // 門より手前に立っていれば、先に描く
    if (met < 0.5 && z > zf) {
      met = 1.0;
      let e: vec2f = (d - lean * (1.0 - 1.0 / zf)) * zf + vec2f(0.0, 0.8);
      let f: f32 = someone(e, 0.012 + 0.0035 * zf) * S_guest.y * 0.93;
      col += glow * 0.1 * f * open * (1.0 - exp(-zf * 0.12));
      open *= 1.0 - min(f * 1.5, 1.0);
    }
    let id: f32 = f32(i) + floor(go);
    let turn: f32 = 0.09 * sin(id * 0.9) + 0.05 * sin(id * 2.3);
    let q0: vec2f = (d - lean * (1.0 - 1.0 / z)) * z;
    let q: vec2f = vec2f(q0.x * cos(turn) - q0.y * sin(turn), q0.x * sin(turn) + q0.y * cos(turn));
    let w: f32 = 0.66 + 0.08 * sin(id * 1.7);
    let x: f32 = abs(q.x);
    var s: f32 = x - w;
    if (q.y > 0.12) { s = length(vec2f(x + w * 0.85, q.y - 0.12)) - w * 1.85; }
    s = max(s, -(q.y + 0.8));
    // 石の縁は欠けている
    s += (noise3(vec3f(q * 0.7, id * 0.13)).y - 0.5) * 0.09;
    let wall: f32 = smoothstep(-0.012 * z, 0.012 * z, s);
    let fog: f32 = 1.0 - exp(-max(z - 0.9, 0.0) * 0.13);
    let rib: f32 = exp(-abs(s - 0.05) * 26.0) + 0.5 * exp(-abs(s - 0.15) * 30.0);
    col += glow * (fog * fog * 0.8 + rib * 0.17 * fog) * wall * open;
    open *= 1.0 - wall;
    if (open < 0.01) { break; }
  }
  let far: vec2f = d - lean;
  col += glow * (0.85 + 0.9 * exp(-dot(far, far) * 60.0)) * open;
  // 入っていった小舟の灯が、ずっと奥で揺れている
  if (S_guest.z > 0.5) {
    let l: vec2f = far - vec2f(0.012 * sin(S_view.z * 0.6), -0.045 + 0.004 * sin(S_view.z * 1.3));
    col += vec3f(1.0, 0.42, 0.1) * (exp(-dot(l, l) * 26000.0) * 1.1 + exp(-dot(l, l) * 1500.0) * 0.1) * (0.75 + 0.25 * sin(S_view.z * 3.7));
  }
  return col * (1.0 - 0.75 * smoothstep(0.6, 1.0, length(d)));
}
// 霧の向こうに立つ、尖塔のように細いもの。月が昇ると、一歩ずつ歩き出す
fn strider(p: vec2f) -> f32 {
  let t: f32 = max(S_dread.x - 9.0, 0.0);
  let q: vec2f = vec2f((p.x - 0.5) * S_view.w, p.y - S_sea.x);
  var cover: f32 = 0.0;
  for (var i: i32 = 0; i < 5; i++) {
    let k: f32 = f32(i);
    let n: f32 = t * 0.085 + fract(k * 0.4 + 0.1);
    let on: f32 = smoothstep(0.62, 1.0, fract(n)) * step(0.001, t);
    let foot: vec2f = vec2f(0.62 - 0.15 * (floor(n) + on) + 0.11 * k + 0.03 * sin(k * 5.0), 0.045 * sin(on * PI));
    let hip: vec2f = vec2f(0.62 - 0.15 * (t * 0.085 + 0.4) + 0.2 + 0.035 * k, 0.98);
    let knee: vec2f = mix(foot, hip, 0.55) + vec2f((k - 2.0) * 0.035 - 0.02, 0.05 + 0.03 * sin(on * PI));
    for (var j: i32 = 0; j < 2; j++) {
      let a: vec2f = mix(foot, knee, f32(j));
      let b: vec2f = mix(knee, hip, f32(j));
      let ab: vec2f = b - a;
      let u: f32 = clamp(dot(q - a, ab) / dot(ab, ab), 0.0, 1.0);
      let w: f32 = mix(0.0035, 0.0085, (u + f32(j)) * 0.5) + 0.003 * exp(-pow((u - 1.0 + f32(j)) * 14.0, 2.0));
      cover = max(cover, 1.0 - smoothstep(w * 0.6, w * 1.5, length(q - a - ab * u)));
    }
  }
  return cover * smoothstep(0.86, 0.3, q.y);
}
// 街。layer 0 = 遠く / 1 = 手前。戻り値は画像の値（0 = 何もない）
fn ruins(p: vec2f, layer: f32) -> f32 {
  let span: f32 = max(S_dread.y, S_view.w);
  let shift: f32 = (S_ptr.x - 0.5) * S_ptr.z * (0.004 + 0.01 * layer);
  // 遠くの聖堂は、石の輪の真後ろに建つ
  let x: f32 = 0.5 + ((p.x - mix(S_abyss.x, 0.5, layer)) * S_view.w) / span + shift;
  let y: f32 = (p.y - S_sea.x) / (S_dread.y * 0.5);
  if (y > 0.66 || x < 0.0 || x > 1.0) { return 0.0; }
  let lod: f32 = max(log2(earthPx() / (span * J_misc.w)), 0.0);
  return earthTex(vec2f(x, (layer + 1.0 - max(y, 0.002)) * 0.5), min(lod, 3.0));
}
// 石の「4 ◯ 4」。q は輪の中心からの位置（絵の px）
fn monument(q: vec2f) -> f32 {
  if (abs(q.x) > ${MARK.w / 2}.0 || abs(q.y) > ${MARK.h / 2}.0) { return 0.0; }
  let lod: f32 = max(log2(earthPx() / ${SIZE}.0 / (S_guest.w * J_misc.w)), 0.0);
  return earthTex(vec2f(${MARK.w / 2}.0 + q.x, ${MARK.h / 2}.0 - q.y) / ${SIZE}.0, min(lod, 3.0));
}
fn abyss(uv: vec2f) -> vec4f {
  let t: f32 = S_view.z;
  let h: f32 = S_sea.x;
  let asp: vec2f = vec2f(S_view.w, 1.0);
  let hole: f32 = S_maw.z;
  // 月が穴になると、赤さが引いて、色のない夜に戻る
  let red: f32 = S_abyss.w * (1.0 - 0.8 * hole);
  // 水平線より下は、波で崩れた水鏡
  var p: vec2f = uv;
  let depth: f32 = clamp((h - uv.y) / max(h, 0.01), 0.0, 1.0);
  if (uv.y < h) {
    let row: f32 = log(depth + 0.03) * 26.0;
    p.x += (sin(row * 1.7 + t * 0.9 + uv.x * 5.0) + 0.6 * sin(row * 4.1 - t * 1.4 - uv.x * 11.0)) * (0.0015 + 0.016 * depth);
    p.y = h + (h - uv.y) * 1.5 + sin(row * 2.3 - t * 1.1 + uv.x * 7.0) * 0.022 * depth;
  }
  let up: f32 = p.y - h;
  let q: vec2f = (p - vec2f(0.5, h)) * asp;
  let m: vec2f = (p - S_abyss.xy) * asp;
  let away: f32 = max(length(m) - S_abyss.z, 0.0);
  let beat: f32 = 1.0 + 0.22 * S_maw.w;

  // 空。押すまでは色のない夜、押すと血の色が下から差す
  var col: vec3f = mix(vec3f(0.034, 0.043, 0.047), vec3f(0.004, 0.006, 0.009), smoothstep(0.0, 0.66, up));
  col = mix(col, mix(vec3f(0.075, 0.009, 0.008), vec3f(0.005, 0.0015, 0.003), smoothstep(0.0, 0.75, up)), red);
  let cloud: f32 = murk(q, t);
  let dense: f32 = smoothstep(0.4, 0.66, cloud);
  let glow: f32 = (exp(-away * 3.6) * 0.5 + exp(-away * 12.0) * 0.6) * S_abyss.w * beat;
  col = col * (0.45 + 1.1 * (1.0 - dense)) + vec3f(0.27, 0.024, 0.014) * glow * (0.35 + 0.9 * (1.0 - dense)) * (1.0 - 0.72 * hole);
  // 赤くない間は、数字のうしろの霧がうっすら明るい
  col += vec3f(0.034, 0.043, 0.045) * exp(-dot(q - vec2f((S_abyss.x - 0.5) * S_view.w, 0.2), q - vec2f((S_abyss.x - 0.5) * S_view.w, 0.2)) * 2.6) * (1.0 - S_abyss.w * (1.0 - 0.55 * hole));

  // 赤い月。薄い雲が前をよぎる
  let d: vec2f = m / S_abyss.z;
  let r2: f32 = dot(d, d);
  if (r2 < 1.02 && S_abyss.w > 0.001) {
    let veil: f32 = 0.55 * smoothstep(0.5, 0.72, murk(q * 1.4 + 3.0, t * 1.6));
    let edge: f32 = 1.0 - smoothstep(1.0 - 1.6 / (S_abyss.z * J_misc.w), 1.0, sqrt(r2));
    col = mix(col, redMoon(d, min(r2, 1.0)) * (1.0 - veil) + col * veil * 0.6, edge);
  }

  // 霧。水平線に溜まり、ゆっくり這う
  let mist: vec3f = mix(vec3f(0.042, 0.052, 0.056), vec3f(0.095, 0.009, 0.008) * beat * (0.28 + 0.95 * exp(-away * 2.6)), red);
  let drift: f32 = murk(q * 2.1 + vec2f(t * 0.012, 7.0), t * 2.0);
  let bank: f32 = exp(-up * 7.0) * (0.35 + 1.3 * smoothstep(0.32, 0.7, drift));
  col = mix(col, mist * 0.42, strider(p) * (0.62 + 0.36 * (1.0 - dense)));

  let far: f32 = ruins(p, 0.0);
  let farOn: f32 = smoothstep(0.03, 0.24, far);
  let haze: f32 = clamp(0.4 + 0.55 * exp(-up * 4.6), 0.0, 1.0);
  col = mix(col, mix(vec3f(0.004, 0.004, 0.006) + (far - 0.3) * 0.02, mist, haze), farOn * 0.94);
  col = mix(col, mist, clamp(bank * 0.62, 0.0, 0.9));

  // 月は内側から朽ちて、穴になる。縁だけが赤く燃え残る
  if (hole > 0.001 && r2 < 1.1) {
    let r: f32 = sqrt(r2);
    let rot: vec3f = noise3(vec3f(d * 0.55, 0.3));
    let rot2: vec3f = noise3(vec3f(d * 1.7, 0.6));
    let eaten: f32 = hole * 1.32 - (r + (rot.x * 0.65 + rot2.z * 0.35 - 0.5) * 0.7 * (1.0 - hole * hole));
    let inside: f32 = smoothstep(0.0, 0.03, eaten) * (1.0 - smoothstep(0.985, 1.03, r));
    if (inside > 0.0) { col = mix(col, hollow(d), inside); }
    col += vec3f(1.0, 0.13, 0.04) * exp(-pow(eaten / 0.035, 2.0)) * (1.0 - smoothstep(0.7, 1.0, hole)) * step(r, 1.0) * 0.7;
  }

  // 石の「4 ◯ 4」。光に向いた側の縁だけが、輪郭になって浮かぶ
  let mark: vec2f = (p - vec2f(S_abyss.x, h + ${MARK.h / 2}.0 * S_guest.w)) * asp / S_guest.w;
  let carved: f32 = monument(mark);
  if (carved > 0.01) {
    let toward: vec2f = -normalize(mark + vec2f(0.001, 0.0)) * 3.0;
    let rim: f32 = clamp((smoothstep(0.03, 0.24, carved) - smoothstep(0.03, 0.24, monument(mark + toward))), 0.0, 1.0);
    let ring: f32 = exp(-max(length(mark) - ${MARK.hole}.0, 0.0) * 0.13);
    let shine: vec3f = mix(vec3f(0.1, 0.125, 0.13), vec3f(0.75, 0.055, 0.03) * beat, S_abyss.w * (1.0 - 0.45 * hole));
    var stone: vec3f = vec3f(0.0035, 0.0042, 0.005) + max(carved - 0.27, 0.0) * mix(vec3f(0.045, 0.055, 0.06), vec3f(0.12, 0.012, 0.01), red);
    stone += shine * (rim * (0.62 + 0.45 * ring) + ring * 0.13 * smoothstep(0.2, 0.5, carved));
    stone = mix(stone, mist, 0.03 + 0.6 * exp(-up * 13.0) * smoothstep(0.25, 0.65, drift));
    col = mix(col, stone, smoothstep(0.03, 0.24, carved) * 0.985);
  }

  let near: f32 = ruins(p, 1.0);
  let nearOn: f32 = smoothstep(0.03, 0.24, near);
  let pane: f32 = smoothstep(0.62, 0.95, near);
  let stone1: vec3f = (vec3f(0.0035, 0.004, 0.005) * (1.0 - 0.6 * red) + max(near - 0.29, 0.0) * mix(vec3f(0.03, 0.036, 0.04), vec3f(0.13, 0.009, 0.007) * (0.25 + exp(-away * 3.4)), red) * (1.0 - pane));
  col = mix(col, stone1, nearOn * 0.985);
  // 窓の灯。月が昇るにつれて、ひとつずつ消えてゆく
  let cell: vec2f = floor(vec2f((p.x - 0.5) * S_view.w * 9.0, up * 7.0));
  let who: f32 = fract(sin(dot(cell, vec2f(12.9898, 78.233))) * 43758.5453);
  let lamp: f32 = (1.0 - smoothstep(who * 0.8, who * 0.8 + 0.1, S_abyss.w)) * (0.75 + 0.25 * sin(t * (2.0 + who * 5.0) + who * 40.0));
  col += vec3f(0.62, 0.27, 0.075) * pane * lamp * 0.75 + vec3f(0.3, 0.13, 0.04) * smoothstep(0.62, 0.95, far) * (1.0 - smoothstep(0.03, 0.24, carved)) * lamp * 0.3 * (1.0 - haze * 0.5);
  // 穴からいなくなったものは、こちら側の岸に立っている
  if (S_guest.x > 1.5) {
    let e: vec2f = (mark - vec2f(290.0, -${MARK.h / 2}.0)) / 58.0;
    col = mix(col, vec3f(0.002, 0.0025, 0.003), someone(e, 0.03) * 0.96);
  }
  col = mix(col, mist * 0.8, (1.0 - 0.35 * red) * clamp(exp(-up * 15.0) * (0.25 + 1.2 * smoothstep(0.35, 0.7, drift)), 0.0, 0.85));

  if (uv.y < h) { col *= mix(0.6, 0.16, smoothstep(0.0, 0.75, depth)) * vec3f(1.0, 0.9, 0.92); }
  // 画面の端を闇に沈める
  let c: vec2f = (uv - 0.5) * vec2f(1.0, 0.86);
  col *= 1.0 - (0.72 + 0.14 * S_abyss.w) * smoothstep(0.16 - 0.08 * S_abyss.w, 0.62 - 0.08 * S_abyss.w, dot(c, c) * 2.0);
  return vec4f(col * S_dread.w, 1.0);
}
`;
