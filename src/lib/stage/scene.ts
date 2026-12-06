/**
 * ページ全体の背面に固定するステージ「火の核」の共通部分（描画 API に依存しない）。
 *
 * 描画は2系統ある。どちらも依存ライブラリなし:
 *   - webgpu.ts … WebGPU。3D 格子の流体（fluid.ts）と約24万粒をコンピュートシェーダーで毎フレーム解き、
 *                 形を保つ粒が熱源になって、流体に乗って立ちのぼる炎で「燃える形」を描く
 *   - webgl2.ts … WebGPU が使えないブラウザ向け。状態を持たない頂点シェーダーで形を描く（約2万粒）
 * initStage() が WebGPU → WebGL2 の順に試し、どちらも無理なら null を返す（CSS の背景だけになる）。
 * 確認用に URL へ ?stage=webgl2 を付けると WebGL2 版を強制できる。
 *
 * このファイルが持つもの:
 *   - スクロール位置 → 形の番号（section の data-ember。番号は ember-shapes.ts）
 *   - 形ごとの画面上の配置（LAYOUT_WIDE / LAYOUT_TALL）と空の色（SKY）
 *   - ポインタ・クリック・点火・フレーム間隔・描画品質の自動調整
 *   - カメラとモデル行列
 * 描画側は FrameState を受け取って1枚描くだけにしてある。
 *
 * 負荷の設計:
 *   - 描画解像度は CSS ピクセル等倍が上限（ぼけた光なので見た目は変わらず、塗る画素が DPR² 倍になるだけ）
 *   - フレーム時間の移動平均を見て QUALITY の段階（解像度・粒の割合）を自動で上げ下げする
 *   - 操作中・形の移行中・点火中は 60fps 上限、何もしていないときは 30fps
 *   - section の位置はリサイズ時と ResizeObserver でだけ測り、スクロール中はレイアウトを読まない
 *   - prefers-reduced-motion では時間を止め、ループも回さず、変化があったときだけ1枚描く
 */

import { SHAPES } from '@/lib/ember-shapes';
import { clamp01, reducedMotion } from '@/lib/env';

export const LAST_SHAPE = Object.keys(SHAPES).length - 1;

/** 形ごとの配置。[x, y, scale, opacity]。横長画面用と縦長画面用を持つ */
const LAYOUT_WIDE: [number, number, number, number][] = [
  [2.7, 0.4, 0.92, 1.0],
  [2.7, 0.0, 0.9, 0.8],
  [2.3, -0.1, 0.78, 0.75],
  [2.95, 0.0, 0.8, 0.62],
  [3.05, 0.0, 0.82, 0.58],
  [3.4, 0.0, 1.0, 0.8],
  [0.0, 0.0, 1.0, 0.45],
  [2.7, -0.35, 1.0, 1.0],
];
const LAYOUT_TALL: [number, number, number, number][] = [
  // Hero は見出しより上の空いた場所に置く（index.astro のモバイル Hero で上部を空けてある）
  [0.0, 1.85, 0.62, 0.9],
  [0.0, 0.4, 0.62, 0.38],
  [0.0, 0.3, 0.5, 0.36],
  [0.0, 0.0, 0.62, 0.34],
  [0.0, 0.2, 0.62, 0.36],
  [1.25, 0.0, 0.8, 0.3],
  [0.0, 0.0, 0.8, 0.32],
  // Contact は見出しを避けて画面下に置く
  [0.0, -2.0, 0.62, 0.6],
];

/** sRGB の16進色をリニアの [r, g, b] にする（描画はリニアで行い、最後に sRGB へ戻す） */
export function linear(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
}

/** スクロール位置（0〜1）に対応する空の色。上端・下端・地平の火 */
const SKY = (
  [
    [0.0, '#04071c', '#0b1033', '#3a1d2a'],
    [0.45, '#060a26', '#121848', '#1e1838'],
    [0.8, '#0c0c2e', '#1d1544', '#33183a'],
    [1.0, '#120d34', '#2c143c', '#6a2a26'],
  ] as const
).map(([at, top, bottom, glow]) => ({ at, top: linear(top), bottom: linear(bottom), glow: linear(glow) }));

/** 火の色（芯から外へ: 白金 → 火 → 焦げた橙） */
export const FIRE = { cold: linear('#c2410c'), warm: linear('#ff8a3d'), hot: linear('#ffe2a8') };

/**
 * 描画品質の段階。フレーム時間を測って自動で上げ下げする。
 * scale … CSS ピクセルに対する描画解像度 / count … 描く粒の割合（シードはランダムなので先頭から n 個で偏らない）
 */
