/**
 * 空と海で遊べる仕掛けと、ときどき起こる流れ星・花火。どちらの描画方式でも動く。
 *
 *   - 空をクリック         … 近くの星が押されて戻り、星屑が散る
 *   - 海をクリック・なぞる … 波紋が広がる
 *   - 文字のない所を長押し … まわりの星がそこへ集まり、離すと花火になって開く（長く押すほど大きい）
 *   - 文字のない所をドラッグ … 夜空に星屑の線を描く（マウスのときだけ）
 *   - 文字のない所をダブルクリック … 流星群
 *   - すばやく5回クリック … 9秒間の花火。クリックした所にも上がる
 *   - 見出しのクリック・タブに戻ったとき … 流れ星がひとつ流れ、月の光の道が明るむ
 *
 * どれも「いつ・どこで」だけを frame.ts の枠に書き、絵は layers.ts のシェーダーが時刻から描く。
 */

import { DROPS, METEORS, put, S, SHELLS, TRAIL, type Frame } from './frame';
import { PER, SHELL_RISE } from './layers';

/** 長押しと見なすまでの秒と、星が集まりきるまでの秒 */
const HOLD = 0.28;
const FULL = 2.2;
/** ドラッグと見なすまでの移動（CSS px） */
const DRAG_PX = 8;
/** 文字の上では、線を描かない・星を集めない・流星を呼ばない（文字の選択を邪魔しない） */
const TEXTY = 'p, h1, h2, h3, h4, li, dt, dd, address, summary, label, blockquote, time, small, .ignite';
/** 花火の続く秒 */
const SHOW = 9;
/** 花火の星が消えるまでの秒（菊・牡丹 / 柳） */
const SHELL_LIFE = [2.5, 2.5, 4.3];
const STROKE_LIFE = 3.6;

