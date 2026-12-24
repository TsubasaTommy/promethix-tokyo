/**
 * Tech の技術名に触れると、その技術のマスコット / ロゴの形が光の粒で組み上がる（マウスのときだけ。横長の画面だけ）。
 *
 *   触れた文字から火の色の粒が弧を描いて飛び、右の空いた空で形に組み上がる。ゆっくり揺れて灯りの粒が瞬き、
 *   2.4 秒たつか文字から離れると、火の粉になって立ちのぼり消える。
 *   「各種フレームワーク対応可能」（'any'）は、フレームワークの形を小さく 0.9 秒おきに次々と出す。
 *
 * 形は Canvas 2D で描き起こしたシルエット（公式の画像は使わない）を粒に分解したもの（sprites.ts）。
 * ここでは出発点・到着点・経過時間だけを frame.ts の枠（S.mascots）に書き、動きは layers.ts の mascots() が算出する。
 * 技術の表示名 → 形の名前の対応は src/lib/mascot-keys.ts。
 *
 * 調整用: URL に ?mascot=go のように名前を付けると、その形が組み上がったまま残る（?mascot=any で次々と出す）。
 */

import type { MascotKey } from '../mascot-keys';
import { MASCOTS, put, S, type Draw, type Frame } from './frame';
import { MASCOT_TIME, slotFirst } from './layers';
import { ellipse, line, poly, rects, type Ctx, type Points, type SpriteDef } from './sprites';

