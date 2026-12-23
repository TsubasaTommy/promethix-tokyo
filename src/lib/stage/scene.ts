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
 *   - 遊べる仕掛けの入力（gimmicks.ts。WebGPU 版のみ）と、環境から来る値:
 *     スクロールの速さ → 風 / ページの最後 → 日の出 / Works → 星座線
 *   - 404 ページの「月の出ていない海」（[data-moonless] があると、クリックするまで月が昇らない）
 * 描画側は FrameState を受け取って1枚描くだけにしてある。
 *
 * 負荷の設計:
 *   - 描画解像度は CSS ピクセル等倍が上限（ぼけた光なので見た目は変わらず、塗る画素が DPR² 倍になるだけ）
 *   - フレーム時間の移動平均を見て QUALITY の段階（解像度・粒の割合）を自動で上げ下げする
 *   - 60fps 上限（放置しても落とさない）
 *   - section の位置はリサイズ時と ResizeObserver でだけ測り、スクロール中はレイアウトを読まない
 *   - prefers-reduced-motion では時間を止め、ループも回さず、変化があったときだけ1枚描く
 */

import { SHAPES } from '@/lib/ember-shapes';
import { loadEarth } from './earth';
import { canHover, clamp01, reducedMotion } from '@/lib/env';
import { EV_STRIDE, USER_SLOTS } from './events';
import { createPose, journeyAt, journeyKeys, poseAt, type JourneyKey, type JourneyPose } from './journey';
import { createGimmicks, type Gimmicks, type GimmickContext } from './gimmicks';

/** リンク・ボタンなど、押しても火の仕掛けを始めない要素 */
const INTERACTIVE = 'a,button,summary,input,textarea,select,label';

export const LAST_SHAPE = Object.keys(SHAPES).length - 1;

/** Hero の水平線の高さ（画面の下端からの割合）。横長・縦長 */
const VOYAGE = { hero: 0.27, heroTall: 0.36 };
/** 404 ページで月が昇りきるまでのミリ秒 */
const MOONRISE = 6500;
/** 形ごとの配置。[x, y, scale, opacity]。横長画面用と縦長画面用を持つ */
const LAYOUT_WIDE: [number, number, number, number][] = [
  [2.7, 0.4, 0.92, 1.0],
  [2.7, 0.0, 0.9, 0.8],
  [3.15, -0.1, 0.76, 0.8],
  [3.1, 0.1, 0.72, 0.8],
  [3.4, 0.0, 0.78, 0.62],
  [3.15, -0.1, 0.72, 0.8],
  // 夜の海の章（形 6）では核を出さない。海・月・船だけを見せる
  [0.0, 0.0, 1.0, 0.0],
  // フィナーレ（Contact）は形の座標をワールド座標そのままに使う（中心・倍率 1）
  [0.0, 0.0, 1.0, 1.0],
];
/** 形ごとの、本文の列の上で光を抑える度合い（合成の readable()）。Hero とフィナーレは見出しが大きいので抑えない */
const BODY_MASK = [0, 1, 1, 1, 1, 1, 1, 0];
/** 縦長画面のフィナーレは形が見出しの真後ろに来るので、日の出までは抑える */
const FINALE_MASK_TALL = 0.75;
/** 形ごとの「回してよい度合い」（1 回す / 0 止める）。3 地球・5 街・7 フィナーレは止める */
const SPIN = [1, 1, 1, 0, 1, 0, 1, 0];
const LAYOUT_TALL: [number, number, number, number][] = [
  // Hero は見出しより上の空いた場所に置く（index.astro のモバイル Hero で上部を空けてある）
  [0.0, 1.85, 0.62, 0.9],
  [0.0, 0.4, 0.62, 0.38],
  [0.0, 0.3, 0.5, 0.36],
  [0.0, 0.2, 0.6, 0.26],
  [0.0, 0.2, 0.62, 0.36],
  [0.6, 0.0, 0.55, 0.24],
  [0.0, 0.0, 0.8, 0.0],
  [0.0, 0.0, 1.0, 1.0],
];

