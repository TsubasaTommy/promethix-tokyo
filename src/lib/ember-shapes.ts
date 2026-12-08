/**
 * 火の核（src/lib/ember.ts）の形の番号。section の data-ember 属性に入れる値。
 * ステージの本体を読み込まずにページのフロントマターから参照できるよう、別ファイルに分けている。
 * 番号の順番はシェーダーの shape() と一致させること。
 */
export const SHAPES = {
  core: 0, //      Hero      … 燃える球体と、外へ噴き出すコロナ
  halo: 1, //      About     … 傾いた輪と小さな芯（チーム）
  trio: 2, //      Services  … 3つの火（サービス3つ）
  clusters: 3, //  Works     … 4つの星団と、それをつなぐ細い糸（実績4分類）
  orbits: 4, //    Tech      … 4本の軌道（技術スタック4分類）
  path: 5, //      Process   … 縦に降りる道と5つの灯（5工程）
  dust: 6, //      FAQ/会社  … 画面全体に漂う火の粉（本文を読ませるため静かに）
  flame: 7, //     Contact   … フィナーレ（これまでの形が夜空に小さく散らばる）
} as const;