const QUALITY = [
  { scale: 1.0, count: 1.0 },
  { scale: 0.8, count: 1.0 },
  { scale: 0.66, count: 0.7 },
  { scale: 0.5, count: 0.45 },
];

/** 描画側が1枚描くのに使う値。行列は列優先の Float32Array(16) */
export interface FrameState {
  time: number;
  dt: number;
  /** 形の番号（小数は補間中） */
  state: number;
  /** 点火の進み具合 0〜1 */
  ignite: number;
  /** クリックの火の粉。1 から減衰する値（WebGL2 用） */
  burst: number;
  /** クリックしたフレームだけ 1 になる値（WebGPU のシミュレーションに与える衝撃） */
  impulse: number;
  pointer: [number, number];
  pointerOn: number;
  viewProj: Float32Array;
  model: Float32Array;
  opacity: number;
  skyTop: [number, number, number];
  skyBottom: [number, number, number];
  skyGlow: [number, number, number];
  glowAt: [number, number];
  scroll: number;
  /** 動きを減らす設定。形を補間せずに切り替える */
  snap: boolean;
}

export interface StageRenderer {
  readonly kind: 'webgpu' | 'webgl2';
  /** width / height は CSS ピクセル、ratio は CSS ピクセルあたりの描画ピクセル */
  resize(width: number, height: number, ratio: number): void;
  /** 描く粒の割合（0〜1） */
  setCount(fraction: number): void;
  render(f: FrameState): void;
  destroy(): void;
}

export interface StageHandle {
  readonly kind: StageRenderer['kind'];
  destroy(): void;
}

/* ── 行列（列優先） ── */
export const FOV = (35 * Math.PI) / 180;
export const CAMERA_Z = 10;

function perspectiveViewProj(aspect: number, out: Float32Array): void {
  const f = 1 / Math.tan(FOV / 2);
  const near = 0.1;
  const far = 100;
  const nf = 1 / (near - far);
  // proj * translate(0, 0, -CAMERA_Z)
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf + -CAMERA_Z * out[10];
  out[15] = CAMERA_Z;
}