/** sRGB の16進色をリニアの [r, g, b] にする（描画はリニアで行い、最後に sRGB へ戻す） */
/**
 * 日の出の太陽の位置（画面の割合。x は左端から、y は地平線（フッターの上端）から測る）。
 * 空の式 sunrise()（webgpu.ts / webgl2.ts）と、太陽のまわりの火の粉（gimmicks.ts）が共有する。
 * 昇りきると y = SUN.below の下から SUN.climb だけ上がる
 */
export const SUN = { x: 0.56, below: 0.06, climb: 0.13 };

/**
 * 帆船の横位置（画面の割合。旅の位置 v から決まる）。Hero の沖で見送り、雲を抜けると右のはるか下に灯が見え、
 * 最後の章で左から戻って朝日の前に着く
 */
const BOAT_WIDE: [number, number][] = [[0, 0.3], [1, 0.42], [1.01, 0.8], [6, 0.8], [6.8, 1.1], [6.801, -0.1], [7, SUN.x - 0.035]];
const BOAT_TALL: [number, number][] = [[0, 0.2], [1, 0.4], [1.01, 0.76], [6, 0.76], [6.8, 1.2], [6.801, -0.2], [7, 0.5]];
function boatAt(p: number, wide: boolean): number {
  const path = wide ? BOAT_WIDE : BOAT_TALL;
  let i = 0;
  while (i < path.length - 2 && p > path[i + 1][0]) i++;
  const [p0, x0] = path[i];
  const [p1, x1] = path[i + 1];
  return lerp(x0, x1, clamp01((p - p0) / (p1 - p0)));
}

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
    [0.0, '#040a18', '#13283f', '#20384c'],
    [0.5, '#050b1c', '#0f2138', '#182d42'],
    [0.82, '#060d22', '#12253f', '#1c2c44'],
    [0.93, '#070e24', '#14253f', '#20304a'],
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
  /** 仕掛けの熱源（gimmicks.ts が書く。書式は events.ts、EV_STRIDE float × USER_SLOTS） */
  events: Float32Array;
  /** スクロールの速さから来る縦の風（下へスクロールすると上向き） */
  wind: number;
  /** 眠りの深さ 0〜1（しばらく操作がないと熾火になる） */
  sleep: number;
  /** 日の出 0〜1（ページの最後まで読むと昇る） */
  sunrise: number;
  /** 日の出の地平線の高さ（画面の下端からの割合。最後までスクロールしたときのフッターの上端） */
  horizon: number;
  /** Works の星座線を引く進み具合 0〜1 */
  constellation: number;
  /** Tech の技術タグに触れているときのマスコットの名前（src/lib/mascot-keys.ts の MascotKey。触れていなければ空文字。WebGPU 版だけが描く） */
  mascot: string;
  /** 本文の列の右端（画面の幅の割合）と、その上で光を抑える度合い 0〜1 */
  bodyMask: [number, number];
  /** マスコットが組み上がる位置（画面の割合。左下が 0,0） */
  mascotTo: [number, number];
  /** 月の明るさ 0〜1（位置は glowAt）。[data-voyage] のあるページだけ */
  moon: number;
  /** 航海する帆船の横位置（画面の割合）と大きさ。大きさ 0 なら出さない */
  boat: [number, number];
  /** 文字のない区間が画面に出ている帯（画面の割合。下端, 上端）。出ていなければ画面の外 */
  gap: [number, number];
  /** 夜空の雲を紫ではなく月夜の淡い青にする度合い 0〜1 */
  calm: number;
  /** 海の見える度合い 0〜1 */
  sea: number;
  /** 月・地球・雲海の配置（journey.ts） */
  journey: JourneyPose;
  /** そのタグの中心（画面の割合。左下が 0,0）。マスコットの粒はここから飛んでくる */
  mascotFrom: [number, number];
}

