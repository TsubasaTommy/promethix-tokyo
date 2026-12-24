/** 寄り道の転生の番号（ways.ts の並び）。進み方（sim.ts）が描画を読み込まないように、ここだけ分けてある */
export const EARLY = 0, DUEL = 1, INN = 2, GONE = 3, ELDER = 4, BACK = 5;
/** 終わりの場面（秒）。scene: 景色の長さ / card: 結びの札が出る所 / rest: 場面のあと、大きな相手を来させない余韻 */
export const END = { scene: 21, card: 15.8, rest: 4 } as const;
