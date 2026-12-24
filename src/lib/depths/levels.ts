/**
 * 場所の地図と、置いてあるもの。1文字が2m四方の升目で、上が北。
 *
 *   #  壁            B  家の壁          =  船の外板
 *   .  石の床        ,  水のたまった床  _  家・船の中の床（天井が低い）
 *   d  家・船の戸口  i  橋              ~  深い水（入れないが、見通せる）
 *   o  柱（まわりは歩ける）             w  低い手すり（入れないが、見通せる）
 *
 * 影は背が高く、家や船の中（_ と d）へは入れない。
 * 直したら必ず `node scripts/check-depths.mjs` を通すこと（全部に手が届くか・最後まで遊べるかを確かめる）。
 */
import type { Goal } from './story';

export const CELL = 2;

export type LevelId = 'gate' | 'hall' | 'town' | 'church' | 'deep' | 'shore';
export type Side = 'n' | 'e' | 's' | 'w';
export type ThingKind =
  | 'note' | 'lantern' | 'door' | 'exit' | 'candle' | 'look' | 'bell' | 'rope' | 'lamp' | 'wheel' | 'key' | 'gate' | 'heart' | 'boy' | 'letter'
  | 'carved' | 'glow';

export interface Thing {
  id: string;
  kind: ThingKind;
  /** 升目の座標（中心が整数）。side を付けると、その升目の壁ぎわに付く */
  at: [number, number];
  side?: Side;
  /** 床からの高さ（m） */
  y?: number;
  /** 記録・光る字・見えたことの一文の名前（story.ts） */
  text?: string;
  /** 字の大きさ（m）。carved / glow */
  size?: number;
  /** これが立っている間だけある / これが立つとなくなる（game.ts の flags） */
  when?: string;
  until?: string;
}

export type PropKind =
  | 'mourner' | 'shino' | 'ban' | 'kuga' | 'plinth' | 'table' | 'desk' | 'chair' | 'crate' | 'barrel' | 'bunk' | 'shelf' | 'pew' | 'clock'
  | 'boat' | 'mast' | 'well' | 'rubble' | 'altar' | 'marks' | 'lens' | 'stove' | 'blackboard' | 'bench' | 'chandelier' | 'netting' | 'post';

export interface Prop {
  kind: PropKind;
  at: [number, number];
  /** 向き（度。0 = 北） */
  yaw?: number;
  /** 当たりの半径（m）。省くと通り抜けられる */
  r?: number;
  when?: string;
}

export interface Level {
  id: LevelId;
  map: string[];
  /** 天井の高さ（m）。0 なら空の下 */
  ceiling: number;
  /** 家・船の中の天井の高さ */
  low: number;
  start: { at: [number, number]; yaw: number };
  things: Thing[];
  props: Prop[];
  /** 影の持ち場。guard = いつも立っている、visitor = 呼ばれたときだけ来る */
  him?: { at: [number, number]; kind: 'guard' | 'visitor' };
  /** らせんの下り坂（deep だけ） */
  pit?: { center: [number, number]; ring: number; steps: number; drop: number };
  /** 閉じている間は通れない升目 */
  locks?: { at: [number, number]; until: string }[];
  goal: Goal;
}

