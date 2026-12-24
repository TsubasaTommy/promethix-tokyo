/**
 * 1フレームぶんの値の置き場。vec4 の配列1本にまとめ、WebGPU も WebGL2 もそのまま uniform として送る。
 * シェーダー（layers.ts / journey.ts / post.ts）からは S_名前 / J_名前 で読む（shader.ts が番号に直す）。
 */

/** 同時に出せる数 */
export const DROPS = 12; //   海の波紋
export const METEORS = 8; //  流れ星
export const SHELLS = 6; //   花火
export const TRAIL = 96; //   ポインタで描いた線の点
export const SLOTS = 10; //   海辺の絵（帆船・客船・魚など）
export const MASCOTS = 4; //  技術のマスコット

/** 数の決まった値のうしろに、上の一覧を並べる */
const LISTS = 26;
/** 並び（vec4 の番号） */
export const S = {
  view: 0, //   CSS の幅, 高さ, 時刻（秒）, 縦横比
  ptr: 1, //    ポインタの x, y（画面の割合。左下が 0,0）, 画面上にあるか 0〜1, 速さ 0〜1
  sea: 2, //    水平線の高さ, 日の出 0〜1, 太陽の x, y
  moon: 3, //   月の x, y, 水面に落ちる光の明るさ, 光の道の手前への減り方
  boat: 4, //   帆船の x, 灯の強さ, 海の見える度合い, 最初の海でピントの合っている奥行き（水平線 0〜手前 1）
  top: 5, //    空の上端 rgb, 404 の悪夢（0 = ほかのページ, 1〜2 = 月が昇る度合い + 1）
  bottom: 6, // 空の下端 rgb, スクロールの風（画面の高さ / 秒）
  glow: 7, //   地平の光 rgb, ページの進み具合 0〜1
  light: 8, //  空の淡い光の中心 x, y, 星の明るさ, -
  push: 9, //   クリックした場所 x, y, 経過秒, 強さ（負なら、長押しで星を集めている度合い）
  // 本物の星を映すカメラ（sky.ts）。赤道座標で、画面の右・上・奥を向く単位ベクトル
  right: 10, // xyz, 焦点距離（画面の高さの割合）
  up: 11, //    xyz, 正面（高度 0 の線）の高さ
  ahead: 12, // xyz, 星座線の明るさ
  // 銀河の軸をカメラの座標で表したもの（天の川の帯を描く）
  galX: 13, //  xyz, 画面の中央の銀経
  galY: 14, //  xyz, 星屑の横のずれ
  galZ: 15, //  xyz, 星屑の縦のずれ
  beam: 16, //  灯台の灯の x, 光の向き（ラジアン。0 = こちら）, 明るさ, 灯の高さ
  body: 17, //  本文の列の右端, その上で光を抑える度合い, 文字のない区間が見えている帯の下端, 上端
  pick: 18, //  指している星座の番号, 線の明るさ, ポインタのまわりの線の明るさ, -
  dawn: 19, //  夜明け（dawn.ts）: 空に重ねる度合い, 太陽の方位（正面から。ラジアン）, 太陽の高さ（ラジアン）, 露出
  city: 20, //  街（dawn.ts）: 中心の x, 大きさ（0 なら無い）, 明かりの強さ, -
  // 404 の悪夢（abyss.ts）
  abyss: 21, // 赤い月の中心 x, y, 半径, 昇り具合 0〜1
  maw: 22, //   穴をのぞく向き x, y（-1〜1）, 月が穴になった度合い 0〜1, 鼓動 0〜1
  dread: 23, // 押してからの秒, 街の絵の横幅（画面の高さの倍数）, 穴の奥の灯り 0〜1, 描き始めの明るみ
  guest: 24, // 奥にいるものの近さ 0〜1（2 = もう穴にはいない）, 見えている度合い, 船が穴に入ったか, 石の「404」の絵の 1px の長さ
  rider: 25, // 小舟に立つ影の足もと x, y, 背の高さ（画面の高さの割合）, 気配の濃さ 0〜1
  drops: LISTS, // ×DROPS   海の座標 u, v, 経過秒, 強さ（0 なら以降は無い）
  meteors: LISTS + DROPS, // ×METEORS 出発点 x, y, 経過秒, 乱数（0 なら無い）
  shells: LISTS + DROPS + METEORS, // ×SHELLS×2 開く場所 x, y, 開いてからの秒, 大きさ / 色, 種類, 乱数, 明るさ（0 なら以降は無い）
  trail: LISTS + DROPS + METEORS + SHELLS * 2, // ×TRAIL x, y, 生まれた時刻, 前の点とのつながり（0 なら無い, 1 = 始まり, 2 = 続き）
  slots: LISTS + DROPS + METEORS + SHELLS * 2 + TRAIL, // ×SLOTS×5（seaside.ts）
  mascots: LISTS + DROPS + METEORS + SHELLS * 2 + TRAIL + SLOTS * 5, // ×MASCOTS×3（mascots.ts）
} as const;