/* ── 形（どれも 120 × 120 の箱に描き、原点は中心） ── */
const box = (step: number, layers: SpriteDef['layers']): SpriteDef => ({ w: 120, h: 120, ox: 60, oy: 60, step, layers });
const rrect = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
};
const text = (c: Ctx, s: string, x: number, y: number, size: number, align: CanvasTextAlign = 'center') => {
  c.font = `800 ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  c.textAlign = align;
  c.textBaseline = 'alphabetic';
  c.fillText(s, x, y);
};
/** 塗った範囲から形をくり抜く */
const cut = (c: Ctx, f: () => void) => {
  c.save();
  c.globalCompositeOperation = 'destination-out';
  f();
  c.restore();
};
/** 立方体を折ったような印（Laravel）。dx だけ右へずらす */
const LARAVEL = (c: Ctx, dx = 0) => {
  c.lineJoin = 'round';
  line(c, 5, () => {
    const m = (x: number, y: number) => c.moveTo(x + dx, y);
    const l = (x: number, y: number) => c.lineTo(x + dx, y);
    // 縦長の柱（上面のひし形と3本の縦の辺）
    m(16, 26); l(32, 17); l(48, 26); l(32, 35); l(16, 26);
    l(16, 84); l(56, 106); l(96, 84); l(96, 64);
    m(32, 35); l(32, 76); l(56, 90);
    m(48, 26); l(48, 68);
    // 右の箱（上面のひし形）
    m(48, 68); l(72, 55); l(96, 64); l(72, 77); l(48, 68);
    m(72, 77); l(72, 97);
    m(32, 76); l(48, 68);
  });
};

const MASCOT_SPRITES: Record<Exclude<MascotKey, 'any'>, SpriteDef> = {
  // Go の Gopher（Renee French の原案。CC BY 4.0。クレジットは index.astro の Tech の章）
  go: box(1.2, [
    { color: '#7cc6d6', draw: (c) => { ellipse(c, 33, 22, 8, 8); ellipse(c, 87, 22, 8, 8); rrect(c, 28, 16, 64, 96, 32); } },
    { color: '#e6cfa8', draw: (c) => { ellipse(c, 25, 64, 6, 10); ellipse(c, 95, 64, 6, 10); ellipse(c, 44, 112, 11, 5); ellipse(c, 76, 112, 11, 5); } },
    { color: '#f4f6fa', draw: (c) => { ellipse(c, 46, 40, 12, 12); ellipse(c, 74, 40, 12, 12); } },
    { color: '#141a2a', draw: (c) => { ellipse(c, 49, 42, 5, 5); ellipse(c, 77, 42, 5, 5); } },
    { color: '#e6cfa8', draw: (c) => ellipse(c, 60, 59, 10, 7) },
    { color: '#3a2a2a', draw: (c) => ellipse(c, 60, 54.5, 4.5, 3) },
    { color: '#f4f6fa', cls: 1, draw: (c) => { c.fillRect(57, 62, 6, 7); ellipse(c, 50.5, 40, 1.6, 1.6); ellipse(c, 78.5, 40, 1.6, 1.6); } },
  ]),
  // PHP の象（左向き）
  php: box(1.2, [
    {
      color: '#8f96c8',
      draw: (c) => {
        ellipse(c, 68, 64, 36, 25);
        ellipse(c, 36, 52, 20, 19);
        rects(c, [[42, 76, 11, 26], [60, 80, 11, 22], [80, 80, 11, 22], [94, 74, 10, 28]]);
        line(c, 9, () => { c.moveTo(22, 58); c.quadraticCurveTo(12, 76, 22, 92); });
        line(c, 2.5, () => { c.moveTo(102, 58); c.lineTo(112, 70); });
      },
    },
    { color: '#6d74ad', draw: (c) => ellipse(c, 50, 50, 13, 17) },
    { color: '#141a2a', draw: (c) => ellipse(c, 29, 46, 2.4, 2.4) },
    { color: '#5d6398', draw: (c) => text(c, 'php', 80, 72, 15) },
  ]),
  // Python の2匹のヘビの印
  python: box(1.2, [
    { color: '#4b80b8', draw: (c) => { rrect(c, 38, 10, 46, 40, 12); rrect(c, 10, 40, 48, 30, 12); } },
    {
      color: '#f0cc52',
      draw: (c) => {
        c.translate(120, 120);
        c.rotate(Math.PI);
        rrect(c, 38, 10, 46, 40, 12);
        rrect(c, 10, 40, 48, 30, 12);
      },
    },
    { color: '#141a2a', draw: (c) => { ellipse(c, 50, 22, 4, 4); ellipse(c, 70, 98, 4, 4); } },
  ]),
  // TypeScript の「TS」の角丸の四角
  typescript: box(1.2, [
    { color: '#3b78c2', draw: (c) => { rrect(c, 14, 14, 92, 92, 10); cut(c, () => text(c, 'TS', 98, 98, 46, 'right')); } },
    { color: '#eef3fb', cls: 1, draw: (c) => text(c, 'TS', 98, 98, 46, 'right') },
  ]),
  // Rust のかに（Ferris）
  rust: box(1.2, [
    {
      color: '#e8692e',
      draw: (c) => {
        // 甲羅（上はとげ、下は平たい）
        c.beginPath();
        c.moveTo(18, 82);
        for (let k = 0; k <= 8; k++) {
          const a = Math.PI + (k / 8) * Math.PI;
          const r = k % 2 ? 46 : 38;
          c.lineTo(60 + Math.cos(a) * r, 80 + Math.sin(a) * r * 0.72);
        }
        c.lineTo(102, 82);
        c.quadraticCurveTo(60, 98, 18, 82);
        c.closePath();
        c.fill();
        // はさみと腕
        line(c, 6, () => { c.moveTo(26, 70); c.lineTo(16, 52); c.moveTo(94, 70); c.lineTo(104, 52); });
        ellipse(c, 14, 42, 10, 12);
        ellipse(c, 106, 42, 10, 12);
        // 脚
        line(c, 5, () => {
          c.moveTo(34, 88); c.lineTo(22, 104);
          c.moveTo(46, 92); c.lineTo(40, 108);
          c.moveTo(86, 88); c.lineTo(98, 104);
          c.moveTo(74, 92); c.lineTo(80, 108);
        });
      },
    },
    { color: '#141a2a', draw: (c) => { poly(c, [14, 30, 18, 40, 10, 40]); poly(c, [106, 30, 110, 40, 102, 40]); } },
    { color: '#f4f6fa', draw: (c) => { ellipse(c, 48, 66, 6, 7); ellipse(c, 72, 66, 6, 7); } },
    { color: '#141a2a', draw: (c) => { ellipse(c, 49, 67, 3, 3.6); ellipse(c, 73, 67, 3, 3.6); line(c, 2.2, () => { c.moveTo(54, 80); c.quadraticCurveTo(60, 85, 66, 80); }); } },
  ]),
  // C# / .NET の紫のロボット
  csharp: box(1.2, [
    { color: '#7d5fd6', draw: (c) => { line(c, 3, () => { c.moveTo(60, 10); c.lineTo(60, 22); }); rrect(c, 30, 20, 60, 40, 12); } },
    { color: '#6a4cc4', draw: (c) => { rrect(c, 36, 64, 48, 38, 8); line(c, 7, () => { c.moveTo(38, 72); c.lineTo(22, 90); c.moveTo(82, 72); c.lineTo(98, 90); }); rects(c, [[40, 102, 14, 10], [66, 102, 14, 10]]); } },
    { color: '#a7f2ff', cls: 1, draw: (c) => { ellipse(c, 46, 40, 6, 6); ellipse(c, 74, 40, 6, 6); ellipse(c, 60, 9, 4, 4); } },
    { color: '#efe9ff', cls: 1, draw: (c) => text(c, 'C#', 60, 91, 20) },
  ]),
  // Laravel
  laravel: box(1.1, [{ color: '#f0533f', draw: (c) => LARAVEL(c) }]),
  // Laravel Octane（印＋スピード線）
  octane: box(1.1, [
    { color: '#f0533f', draw: (c) => LARAVEL(c, 10) },
    { color: '#ffb26b', cls: 1, draw: (c) => line(c, 3, () => { [34, 52, 70, 88].forEach((y, k) => { c.moveTo(2 + k * 2, y); c.lineTo(16 + k * 2, y); }); }) },
  ]),
  // Echo（E と音の波）
  echo: box(1.1, [
    { color: '#3fc1d9', draw: (c) => rects(c, [[20, 24, 11, 72], [20, 24, 40, 11], [20, 54, 32, 11], [20, 85, 40, 11]]) },
    ...[18, 30, 42].map((r, k) => ({
      color: ['#7fdcec', '#5cc6dc', '#3fa6c0'][k],
      cls: 1,
      draw: (c: Ctx) => {
        c.lineCap = 'round';
        c.lineWidth = 4.5;
        c.beginPath();
        c.arc(62, 60, r, -0.75, 0.75);
        c.stroke();
      },
    })),
  ]),
  // FastAPI（円に稲妻）
  fastapi: box(1.2, [
    { color: '#13a596', draw: (c) => { ellipse(c, 60, 60, 50, 50); cut(c, () => poly(c, [68, 14, 34, 66, 56, 66, 48, 106, 86, 50, 62, 50, 74, 14])); } },
    { color: '#eafff9', cls: 1, draw: (c) => poly(c, [68, 14, 34, 66, 56, 66, 48, 106, 86, 50, 62, 50, 74, 14]) },
  ]),
  // Svelte（S の帯）
  svelte: box(1.1, [
    {
      color: '#ff5a2a',
      draw: (c) => line(c, 15, () => {
        c.moveTo(84, 26);
        c.bezierCurveTo(62, 6, 22, 18, 32, 46);
        c.bezierCurveTo(40, 66, 88, 56, 88, 82);
        c.bezierCurveTo(88, 108, 50, 112, 34, 94);
      }),
    },
    { color: '#ffd0bf', cls: 1, draw: (c) => line(c, 3, () => { c.moveTo(80, 24); c.bezierCurveTo(62, 12, 30, 20, 36, 42); }) },
  ]),
  // React（原子。軌道は粒の種類 3 で回る）
  react: box(1.1, [
    ...[0, 1, 2].map((k) => ({
      color: '#6fd3f0',
      cls: 3,
      draw: (c: Ctx) => {
        c.lineWidth = 3.5;
        c.beginPath();
        c.ellipse(60, 60, 52, 19, (k * Math.PI) / 3, 0, Math.PI * 2);
        c.stroke();
      },
    })),
    { color: '#bdf2ff', cls: 1, draw: (c) => ellipse(c, 60, 60, 9, 9) },
  ]),
  // Vue（2色の V）
  vue: box(1.2, [
    { color: '#4fc08d', draw: (c) => { poly(c, [6, 16, 32, 16, 60, 64, 88, 16, 114, 16, 60, 108]); cut(c, () => poly(c, [32, 16, 48, 16, 60, 37, 72, 16, 88, 16, 60, 64])); } },
    { color: '#5d7d9c', draw: (c) => poly(c, [33, 16, 48, 16, 60, 37, 72, 16, 87, 16, 60, 62]) },
  ]),
  // Astro（尖塔と炎）
  astro: box(1.1, [
    {
      color: '#e8e4f8',
      draw: (c) => {
        c.beginPath();
        c.moveTo(26, 88);
        c.lineTo(48, 20);
        c.quadraticCurveTo(60, 12, 72, 20);
        c.lineTo(94, 88);
        c.quadraticCurveTo(76, 78, 60, 78);
        c.quadraticCurveTo(44, 78, 26, 88);
        c.closePath();
        c.fill();
        cut(c, () => poly(c, [40, 74, 55, 33, 65, 33, 80, 74, 60, 66]));
      },
    },
    {
      color: '#ff7a4a',
      cls: 1,
      draw: (c) => {
        c.beginPath();
        c.moveTo(46, 90);
        c.quadraticCurveTo(60, 82, 74, 90);
        c.quadraticCurveTo(68, 104, 60, 114);
        c.quadraticCurveTo(52, 104, 46, 90);
        c.closePath();
        c.fill();
      },
    },
    { color: '#c46cf0', cls: 1, draw: (c) => ellipse(c, 60, 94, 6, 5) },
  ]),
};
/** 'any' で順に出すフレームワーク */
const ANY_SEQUENCE: Exclude<MascotKey, 'any'>[] = ['laravel', 'react', 'vue', 'svelte', 'astro', 'fastapi', 'echo'];

type Shape = Exclude<MascotKey, 'any'>;
interface SlotState {
  key: Shape;
  from: [number, number];
  /** 到着点のずれ（CSS px。'any' の小さな形を散らす） */
  off: [number, number];
  scale: number;
  hold: number;
  tIn: number;
  tOut: number;
  seed: number;
}
export interface MascotState {
  width: number;
  height: number;
  dt: number;
  /** 触れている技術の形の名前（触れていなければ空文字）と、その文字の中心（画面の割合。左下が 0,0） */
  key: string;
  from: [number, number];
  /** 組み上がる位置（画面の割合） */
  to: [number, number];
}

export function createMascots(points: Points) {
  const slots: (SlotState | null)[] = new Array(MASCOTS).fill(null);
  /** 空きが無ければいちばん古いものを奪う */
  const spawn = (key: Shape, from: [number, number], scale: number, hold: number, off: [number, number]) => {
    let k = slots.indexOf(null);
    if (k < 0) {
      k = 0;
      for (let i = 1; i < MASCOTS; i++) if ((slots[i]?.tIn ?? 0) > (slots[k]?.tIn ?? 0)) k = i;
    }
    slots[k] = { key, from: [from[0], from[1]], off, scale, hold, tIn: 0, tOut: -1, seed: Math.random() };
  };

  const forced = new URLSearchParams(location.search).get('mascot') ?? '';
  let lastKey = '';
  let anyClock = 0;
  let anyIndex = 0;

  return {
    /** 形を粒にしておく（Tech の章が近づいてから。タッチ端末では使わないので呼ばない） */
    prepare: () => points.addLater(MASCOT_SPRITES),
    update(o: MascotState, frame: Frame, draws: Draw[]): void {
      const dt = Math.min(o.dt, 0.1);
      // 形の高さは画面の高さに合わせ、小さすぎ・大きすぎないように
      const size = Math.min(220, Math.max(120, o.height * 0.28)) / 120;
      // 縦長の画面では本文の後ろに来るので出さない
      const key = o.width / o.height < 0.95 ? '' : o.key || forced;
      if (key !== lastKey) {
        slots.forEach((s) => { if (s && s.tOut < 0) s.tOut = 0; });
        lastKey = key;
        anyClock = 0;
        if (key !== 'any' && Object.hasOwn(MASCOT_SPRITES, key)) spawn(key as Shape, o.from, size, !o.key && forced ? 1e9 : MASCOT_TIME.hold, [0, 0]);
      }
      if (key === 'any') {
        anyClock -= dt;
        if (anyClock <= 0) {
          anyClock = MASCOT_TIME.holdAny;
          const r = 120 * size * 0.55;
          const a = Math.random() * Math.PI * 2;
          spawn(ANY_SEQUENCE[anyIndex++ % ANY_SEQUENCE.length], o.from, size * 0.6, MASCOT_TIME.holdAny, [Math.cos(a) * r, Math.sin(a) * r * 0.7]);
        }
      }
      slots.forEach((s, k) => {
        const range = s && points.get(s.key);
        if (!s || !range) return;
        s.tIn += dt;
        if (s.tOut < 0 && s.tIn > MASCOT_TIME.fly + MASCOT_TIME.spread + s.hold) s.tOut = 0;
        if (s.tOut >= 0 && (s.tOut += dt) > MASCOT_TIME.fade) {
          slots[k] = null;
          return;
        }
        const at = S.mascots + k * 3;
        put(frame, at, s.from[0], s.from[1], o.to[0], o.to[1]);
        put(frame, at + 1, s.scale, range.step * 1.25 * s.scale, s.tIn, s.tOut);
        put(frame, at + 2, s.seed, s.off[0], s.off[1], range.first);
        draws.push({ layer: 'mascots', count: range.count, first: slotFirst(k) });
      });
    },
  };
}