const gate: Level = {
  id: 'gate',
  map: [
    '###############',
    '#.............#',
    '#..o.......o..#',
    '#.............#',
    '#..o.......o..#',
    '#.............#',
    '#######.#######',
    '#######.#######',
    '######..#######',
    '#######.#######',
    '#######..######',
    '#######.#######',
    '######..#######',
    '#######.#######',
    '#######..######',
    '#######.#######',
    '#####,,,,,#####',
    '#####,,,,,#####',
    '#####,,,,,#####',
    '#####,,,,,#####',
    '#####,,,,,#####',
    '###############',
  ],
  ceiling: 6.2,
  low: 6.2,
  start: { at: [7, 20], yaw: 0 },
  goal: 'gate',
  things: [
    { id: 'lantern', kind: 'lantern', at: [7, 17.6], y: 0.92, until: 'lantern' },
    { id: 'letter', kind: 'note', at: [8, 16], side: 'n', y: 1.35, text: 'letter' },
    { id: 'candle-gate', kind: 'candle', at: [5, 16] },
    { id: 'glow-start', kind: 'glow', at: [7, 13], side: 'w', y: 1.15, text: 'glowStart', size: 0.2 },
    { id: 'mourner', kind: 'look', at: [6, 8], y: 1.2, text: 'mourner' },
    { id: 'candle-doors', kind: 'candle', at: [8.6, 1.2] },
    { id: 'door-left', kind: 'door', at: [3, 1], side: 'n', y: 1.2 },
    { id: 'door-middle', kind: 'door', at: [7, 1], side: 'n', y: 1.2 },
    { id: 'door-right', kind: 'door', at: [11, 1], side: 'n', y: 1.2 },
    { id: 'carved-right', kind: 'carved', at: [7, 1], side: 'n', y: 3.42, text: 'carvedRight', size: 0.27 },
    { id: 'glow-left', kind: 'glow', at: [5, 1], side: 'n', y: 1.05, text: 'glowLeft', size: 0.17 },
    { id: 'glow-middle', kind: 'glow', at: [9, 1], side: 'n', y: 1.0, text: 'glowMiddle', size: 0.17 },
    { id: 'glow-right', kind: 'glow', at: [13, 1], side: 'n', y: 1.05, text: 'glowRight', size: 0.17 },
  ],
  props: [
    { kind: 'plinth', at: [7, 17.6], r: 0.42 },
    { kind: 'mourner', at: [6, 8], yaw: 90, r: 0.5 },
    { kind: 'mourner', at: [8, 10], yaw: 270, r: 0.5 },
    { kind: 'mourner', at: [6, 12], yaw: 90, r: 0.5 },
    { kind: 'mourner', at: [8, 14], yaw: 270, r: 0.5, when: 'looped' },
    { kind: 'rubble', at: [9.1, 19.9] },
    { kind: 'rubble', at: [1.2, 4.9] },
    { kind: 'bench', at: [1, 3], yaw: 90, r: 0.5 },
    { kind: 'bench', at: [13, 3], yaw: 270, r: 0.5 },
    { kind: 'chandelier', at: [7, 3] },
  ],
};

