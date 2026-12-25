/**
 * 払い。言葉や転生の場面を見せている間、群れを主人公に寄せつけないための動き。どの場面で何が起きるかは、出ている言葉に合わせて決める。
 *   flee  背を向けて、画面の外へ逃げ散る        gone  その場で煙になって消え、誰もいなくなる
 *   gale  気の嵐が画面の縁を回り、触れた敵が吹き飛ばされて入ってこられない        sink  石畳の下へ沈んでいく
 *   part  離れて近寄らない        kneel  離れた所で、ひざまずく
 * 動きそのものは gpu.wgsl の march、嵐の見た目は fluid.wgsl。消えた敵は、倒した数にも魂にも数えない。
 */
export type Ward = 'flee' | 'gone' | 'gale' | 'sink' | 'part' | 'kneel';

/** 段ごとの、はじめての転生（中陰・無名・転血・離魂・陸沈・羽化・蝕・墜天・劫・無間） */
export const FIRST_WARD: Ward[] = ['gone', 'flee', 'gale', 'flee', 'sink', 'gone', 'kneel', 'flee', 'gone', 'sink'];
/** 2度目からは、溜め方（throes.ts の14種）に合わせる: 溢れる・柱・渦・拍・翼・墨・裂け目・月・逆さ・螺旋・無音・断つ・鐘・星巡り */
export const THROE_WARD: Ward[] = ['gale', 'flee', 'gale', 'gale', 'flee', 'gone', 'sink', 'flee', 'gone', 'gale', 'gone', 'flee', 'kneel', 'gale'];
/** 寄り道の転生（ways.ts と同じ並び） */
export const WAY_WARD: Ward[] = ['part', 'gone', 'gone', 'gone', 'kneel', 'gone'];
/** 勢いの題（data.ts の SWELL と同じ並び）。最初の夜 / 2度目の夜から。無い所は、戦いを続ける */
export const TIDE_WARD: (Ward | null)[][] = [
  [null, 'gale', null, 'gone', 'flee', 'flee', null],
  ['gone', 'gale', 'gone', 'flee', 'gale', 'flee', null],
];
