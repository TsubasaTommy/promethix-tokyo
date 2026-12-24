/**
 * 「海図の外」の進行のすべて。描画も音も画面の部品も知らない。
 * step() に操作と経過時間を渡すと1フレーム進み、起きたことは emit() で外へ知らせる。
 * 画面なしで最後まで遊び通せるので、scripts/check-depths.mjs がこのファイルをそのまま動かして確かめる。
 *
 * 影（him）の決まり
 *   - 灯をつけた人を遠くから見つける。灯が消えていれば、すぐそばに来ないかぎり気づかない。走る音・水の音には寄ってくる
 *   - 灯をつけて正面から見ている間は動けない（油が早く減る）。目を離すと近づく
 *   - 家や船の中へは入れない。戸口の外で待ち、灯が見えなくなれば持ち場へ帰る
 *   - 捕まえても、灯を取って最後の燭台へ戻すだけ。油は、いっぱいに足されている
 */
import { CAUGHT, CHOICES, FOUND_LINES, KANA, LINES, NAME, SHORE_LINES, type Goal } from './story';
import {
  CELL, LEVELS, NARROW, OPAQUE, SOLID, cellAt, floorAt, pitDepth, placeOf, toCell, toWorld, type Level, type LevelId, type Thing,
} from './levels';

export const EYE = 1.58;
export const REACH = 2.3;
const BODY = 0.32;
const WALK = 2.35;
const RUN = 4;
/** 油が切れるまでの秒と、影を照らしている間の減り方の倍率 */
const OIL = 300;
const GLARE = 9;
/** 影の速さ（ふだん・追うとき）、灯に気づく距離、暗がりで気づく距離（止まっている・歩いている）、捕まる距離 */
const STROLL = 1.8;
const HUNT = 3.05;
const SIGHT = 24;
const NEAR = [1.5, 2.6];
const GRAB = 1.15;
/** 照らして動きを止められる距離と、耐えられる秒 */
const DAZZLE = 10;
const BEARS = 5;

export interface Input {
  /** 横（右が正）・前（前が正）。長さは 0〜1 */
  side: number;
  ahead: number;
  run: boolean;
}

export type EndingId = 'found' | 'forgot' | 'watch';
export type SoundName =
  | 'step' | 'splash' | 'plank' | 'him' | 'light' | 'snuff' | 'paper' | 'bell' | 'toll' | 'door' | 'heavy' | 'wheel' | 'key' | 'letter' | 'caught' | 'near'
  | 'lamp' | 'oil' | 'vanish' | 'breath' | 'dawn';

export type GameEvent =
  | { type: 'say'; lines: readonly string[] }
  | { type: 'note'; id: string }
  | { type: 'sound'; name: SoundName; x?: number; z?: number; gain?: number }
  | { type: 'choice'; id: 'final' | 'who' }
  | { type: 'level'; id: LevelId }
  | { type: 'fade'; dark: boolean; seconds: number }
  | { type: 'letter'; kana: string }
  | { type: 'saved' }
  | { type: 'ending'; id: EndingId };

export interface Save {
  v: 1;
  level: LevelId;
  spawn: string;
  flags: string[];
  notes: string[];
  caught: number;
  oil: number;
  seconds: number;
  endings: EndingId[];
}
export const newSave = (endings: EndingId[] = []): Save => ({
  v: 1, level: 'gate', spawn: 'start', flags: [], notes: [], caught: 0, oil: 1, seconds: 0, endings,
});

export type HimMode = 'post' | 'errand' | 'hunt' | 'search' | 'return' | 'sit';
export interface Him {
  on: boolean;
  x: number;
  z: number;
  yaw: number;
  mode: HimMode;
  /** 歩いた距離（足の運びに使う）と、いまの速さ */
  stride: number;
  speed: number;
  /** 気づき具合 0〜1 */
  alert: number;
  /** まぶしがっている度合い 0〜1 */
  shy: number;
  /** 見えている濃さ 0〜1 */
  solid: number;
}

export type Game = ReturnType<typeof createGame>;