const hall: Level = {
  id: 'hall',
  map: [
    '#################',
    '#...............#',
    '#..o.........o..#',
    '#.......=.......#',
    '#......===......#',
    '#..o..=___=..o..#',
    '#.....=___=.....#',
    '#..o..==d==..o..#',
    '#.....=___=.....#',
    '#..o..=___=..o..#',
    '#.....=___=.....#',
    '#..o..=___=..o..#',
    '#,,,,,=___d,,,,,#',
    '#,,o,,=___=,,o,,#',
    '#,,,,,=====,,,,,#',
    '#,,o,,,,,,,,,o,,#',
    '#,,,,,,,,,,,,,,,#',
    '#...............#',
    '#################',
  ],
  ceiling: 15,
  low: 2.7,
  start: { at: [8, 17], yaw: 0 },
  goal: 'hall',
  locks: [{ at: [8, 7], until: 'cabin' }],
  him: { at: [8, 1], kind: 'visitor' },
  things: [
    { id: 'candle-hall', kind: 'candle', at: [10, 17] },
    { id: 'hull', kind: 'look', at: [8, 15], side: 'n', y: 1.6, text: 'hull' },
    { id: 'ship-name', kind: 'carved', at: [8, 15], side: 'n', y: 3.0, text: 'shipName', size: 0.62 },
    { id: 'glow-hall', kind: 'glow', at: [11, 13], side: 'w', y: 1.0, text: 'glowHall', size: 0.17 },
    { id: 'crew', kind: 'note', at: [8, 13], side: 's', y: 1.45, text: 'crew' },
    { id: 'duty', kind: 'note', at: [7, 11], side: 'w', y: 1.45, text: 'duty' },
    { id: 'survey1', kind: 'note', at: [7.05, 13], y: 0.8, text: 'survey1' },
    { id: 'cook', kind: 'note', at: [9.1, 9], y: 0.8, text: 'cook' },
    { id: 'ship-bell', kind: 'bell', at: [7, 9], side: 'w', y: 1.65 },
    { id: 'glow-hide', kind: 'glow', at: [7, 10], side: 'w', y: 1.0, text: 'glowHide', size: 0.14 },
    { id: 'cabin', kind: 'door', at: [8, 8], side: 'n', y: 1.2 },
    { id: 'captain', kind: 'note', at: [7.2, 5.2], y: 0.82, text: 'captain' },
    { id: 'key', kind: 'key', at: [8.95, 5.1], y: 0.82, until: 'key' },
    { id: 'town-gate', kind: 'gate', at: [8, 1], side: 'n', y: 1.3 },
    { id: 'glow-gate', kind: 'glow', at: [10, 1], side: 'n', y: 1.0, text: 'glowGate', size: 0.17 },
  ],
  props: [
    { kind: 'mast', at: [8, 10.5] },
    { kind: 'desk', at: [7.0, 5], yaw: 0, r: 0.5 },
    { kind: 'desk', at: [9.0, 5], yaw: 0, r: 0.5 },
    { kind: 'table', at: [9.1, 9], yaw: 90, r: 0.5 },
    { kind: 'table', at: [7, 13], yaw: 0, r: 0.45 },
    { kind: 'bunk', at: [9.1, 11], yaw: 0, r: 0.55 },
    { kind: 'barrel', at: [9.1, 13.15], r: 0.4 },
    { kind: 'stove', at: [9.15, 8], r: 0.4 },
    { kind: 'crate', at: [12.1, 16.1], yaw: 20, r: 0.6 },
    { kind: 'crate', at: [3.9, 14.6], yaw: 50, r: 0.6 },
    { kind: 'barrel', at: [4.6, 15.7], r: 0.4 },
    { kind: 'netting', at: [12, 9] },
    { kind: 'rubble', at: [1.4, 1.3] },
    { kind: 'rubble', at: [14.6, 16.6] },
    { kind: 'mourner', at: [1, 8], yaw: 90, r: 0.5 },
    { kind: 'mourner', at: [15, 6], yaw: 270, r: 0.5 },
    { kind: 'mourner', at: [15, 10], yaw: 270, r: 0.5 },
    { kind: 'mourner', at: [1, 4], yaw: 90, r: 0.5 },
  ],
};