/** translate(x, y) * rotX(rx) * rotY(ry) * scale(s) */
function modelMatrix(x: number, y: number, rx: number, ry: number, s: number, out: Float32Array): void {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  // Rx * Ry の各列に scale を掛ける
  out[0] = cy * s;
  out[1] = sx * sy * s;
  out[2] = -cx * sy * s;
  out[3] = 0;
  out[4] = 0;
  out[5] = cx * s;
  out[6] = sx * s;
  out[7] = 0;
  out[8] = sy * s;
  out[9] = -sx * cy * s;
  out[10] = cx * cy * s;
  out[11] = 0;
  out[12] = x;
  out[13] = y;
  out[14] = 0;
  out[15] = 1;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const damp = (x: number, y: number, k: number, dt: number) => lerp(x, y, 1 - Math.exp(-k * dt));
const smooth = (t: number) => t * t * (3 - 2 * t);

function skyAt(p: number, f: FrameState): void {
  let i = 0;
  while (i < SKY.length - 2 && p > SKY[i + 1].at) i++;
  const s0 = SKY[i];
  const s1 = SKY[i + 1];
  const t = clamp01((p - s0.at) / (s1.at - s0.at));
  for (let c = 0; c < 3; c++) {
    f.skyTop[c] = lerp(s0.top[c], s1.top[c], t);
    f.skyBottom[c] = lerp(s0.bottom[c], s1.bottom[c], t);
    f.skyGlow[c] = lerp(s0.glow[c], s1.glow[c], t);
  }
}

/** 文書上の位置（キャッシュ済み）から、いまの形の番号（小数で補間中を表す）を求める */
function stateAt(focus: number, anchors: { top: number; shape: number }[]): number {
  if (!anchors.length) return 0;
  if (focus <= anchors[0].top) return anchors[0].shape;
  for (let k = 0; k < anchors.length - 1; k++) {
    if (focus < anchors[k + 1].top) {
      const p = (focus - anchors[k].top) / Math.max(1, anchors[k + 1].top - anchors[k].top);
      // 区間の前半は形を保ち、後半で次の形へ移る
      return lerp(anchors[k].shape, anchors[k + 1].shape, clamp01((p - 0.5) / 0.5));
    }
  }
  return anchors[anchors.length - 1].shape;
}

async function createRenderer(canvas: HTMLCanvasElement, small: boolean): Promise<StageRenderer | null> {
  const force = new URLSearchParams(location.search).get('stage');
  if (force !== 'webgl2' && 'gpu' in navigator) {
    try {
      const { createWebGPU } = await import('./webgpu');
      const r = await createWebGPU(canvas, small);
      if (r) return r;
    } catch (e) {
      console.warn('[stage] WebGPU を使えないため WebGL2 で描きます', e);
    }
  }
  const { createWebGL2 } = await import('./webgl2');
  return createWebGL2(canvas, small);
}

export async function initStage(canvas: HTMLCanvasElement): Promise<StageHandle | null> {
  const still = reducedMotion();
  const small = matchMedia('(max-width: 760px)').matches;
  const renderer = await createRenderer(canvas, small).catch(() => null);
  if (!renderer) return null;

  const f: FrameState = {
    time: 0,
    dt: 0,
    state: 0,
    ignite: still ? 1 : 0,
    burst: 0,
    impulse: 0,
    pointer: [99, 99],
    pointerOn: 0,
    viewProj: new Float32Array(16),
    model: new Float32Array(16),
    opacity: 1,
    skyTop: [0, 0, 0],
    skyBottom: [0, 0, 0],
    skyGlow: [0, 0, 0],
    glowAt: [0.7, 0.55],
    scroll: 0,
    snap: still,
  };

  /* サイズと品質 */
  let width = 0;
  let height = 0;
  let aspect = 1;
  let layout = LAYOUT_WIDE;
  let level = 0;
  const applyQuality = () => {
    const q = QUALITY[level];
    renderer.resize(width, height, Math.min(devicePixelRatio || 1, 1) * q.scale);
    renderer.setCount(q.count);
  };

  /* スクロールと形。各 section の位置はリサイズとレイアウト変化のときだけ測り直す */
  const anchorEls = Array.from(document.querySelectorAll<HTMLElement>('[data-ember]'));
  let anchors: { top: number; shape: number }[] = [];
  let scrollMax = 1;
  const measure = () => {
    anchors = anchorEls
      .map((el) => ({ top: el.getBoundingClientRect().top + scrollY, shape: Number(el.dataset.ember) }))
      .filter((a) => Number.isFinite(a.shape));
    scrollMax = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    requestFrame();
  };
  const resize = () => {
    width = innerWidth;
    height = innerHeight;
    aspect = width / height;
    perspectiveViewProj(aspect, f.viewProj);
    layout = aspect < 0.95 ? LAYOUT_TALL : LAYOUT_WIDE;
    applyQuality();
    measure();
  };
  // FAQ の開閉やフォントの読み込みで本文の高さが変わったときも測り直す
  const ro = new ResizeObserver(() => measure());

  /* 入力 */
  const halfH = Math.tan(FOV / 2) * CAMERA_Z;
  let lastInput = performance.now();
  let pointerTarget = 0;
  const onScroll = () => {
    lastInput = performance.now();
    requestFrame();
  };
  const onMove = (e: PointerEvent) => {
    // カメラは z=10 から原点を向いているので、z=0 平面上の点は ndc に比例する
    f.pointer[0] = ((e.clientX / width) * 2 - 1) * halfH * aspect;
    f.pointer[1] = (-(e.clientY / height) * 2 + 1) * halfH;
    pointerTarget = e.pointerType === 'touch' ? 0.6 : 1;
    lastInput = performance.now();
    requestFrame();
  };
  const onLeave = () => (pointerTarget = 0);
  let clicked = false;
  const onDown = (e: PointerEvent) => {
    const t = e.target instanceof Element ? e.target : null;
    if (t && t.closest('a,button,summary,input,textarea,select,label')) return;
    f.burst = 1;
    clicked = true;
    lastInput = performance.now();
    requestFrame();
  };

  /* 1枚ぶんの値を進めて描く */
  const startedAt = performance.now();
  let scrollSmooth = 0;
  const draw = (now: number, dt: number): boolean => {
    const target = stateAt(scrollY + innerHeight * 0.55, anchors);
    const scrollP = clamp01(scrollY / scrollMax);

    if (still) {
      f.state = Math.round(target);
      scrollSmooth = scrollP;
    } else {
      f.time += dt;
      // 点火は実時間で進める（フレームが落ちる端末でも 2.6 秒で燃え広がりきるように）
      f.ignite = Math.min(1, (now - startedAt) / 2600);
      f.state = damp(f.state, target, 3.2, dt);
      scrollSmooth = damp(scrollSmooth, scrollP, 4, dt);
      if (now - lastInput > 2400) pointerTarget = 0;
      f.pointerOn = damp(f.pointerOn, pointerTarget, 5, dt);
      f.burst *= Math.exp(-dt * 2.6);
    }
    f.dt = dt;
    f.impulse = clicked ? 1 : 0;
    clicked = false;

    // 形の配置を補間
    const k0 = Math.floor(Math.min(f.state, LAST_SHAPE));
    const k1 = Math.min(k0 + 1, LAST_SHAPE);
    const tt = smooth(f.state - k0);
    const L0 = layout[k0];
    const L1 = layout[k1];
    const gx = lerp(L0[0], L1[0], tt);
    const gy = lerp(L0[1], L1[1], tt);
    const ry = still ? 0 : f.time * 0.07 + scrollSmooth * 2.2;
    const rx = Math.sin(f.time * 0.11) * 0.08;
    modelMatrix(gx, gy, rx, ry, lerp(L0[2], L1[2], tt), f.model);
    f.opacity = lerp(L0[3], L1[3], tt);

    skyAt(scrollSmooth, f);
    f.scroll = scrollSmooth;
    // 火の核の中心を画面座標（0〜1）にして、空の淡い光をその背後に置く
    f.glowAt[0] = (gx / (halfH * aspect)) * 0.5 + 0.5;
    f.glowAt[1] = (gy / halfH) * 0.5 + 0.5;

    renderer.render(f);
    return Math.abs(target - f.state) > 0.002 || Math.abs(scrollP - scrollSmooth) > 0.0005;
  };

  /* ループ
     - 操作中・形の移行中・点火中は 60fps 上限、何も起きていないときは 30fps
     - 120Hz の画面でも 60fps を超えて描かない
     - 動きを減らす設定ではループを回さず、変化があったときに1枚だけ描く */
  let raf = 0;
  let last = performance.now();
  let lastDraw = 0;
  let settling = true;
  let frameEma = 16.7;
  let slowSince = 0;
  let fastSince = 0;

  // 測ったフレーム時間で品質の段階を上げ下げする（上げるときは慎重に、ばたつかないように）
  const adaptQuality = (now: number, interval: number) => {
    frameEma = lerp(frameEma, interval, 0.08);
    if (frameEma > 21 && level < QUALITY.length - 1) {
      fastSince = 0;
      slowSince ||= now;
      if (now - slowSince > 1200) {
        level++;
        slowSince = 0;
        frameEma = 16.7;
        applyQuality();
      }
    } else if (frameEma < 14 && level > 0) {
      slowSince = 0;
      fastSince ||= now;
      if (now - fastSince > 6000) {
        level--;
        fastSince = 0;
        applyQuality();
      }
    } else {
      slowSince = 0;
      fastSince = 0;
    }
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const busy = settling || f.ignite < 1 || f.burst > 0.01 || f.pointerOn > 0.01 || now - lastInput < 2000;
    if (now - lastDraw < (busy ? 15 : 32)) return;
    const interval = now - lastDraw;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    lastDraw = now;
    settling = draw(now, dt);
    // 品質の判定は 60fps を狙っているときだけ（30fps に落としている間の間隔は数えない）
    if (busy && interval < 100) adaptQuality(now, interval);
  };

  // 動きを減らす設定用: 次のフレームで1回だけ描く
  let pending = false;
  function requestFrame() {
    if (!still || pending) return;
    pending = true;
    requestAnimationFrame((now) => {
      pending = false;
      draw(now, 0);
    });
  }

  try {
    resize();
    // 途中から読み込んだとき（リロード・アンカー付き URL）は、いまの位置の形から始める
    f.state = stateAt(scrollY + innerHeight * 0.55, anchors);
    draw(performance.now(), 0);
  } catch {
    renderer.destroy();
    return null;
  }
  document.documentElement.classList.add('has-ember');
  document.documentElement.dataset.stage = renderer.kind;

  addEventListener('resize', resize, { passive: true });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerdown', onDown, { passive: true });
  document.addEventListener('pointerleave', onLeave);
  ro.observe(document.body);

  const start = () => {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const onVisibility = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !still) start();
  };
  document.addEventListener('visibilitychange', onVisibility);
  if (!still) start();

  return {
    kind: renderer.kind,
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener('resize', resize);
      removeEventListener('scroll', onScroll);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.destroy();
      document.documentElement.classList.remove('has-ember');
      delete document.documentElement.dataset.stage;
    },
  };
}