export function createGame(emit: (e: GameEvent) => void, settings: { chase: boolean }, from: Save = newSave()) {
  const flags = new Set(from.flags);
  const notes = [...from.notes];
  const endings = [...from.endings];
  let caught = from.caught;
  let oil = from.oil;
  let seconds = from.seconds;
  let spawn = from.spawn;
  let level: Level = LEVELS[from.level];

  const player = { x: 0, z: 0, y: 0, yaw: 0, pitch: 0, light: false, moving: 0, run: false, bob: 0 };
  const him: Him = { on: false, x: 0, z: 0, yaw: 0, mode: 'post', stride: 0, speed: 0, alert: 0, shy: 0, solid: 0 };
  let path: [number, number][] = [];
  let errand: [number, number] | null = null;
  let wait = 0;
  let linger = 0;
  let glare = 0;
  let huntAt: [number, number] = [0, 0];
  let blind = 0;

  /** 灯っている常夜灯（残りの秒） */
  const lamps = new Map<string, number>();
  let bells = 0;
  let bellGap = 0;
  let ropes = 0;
  const dial = flags.has('dial') ? NAME.map((k) => KANA.indexOf(k)) : [0, 0, 0];
  let focus: Thing | null = null;
  /** play = 動ける、fade = 場面の変わり目、held = 選択肢や結末の表示中 */
  let mode: 'play' | 'fade' | 'held' = 'play';
  let lowOil = false;
  let timers: { at: number; fn: () => void }[] = [];
  let clock = 0;

  const later = (s: number, fn: () => void) => void timers.push({ at: clock + s, fn });
  const say = (key: string) => LINES[key] && emit({ type: 'say', lines: LINES[key] });
  /** 一度だけ言う */
  const once = (key: string): boolean => {
    if (flags.has(`said-${key}`)) return false;
    flags.add(`said-${key}`);
    say(key);
    return true;
  };
  const sound = (name: SoundName, at?: { x: number; z: number }, gain = 1) => emit({ type: 'sound', name, gain, ...(at ? { x: at.x, z: at.z } : {}) });
  const present = (t: { when?: string; until?: string }) => (!t.when || flags.has(t.when)) && (!t.until || !flags.has(t.until));

  /* ── 場所 ── */
  const locked = (cx: number, cz: number) => !!level.locks?.some((l) => l.at[0] === cx && l.at[1] === cz && !flags.has(l.until));
  const solid = (cx: number, cz: number) => SOLID.has(cellAt(level, cx, cz)) || locked(cx, cz);
  const opaque = (cx: number, cz: number) => OPAQUE.has(cellAt(level, cx, cz)) || locked(cx, cz);
  let circles: { x: number; z: number; r: number }[] = [];
  const gather = () => {
    circles = [];
    level.map.forEach((row, z) => [...row].forEach((c, x) => c === 'o' && circles.push({ x: toWorld(x), z: toWorld(z), r: 0.5 })));
    for (const p of level.props) if (p.r && present(p)) circles.push({ x: toWorld(p.at[0]), z: toWorld(p.at[1]), r: p.r });
    for (const t of level.things) if (t.kind === 'candle') circles.push({ x: toWorld(t.at[0]), z: toWorld(t.at[1]), r: 0.18 });
  };

  /** 2点のあいだに、見通しをさえぎる壁がないか */
  const clear = (ax: number, az: number, bx: number, bz: number): boolean => {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2);
    for (let i = 1; i < n; i++) if (opaque(toCell(ax + ((bx - ax) * i) / n), toCell(az + ((bz - az) * i) / n))) return false;
    return true;
  };

  const hits = (x: number, z: number) =>
    solid(toCell(x - BODY), toCell(z - BODY)) || solid(toCell(x + BODY), toCell(z - BODY)) || solid(toCell(x - BODY), toCell(z + BODY)) || solid(toCell(x + BODY), toCell(z + BODY));
  const shift = (dx: number, dz: number) => {
    if (!hits(player.x + dx, player.z)) player.x += dx;
    if (!hits(player.x, player.z + dz)) player.z += dz;
    for (const c of circles) {
      const ox = player.x - c.x;
      const oz = player.z - c.z;
      const d = Math.hypot(ox, oz);
      const gap = c.r + BODY - d;
      if (gap <= 0 || d < 1e-4) continue;
      const nx = player.x + (ox / d) * gap;
      const nz = player.z + (oz / d) * gap;
      if (!hits(nx, player.z)) player.x = nx;
      if (!hits(player.x, nz)) player.z = nz;
    }
  };

  /* ── 記録 ── */
  const save = (): Save => ({ v: 1, level: level.id, spawn, flags: [...flags], notes: [...notes], caught, oil, seconds, endings: [...endings] });
  const checkpoint = (id: string) => {
    if (spawn === id) return;
    spawn = id;
    emit({ type: 'saved' });
  };
  const place = () => {
    const t = level.things.find((i) => i.id === spawn);
    if (t) {
      // 燭台の横で、灯を見る向きに立つ
      const x = toWorld(t.at[0]);
      const z = toWorld(t.at[1]);
      const spots: [number, number][] = [[0, 1.3], [0, -1.3], [1.3, 0], [-1.3, 0]];
      const [dx, dz] = spots.find(([a, b]) => !hits(x + a, z + b)) ?? [0, 0];
      Object.assign(player, { x: x + dx, z: z + dz, yaw: Math.atan2(-dx, dz) });
    } else {
      Object.assign(player, { x: toWorld(level.start.at[0]), z: toWorld(level.start.at[1]), yaw: (level.start.yaw * Math.PI) / 180 });
    }
    player.pitch = 0;
    player.y = floorAt(level, player.x, player.z);
  };
  const settle = () => {
    Object.assign(him, { on: false, alert: 0, shy: 0, solid: 0, speed: 0 });
    path = [];
    errand = null;
    bells = 0;
    ropes = 0;
    glare = 0;
    lamps.clear();
    if (level.him?.kind === 'guard') appear(level.him.at, 'post', 180);
    if (level.id === 'deep') appear([8, 6.75], 'sit', 180);
  };
  const appear = (at: [number, number], as: HimMode, yaw = 180) => {
    Object.assign(him, { on: true, x: toWorld(at[0]), z: toWorld(at[1]), mode: as, yaw: (yaw * Math.PI) / 180, alert: 0, shy: 0, speed: 0 });
    path = [];
  };
  const vanish = () => {
    if (him.on) sound('vanish', him, 0.6);
    him.on = false;
    him.mode = 'post';
    errand = null;
    path = [];
  };

  const enter = (id: LevelId) => {
    level = LEVELS[id];
    spawn = 'start';
    timers = [];
    gather();
    place();
    settle();
    emit({ type: 'level', id });
    emit({ type: 'saved' });
    if (id === 'deep') later(1.6, () => once('deepIn'));
    if (id === 'shore') {
      player.light = false;
      later(1.8, () => emit({ type: 'say', lines: SHORE_LINES }));
      sound('dawn');
    }
  };
  const travel = (id: LevelId, seconds = 1.1) => {
    mode = 'fade';
    emit({ type: 'fade', dark: true, seconds });
    later(seconds, () => {
      enter(id);
      mode = 'play';
      emit({ type: 'fade', dark: false, seconds: 1.6 });
    });
  };
  const finish = (id: EndingId) => {
    mode = 'held';
    if (!endings.includes(id)) endings.push(id);
    emit({ type: 'saved' });
    emit({ type: 'ending', id });
  };

  /* ── 影 ── */
  /** 升目をたどる道。着けないときは、いちばん近くまで */
  const route = (tx: number, tz: number): [number, number][] => {
    const open = (cx: number, cz: number) => !solid(cx, cz) && !NARROW.has(cellAt(level, cx, cz)) && cellAt(level, cx, cz) !== 'o';
    const key = (x: number, z: number) => z * 64 + x;
    const sx = toCell(him.x);
    const sz = toCell(him.z);
    const gx = toCell(tx);
    const gz = toCell(tz);
    const from = new Map<number, number>([[key(sx, sz), -1]]);
    const queue = [[sx, sz]];
    let best = [sx, sz];
    let bestD = Infinity;
    for (let i = 0; i < queue.length; i++) {
      const [x, z] = queue[i];
      const d = Math.hypot(x - gx, z - gz);
      if (d < bestD) {
        bestD = d;
        best = [x, z];
        if (!d) break;
      }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (from.has(key(x + dx, z + dz)) || !open(x + dx, z + dz)) continue;
        if (dx && dz && (!open(x + dx, z) || !open(x, z + dz))) continue;
        from.set(key(x + dx, z + dz), key(x, z));
        queue.push([x + dx, z + dz]);
      }
    }
    const out: [number, number][] = [];
    for (let k = key(best[0], best[1]); k >= 0; k = from.get(k)!) out.unshift([toWorld(k % 64), toWorld(Math.floor(k / 64))]);
    out.shift();
    return out;
  };
  /** 道に沿って進む。着いたら true */
  const go = (dt: number, speed: number): boolean => {
    him.speed = speed;
    let left = speed * dt;
    while (left > 0 && path.length) {
      const [tx, tz] = path[0];
      const d = Math.hypot(tx - him.x, tz - him.z);
      const move = Math.min(d, left);
      if (d > 1e-3) {
        turn(Math.atan2(tx - him.x, -(tz - him.z)), dt, 5);
        him.x += ((tx - him.x) / d) * move;
        him.z += ((tz - him.z) / d) * move;
      }
      if (d <= left) path.shift();
      left -= move || left;
      const before = Math.floor(him.stride / 1.15);
      him.stride += move;
      if (Math.floor(him.stride / 1.15) !== before) sound('him', him);
    }
    return !path.length;
  };
  const turn = (to: number, dt: number, rate: number) => {
    const d = Math.atan2(Math.sin(to - him.yaw), Math.cos(to - him.yaw));
    him.yaw += d * (1 - Math.exp(-dt * rate));
  };
  const send = (to: [number, number], stay: number) => {
    errand = to;
    linger = stay;
    him.mode = 'errand';
    path = route(to[0], to[1]);
  };
  /** 物音。届く距離にいれば、見に来る */
  const noise = (radius: number, x = player.x, z = player.z) => {
    if (!him.on || !settings.chase || him.mode === 'sit' || !level.him || him.mode === 'hunt') return;
    if (Math.hypot(him.x - x, him.z - z) > radius) return;
    him.mode = 'search';
    huntAt = [x, z];
    blind = 0;
    path = route(x, z);
  };
  /** 呼ばれて出てくる（船の聖堂・聖堂） */
  const summon = (delay: number, to: [number, number], stay: number) => later(delay, () => {
    if (!level.him || him.on) return;
    appear(level.him.at, 'errand');
    sound('heavy', him, 0.7);
    send([toWorld(to[0]), toWorld(to[1])], stay);
  });

  const catchPlayer = () => {
    mode = 'fade';
    player.light = false;
    sound('caught');
    emit({ type: 'fade', dark: true, seconds: 0.35 });
    later(2.6, () => {
      oil = 1;
      emit({ type: 'say', lines: CAUGHT[Math.min(caught, CAUGHT.length - 1)] });
      caught++;
      timers = [];
      place();
      settle();
      emit({ type: 'saved' });
      later(1.2, () => {
        mode = 'play';
        emit({ type: 'fade', dark: false, seconds: 2.2 });
      });
    });
  };

  const stepHim = (dt: number) => {
    him.solid += ((him.on ? 1 : 0) - him.solid) * (1 - Math.exp(-dt * (him.on ? 2.2 : 7)));
    him.speed = 0;
    if (!him.on || him.mode === 'sit') return;
    const dx = him.x - player.x;
    const dz = him.z - player.z;
    const dist = Math.hypot(dx, dz);
    const sees = clear(him.x, him.z, player.x, player.z);
    const facing = (dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw)) / (dist || 1);

    if (!level.him) {
      // 門の廊下では、奥に立っているだけ。近づくか、灯を消すか、しばらく見ていると、いなくなる
      if (sees && facing > 0.8) {
        if (once('firstSight')) sound('near', undefined, 0.6);
        wait += dt;
      }
      if (dist < 13 || !player.light || wait > 7) {
        vanish();
        later(1.6, () => once('firstGone'));
      }
      return;
    }

    const lit = player.light && dist < SIGHT;
    const close = dist < NEAR[player.moving > 0.1 ? 1 : 0];
    const noticed = settings.chase && sees && (lit || close);
    him.alert = Math.min(1, Math.max(0, him.alert + dt * (noticed ? (dist < 9 ? 1.6 : 0.8) : -0.35)));
    if (noticed && him.alert >= 1) {
      if (him.mode !== 'hunt') sound('near', him);
      him.mode = 'hunt';
      huntAt = [player.x, player.z];
      blind = 0;
    }

    // まぶしがる
    const dazzled = player.light && sees && facing > 0.93 && dist < DAZZLE;
    him.shy += ((dazzled ? 1 : 0) - him.shy) * (1 - Math.exp(-dt * 6));
    glare = dazzled ? glare + dt : Math.max(0, glare - dt * 0.4);
    if (dazzled && him.mode !== 'post') {
      turn(Math.atan2(-dx, dz), dt, 3);
      if (glare > BEARS) {
        glare = 0;
        him.alert = -2.5;
        him.mode = 'return';
        path = route(toWorld(level.him.at[0]), toWorld(level.him.at[1]));
      } else return;
    }

    if (settings.chase && sees && dist < GRAB && (him.mode === 'hunt' || close)) return catchPlayer();

    switch (him.mode) {
      case 'hunt': {
        blind = noticed ? 0 : blind + dt;
        if (!noticed && blind > 0.5) {
          him.mode = 'search';
          path = route(huntAt[0], huntAt[1]);
          break;
        }
        path = sees && !NARROW.has(cellAt(level, toCell(player.x), toCell(player.z))) && dist < 3 ? [[player.x, player.z]] : route(player.x, player.z);
        if (go(dt, HUNT)) {
          turn(Math.atan2(-dx, dz), dt, 4);
          // 戸口の外から手を伸ばす
          if (sees && dist < 2.7) catchPlayer();
        }
        break;
      }
      case 'search':
        if (go(dt, STROLL * 1.15)) {
          blind += dt;
          him.yaw += Math.sin(clock * 0.9) * dt * 0.8;
          if (blind > 4.5) {
            him.mode = 'return';
            path = route(toWorld(level.him.at[0]), toWorld(level.him.at[1]));
          }
        }
        break;
      case 'errand':
        if (go(dt, STROLL)) {
          linger -= dt;
          if (errand) turn(Math.atan2(errand[0] - him.x, -(errand[1] - him.z)) || him.yaw, dt, 2);
          if (level.id === 'hall' && dist < 14) once('hallHim');
          if (linger <= 0) {
            for (const id of lamps.keys()) {
              const p = placeOf(level.things.find((t) => t.id === id)!);
              if (Math.hypot(p.x - him.x, p.z - him.z) < 4) lamps.delete(id);
            }
            him.mode = 'return';
            path = route(toWorld(level.him.at[0]), toWorld(level.him.at[1]));
          }
        }
        break;
      case 'return':
        if (go(dt, STROLL)) {
          if (level.him.kind === 'visitor') vanish();
          else {
            him.mode = 'post';
            errand = null;
          }
        }
        break;
      default:
        turn(Math.PI, dt, 1.5);
        if (dist < 9 && sees) once('guard');
        // 「追われない」のときは、近づくといなくなる
        if (!settings.chase && dist < 7) vanish();
    }
  };

  /* ── 調べる ── */
  const usable = (t: Thing): boolean => {
    if (!present(t) || t.kind === 'carved' || t.kind === 'glow') return false;
    if (t.kind === 'letter') return !player.light && !flags.has(t.id);
    if (t.kind === 'door') return !(t.id === 'cabin' && flags.has('cabin')) && !(t.id === 'crypt' && flags.has('crypt'));
    if (t.kind === 'wheel' || t.kind === 'rope') return !flags.has(t.kind === 'wheel' ? 'dial' : 'crypt');
    if (t.kind === 'bell') return !flags.has('cabin');
    if (t.kind === 'candle') return oil < 0.97 && flags.has('lantern');
    return true;
  };
  const look = () => {
    focus = null;
    let best = 0.8;
    for (const t of level.things) {
      if (!usable(t)) continue;
      const p = placeOf(t);
      const x = p.x + p.nx * 0.25;
      const z = p.z + p.nz * 0.25;
      const y = (t.y ?? 1.1) - EYE;
      const d = Math.hypot(x - player.x, z - player.z);
      const reach = t.kind === 'heart' ? 3 : t.kind === 'boy' ? 3 : REACH;
      if (d > reach || !clear(player.x, player.z, x, z)) continue;
      const flat = Math.cos(player.pitch);
      const dot = ((x - player.x) * Math.sin(player.yaw) * flat - (z - player.z) * Math.cos(player.yaw) * flat + y * Math.sin(player.pitch)) / Math.hypot(d, y);
      const score = d < 0.45 ? 0.9 : dot;
      if (score > best) {
        best = score;
        focus = t;
      }
    }
  };
  /** 紙を読むだけの明るさがあるか（自分の灯か、近くの燭台） */
  const readable = () => player.light || level.id === 'shore' || level.things.some((t) => t.kind === 'candle' && Math.hypot(toWorld(t.at[0]) - player.x, toWorld(t.at[1]) - player.z) < 5);

  const letters = () => ['letter-to', 'letter-o', 'letter-ru'].filter((id) => flags.has(id)).length;

  const use = (): void => {
    if (mode !== 'play' || !focus) return;
    const t = focus;
    const at = placeOf(t);
    switch (t.kind) {
      case 'lantern':
        flags.add('lantern');
        player.light = true;
        sound('light');
        say('lantern');
        return;
      case 'note':
        if (!readable()) return void say('noLight');
        if (!notes.includes(t.text!)) notes.push(t.text!);
        sound('paper');
        emit({ type: 'note', id: t.text! });
        return;
      case 'candle':
        oil = 1;
        lowOil = false;
        checkpoint(t.id);
        sound('oil', at);
        say('oilFill');
        return;
      case 'look':
        say(t.text!);
        return;
      case 'letter': {
        flags.add(t.id);
        sound('letter', at);
        const kana = NAME[['letter-to', 'letter-o', 'letter-ru'].indexOf(t.id)];
        emit({ type: 'letter', kana });
        return;
      }
      case 'door':
        if (t.id === 'door-left') {
          sound('door', at);
          travel('hall');
        } else if (t.id === 'door-right') {
          sound('door', at);
          mode = 'fade';
          emit({ type: 'fade', dark: true, seconds: 0.9 });
          later(1, () => {
            flags.add('looped');
            gather();
            Object.assign(player, { x: toWorld(7), z: toWorld(15), yaw: 0, pitch: 0 });
            mode = 'play';
            emit({ type: 'fade', dark: false, seconds: 1.4 });
            say('doorRight');
            wait = 5;
            appear([7, 5.4], 'post');
          });
        } else if (t.id === 'door-middle') {
          sound('door', at);
          later(0.9, () => sound('breath', at));
          say('doorMiddle');
        } else if (t.id === 'cabin') {
          say('captainLocked');
        } else if (t.id === 'crypt') {
          say('cryptShut');
        }
        return;
      case 'bell':
        bells++;
        bellGap = 2.4;
        sound('bell', at);
        return;
      case 'key':
        flags.add('key');
        sound('key');
        say('key');
        return;
      case 'gate':
        if (t.id === 'town-gate') {
          if (!flags.has('key')) return void say('townLocked');
          sound('key', at);
          say('townOpen');
          later(0.6, () => sound('heavy', at));
          travel('town', 1.8);
        } else {
          if (letters() < 3) return void say('gateNoName');
          sound('heavy', at);
          say('gateOpen');
          travel('church', 1.8);
        }
        return;
      case 'lamp':
        if (lamps.has(t.id)) return void say('lampLit');
        if (!player.light) return void say('lampNeed');
        lamps.set(t.id, 120);
        sound('lamp', at);
        say('lampOn');
        if (him.on && him.mode !== 'hunt') send([at.x, at.z], 24);
        return;
      case 'rope': {
        const n = Number(t.id.slice(-1));
        sound('toll', at);
        if (n === ropes) {
          ropes++;
          if (ropes === 4) {
            flags.add('crypt');
            later(1.6, () => {
              sound('heavy', { x: toWorld(9), z: toWorld(4) });
              say('cryptOpen');
              if (him.on) vanish();
            });
          } else {
            once('ropeRight');
            if (ropes === 2) summon(3, [9, 11], 6);
          }
        } else {
          ropes = 0;
          later(1.2, () => say('ropeWrong'));
          summon(2.6, t.at, 5);
        }
        return;
      }
      case 'wheel': {
        const i = Number(t.id.slice(-1));
        dial[i] = (dial[i] + 1) % KANA.length;
        sound('wheel', at);
        if (dial.every((k, n) => KANA[k] === NAME[n])) {
          flags.add('dial');
          later(0.5, () => {
            sound('heavy');
            say('dialOpen');
          });
        }
        return;
      }
      case 'exit':
        sound('door', at);
        travel('deep', 1.4);
        return;
      case 'heart':
        mode = 'held';
        emit({ type: 'choice', id: 'final' });
        return;
      case 'boy':
        finish('found');
    }
  };

  /** 選択肢の答え（story.ts の CHOICES の並び） */
  const answer = (id: 'final' | 'who', n: number): void => {
    mode = 'play';
    if (id === 'final') {
      if (n === 0) {
        mode = 'held';
        emit({ type: 'choice', id: 'who' });
      } else if (n === 1) finish('forgot');
      else if (n === 2) finish('watch');
    } else if (n === 3) {
      mode = 'fade';
      emit({ type: 'say', lines: FOUND_LINES });
      flags.add('named');
      later(9, () => travel('shore', 2.4));
    } else {
      emit({ type: 'say', lines: CHOICES.whoWrong });
    }
  };

  const toggle = (): void => {
    if (mode !== 'play' || !flags.has('lantern') || level.id === 'shore') return;
    if (!player.light && oil <= 0) return void say('oilOut');
    player.light = !player.light;
    sound(player.light ? 'light' : 'snuff');
  };

  const step = (dt: number, input: Input): void => {
    clock += dt;
    // 進行中に後の予定が消されることがあるので、写しを取ってから動かす
    const due = timers.filter((t) => t.at <= clock);
    timers = timers.filter((t) => t.at > clock);
    due.forEach((t) => t.fn());
    if (mode === 'held') return;
    if (mode === 'fade') {
      player.moving = 0;
      return;
    }
    seconds += dt;

    // 歩く
    const len = Math.min(1, Math.hypot(input.side, input.ahead));
    player.run = input.run && input.ahead > 0.3;
    const wade = cellAt(level, toCell(player.x), toCell(player.z)) === ',';
    const speed = (player.run ? RUN : WALK) * (wade ? 0.82 : 1) * len;
    player.moving += (speed - player.moving) * (1 - Math.exp(-dt * 9));
    if (len > 0.05) {
      const a = player.yaw + Math.atan2(input.side, input.ahead);
      const oldX = player.x;
      const oldZ = player.z;
      shift(Math.sin(a) * speed * dt, -Math.cos(a) * speed * dt);
      const moved = Math.hypot(player.x - oldX, player.z - oldZ);
      const pace = player.run ? 1.25 : 0.95;
      const before = Math.floor(player.bob);
      player.bob += moved / pace;
      if (Math.floor(player.bob) !== before) {
        const cell = cellAt(level, toCell(player.x), toCell(player.z));
        sound(cell === ',' ? 'splash' : cell === '_' || cell === 'i' ? 'plank' : 'step', undefined, player.run ? 1 : 0.55);
        if (player.run) noise(cell === ',' ? 13 : 9.5);
        else if (cell === ',') noise(5);
      }
    }
    const floor = floorAt(level, player.x, player.z);
    player.y += (floor - player.y) * (1 - Math.exp(-dt * 12));

    // 油
    if (player.light) {
      oil = Math.max(0, oil - (dt / OIL) * (1 + (GLARE - 1) * him.shy * (him.on && level.him ? 1 : 0)));
      if (oil < 0.18 && !lowOil) {
        lowOil = true;
        say('oilLow');
      }
      if (oil <= 0) {
        player.light = false;
        sound('snuff');
        say('oilOut');
      }
    }

    // 燭台に近づくと、そこまでを記録する
    for (const t of level.things) if (t.kind === 'candle' && spawn !== t.id && Math.hypot(toWorld(t.at[0]) - player.x, toWorld(t.at[1]) - player.z) < 2.4 && Math.abs(player.y - floorAt(level, toWorld(t.at[0]), toWorld(t.at[1]))) < 1) checkpoint(t.id);

    // 船の鐘は、鳴らし終えてから数を数える
    if (bellGap > 0 && (bellGap -= dt) <= 0) {
      const right = bells === 3;
      bells = 0;
      if (right) {
        flags.add('cabin');
        sound('door', { x: toWorld(8), z: toWorld(7) });
        say('captainOpen');
      } else say('bellWrong');
      summon(right ? 4 : 2, [12, 12], 9);
    }
    for (const [id, left] of lamps) if (left - dt <= 0) lamps.delete(id);
    else lamps.set(id, left - dt);

    // その場所に来たときの出来事
    if (level.id === 'gate') {
      if (seconds > 1.2) once('wake');
      if (flags.has('lantern') && !flags.has('sight') && toCell(player.z) <= 15) {
        flags.add('sight');
        wait = 0;
        appear([7, 1.6], 'post');
      }
    } else if (level.id === 'deep' && player.y < pitDepth(level) + 0.5) once('lampRoom');

    stepHim(dt);
    look();
  };

  const goal = (): Goal => {
    switch (level.id) {
      case 'gate': return flags.has('lantern') ? 'gateDoors' : 'gate';
      case 'hall': return flags.has('key') ? 'hallKey' : notes.includes('duty') ? 'cabin' : 'hall';
      case 'town': return letters() === 3 ? 'townGate' : 'town';
      case 'church': return flags.has('crypt') ? 'churchDial' : 'church';
      default: return level.goal;
    }
  };

  /** 影の気配 0〜1（音と画面の端の暗さに使う） */
  const dread = (): number => {
    if (!him.on || him.mode === 'sit' || !level.him) return 0;
    const d = Math.hypot(him.x - player.x, him.z - player.z);
    return Math.max(0, 1 - d / 16) * (him.mode === 'hunt' ? 1 : 0.6) + (him.mode === 'hunt' ? 0.25 : 0);
  };

  gather();
  place();
  settle();
  if (flags.has('lantern') && level.id !== 'shore') player.light = true;

  return {
    player, him, flags, notes, lamps, dial, endings,
    get level() { return level; },
    get focus() { return mode === 'play' ? focus : null; },
    get oil() { return oil; },
    get mode() { return mode; },
    get caught() { return caught; },
    get ropes() { return ropes; },
    step, use, answer, toggle, save, goal, dread, present, letters,
    turn(yaw: number, pitch: number) {
      if (mode !== 'play') return;
      player.yaw += yaw;
      player.pitch = Math.min(1.25, Math.max(-1.25, player.pitch + pitch));
    },
  };
}

export { CELL };