export interface PlayEnv {
  width: number;
  height: number;
  time: number;
  dt: number;
  horizon: number;
  /** 海の見える度合い 0〜1 */
  sea: number;
  /** 空気のある夜空が見えているか（宇宙と雲の中では流れ星を出さない） */
  air: boolean;
  /** 最後の章の度合い 0〜1 */
  sunrise: number;
}
interface Input {
  /** 画面の割合（左下が 0,0） */
  x: number;
  y: number;
  /** CSS px */
  clientX: number;
  clientY: number;
  mouse: boolean;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** 画面の高さ y → 海の座標 v（水平線 0・手前 1） */
export const seaDepth = (y: number, horizon: number) => Math.pow(Math.max(0, Math.min(1, 1 - y / horizon)), 1 / 1.7);

export function createPlay(frame: Frame, notify: (message: string) => void) {
  const drops: { x: number; v: number; t: number; power: number }[] = [];
  const meteors: { x: number; y: number; t: number; seed: number }[] = [];
  const shells: { x: number; y: number; t: number; size: number; tint: number; kind: number; seed: number; power: number }[] = [];
  const pending: { at: number; run: () => void }[] = [];
  let press: { x: number; y: number; clientX: number; clientY: number; at: number; open: boolean; mouse: boolean; mode: 'wait' | 'draw' | 'gather' | 'text' } | null = null;
  let env: PlayEnv | null = null;
  let clock = 0;
  const clicks: number[] = [];
  let showUntil = 0;
  let nextMeteor = 6;
  let nextShow = 0;
  let lastTint = -1;
  let stroke = 0;
  let strokeUntil = 0;
  let strokeFrom = [0, 0];
  let wakeAt = 0;
  const wave = { x: 0, y: 0, t: 9, power: 0 };
  let flash = 0;

  const flag = (name: 'noSelect' | 'gather', on: boolean) => {
    if (on) document.documentElement.dataset[name] = '';
    else delete document.documentElement.dataset[name];
  };
  const overSea = (y: number) => !!env && env.sea > 0.5 && y < env.horizon;

  const splash = (x: number, y: number, power: number) => {
    if (!env || env.horizon < 0.002) return;
    if (drops.length >= DROPS) drops.shift();
    drops.push({ x, v: seaDepth(y, env.horizon), t: 0, power });
  };
  const meteor = () => {
    if (meteors.length < METEORS) meteors.push({ x: rand(0.34, 1.12), y: rand(0.84, 1.04), t: 0, seed: rand(0.05, 1) });
  };
  /** rise なら水平線から打ち上げ、そうでなければその場で開く */
  const launch = (x: number, y: number, size: number, kind: number, rise = true) => {
    if (shells.length >= SHELLS) shells.shift();
    let tint = Math.floor(Math.random() * 5);
    if (tint === lastTint) tint = (tint + 1) % 5;
    lastTint = tint;
    shells.push({ x, y, t: rise ? -SHELL_RISE : 0, size, tint, kind, seed: Math.random(), power: 1 });
  };
  const anyKind = () => (Math.random() < 0.45 ? 0 : Math.random() < 0.6 ? 1 : 2);
  const wide = () => !!env && env.width >= env.height;
  const push = (x: number, y: number, power: number) => Object.assign(wave, { x, y, t: 0, power });

  const mark = (x: number, y: number, kind: 1 | 2) => {
    if (!env) return;
    put(frame, S.trail + stroke, x, y, env.time, kind);
    stroke = (stroke + 1) % TRAIL;
    strokeUntil = env.time + STROKE_LIFE;
    strokeFrom = [x, y];
  };
  const tap = (x: number, y: number) => {
    while (clicks.length && clock - clicks[0] > 1.6) clicks.shift();
    clicks.push(clock);
    const start = clicks.length >= 5 && clock > showUntil;
    if (start) {
      clicks.length = 0;
      showUntil = clock + SHOW;
      nextShow = clock + 0.5;
      notify('花火の時間です。クリックすると打ち上がります');
    }
    if (clock < showUntil) launch(x, Math.max(y, (env?.horizon ?? 0) + 0.16), wide() ? rand(0.15, 0.22) : rand(0.09, 0.13), anyKind());
    else if (overSea(y)) splash(x, y, 1.6);
    else {
      push(x, y, 1);
      mark(x, y, 1);
      mark(x, y, 1);
    }
  };
  const endPress = () => {
    press = null;
    flag('noSelect', false);
    flag('gather', false);
  };

  return {
    splash,
    down(p: Input, target: Element | null, interactive: boolean): void {
      if (interactive) return;
      press = { ...p, at: clock, open: !target?.closest(TEXTY), mode: 'wait' };
    },
    move(p: Input): void {
      // 水面をなぞると、小さな波紋が続く
      if (overSea(p.y) && clock - wakeAt > 0.2) {
        wakeAt = clock;
        splash(p.x, p.y, 0.5);
      }
      if (!press) return;
      if (press.mode === 'wait' && Math.hypot(p.clientX - press.clientX, p.clientY - press.clientY) > DRAG_PX) {
        press.mode = press.open && press.mouse ? 'draw' : 'text';
        if (press.mode === 'draw') {
          flag('noSelect', true);
          getSelection()?.removeAllRanges();
          mark(press.x, press.y, 1);
        }
      }
      if (press.mode === 'draw' && env && Math.hypot((p.x - strokeFrom[0]) * env.width, (p.y - strokeFrom[1]) * env.height) > 7) mark(p.x, p.y, 2);
      if (press.mode === 'gather') Object.assign(press, { x: p.x, y: p.y });
    },
    up(): void {
      if (!press) return;
      const p = press;
      const held = clock - p.at;
      endPress();
      if (p.mode === 'gather') {
        const full = Math.min(1, (held - HOLD) / FULL);
        launch(p.x, p.y, (wide() ? 0.1 : 0.07) + (wide() ? 0.2 : 0.09) * full, full > 0.7 ? 2 : 0, false);
        if (full > 0.95) launch(p.x, p.y, wide() ? 0.13 : 0.08, 1, false);
        push(p.x, p.y, 1.2 + 2 * full);
      } else if (p.mode === 'wait' && held < HOLD) tap(p.x, p.y);
    },
    cancel: endPress,
    shower(target: Element | null): void {
      if (target?.closest(TEXTY)) return;
      for (let i = 0; i < 9; i++) pending.push({ at: clock + i * 0.22 + rand(0, 0.15), run: meteor });
    },
    /** 流れ星をひとつ流し、月の光の道を明るませる */
    greet(): void {
      flash = 1;
      if (env?.air) meteor();
    },
    /** 月の光の道に足す明るさ 0〜1 */
    get flash() {
      return flash;
    },
    /** 進めて frame に書き、出ている粒の数を返す */
    update(o: PlayEnv): { meteors: number; fireworks: number; trail: number } {
      env = o;
      const { dt } = o;
      clock += dt;
      flash *= Math.exp(-dt * 0.9);
      for (let i = pending.length - 1; i >= 0; i--) if (clock >= pending[i].at) pending.splice(i, 1)[0].run();

      // ひとりでに起こるもの。日の出の間は出さない
      const night = o.sunrise < 0.05;
      if (clock > nextMeteor) {
        nextMeteor = clock + rand(8, 16);
        if (o.air && night) meteor();
      }
      if (clock < showUntil && clock > nextShow) {
        nextShow = clock + rand(0.5, 0.95);
        launch(rand(0.12, 0.92), rand(Math.max(0.5, o.horizon + 0.2), 0.88), wide() ? rand(0.13, 0.22) : rand(0.08, 0.12), anyKind());
      }

      const age = <T extends { t: number }>(list: T[], life: (item: T) => number) => {
        for (let i = list.length - 1; i >= 0; i--) if ((list[i].t += dt) > life(list[i])) list.splice(i, 1);
      };
      age(drops, () => 2.8);
      age(meteors, () => 0.96);
      age(shells, (s) => SHELL_LIFE[s.kind]);
      for (let k = 0; k < DROPS; k++) {
        const d = drops[k];
        put(frame, S.drops + k, d?.x ?? 0, d?.v ?? 0, d?.t ?? 0, d?.power ?? 0);
      }
      for (let k = 0; k < METEORS; k++) {
        const m = meteors[k];
        put(frame, S.meteors + k, m?.x ?? 0, m?.y ?? 0, m?.t ?? 0, m?.seed ?? 0);
      }
      for (let k = 0; k < SHELLS; k++) {
        const s = shells[k];
        put(frame, S.shells + k * 2, s?.x ?? 0, s?.y ?? 0, s?.t ?? 0, s?.size ?? 0);
        put(frame, S.shells + k * 2 + 1, s?.tint ?? 0, s?.kind ?? 0, s?.seed ?? 0, s?.power ?? 0);
      }

      if (press?.mode === 'wait' && press.open && clock - press.at > HOLD) {
        press.mode = 'gather';
        flag('noSelect', true);
        flag('gather', true);
      }
      wave.t += dt;
      if (press?.mode === 'gather') {
        const k = Math.min(1, (clock - press.at - HOLD) / FULL);
        put(frame, S.push, press.x, press.y, 0, -(1 - (1 - k) * (1 - k)));
      } else put(frame, S.push, wave.x, wave.y, wave.t, wave.t < 3 ? wave.power : 0);

      return {
        meteors: meteors.length * PER.meteor,
        fireworks: shells.length * PER.shell,
        trail: o.time < strokeUntil ? TRAIL * PER.stroke : 0,
      };
    },
    destroy: endPress,
  };
}