const town: Level = {
  id: 'town',
  map: [
    '###########################',
    '#########.........#########',
    '########...........########',
    '######...............######',
    '#.........................#',
    '#...BBBBBB.......BBBBBBB..#',
    '#...B____B.......B_____B..#',
    '#...B____d.......d_____B..#',
    '#...B____B.......B_____B..#',
    '#...BBBBBB.......BBBBBBB..#',
    '#.........................#',
    '#.........................#',
    '#~~~~~ii~~~~~~~~~~~ii~~~~~#',
    '#~~~~~ii~~~~~~~~~~~ii~~~~~#',
    '#.........................#',
    '#...BBBBBBB........BBBBB..#',
    '#...B_____B........B___B..#',
    '#...B_____d........d___B..#',
    '#...B_____B........B___B..#',
    '#...BBBBBBB........BBBBB..#',
    '#.........................#',
    '#######.............#######',
    '###########################',
  ],
  ceiling: 0,
  low: 2.9,
  start: { at: [13, 21], yaw: 0 },
  goal: 'town',
  him: { at: [13, 1], kind: 'guard' },
  things: [
    { id: 'candle-town', kind: 'candle', at: [15, 21] },
    { id: 'glow-name', kind: 'glow', at: [10, 21], side: 's', y: 1.1, text: 'glowName', size: 0.15 },
    // 駅の待合室（南西）
    { id: 'engineer', kind: 'note', at: [9, 16], side: 'n', y: 1.45, text: 'engineer' },
    { id: 'letter-ru', kind: 'letter', at: [5, 17], side: 'w', y: 1.1, text: 'glowRu', size: 0.46 },
    { id: 'age-ru', kind: 'glow', at: [5, 18], side: 'w', y: 1.0, text: 'glowRuAge', size: 0.15 },
    // しのの家（北西）
    { id: 'marks', kind: 'look', at: [6, 6], side: 'n', y: 1.35, text: 'marks' },
    { id: 'letter-to', kind: 'letter', at: [5, 7], side: 'w', y: 0.95, text: 'glowTo', size: 0.46 },
    { id: 'age-to', kind: 'glow', at: [5, 8], side: 'w', y: 0.9, text: 'glowToAge', size: 0.15 },
    { id: 'to-wait', kind: 'note', at: [7.9, 8.1], y: 0.8, text: 'toWait' },
    // 学校（北東）
    { id: 'school', kind: 'note', at: [22, 6], y: 0.82, text: 'school' },
    { id: 'board', kind: 'carved', at: [20, 6], side: 'n', y: 1.55, text: 'board', size: 0.24 },
    { id: 'letter-o', kind: 'letter', at: [22, 7], side: 'e', y: 1.05, text: 'glowO', size: 0.46 },
    { id: 'age-o', kind: 'glow', at: [22, 8], side: 'e', y: 0.95, text: 'glowOAge', size: 0.15 },
    { id: 'lamp-west', kind: 'lamp', at: [2, 7], y: 1.5 },
    { id: 'lamp-east', kind: 'lamp', at: [24, 11], y: 1.5 },
    { id: 'lamp-south', kind: 'lamp', at: [24, 20], y: 1.5 },
    { id: 'north-gate', kind: 'gate', at: [13, 1], side: 'n', y: 1.3 },
  ],
  props: [
    { kind: 'post', at: [2, 7], r: 0.22 },
    { kind: 'post', at: [24, 11], r: 0.22 },
    { kind: 'post', at: [24, 20], r: 0.22 },
    { kind: 'well', at: [13, 7], r: 1.0 },
    { kind: 'bench', at: [7, 16.05], yaw: 180, r: 0.45 },
    { kind: 'bench', at: [7, 18], yaw: 0, r: 0.45 },
    { kind: 'clock', at: [8, 15.75], yaw: 180 },
    { kind: 'marks', at: [6, 6], yaw: 180 },
    { kind: 'table', at: [7.95, 8.1], yaw: 0, r: 0.5 },
    { kind: 'chair', at: [7.1, 8.1], yaw: 90, r: 0.3 },
    { kind: 'stove', at: [8.1, 6], r: 0.4 },
    { kind: 'blackboard', at: [20, 6], yaw: 180 },
    { kind: 'desk', at: [22, 6], yaw: 0, r: 0.5 },
    { kind: 'chair', at: [19, 8], yaw: 0, r: 0.3 },
    { kind: 'chair', at: [20.2, 8], yaw: 0, r: 0.3 },
    { kind: 'chair', at: [21.4, 8.1], yaw: 25, r: 0.3 },
    { kind: 'crate', at: [21.8, 16.1], yaw: 15, r: 0.55 },
    { kind: 'crate', at: [21.9, 18], yaw: 40, r: 0.55 },
    { kind: 'shelf', at: [20.5, 15.85], yaw: 180 },
    { kind: 'boat', at: [10, 12.6], yaw: 80 },
    { kind: 'boat', at: [16, 13.1], yaw: 100 },
    { kind: 'rubble', at: [1.2, 20] },
    { kind: 'mourner', at: [10, 2], yaw: 180, r: 0.5 },
    { kind: 'mourner', at: [16, 2], yaw: 180, r: 0.5 },
    { kind: 'barrel', at: [11, 18], r: 0.4 },
    { kind: 'barrel', at: [18, 6.2], r: 0.4 },
  ],
};

