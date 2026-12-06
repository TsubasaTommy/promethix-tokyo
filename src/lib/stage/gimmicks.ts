/**
 * 火の核で遊べる仕掛け（WebGPU 版だけが使う。流体に「動く熱源」を足して表現する）。
 *
 * ポインタで遊ぶ:
 *   - 火を受け取る   … 火の核を長押しすると、火がポインタに移る。お問い合わせのボタン（[data-torch-target]）まで
 *                      運ぶと、火が飛んでボタンに灯る。Esc で手放す
 *   - 核を投げる     … 火の核をドラッグすると持ち上がり、離すと勢いのまま飛んで、ばねで元の場所へ戻る（マウスのみ）
 *   - 溜めて放つ     … 核以外の場所を長押しすると、そこへ火が吸い込まれて溜まり、離すと弾ける
 *   - 火で線を描く   … 文字のない場所をドラッグすると、火の筋が引ける（マウスのみ）
 *   - 花火           … すばやく5回クリックすると、しばらくのあいだクリックのたびに花火が上がる
 *   - 流星群         … 文字のない場所をダブルクリックすると、夜空を流れ星が横切る
 *   - つむじ風       … マウスを左右に素早く振ると、そこで炎が渦を巻く
 * 本文とつながる:
 *   - [data-ember-part] … サービス・実績・技術・工程の各項目。触れている（タッチ端末では画面の中央にある）項目に
 *                         対応する火の部分（3つの火・4つの星団・4本の軌道・5つの灯）が燃え、クリックで弾ける。
 *                         工程は道を伝って火が走ってから灯る
 * そのほか:
 *   - 眠りと目覚め / おかえり / 見出しの点火し直し … 火の核がふわっと燃え直す
 *
 * 熱源の書式は events.ts。uniform の 1 番以降（USER_SLOTS 個）をここで使う（0 番は見せ場 flares.ts）。
 */

import { canHover } from '@/lib/env';
import { clearSource, EV_ENV, EV_STRIDE, USER_SLOTS, writeSource, type Source, type Vec3 } from './events';
import { clusterCenter, orbitPoint, pathPoint, toWorld, trioCenter } from './flares';
import { linear } from './scene';

interface Active {
  /** 経過秒 */
  t: number;
  /** 終わる秒（Infinity なら手で止めるまで続く） */
  duration: number;
  /** 毎フレームの熱源。null を返すと終わる */
  at(t: number): Source | null;
}

/* ── 色 ── */
const C = {
  torch: linear('#ffcf7a'),
  charge: linear('#ffb35c'),
  blastWeak: linear('#ffb347'),
  blastStrong: linear('#ffe9a8'),
  deliver: linear('#ffe2a8'),
  wake: linear('#ff9a4a'),
  stroke: linear('#ffc56b'),
  whirl: linear('#ffe2a0'),
  dawn: linear('#ffd27a'),
  corona: linear('#ffb35c'),
};
const FIREWORKS = ['#ff4d6d', '#ffd23f', '#7ae7ff', '#b388ff', '#7dff9a', '#ff9f43', '#ffffff', '#ff6ad5'].map(linear);
const METEORS = ['#b8fbff', '#ffffff', '#ffe9a8', '#c9b6ff'].map(linear);
/** 本文とつながる火の色（形の番号ごと。webgpu.ts の MOODS の縁の色と同じ系統） */
const PART_COLORS: Record<number, Vec3> = {
  2: linear('#ff4a5f'),
  3: linear('#c77dff'),
  4: linear('#5ff0ff'),
  5: linear('#ff6ad5'),
};

/* ── 包絡線 ── */
const burst = (p: number) => (p < 0.1 ? p / 0.1 : Math.pow(1 - (p - 0.1) / 0.9, 1.5));
const swell = (p: number) => Math.pow(Math.sin(Math.min(1, p) * Math.PI), 1.2);
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const damp = (x: number, y: number, k: number, dt: number) => x + (y - x) * (1 - Math.exp(-k * dt));
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** 長押しと見なすまでの秒 */
const HOLD = 0.28;
/** 核の上で長押しして火を受け取るまでの秒 */
const PICKUP = 0.75;
/** 溜めきるまでの秒 */
const CHARGE_FULL = 2.2;
/** 操作がないまま眠り始めるまでの秒 */
const IDLE = 25;
/** ドラッグと見なすまでの移動（CSS ピクセル） */
const DRAG_PX = 8;
/** 文字の上では線を描かない・流星を呼ばない（文字の選択やダブルクリックでの単語選択を邪魔しないため） */
const TEXTY = 'p, h1, h2, h3, h4, li, dt, dd, address, summary, label, blockquote, time, small, .ignite';