const J0 = S.mascots + MASCOTS * 3;
/** 旅の景色（journey.ts）の並び */
export const J = {
  moon: J0, //         中心 x, y, 半径, 見える度合い
  moonRot: J0 + 1, //  表側の経度のずれ, -, 光の向き, 光の高さ
  earth: J0 + 2, //    中心 x, y, 半径, 見える度合い
  earthRot: J0 + 3, // 正面の経度, 緯度, 光の向き, 光の高さ
  cloud: J0 + 4, //    目の高さ, 雲の地平線の高さ, 見える度合い, 進んだ距離
  fx: J0 + 5, //       突入の炎, 風, 時刻, 縦横比
  misc: J0 + 6, //     水平線の高さ, 月のにじみ, 読み込んだ画像（月 1・地球 2 の足し算）, 描画の高さ（px）
} as const;
export const FRAME_VEC4 = J0 + 7;

export type Frame = Float32Array<ArrayBuffer>;
export const createFrame = (): Frame => new Float32Array(FRAME_VEC4 * 4);
/** vec4 の番号 at の位置へ値を書く */
export const put = (frame: Frame, at: number, ...values: number[]): void => frame.set(values, at * 4);

/** 日の出の太陽。昇ったときの x（画面の割合）と、昇りきったときの高さ（度） */
export const SUN = { x: 0.56, up: 2.7 };

/** 描くものの一覧（描く順）。first は uFirst / firstInstance に入る */
export interface Draw {
  layer: import('./layers').LayerName;
  count: number;
  first?: number;
}

export type ImageName = 'moon' | 'earth' | 'atlas';
export interface StageRenderer {
  readonly kind: 'webgpu' | 'webgl2';
  /** あとから用意する層とノイズがそろったとき */
  readonly ready: Promise<void>;
  /**
   * width / height は CSS ピクセル、ratio は CSS ピクセルあたりの描画ピクセル。
   * 1 より細かくしても、ぼかした光と雲は 1 のときの大きさのまま描く（見た目も費用も変えない）
   */
  resize(width: number, height: number, ratio: number): void;
  /** いま渡した絵を GPU が描き終えるまでのミリ秒を測る（測れる環境だけ） */
  probe?(): Promise<number>;
  /** 粒の元になる表を渡す（vec4 の並び）。stars = 星と星座線、points = マスコットの粒 */
  setData(name: 'stars' | 'points', data: Frame): void;
  /** 画像を渡す。atlas = 海辺の絵をまとめたもの（sprites.ts） */
  setImage(name: ImageName, image: ImageBitmap | OffscreenCanvas): void;
  /** 1枚描く。first があれば、先に雲海か夜明けの空を小さく描いておく */
  render(frame: Frame, draws: Draw[], first: 'clouds' | 'dawnSky' | null): void;
  destroy(): void;
}

/** sRGB の16進色をリニアの [r, g, b] にする（描画はリニアで行い、最後に sRGB へ戻す） */
export function linear(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
}