const church: Level = {
  id: 'church',
  map: [
    '###################',
    '#######.....#######',
    '#######.....#######',
    '#######.....#######',
    '#########.#########',
    '######.......######',
    '######.o...o.######',
    '######.......######',
    '######.o...o.######',
    '#.................#',
    '#....o.......o....#',
    '#.................#',
    '#....o.......o....#',
    '#.................#',
    '######.o...o.######',
    '######.......######',
    '######.o...o.######',
    '######.......######',
    '######.o...o.######',
    '######.......######',
    '###################',
  ],
  ceiling: 14,
  low: 5,
  start: { at: [9, 19], yaw: 0 },
  goal: 'church',
  locks: [{ at: [9, 4], until: 'crypt' }],
  him: { at: [9, 5], kind: 'visitor' },
  things: [
    { id: 'candle-church', kind: 'candle', at: [11, 19] },
    { id: 'bells', kind: 'note', at: [7, 19], side: 's', y: 1.4, text: 'bells' },
    { id: 'rope-0', kind: 'rope', at: [17, 11], side: 'e', y: 1.4 },
    { id: 'rope-1', kind: 'rope', at: [12, 17], side: 'e', y: 1.4 },
    { id: 'rope-2', kind: 'rope', at: [1, 11], side: 'w', y: 1.4 },
    { id: 'rope-3', kind: 'rope', at: [6, 6], side: 'w', y: 1.4 },
    { id: 'wind-0', kind: 'carved', at: [17, 11], side: 'e', y: 2.6, text: '東', size: 0.55 },
    { id: 'wind-1', kind: 'carved', at: [12, 17], side: 'e', y: 2.6, text: '南', size: 0.55 },
    { id: 'wind-2', kind: 'carved', at: [1, 11], side: 'w', y: 2.6, text: '西', size: 0.55 },
    { id: 'wind-3', kind: 'carved', at: [6, 6], side: 'w', y: 2.6, text: '北', size: 0.55 },
    { id: 'shino-look', kind: 'look', at: [2, 9], y: 1.7, text: 'shinoStatue' },
    { id: 'shino', kind: 'note', at: [2.42, 9.2], y: 1.25, text: 'shino' },
    { id: 'ban-look', kind: 'look', at: [16, 9], y: 1.5, text: 'banStatue' },
    { id: 'kuga-look', kind: 'look', at: [2, 13], y: 1.5, text: 'kugaStatue' },
    { id: 'empty-look', kind: 'look', at: [16, 13], y: 0.6, text: 'emptyPlinth' },
    { id: 'survey2', kind: 'note', at: [15.9, 12.9], y: 0.98, text: 'survey2' },
    { id: 'crypt', kind: 'door', at: [9, 5], side: 'n', y: 1.2 },
    { id: 'wheel-0', kind: 'wheel', at: [8, 1.1], y: 1.25 },
    { id: 'wheel-1', kind: 'wheel', at: [9, 1.1], y: 1.25 },
    { id: 'wheel-2', kind: 'wheel', at: [10, 1.1], y: 1.25 },
    { id: 'glow-dial', kind: 'glow', at: [11, 2], side: 'e', y: 1.1, text: 'glowDial', size: 0.17 },
    { id: 'deep-door', kind: 'exit', at: [7, 2], side: 'w', y: 1.2, when: 'dial' },
  ],
  props: [
    { kind: 'shino', at: [2, 9], yaw: 90, r: 0.55 },
    { kind: 'ban', at: [16, 9], yaw: 270, r: 0.55 },
    { kind: 'kuga', at: [2, 13], yaw: 90, r: 0.55 },
    { kind: 'plinth', at: [16, 13], r: 0.5 },
    { kind: 'altar', at: [8, 1.1], r: 0.45 },
    { kind: 'altar', at: [9, 1.1], r: 0.45 },
    { kind: 'altar', at: [10, 1.1], r: 0.45 },
    { kind: 'pew', at: [8.05, 15], yaw: 0, r: 0.5 },
    { kind: 'pew', at: [9.95, 15], yaw: 0, r: 0.5 },
    { kind: 'pew', at: [8.05, 14], yaw: 0, r: 0.5 },
    { kind: 'pew', at: [9.95, 14], yaw: 4, r: 0.5 },
    { kind: 'pew', at: [7.9, 16], yaw: 12, r: 0.5 },
    { kind: 'mourner', at: [12, 7], yaw: 270, r: 0.5 },
    { kind: 'mourner', at: [6, 8], yaw: 90, r: 0.5 },
    { kind: 'mourner', at: [6, 14.8], yaw: 90, r: 0.5 },
    { kind: 'mourner', at: [12, 14.8], yaw: 270, r: 0.5 },
    { kind: 'chandelier', at: [9, 11] },
    { kind: 'rubble', at: [16.6, 11.9] },
    { kind: 'rubble', at: [4, 13.2] },
  ],
};