export interface GimmickInput {
  /** ポインタのワールド座標（z=0 平面） */
  x: number;
  y: number;
  /** 画面座標（CSS ピクセル） */
  clientX: number;
  clientY: number;
  /** 'mouse' | 'pen' | 'touch' */
  pointerType: string;
}

export interface GimmickContext {
  /** 形の番号（小数は移行中） */
  state: number;
  /** 形の中心（ワールド。投げた分のずれを含む）と大きさ */
  center: [number, number];
  scale: number;
  /** モデル行列（列優先） */
  model: Float32Array;
  /** ポインタのワールド座標と、画面上にあるか（0〜1） */
  pointer: [number, number];
  pointerOn: number;
  /** 画面座標 → ワールド座標（z=0 平面） */
  toWorld(clientX: number, clientY: number): [number, number];
  /** 日の出の太陽のワールド座標と、昇り具合（0 なら日の出なし） */
  sun: [number, number, number];
}

export interface GimmickCallbacks {
  /** 画面に短い知らせを出す（読み上げにも届く） */
  notify(message: string): void;
}

export function createGimmicks(cb: GimmickCallbacks) {
  const slots: (Active | null)[] = Array.from({ length: USER_SLOTS }, () => null);
  let clock = 0;
  const root = document.documentElement;
  const hover = canHover();

  /**
   * 熱源を1つ使う。空きがなければ、手で止めるもの以外で一番古いものを奪う。
   * soft なら奪わずに諦める（-1）。手で止めるものしか無いときも諦める
   */
  const alloc = (a: Active, soft = false): number => {
    let k = slots.findIndex((s) => !s);
    if (k < 0 && !soft) {
      for (let i = 0; i < USER_SLOTS; i++) {
        if (slots[i]!.duration !== Infinity && (k < 0 || slots[i]!.t > slots[k]!.t)) k = i;
      }
    }
    if (k < 0) return -1;
    slots[k] = a;
    return k;
  };
  const release = (a: Active | null) => {
    const k = slots.indexOf(a);
    if (k >= 0) slots[k] = null;
  };
  const flags: Record<string, boolean> = {};
  const setFlag = (name: string, on: boolean) => {
    if (flags[name] === on) return;
    flags[name] = on;
    if (on) root.dataset[name] = '';
    else delete root.dataset[name];
  };

  let ctx: GimmickContext | null = null;
  const onCore = (x: number, y: number): boolean => {
    if (!ctx || Math.round(ctx.state) === 6) return false; // 漂う火の粉には核がない
    return Math.hypot(x - ctx.center[0], y - ctx.center[1]) < 1.7 * ctx.scale;
  };

  /* ── ポインタ ── */
  const ptrVel: [number, number] = [0, 0];
  const lastPtr: [number, number] = [0, 0];
  let hasLastPtr = false;

  /* ── 押している間 ── */
  type Mode = 'wait' | 'charge' | 'draw' | 'grab';
  let press: {
    at: number;
    x: number;
    y: number;
    cx: number;
    cy: number;
    onCore: boolean;
    canDrag: boolean;
    mode: Mode;
    src: Active | null;
  } | null = null;

  /* ── 火を受け取る ── */
  let torch: Active | null = null;
  const torchPos: Vec3 = [0, 0, 0.3];
  const torchVel: [number, number] = [0, 0];

  const pickUp = () => {
    torchPos[0] = ctx ? ctx.center[0] : 0;
    torchPos[1] = ctx ? ctx.center[1] : 0;
    torch = {
      t: 0,
      duration: Infinity,
      at: (t) => ({
        pos: [torchPos[0], torchPos[1], torchPos[2]],
        vel: [-torchVel[0] * 0.25, 3 - torchVel[1] * 0.25, 0],
        radius: 0.28,
        heat: 1.15,
        radial: 0.6,
        env: Math.min(1, t * 2),
        color: C.torch,
        tint: 0.55,
        spawn: 0.12,
        flash: 0.3,
      }),
    };
    alloc(torch);
    setFlag('torch', true);
    cb.notify('火を受け取りました。お問い合わせのボタンまで運んでください（Esc で手放せます）');
  };
  const dropTorch = () => {
    release(torch);
    torch = null;
    setFlag('torch', false);
  };

  /** 運んできた火をボタンへ渡す。火が飛んで、着いたらボタンが灯る */
  const deliver = (el: HTMLElement) => {
    if (!torch || !ctx) return;
    const r = el.getBoundingClientRect();
    const [tx, ty] = ctx.toWorld(r.left + r.width / 2, r.top + r.height / 2);
    const from: Vec3 = [torchPos[0], torchPos[1], torchPos[2]];
    dropTorch();
    const fly = 0.55;
    let lit = false;
    alloc({
      t: 0,
      duration: fly + 1.8,
      at(t) {
        if (t < fly) {
          const p = t / fly;
          const e = p * p * (3 - 2 * p);
          return {
            pos: [from[0] + (tx - from[0]) * e, from[1] + (ty - from[1]) * e + Math.sin(p * Math.PI) * 0.8, 0.3],
            vel: [(tx - from[0]) * 2, (ty - from[1]) * 2, 0],
            radius: 0.26,
            heat: 1.0,
            env: 1,
            color: C.torch,
            tint: 0.6,
            spawn: 0.2,
            flash: 0.4,
          };
        }
        if (!lit) {
          lit = true;
          el.classList.add('is-lit');
          cb.notify('火が届きました。ご相談、お待ちしています');
        }
        const p = (t - fly) / 1.8;
        // ボタンは本文の列にあるので、文字を白く飛ばさないよう熱は控えめにして、色のついた火の粉で見せる
        return { pos: [tx, ty, 0.3], radius: 0.25, heat: 0.6, radial: 7, shell: 0.2 + Math.sqrt(p) * 1.8, lift: 0.3, env: burst(p), color: C.deliver, tint: 0.9, spawn: 0.8, flash: 0.6 };
      },
    });
  };

  /* ── 核を投げる ── */
  const coreOff: [number, number] = [0, 0];
  const coreVel: [number, number] = [0, 0];
  let grabDelta: [number, number] = [0, 0];

  /* ── 溜めて放つ ── */
  const startCharge = () => {
    if (!press) return;
    const p = press;
    p.mode = 'charge';
    p.src = {
      t: 0,
      duration: Infinity,
      at(t) {
        const c = Math.min(1, t / CHARGE_FULL);
        // 内へ縮む輪がくり返し寄せてきて、溜まるほど速く・熱くなる
        const ring = 1 - ((t * (0.9 + c * 1.4)) % 1);
        return {
          pos: [p.x, p.y, 0.2],
          radius: 0.3 + c * 0.2,
          heat: 0.5 + c * 0.75,
          radial: -(3 + c * 5),
          shell: 0.35 + ring * (2.2 - c * 0.8),
          env: 0.35 + c * 0.65,
          color: mix3(C.charge, C.blastStrong, c),
          tint: 0.7,
          spawn: 0.35,
          flash: 0.3 + c * 0.5,
        };
      },
    };
    alloc(p.src);
  };
  const blast = (x: number, y: number, c: number) => {
    const dur = 1.4 + c * 1.2;
    const color = mix3(C.blastWeak, C.blastStrong, c);
    alloc({
      t: 0,
      duration: dur,
      at(t) {
        const p = t / dur;
        return {
          pos: [x, y, 0.2],
          // 熱を上げすぎると炎の体が白く飛んで見出しまで覆うので、色のついた火の粉の殻で派手さを出す
          radius: 0.25 + c * 0.2,
          heat: 0.5 + c * 0.3,
          radial: 4 + c * 5,
          shell: 0.25 + Math.sqrt(p) * (1.2 + c * 1.6),
          lift: 0.2,
          env: burst(p),
          color,
          tint: 1,
          spawn: 0.9,
          flash: 0.8,
        };
      },
    });
  };

  /* ── 火で線を描く ── */
  const startDraw = () => {
    if (!press) return;
    press.mode = 'draw';
    setFlag('noSelect', true);
    getSelection()?.removeAllRanges();
    let prev: [number, number] = [press.x, press.y];
    press.src = {
      t: 0,
      duration: Infinity,
      at() {
        if (!press) return null;
        const [x, y] = [press.x, press.y];
        const len = Math.hypot(x - prev[0], y - prev[1]);
        const dir: Vec3 = len > 1e-4 ? [(x - prev[0]) / len, (y - prev[1]) / len, 0] : [0, 1, 0];
        prev = [x, y];
        // このフレームに動いた分を線分の熱源にして、速く動かしても筋が途切れないようにする
        return {
          pos: [x, y, 0.15],
          vel: [dir[0] * Math.min(6, len * 40), dir[1] * Math.min(6, len * 40) + 0.6, 0],
          radius: 0.13,
          heat: 0.9,
          env: 1,
          color: C.stroke,
          tint: 0.7,
          spawn: 0.5,
          flash: 0.15,
          seg: Math.min(1.2, len + 0.02),
        };
      },
    };
    alloc(press.src);
  };

  /* ── 花火 ── */
  const clicks: number[] = [];
  let fireworksUntil = 0;
  let lastColor = -1;
  const firework = (x: number, y: number) => {
    let ci = Math.floor(Math.random() * FIREWORKS.length);
    if (ci === lastColor) ci = (ci + 1) % FIREWORKS.length;
    lastColor = ci;
    const color = FIREWORKS[ci];
    const from = -3.4;
    const rise = 0.5;
    const pop = 1.4;
    const size = 1.3 + Math.random() * 0.9;
    alloc({
      t: 0,
      duration: rise + pop,
      at(t) {
        if (t < rise) {
          const p = t / rise;
          const e = 1 - (1 - p) * (1 - p);
          return { pos: [x, from + (y - from) * e, 0.2], vel: [0, 12, 0], radius: 0.14, heat: 0.8, env: 1, color, tint: 0.6, spawn: 0.15, flash: 0.15, seg: 0.4 };
        }
        const p = (t - rise) / pop;
        // 熱は控えめにして（炎の体が白く飛ばないように）、その色で光る火の粉を殻から散らす
        return { pos: [x, y, 0.2], radius: 0.22, heat: 0.5, radial: 7, shell: 0.15 + Math.sqrt(p) * size, env: burst(p), color, tint: 1, spawn: 0.9, flash: 0.8 };
      },
    });
  };

  /* ── 流星群・予約して順に起こすもの ── */
  const pending: { at: number; run: () => void }[] = [];
  const meteor = () => {
    if (!ctx) return;
    // 画面に映る範囲の上のほうから、斜め下へ横切る
    const [x0, yTop] = ctx.toWorld(0, 0);
    const [x1] = ctx.toWorld(innerWidth, 0);
    const sx = x0 + (x1 - x0) * (0.25 + Math.random() * 0.85);
    const dir: Vec3 = [-0.82, -0.57, 0];
    const speed = 8 + Math.random() * 4;
    const dur = 1.0;
    const color = pick(METEORS);
    const start: Vec3 = [sx, yTop - 0.2 - Math.random() * 0.8, 0.4];
    alloc({
      t: 0,
      duration: dur,
      at(t) {
        const p = t / dur;
        return {
          pos: [start[0] + dir[0] * speed * t, start[1] + dir[1] * speed * t, start[2]],
          vel: [dir[0] * speed, dir[1] * speed, 0],
          radius: 0.08,
          heat: 0.6,
          env: Math.sin(p * Math.PI),
          color,
          tint: 1,
          spawn: 0.5,
          flash: 0.3,
          seg: 0.9,
        };
      },
    });
  };

  /* ── つむじ風（マウスを左右に素早く振る） ── */
  const flips: number[] = [];
  let lastDx = 0;
  let lastClientX = 0;
  let whirlAt = -10;
  const whirl = (x: number, y: number) => {
    const sg = Math.random() < 0.5 ? 1 : -1;
    alloc({
      t: 0,
      duration: 2.6,
      // 渦を巻く金の火の粉の輪（輪の半径はゆっくり広がる）
      at: (t) => ({ pos: [x, y, 0], vel: [0, 1.2, 0], radius: 1.3, heat: 0.35, lift: 0.6, spin: 12 * sg, shell: 0.45 + 0.35 * (t / 2.6), env: swell(t / 2.6), color: C.whirl, tint: 1, spawn: 0.9, flash: 0.35 }),
    });
  };

  /* ── 火の核がふわっと燃え直す（目覚め・おかえり・見出しの点火し直し） ── */
  const rekindle = () => {
    if (!ctx) return;
    const [cx, cy] = ctx.center;
    const s = ctx.scale;
    alloc({
      t: 0,
      duration: 1.6,
      at: (t) => ({ pos: [cx, cy, 0], radius: 0.9 * s, heat: 1.0, radial: 3, lift: 1.0, env: swell(t / 1.6), color: C.wake, tint: 0.5, spawn: 0.4, flash: 0.5 }),
    });
  };

  /* ── 日の出: 火の核から火が地平を渡って太陽へ届き、太陽のまわりに火の粉の光環が立つ ── */
  let corona: Active | null = null;
  let dawnSent = false;
  const sunrise = (c: GimmickContext) => {
    const rise = c.sun[2];
    if (rise < 0.02) {
      // 沈んだら（ページの最後から離れたら）片付ける
      release(corona);
      corona = null;
      dawnSent = false;
      return;
    }
    if (!dawnSent && rise > 0.04) {
      dawnSent = true;
      // 火の核の根元から、地平に沿って太陽まで火が走る
      const from: Vec3 = [c.center[0], c.center[1] - 1.6 * c.scale, 0.2];
      alloc({
        t: 0,
        duration: 1.5,
        at: (t) => {
          const p = Math.min(1, t / 1.1);
          const e = 1 - Math.pow(1 - p, 2);
          const to = c.sun;
          const x = from[0] + (to[0] - from[0]) * e;
          const y = from[1] + (to[1] - from[1]) * e + Math.sin(p * Math.PI) * 0.35;
          const vx = (to[0] - from[0]) * 2;
          return { pos: [x, y, 0.2], vel: [vx, 0, 0], radius: 0.14, heat: 0.55, env: Math.min(1, t * 6) * (1 - Math.max(0, (t - 1.1) / 0.4)), color: C.dawn, tint: 1, spawn: 0.7, flash: 0.5, seg: 0.9 };
        },
      });
    }
    if (!corona && rise > 0.12) {
      const a: Active = {
        t: 0,
        duration: Infinity,
        at: (t) => {
          if (!ctx) return null;
          const r = ctx.sun[2];
          // 太陽の円盤のまわりを巡る火の粉の光環。熱は低く（炎の体が白く飛ばないように）、浮力を打ち消して
          // 文字の方へ昇らせず、外へは押し出さずに渦で回す
          const ring = 0.5 + 0.03 * Math.sin(t * 1.3);
          return { pos: [ctx.sun[0], ctx.sun[1], 0], radius: 0.2, heat: 0.45, radial: 0.4, shell: ring, lift: -6, spin: 4.5, env: Math.min(1, t * 0.8) * r, color: C.corona, tint: 1, spawn: 0.35, flash: 0.2 };
        },
      };
      if (alloc(a, true) >= 0) corona = a;
    }
  };

  /* ── 眠りと目覚め ── */
  let lastInput = 0;
  let lastWake = -10;
  let sleep = 0;
  const wake = () => {
    // 1回の目覚めで1度だけ燃え直す（pointermove は1フレームに何度も来る）
    if (sleep > 0.4 && clock - lastWake > 3) {
      lastWake = clock;
      rekindle();
    }
    lastInput = clock;
  };

  /* ── 本文とつながる火 ── */
  /** 形 shape の k 番目の部分の、いまの位置（ワールド）と、動いているならその速度 */
  const partAt = (shape: number, k: number, t: number): { pos: Vec3; vel: Vec3 } | null => {
    if (!ctx) return null;
    const m = ctx.model;
    const still = (local: Vec3) => ({ pos: toWorld(m, local), vel: [0, 0, 0] as Vec3 });
    switch (shape) {
      case 2:
        return still(trioCenter(k));
      case 3:
        return still(clusterCenter(k));
      case 4: {
        // 軌道の上を彗星のように回る
        const th = t * (1.6 - k * 0.15) + k;
        const pos = toWorld(m, orbitPoint(k, th));
        const ahead = toWorld(m, orbitPoint(k, th + 0.05));
        return { pos, vel: [(ahead[0] - pos[0]) * 20, (ahead[1] - pos[1]) * 20, 0] };
      }
      case 5:
        return still(pathPoint((k + 0.5) / 5));
      default:
        return null;
    }
  };
  let focus: { shape: number; part: number } | null = null;
  let focusSrc: Active | null = null;
  let focusEnv = 0;
  const ensureFocusSrc = () => {
    if (focusSrc && slots.includes(focusSrc)) return;
    let last: { shape: number; part: number } | null = null;
    focusSrc = {
      t: 0,
      duration: Infinity,
      at(t) {
        if (focus) last = focus;
        if (!last || !ctx) return null;
        const near = Math.abs(ctx.state - last.shape) < 0.35;
        focusEnv = damp(focusEnv, focus && near ? 1 : 0, focus && near ? 5 : 3, 1 / 60);
        if (!focus && focusEnv < 0.02) {
          focusSrc = null;
          return null;
        }
        const at = partAt(last.shape, last.part, t);
        if (!at) return null;
        const orbit = last.shape === 4;
        return {
          pos: at.pos,
          vel: orbit ? at.vel : [0, 0.6, 0],
          radius: (orbit ? 0.22 : 0.45) * ctx.scale,
          heat: 0.7,
          radial: orbit ? 0 : 1.5,
          env: focusEnv,
          color: PART_COLORS[last.shape] ?? C.wake,
          tint: 0.85,
          spawn: 0.3,
          flash: 0.25,
          seg: orbit ? 0.5 : 0,
        };
      },
    };
    // 手で止める熱源だが、空きが無ければ諦める（花火などを奪わない）
    if (alloc(focusSrc, true) < 0) focusSrc = null;
  };

  /** 項目をクリック: その部分が弾ける。工程は道の上端から火が走ってから灯る */
  const kindlePart = (shape: number, k: number) => {
    if (!ctx || Math.abs(ctx.state - shape) > 0.35 || !PART_COLORS[shape]) return;
    const color = PART_COLORS[shape];
    const run = shape === 5 ? 0.25 + k * 0.16 : shape === 4 ? 1.1 : 0;
    const pop = 1.5;
    alloc({
      t: 0,
      duration: run + pop,
      at(t) {
        if (!ctx) return null;
        const m = ctx.model;
        if (t < run) {
          const p = t / run;
          if (shape === 5) {
            // 道を上から下へ
            const goal = (k + 0.5) / 5;
            const pos = toWorld(m, pathPoint(p * goal));
            const ahead = toWorld(m, pathPoint(Math.min(1, p * goal + 0.02)));
            return { pos, vel: [(ahead[0] - pos[0]) * 25, (ahead[1] - pos[1]) * 25, 0], radius: 0.16, heat: 0.9, env: 1, color, tint: 0.8, spawn: 0.4, flash: 0.3, seg: 0.5 };
          }
          // 軌道を一周
          const at = partAt(4, k, t * 6)!;
          return { pos: at.pos, vel: at.vel, radius: 0.16, heat: 0.9, env: 1, color, tint: 0.8, spawn: 0.4, flash: 0.3, seg: 0.6 };
        }
        const p = (t - run) / pop;
        const at = partAt(shape, k, shape === 4 ? run * 6 : 0)!;
        return { pos: at.pos, radius: 0.3 * ctx.scale, heat: 0.65, radial: 7, shell: 0.15 + Math.sqrt(p) * 1.5 * ctx.scale, env: burst(p), color, tint: 1, spawn: 0.85, flash: 0.7 };
      },
    });
  };

  const onKey = (e: KeyboardEvent) => {
    wake();
    if (e.key === 'Escape' && torch) {
      dropTorch();
      cb.notify('火を手放しました');
    }
  };
  addEventListener('keydown', onKey);

  const endPress = () => {
    if (press?.src) release(press.src);
    if (press?.mode === 'draw' || press?.mode === 'grab') setFlag('noSelect', false);
    press = null;
  };

  return {
    /** いまの眠りの深さ（0 = 起きている, 1 = 熾火） */
    get sleep() {
      return sleep;
    },
    /** 投げた核の、元の場所からのずれ（ワールド） */
    get coreOffset(): [number, number] {
      return coreOff;
    },
    /** 何か動いているか（60fps で描くべきか） */
    get busy() {
      // 本文の項目に合わせて燃えたまま落ち着いた火は数えない（読んでいる間ずっと 60fps で回さない）
      // 昇りきった太陽の光環も同じ（ページの最後で止まって読んでいる間）
      const settledFocus = (a: Active | null) =>
        (a === focusSrc && (focusEnv > 0.98 || focusEnv < 0.02)) || (a === corona && !!ctx && ctx.sun[2] > 0.98 && a.t > 1.5);
      return !!press || slots.some((a) => a && !settledFocus(a)) || pending.length > 0 || Math.hypot(coreOff[0], coreOff[1]) > 0.002;
    },
    /** スクロールなど、ポインタ以外の操作 */
    touch() {
      wake();
    },
    /**
     * ポインタを押したとき。target は押した要素、interactive はリンクやボタンの上か。
     */
    down(p: GimmickInput, target: Element | null, interactive: boolean) {
      wake();
      const goal = target?.closest<HTMLElement>('[data-torch-target]');
      if (torch && goal) {
        deliver(goal);
        return;
      }
      if (interactive) return;
      const mouse = p.pointerType !== 'touch';
      press = {
        at: clock,
        x: p.x,
        y: p.y,
        cx: p.clientX,
        cy: p.clientY,
        onCore: !torch && onCore(p.x, p.y),
        canDrag: mouse && !target?.closest(TEXTY),
        mode: 'wait',
        src: null,
      };
      if (press.onCore && ctx) grabDelta = [p.x - ctx.center[0], p.y - ctx.center[1]];
    },
    move(p: GimmickInput, target: Element | null) {
      wake();
      if (press) {
        press.x = p.x;
        press.y = p.y;
        // 少し動いたら、核の上ならつかむ・文字のない場所なら線を描く
        if (press.mode === 'wait' && Math.hypot(p.clientX - press.cx, p.clientY - press.cy) > DRAG_PX) {
          if (press.onCore && p.pointerType !== 'touch') {
            // つかんでいる間は下の見出しが選択されないようにする
            press.mode = 'grab';
            setFlag('noSelect', true);
            getSelection()?.removeAllRanges();
          }
          else if (press.canDrag && !press.onCore) startDraw();
        }
      }
      // マウスを左右に素早く振ったら、つむじ風
      if (p.pointerType === 'mouse') {
        const dx = p.clientX - lastClientX;
        lastClientX = p.clientX;
        if (Math.abs(dx) > 14) {
          if (lastDx && Math.sign(dx) !== Math.sign(lastDx)) flips.push(clock);
          lastDx = dx;
        }
        while (flips.length && clock - flips[0] > 0.9) flips.shift();
        if (flips.length >= 4 && clock - whirlAt > 3 && !press) {
          flips.length = 0;
          whirlAt = clock;
          whirl(p.x, p.y);
        }
      }
      // マウスなら、運んできた火をボタンに重ねるだけで渡せる
      if (torch && hover) {
        const goal = target?.closest<HTMLElement>('[data-torch-target]');
        if (goal) deliver(goal);
      }
    },
    /** 離したとき。短く押しただけなら 'click' を返す（通常の火の粉は呼び出し側で出す） */
    up(): 'click' | null {
      if (!press) return null;
      const p = press;
      const held = clock - p.at;
      if (p.mode === 'charge') {
        endPress();
        blast(p.x, p.y, Math.min(1, (held - HOLD) / CHARGE_FULL));
        return null;
      }
      if (p.mode === 'grab') {
        // 離した勢いで飛ばす
        coreVel[0] = Math.max(-14, Math.min(14, ptrVel[0]));
        coreVel[1] = Math.max(-14, Math.min(14, ptrVel[1]));
        endPress();
        return null;
      }
      if (p.mode === 'draw') {
        endPress();
        return null;
      }
      endPress();
      if (held >= HOLD) return null;
      // すばやいクリックが続いたら花火にする
      const now = clock;
      while (clicks.length && now - clicks[0] > 1.6) clicks.shift();
      clicks.push(now);
      if (now < fireworksUntil) {
        firework(p.x, p.y);
        return null;
      }
      if (clicks.length >= 5) {
        clicks.length = 0;
        fireworksUntil = now + 9;
        cb.notify('花火の時間です。クリックすると打ち上がります');
        firework(p.x, p.y);
        return null;
      }
      return 'click';
    },
    cancel() {
      endPress();
    },
    /** 文字のない場所をダブルクリック: 流星群 */
    meteorShower(target: Element | null) {
      if (target?.closest(TEXTY)) return;
      for (let i = 0; i < 7; i++) pending.push({ at: clock + i * 0.26 + Math.random() * 0.15, run: meteor });
    },
    /** 火の核がふわっと燃え直す（おかえり・見出しの点火し直し） */
    rekindle,
    /** 本文の項目に触れた / 離れた（part = -1） */
    focus(shape: number, part: number) {
      focus = part >= 0 && PART_COLORS[shape] ? { shape, part } : null;
      if (focus) ensureFocusSrc();
    },
    /** 本文の項目をクリックした */
    kindle(shape: number, part: number) {
      wake();
      kindlePart(shape, part);
    },
    /** 1フレームぶん進めて、out[offset..) に熱源 USER_SLOTS 個ぶんを書く */
    update(dt: number, c: GimmickContext, out: Float32Array, offset: number) {
      ctx = c;
      clock += dt;

      // ポインタの速度（ワールド / 秒）
      if (hasLastPtr && dt > 0) {
        for (let i = 0; i < 2; i++) ptrVel[i] = damp(ptrVel[i], (c.pointer[i] - lastPtr[i]) / dt, 12, dt);
      }
      lastPtr[0] = c.pointer[0];
      lastPtr[1] = c.pointer[1];
      hasLastPtr = true;

      // 押し続けている: 核の上なら火を受け取る、それ以外なら溜める
      if (press && press.mode === 'wait') {
        const held = clock - press.at;
        if (press.onCore && held >= PICKUP) {
          endPress();
          pickUp();
        } else if (!press.onCore && held >= HOLD) {
          startCharge();
        }
      }

      // 核: つかんでいる間はポインタに付いていき、離すとばねで元の場所へ戻る
      if (press?.mode === 'grab') {
        const base: [number, number] = [c.center[0] - coreOff[0], c.center[1] - coreOff[1]];
        coreOff[0] = press.x - grabDelta[0] - base[0];
        coreOff[1] = press.y - grabDelta[1] - base[1];
        coreVel[0] = 0;
        coreVel[1] = 0;
      } else if (dt > 0) {
        for (let i = 0; i < 2; i++) {
          coreVel[i] += (-18 * coreOff[i] - 3.2 * coreVel[i]) * dt;
          coreOff[i] += coreVel[i] * dt;
        }
        if (Math.hypot(coreOff[0], coreOff[1]) < 0.002 && Math.hypot(coreVel[0], coreVel[1]) < 0.01) {
          coreOff[0] = coreOff[1] = coreVel[0] = coreVel[1] = 0;
        }
      }

      // 手に持った火はポインタを少し遅れて追う
      if (torch) {
        const k = 1 - Math.exp(-dt * 10);
        const dx = (c.pointer[0] - torchPos[0]) * k;
        const dy = (c.pointer[1] - torchPos[1]) * k;
        if (c.pointerOn > 0.05 || torch.t < 0.1) {
          torchPos[0] += dx;
          torchPos[1] += dy;
        }
        if (dt > 0) {
          torchVel[0] = damp(torchVel[0], dx / dt, 8, dt);
          torchVel[1] = damp(torchVel[1], dy / dt, 8, dt);
        }
      }

      sunrise(c);

      // 予約したもの（流星群）
      for (let i = pending.length - 1; i >= 0; i--) {
        if (clock >= pending[i].at) {
          pending[i].run();
          pending.splice(i, 1);
        }
      }

      // 核の上にいるあいだだけ、カーソルに案内を出す
      setFlag('coreHint', hover && !torch && !press && c.pointerOn > 0.5 && onCore(c.pointer[0], c.pointer[1]));

      // 眠り: しばらく操作がなければ熾火になり、操作すると素早く戻る
      const idle = clock - lastInput > IDLE && !torch;
      sleep = damp(sleep, idle ? 1 : 0, idle ? 0.35 : 4, dt);

      for (let k = 0; k < USER_SLOTS; k++) {
        const o = offset + k * EV_STRIDE;
        const a = slots[k];
        clearSource(out, o);
        if (!a) continue;
        a.t += dt;
        const s = a.t <= a.duration ? a.at(a.t) : null;
        if (!s) {
          if (slots[k] === a) slots[k] = null;
          continue;
        }
        writeSource(out, o, s);
        out[o + EV_ENV] = s.env * (1 - sleep * 0.6);
      }
    },
    destroy() {
      removeEventListener('keydown', onKey);
      setFlag('torch', false);
      setFlag('coreHint', false);
      setFlag('noSelect', false);
    },
  };
}

export type Gimmicks = ReturnType<typeof createGimmicks>;