export interface StageRenderer {
  readonly kind: 'webgpu' | 'webgl2';
  /** width / height は CSS ピクセル、ratio は CSS ピクセルあたりの描画ピクセル */
  resize(width: number, height: number, ratio: number): void;
  /** 月・地球・雲の素材を読み込む（トップページだけ）。読み込むたびに changed を呼ぶ */
  loadJourney(changed: () => void): void;
  /** 描く粒の割合（0〜1） */
  setCount(fraction: number): void;
  /** 形 3 網の地球の表を渡す（earth.ts の loadEarth() の結果。渡すまでは数式の球で描く） */
  setEarth(data: Float32Array): void;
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
    events: new Float32Array(USER_SLOTS * EV_STRIDE),
    wind: 0,
    sleep: 0,
    sunrise: 0,
    horizon: 0.15,
    constellation: 0,
    mascot: '',
    mascotFrom: [0, 0],
    bodyMask: [1, 0],
    mascotTo: [0.7, 0.55],
    moon: 0,
    boat: [0, 0],
    gap: [2, 2],
    sea: 1,
    calm: 0,
    journey: createPose(),
  };

  // 404 ページ: 月の出ていない海から始め、クリックかキー入力で水平線から月が昇る（<html data-moon> = below → up）
  const moonless = !!document.querySelector('[data-moonless]') && !still;
  let waiting = moonless;
  let moonFrom = 0;
  if (moonless) document.documentElement.dataset.moon = 'below';
  const raiseMoon = () => {
    if (!waiting) return;
    waiting = false;
    moonFrom = performance.now();
    document.documentElement.dataset.moon = 'up';
  };

  // 画面に短い知らせを出す（Base.astro の [data-stage-toast]。role="status" なので読み上げにも届く）
  const toast = document.querySelector<HTMLElement>('[data-stage-toast]');
  let toastTimer = 0;
  const notify = (message: string) => {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-on'), 4200);
  };
  const gim: Gimmicks | null = renderer.kind === 'webgpu' && !still ? createGimmicks({ notify }) : null;
  // 日の出は Contact（[data-sunrise]）があるページで、最後まで読んだときだけ
  // 旅（[data-voyage] = Hero）: 月夜の海から月・地球・雲海を通って、最後の海へ降りる（journey.ts）
  const voyageEl = document.querySelector('[data-voyage]');
  const sunriseEl = document.querySelector('[data-sunrise]');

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
  // 旅の道のり（[data-journey] の章）と、文字のない区間（[data-interlude]）
  const journeyEls = voyageEl ? Array.from(document.querySelectorAll<HTMLElement>('[data-journey]')) : [];
  const gapEls = voyageEl ? Array.from(document.querySelectorAll<HTMLElement>('[data-interlude]')) : [];
  let keys: JourneyKey[] = [];
  let gaps: { top: number; bottom: number }[] = [];
  // フッターは海。地平線（フッターの上端）の高さは毎フレーム、フッターの位置とスクロール量から求める
  const footer = document.querySelector<HTMLElement>('.site-footer');
  let footerTop = Infinity;
  // 本文の列はどの章も同じ幅なので、最初の1つだけ測る（縦長の画面では全幅）
  const bodyEl = document.querySelector<HTMLElement>('.chapter__body');
  const measure = () => {
    anchors = anchorEls
      .map((el) => ({ top: el.getBoundingClientRect().top + scrollY, shape: Number(el.dataset.ember) }))
      .filter((a) => Number.isFinite(a.shape));
    scrollMax = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    const span = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return { top: r.top + scrollY, bottom: r.bottom + scrollY };
    };
    keys = journeyKeys(journeyEls.map((el) => ({ ...span(el), v: Number(el.dataset.journey) })), innerHeight);
    gaps = gapEls.map(span);
    f.bodyMask[0] = bodyEl && aspect >= 0.95 ? bodyEl.getBoundingClientRect().right / innerWidth : 1;
    footerTop = footer ? footer.getBoundingClientRect().top + scrollY : Infinity;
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
    gim?.touch();
    requestFrame();
  };
  const toWorld = (cx: number, cy: number): [number, number] => [
    ((cx / width) * 2 - 1) * halfH * aspect,
    (-(cy / height) * 2 + 1) * halfH,
  ];
  // 仕掛けに毎フレーム渡す値（作り直さず中身だけ書き換える）
  const gimCtx: GimmickContext = { state: 0, center: [0, 0], scale: 1, model: f.model, pointer: f.pointer, pointerOn: 0, toWorld, sun: [0, 0, 0], time: 0 };
  const input = (e: PointerEvent) => {
    const [x, y] = toWorld(e.clientX, e.clientY);
    return { x, y, clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType };
  };
  const onMove = (e: PointerEvent) => {
    // カメラは z=10 から原点を向いているので、z=0 平面上の点は ndc に比例する
    const p = input(e);
    f.pointer[0] = p.x;
    f.pointer[1] = p.y;
    pointerTarget = e.pointerType === 'touch' ? 0.6 : 1;
    lastInput = performance.now();
    gim?.move(p, e.target instanceof Element ? e.target : null);
    requestFrame();
  };
  const onLeave = () => (pointerTarget = 0);
  let clicked = false;
  const spark = () => {
    f.burst = 1;
    clicked = true;
  };
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const t = e.target instanceof Element ? e.target : null;
    const interactive = !!t?.closest(INTERACTIVE);
    lastInput = performance.now();
    requestFrame();
    if (waiting) {
      if (!interactive) raiseMoon();
      return;
    }
    if (gim) {
      // 本文の項目（[data-ember-part]）をクリック: 対応する火の部分が弾ける
      const part = t ? partOf(t) : null;
      if (part && !interactive) {
        gim.kindle(part.shape, part.part);
        return;
      }
      // 長押し（溜める・火を受け取る）やドラッグ（描く・投げる）を見分けるため、通常の火の粉は離したときに出す
      gim.down(input(e), t, interactive);
      return;
    }
    if (!interactive) spark();
  };
  const onUp = () => {
    if (gim?.up() === 'click') spark();
  };
  const onCancel = () => gim?.cancel();
  const onDblClick = (e: MouseEvent) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!gim || t?.closest(`${INTERACTIVE},[data-ember-part]`)) return;
    gim.meteorShower(t);
  };

  /* 本文の項目と火の部分をつなぐ（[data-ember-part] = 部分の番号。形の番号は親の section の data-ember） */
  const partOf = (el: Element): { shape: number; part: number } | null => {
    const host = el.closest<HTMLElement>('[data-ember-part]');
    const shape = Number(host?.closest<HTMLElement>('[data-ember]')?.dataset.ember);
    const part = Number(host?.dataset.emberPart);
    return host && Number.isFinite(shape) && Number.isFinite(part) ? { shape, part } : null;
  };
  const partEls = gim ? Array.from(document.querySelectorAll<HTMLElement>('[data-ember-part]')) : [];
  const partCleanup: (() => void)[] = [];
  if (gim && partEls.length) {
    if (canHover()) {
      // マウス: 触れている項目
      const enter = (e: Event) => {
        const p = partOf(e.currentTarget as Element);
        if (p) gim.focus(p.shape, p.part);
      };
      const leave = () => gim.focus(-1, -1);
      partEls.forEach((el) => {
        el.addEventListener('pointerenter', enter);
        el.addEventListener('pointerleave', leave);
        partCleanup.push(() => {
          el.removeEventListener('pointerenter', enter);
          el.removeEventListener('pointerleave', leave);
        });
      });
    } else {
      // タッチ: 画面の中央の帯にかかっている項目
      const io = new IntersectionObserver(
        (entries) => {
          for (const en of entries) {
            const p = partOf(en.target);
            if (!p) continue;
            if (en.isIntersecting) gim.focus(p.shape, p.part);
            else if (!entries.some((o) => o !== en && o.isIntersecting)) gim.focus(-1, -1);
          }
        },
        { rootMargin: '-45% 0px -45% 0px' }
      );
      partEls.forEach((el) => io.observe(el));
      partCleanup.push(() => io.disconnect());
    }
  }
  /* Tech の技術タグ（[data-mascot]）に触れると、背面にその技術のマスコットが粒で組み上がる（mascots.ts。マウスのときだけ）。
     タグの位置は触れたときだけ測る */
  if (gim && canHover()) {
    const enter = (e: Event) => {
      const el = e.currentTarget as HTMLElement;
      const r = el.getBoundingClientRect();
      f.mascot = el.dataset.mascot ?? '';
      mascotAt = f.time;
      f.mascotFrom[0] = (r.left + r.width / 2) / innerWidth;
      f.mascotFrom[1] = 1 - (r.top + r.height / 2) / innerHeight;
    };
    const leave = (e: Event) => {
      if (f.mascot === (e.currentTarget as HTMLElement).dataset.mascot) f.mascot = '';
    };
    document.querySelectorAll<HTMLElement>('[data-mascot]').forEach((el) => {
      el.addEventListener('pointerenter', enter);
      el.addEventListener('pointerleave', leave);
      partCleanup.push(() => {
        el.removeEventListener('pointerenter', enter);
        el.removeEventListener('pointerleave', leave);
      });
    });
  }

  // 見出しの点火し直し（motion.ts が知らせる）で、火の核も燃え直す
  const onReignite = () => gim?.rekindle();
  document.addEventListener('ember:reignite', onReignite);
  const onKey = (e: KeyboardEvent) => {
    lastInput = performance.now();
    if (waiting && !['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) raiseMoon();
  };


  /* 1枚ぶんの値を進めて描く */
  let igniteFrom = performance.now();
  let scrollSmooth = 0;
  // 形の y 軸まわりの回転（状態を持つ。回さない形へ移るあいだは、近いほうの1周の切れ目へ少しずつ戻す）
  let spinY = 0;
  let mascotDim = 0;
  let leave = 0;
  let travel = journeyAt(scrollY + innerHeight * 0.5, keys);
  const parallax: [number, number] = [0, 0];
  let mascotAt = 0;
  let spinScroll = 0;
  let lastScrollY = scrollY;
  let scrollVel = 0;
  const draw = (now: number, dt: number) => {
    const target = stateAt(scrollY + innerHeight * 0.55, anchors);
    const scrollP = clamp01(scrollY / scrollMax);

    // ページの最後まで読んだら日の出
    const atEnd = !!sunriseEl && scrollY >= scrollMax - 8 && target > LAST_SHAPE - 0.3;
    if (still) {
      f.state = Math.round(target);
      scrollSmooth = scrollP;
      f.sunrise = atEnd ? 1 : 0;
    } else {
      f.time += dt;
      // 点火は実時間で進める（フレームが落ちる端末でも 2.6 秒で燃え広がりきるように）
      f.ignite = Math.min(1, (now - igniteFrom) / 2600);
      f.state = damp(f.state, target, 3.2, dt);
      scrollSmooth = damp(scrollSmooth, scrollP, 4, dt);
      if (now - lastInput > 2400) pointerTarget = 0;
      f.pointerOn = damp(f.pointerOn, pointerTarget, 5, dt);
      f.burst *= Math.exp(-dt * 2.6);
      if (dt > 0) {
        // スクロールの速さ（画面の高さ / 秒）を風にする
        const v = (scrollY - lastScrollY) / Math.max(1, innerHeight) / dt;
        scrollVel = damp(scrollVel, Math.max(-6, Math.min(6, v)), 6, dt);
        f.wind = Math.max(-5, Math.min(5, scrollVel * 1.8));
      }
      lastScrollY = scrollY;
      f.sunrise = damp(f.sunrise, atEnd ? 1 : 0, atEnd ? 0.7 : 2.5, dt);
      // Works（網の地球）で形が落ち着いたら、弧の先の星を順に灯す
      const onWorks = Math.abs(f.state - SHAPES.earth) < 0.15;
      f.constellation = onWorks ? Math.min(1, f.constellation + dt / 2.2) : Math.max(0, f.constellation - dt * 1.5);
    }
    // 空が明るくなったら <html data-dawn>（地平線のすぐ上の小さな文字を濃い色に切り替える。index.astro の .contact__address）
    const dawn = f.sunrise > 0.45;
    const html = document.documentElement;
    if (dawn !== ('dawn' in html.dataset)) html.toggleAttribute('data-dawn', dawn);
    f.dt = dt;
    f.impulse = clicked ? 1 : 0;
    clicked = false;

    // 形の配置を補間
    const k0 = Math.floor(Math.min(f.state, LAST_SHAPE));
    const k1 = Math.min(k0 + 1, LAST_SHAPE);
    const tt = smooth(f.state - k0);
    const L0 = layout[k0];
    const L1 = layout[k1];
    // 投げた核のずれ（gimmicks.ts）を足す
    const gx = lerp(L0[0], L1[0], tt) + (gim?.coreOffset[0] ?? 0);
    const gy = lerp(L0[1], L1[1], tt) + (gim?.coreOffset[1] ?? 0);
    // 回してよい形だけ回す。地球（形の中で自転する。geo.ts の spinAngle）・街（大通りを奥から手前へ保つ）・フィナーレ
    // （夜空に散らばった形が画面の上を巡らないように）では、回転を近いほうの向きへほどいて止める
    // 角度だけから戻す向きを決めると、半周を越えた瞬間に戻す先が切り替わって跳ねるので、回転は状態として持つ
    const free = lerp(SPIN[k0], SPIN[k1], tt);
    if (still) spinY = 0;
    else {
      spinY += (0.07 * dt + 2.2 * (scrollSmooth - spinScroll)) * free;
      const TAU = Math.PI * 2;
      spinY -= Math.floor(spinY / TAU) * TAU;
      if (free < 1) {
        const goal = spinY > Math.PI ? TAU : 0;
        spinY += (goal - spinY) * (1 - free) * Math.min(1, dt * 3);
      }
    }
    spinScroll = scrollSmooth;
    const ry = spinY;
    const rx = Math.sin(f.time * 0.11) * 0.08 * free;
    modelMatrix(gx, gy, rx, ry, lerp(L0[2], L1[2], tt), f.model);
    f.opacity = lerp(L0[3], L1[3], tt);
    const maskOf = (k: number) => (k === LAST_SHAPE && aspect < 0.95 ? FINALE_MASK_TALL * (1 - f.sunrise) : BODY_MASK[k]);
    f.bodyMask[1] = lerp(maskOf(k0), maskOf(k1), tt);
    // 技術のマスコット（mascots.ts）が出ている間は、核を少し暗くして形を読みやすくする
    // （形は組み上がってから崩れて消えるので、乗せたままでも 3.5 秒で戻す。'any' は次々と出るので乗せている間ずっと）
    const showing = aspect >= 0.95 && (f.mascot === 'any' || (f.mascot !== '' && f.time - mascotAt < 3.5));
    mascotDim = damp(mascotDim, showing ? 1 : 0, showing ? 4 : 1.2, dt);
    f.opacity *= 1 - 0.55 * mascotDim;

    skyAt(scrollSmooth, f);
    // 地平線: 画面に出ているフッターの割合（出ていなければ 0）。日の出の地平線と海の水平線を兼ねる
    f.horizon = Math.min(0.6, Math.max(0, (innerHeight - (footerTop - scrollY)) / innerHeight));
    f.scroll = scrollSmooth;
    if (voyageEl) leave = still ? clamp01(scrollY / (innerHeight * 0.9)) : damp(leave, clamp01(scrollY / (innerHeight * 0.9)), 6, dt);
    // 火の核の中心を画面座標（0〜1）にして、空の淡い光をその背後に置く
    f.glowAt[0] = (gx / (halfH * aspect)) * 0.5 + 0.5;
    f.glowAt[1] = (gy / halfH) * 0.5 + 0.5;
    f.mascotTo[0] = f.glowAt[0];
    f.mascotTo[1] = f.glowAt[1];
    if (voyageEl) {
      const wide = aspect >= 0.95;
      const goal = journeyAt(scrollY + innerHeight * 0.5, keys);
      travel = still ? goal : damp(travel, goal, 3.4, dt);
      const px = f.pointerOn * (f.pointer[0] / (halfH * aspect));
      const py = f.pointerOn * (f.pointer[1] / halfH);
      parallax[0] = damp(parallax[0], px, 2.5, dt);
      parallax[1] = damp(parallax[1], py, 2.5, dt);
      const fin = clamp01((f.state - SHAPES.dust) * 1.6);
      const p = f.journey;
      const footerH = f.horizon;
      const rise = !moonless ? 1 : waiting ? 0 : smooth(clamp01((now - moonFrom) / MOONRISE));
      const place = () => poseAt(travel, p, { aspect, time: f.time, wind: f.wind, px: parallax[0], py: parallax[1], horizon: f.horizon, rise });
      place();
      // Hero の海は下へ沈み、雲を抜けると高い水平線から降りてきて、最後はフッターの海へつながる
      f.horizon = Math.max(footerH, (wide ? VOYAGE.hero : VOYAGE.heroTall) * p.leaveSea, p.arriveH);
      place();
      f.sea = Math.max(p.sea, fin);
      f.moon = p.moon[2] * (1 - fin);
      f.calm = 1 - fin;
      // 雲の下では月は画面の上にいて、光の道だけが海に落ちる
      const under = travel > 5.56;
      f.glowAt[0] = lerp(under ? 0.72 : p.moon[0], f.glowAt[0], fin);
      f.glowAt[1] = lerp(under ? 1.2 : p.moon[1], f.glowAt[1], fin);
      // 宇宙へ出るほど、また月が出ていないほど（404）、空は暗い
      for (const c of [f.skyTop, f.skyBottom, f.skyGlow]) for (let k = 0; k < 3; k++) c[k] *= (1 - p.space) * (0.45 + 0.55 * rise);
      // 幅の狭い PC では Hero の本文が船の高さまで来るので、出発位置を本文の右へずらす
      const out = smooth(leave);
      f.boat[0] = boatAt(travel, wide) + (wide && width <= 1100 ? 0.085 * (1 - out) : 0);
      f.boat[1] = f.sea * f.horizon > 0.005 ? p.boatScale * (wide ? 1 : 0.62) : 0;
      // Tech は右が空いているので、左の列だけ抑えて月と雲を見せる
      f.bodyMask[0] = wide && travel > 3.7 && travel < 4.75 ? 0.62 + 0.38 * smooth(clamp01((travel - 4.4) / 0.35)) : 1;
      f.bodyMask[1] = out * (1 - fin);
      // 文字のない区間のうち、いちばん広く見えているもの
      f.gap[0] = f.gap[1] = 2;
      let best = 0;
      for (const g of gaps) {
        const top = Math.max(0, g.top - scrollY);
        const bottom = Math.min(innerHeight, g.bottom - scrollY);
        if (bottom - top > best) {
          best = bottom - top;
          f.gap[0] = bottom >= innerHeight ? -1 : 1 - bottom / innerHeight;
          f.gap[1] = top <= 0 ? 2 : 1 - top / innerHeight;
        }
      }
      f.mascotTo[0] = 0.84;
      f.mascotTo[1] = 0.52;
    }

    if (gim && !still) {
      gimCtx.state = f.state;
      gimCtx.time = f.time;
      gimCtx.center[0] = gx;
      gimCtx.center[1] = gy;
      gimCtx.scale = Math.hypot(f.model[0], f.model[1], f.model[2]);
      gimCtx.pointerOn = f.pointerOn;
      // 日の出の太陽（ワールド座標）。円盤を出すのは横長の画面だけなので、火の粉もそれに合わせる
      const sunV = f.horizon - SUN.below + f.sunrise * SUN.climb;
      const [sx, sy] = toWorld(SUN.x * width, (1 - sunV) * height);
      gimCtx.sun[0] = sx;
      gimCtx.sun[1] = sy;
      gimCtx.sun[2] = aspect >= 1 ? f.sunrise : 0;
      gim.update(dt, gimCtx, f.events, 0);
      f.sleep = gim.sleep;
    }

    renderer.render(f);
  };

  /* ループ
     - 操作の有無にかかわらず 60fps 上限（止まって見えないよう、放置しても落とさない）
     - 120Hz の画面でも 60fps を超えて描かない
     - 動きを減らす設定ではループを回さず、変化があったときに1枚だけ描く */
  let raf = 0;
  let last = performance.now();
  let lastDraw = 0;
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
    if (now - lastDraw < 15) return;
    const interval = now - lastDraw;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    lastDraw = now;
    draw(now, dt);
    // タブから戻った直後などの長い間隔は品質の判定に数えない
    if (interval < 100) adaptQuality(now, interval);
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
    travel = journeyAt(scrollY + innerHeight * 0.5, keys);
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
  addEventListener('pointerup', onUp, { passive: true });
  addEventListener('pointercancel', onCancel, { passive: true });
  addEventListener('dblclick', onDblClick);
  addEventListener('keydown', onKey);
  document.addEventListener('pointerleave', onLeave);
  ro.observe(document.body);

  const start = () => {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  // しばらく別のタブにいて戻ってきたら「おかえり」で火の核が燃え直す
  let hiddenAt = 0;
  const onVisibility = () => {
    cancelAnimationFrame(raf);
    if (document.hidden) {
      hiddenAt = performance.now();
      return;
    }
    if (still) return;
    start();
    if (gim && hiddenAt && performance.now() - hiddenAt > 5000) {
      gim.rekindle();
      notify('おかえりなさい');
    }
  };
  document.addEventListener('visibilitychange', onVisibility);
  if (!still) start();

  // 形 3 網の地球の表は描き始めてから取りに行く（取れなければ数式の球のまま）
  let alive = true;
  if (voyageEl) renderer.loadJourney(requestFrame);
  loadEarth().then((data) => {
    if (!alive || !data) return;
    renderer.setEarth(data);
    requestFrame();
  });

  return {
    kind: renderer.kind,
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener('resize', resize);
      removeEventListener('scroll', onScroll);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerdown', onDown);
      removeEventListener('pointerup', onUp);
      removeEventListener('pointercancel', onCancel);
      removeEventListener('dblclick', onDblClick);
      document.removeEventListener('ember:reignite', onReignite);
      partCleanup.forEach((fn) => fn());
      removeEventListener('keydown', onKey);
      document.removeEventListener('pointerleave', onLeave);
      gim?.destroy();
      clearTimeout(toastTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      alive = false;
      renderer.destroy();
      document.documentElement.classList.remove('has-ember');
      delete document.documentElement.dataset.stage;
      delete document.documentElement.dataset.dawn;
      delete document.documentElement.dataset.moon;
    },
  };
}