/** 灯台の底。外まわりの1周（ring）が下り坂で、まん中が 20m 下の床 */
const PIT = { center: [8, 8] as [number, number], ring: 7, steps: 48, drop: 0.45 };
const deepMap = (): string[] => {
  const rows = Array.from({ length: 17 }, () => Array.from({ length: 17 }, () => '#'));
  for (let z = 0; z < 17; z++) for (let x = 0; x < 17; x++) {
    const r = Math.max(Math.abs(x - 8), Math.abs(z - 8));
    if (r <= 5) rows[z][x] = '.';
    else if (r === 6) rows[z][x] = 'w';
  }
  pitPath(PIT).forEach(([x, z]) => (rows[z][x] = '.'));
  // 坂の終わりから、まん中へ入る口
  const [ex, ez] = pitPath(PIT)[PIT.steps - 1];
  rows[ez + Math.sign(8 - ez) * (Math.abs(8 - ez) === 7 ? 1 : 0)][ex + Math.sign(8 - ex) * (Math.abs(8 - ex) === 7 ? 1 : 0)] = '.';
  return rows.map((r) => r.join(''));
};

/** 坂の升目を、上から順に返す。南のまん中から始めて、時計まわり（西 → 北 → 東） */
export function pitPath(pit: NonNullable<Level['pit']>): [number, number][] {
  const [cx, cz] = pit.center;
  const r = pit.ring;
  const all: [number, number][] = [];
  for (let x = cx; x >= cx - r; x--) all.push([x, cz + r]);
  for (let z = cz + r - 1; z >= cz - r; z--) all.push([cx - r, z]);
  for (let x = cx - r + 1; x <= cx + r; x++) all.push([x, cz - r]);
  for (let z = cz - r + 1; z <= cz + r; z++) all.push([cx + r, z]);
  for (let x = cx + r - 1; x > cx; x--) all.push([x, cz + r]);
  return all.slice(0, pit.steps);
}

const deep: Level = {
  id: 'deep',
  map: deepMap(),
  ceiling: 9,
  low: 9,
  pit: PIT,
  start: { at: [8, 15], yaw: -90 },
  goal: 'deep',
  things: [
    { id: 'candle-deep', kind: 'candle', at: [12, 12] },
    { id: 'day1', kind: 'glow', at: [4, 15], side: 's', y: 1.2, text: 'day1', size: 0.17 },
    { id: 'day2', kind: 'glow', at: [1, 12], side: 'w', y: 1.2, text: 'day2', size: 0.17 },
    { id: 'day3', kind: 'glow', at: [1, 7], side: 'w', y: 1.35, text: 'day3', size: 0.17 },
    { id: 'day4', kind: 'glow', at: [1, 3], side: 'w', y: 1.5, text: 'day4', size: 0.17 },
    { id: 'day5', kind: 'glow', at: [4, 1], side: 'n', y: 1.7, text: 'day5', size: 0.18 },
    { id: 'day6', kind: 'glow', at: [9, 1], side: 'n', y: 1.95, text: 'day6', size: 0.19 },
    { id: 'day7', kind: 'glow', at: [13, 1], side: 'n', y: 2.2, text: 'day7', size: 0.2 },
    { id: 'day8', kind: 'glow', at: [15, 6], side: 'e', y: 2.5, text: 'day8', size: 0.22 },
    { id: 'heart', kind: 'heart', at: [8, 8], y: 1.35 },
  ],
  props: [
    { kind: 'lens', at: [8, 8], r: 0.9 },
    { kind: 'rubble', at: [4, 5] },
    { kind: 'mourner', at: [3.2, 11.6], yaw: 60, r: 0.5 },
    { kind: 'mourner', at: [12.6, 4], yaw: 235, r: 0.5 },
  ],
};

const shore: Level = {
  id: 'shore',
  map: [
    '~~~~~~~~~~~~~~~',
    '~~~~~~~~~~~~~~~',
    '~~~~~~~~~~~~~~~',
    '~~.........~~~~',
    '~...........~~~',
    '~............~~',
    '~............~~',
    '~............~~',
    '~~...........~~',
    '~~..........~~~',
    '~~~.........~~~',
    '~~~~.......~~~~',
    '~~~~~.....~~~~~',
    '~~~~~~~~~~~~~~~',
  ],
  ceiling: 0,
  low: 3,
  start: { at: [7, 12], yaw: 0 },
  goal: 'shore',
  things: [{ id: 'boy', kind: 'boy', at: [6, 4], y: 1.1 }],
  props: [
    { kind: 'boat', at: [8, 3.6], yaw: 65, r: 1.0 },
    { kind: 'crate', at: [9.6, 4.8], yaw: 20, r: 0.6 },
    { kind: 'netting', at: [3.4, 6.5] },
  ],
};

export const LEVELS: Record<LevelId, Level> = { gate, hall, town, church, deep, shore };

/** 升目の性質 */
export const SOLID = new Set(['#', 'B', '=', '~', 'w', ' ']);
export const OPAQUE = new Set(['#', 'B', '=', ' ']);
/** 影の入れない升目 */
export const NARROW = new Set(['_', 'd']);

export const cellAt = (level: Level, cx: number, cz: number): string => level.map[cz]?.[cx] ?? ' ';
/** 升目の座標（中心が整数）→ m */
export const toWorld = (c: number): number => (c + 0.5) * CELL;
export const toCell = (w: number): number => Math.floor(w / CELL);

export const NORMAL: Record<Side, [number, number]> = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] };

/** 置いてあるものの位置（m）と、壁から見た向き */
export function placeOf(t: Thing): { x: number; z: number; nx: number; nz: number } {
  const x = toWorld(t.at[0]);
  const z = toWorld(t.at[1]);
  if (!t.side) return { x, z, nx: 0, nz: 0 };
  const [nx, nz] = NORMAL[t.side];
  return { x: x - nx * (CELL / 2), z: z - nz * (CELL / 2), nx, nz };
}

/** 床の高さ（m）。らせんの坂だけ下がり、ほかは 0 */
const pits = new Map<Level, Map<string, number>>();
const pitIndex = (level: Level): Map<string, number> => {
  let index = pits.get(level);
  if (!index) {
    index = new Map(pitPath(level.pit!).map(([x, z], i) => [`${x},${z}`, i]));
    pits.set(level, index);
  }
  return index;
};
export const pitDepth = (level: Level): number => (level.pit ? -(level.pit.steps - 1) * level.pit.drop : 0);
export function floorAt(level: Level, x: number, z: number): number {
  if (!level.pit) return 0;
  const cx = toCell(x);
  const cz = toCell(z);
  const i = pitIndex(level).get(`${cx},${cz}`);
  const bottom = pitDepth(level);
  if (i === undefined) return bottom;
  const path = pitPath(level.pit);
  const here = path[i];
  const next = path[i + 1];
  const before = path[i - 1];
  // 角と両端は平らな踊り場にする
  if (!next || !before || (next[0] - here[0] !== here[0] - before[0])) return -i * level.pit.drop;
  const t = ((x - toWorld(cx)) * (next[0] - here[0]) + (z - toWorld(cz)) * (next[1] - here[1])) / CELL;
  return -(i + t) * level.pit.drop;
}
