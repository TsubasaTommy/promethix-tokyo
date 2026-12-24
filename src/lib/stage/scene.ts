/**
 * ページ全体の背面に固定するステージ（夜の航海）の駆動部。描画 API に依存しない。
 *
 * 描画は webgpu.ts、使えなければ webgl2.ts（どちらも依存ライブラリなしで、同じシェーダーから同じ絵を描く）。
 * どちらも無理なら null を返し、CSS の背景だけになる。URL に ?stage=webgl2 を付けると WebGL2 版を強制できる。
 *
 * 毎フレーム、ここで次を求めて frame.ts の配列に書き、描くものの一覧と一緒に渡す:
 *   - スクロール位置 → 旅の位置（journey.ts）→ 月・地球・雲・水平線・帆船の配置と、空の色
 *   - 旅の位置 → 夜の時刻とカメラの向き → 本物の星の見え方（sky.ts）
 *   - ポインタ・クリック → 波紋・花火・星屑の線（play.ts）、海の出来事（seaside.ts）、技術のマスコット（mascots.ts）
 *   - 雲を抜けたあと → 夜明けの空・東京の街・波の立つ海（dawn.ts）。ページの最後まで読む → 日の出（[data-sunrise]）
 *   - 404 ページの悪夢（[data-moonless]。空・月・星の代わりに abyss.ts を描く）
 *
 * 負荷の設計:
 *   - どの層も状態を持たないので、見えない層は描かなければ費用がかからない
 *   - 高精細の画面では、GPU の空きを測ってから、余裕があるときだけ細かく描く（FINE）
 *   - フレーム時間の移動平均を見て QUALITY の段階（解像度・粒の割合）を上げ下げする。下げても速くならないとき
 *     （省電力モードなど、ブラウザ側で枚数が抑えられているとき）は元の画質に戻す
 *   - 描く間隔は画面の更新間隔に合わせ、毎秒 60〜90 枚に収める。放置しても落とさない
 *   - 要素の位置はリサイズ時と ResizeObserver でだけ測り、スクロール中はレイアウトを読まない
 *   - prefers-reduced-motion では時間を止め、ループも回さず、変化があったときだけ1枚描く
 */

import { canHover, clamp01, reducedMotion } from '@/lib/env';
import { createAbyss, drawRuins } from './abyss';
import { createFrame, J, linear, put, S, SUN, type Draw, type StageRenderer } from './frame';
import { at, createPose, journeyAt, journeyKeys, loadGlobe, poseAt, type JourneyKey, type Track } from './journey';
import { COUNT, seaCells, seaPer, type LayerName } from './layers';
import { createMascots } from './mascots';
import { createPlay, seaDepth } from './play';
import { BEACON_LAMP, createSeaside } from './seaside';
import { createSky, loadStars, nightClock, SUN_AZ, type StarTable } from './sky';
import { createPoints } from './sprites';

/** リンク・ボタンなど、押しても仕掛けを始めない要素 */
const INTERACTIVE = 'a,button,summary,input,textarea,select,label';

/** Hero の水平線の高さ（最初の1画面の下端からの割合）。横長・縦長 */
const HERO_SEA = [0.27, 0.36];
/**
 * 最初の海のピント（海の奥行き。水平線 0〜手前 1）。帆船に合わせておき、ページを開いた直後は手前の波から帆船へ送る。
 * ポインタを海の上に置くと、そこへ合わせ直す（帆船がぼける）
 */
const FOCUS = { boat: 0.26, start: 0.95, wait: 0.9 };
/** 灯台の方位（度。横長・縦長）と、見える度合い。雲を抜けた先の左手にあり、東へ向きを変えると左へ去る */
const BEACON_AZ = [-49, -21];
const BEACON: Track = [[5.62, 0], [5.76, 1], [6.5, 1], [6.7, 0]];
/** 灯台の光が1回りする秒数（光条は2本なので、この半分ごとに光る） */
const BEACON_TURN = 15;

/** 技術のマスコットが組み上がる位置（画面の割合） */
const MASCOT_AT: [number, number] = [0.84, 0.52];

/**
 * 帆船の横位置（画面の割合。旅の位置 v から決まる）。Hero の沖で見送り、雲を抜けると右のはるか下に灯が見え、
 * 最後の章で左から戻って朝日の前に着く
 */
const BOAT_WIDE: [number, number][] = [[0, 0.3], [1, 0.42], [1.01, 0.8], [6, 0.8], [6.4, 0.76], [6.74, 0.67], [7, SUN.x - 0.07]];
const BOAT_TALL: [number, number][] = [[0, 0.2], [1, 0.4], [1.01, 0.76], [6, 0.76], [6.74, 0.66], [7, 0.4]];

/** 夜明け: 空に重ねる度合い、太陽の高さ（度。日の出の前まで）、太陽の高さに応じた露出（自然対数） */
const DAWNING: Track = [[6.42, 0], [6.6, 1]];
const SUN_EL: Track = [[6.4, -14], [6.6, -9.5], [6.8, -6.5], [7, -3.4]];
const EXPOSURE: Track = [[-14, 9.4], [-9.5, 8.0], [-6.5, 6.4], [-3.4, 5.1], [-1, 3.6], [1, 2.25], [2.7, 1.62]];
/** 流れ星がひとりでに流れなくなる度合い（空が明るむ） */
const NIGHT_ENDS: Track = [[6.6, 0], [6.8, 1]];
/** 東京の街: 方位（度。横長の画面）と、近づくにつれた大きさ */
const CITY_AZ = 22;
const CITY_SCALE: Track = [[6.2, 0], [6.4, 0.45], [6.8, 1.35], [7, 1.05]];
/** 街の明かり。船が近づくにつれて灯ってゆく */
const CITY_LIGHT: Track = [[6.4, 0.3], [6.58, 0.45], [6.76, 1]];

/** スクロール位置（0〜1）に対応する空の色。上端・下端・地平の光 */
const SKY = (
  [
    [0.0, '#040a18', '#13283f', '#20384c'],
    [0.5, '#050b1c', '#0f2138', '#182d42'],
    [0.82, '#060d22', '#12253f', '#1c2c44'],
    [0.93, '#070e24', '#14253f', '#20304a'],
    [1.0, '#070e24', '#14253f', '#20304a'],
  ] as const
).map(([at, ...colors]) => ({ at, colors: colors.map(linear) }));

/**
 * 描画品質の段階。フレーム時間を測って自動で上げ下げする。
 * scale … CSS ピクセルに対する描画解像度 / count … 描く粒の割合（乱数の並びなので、先頭から n 個で偏らない）
 */
const QUALITY = [
  { scale: 1.0, count: 1.0 },
  { scale: 0.8, count: 1.0 },
  { scale: 0.66, count: 0.7 },
  { scale: 0.5, count: 0.45 },
];

/**
 * 高精細の画面で細かく描くときの上限。
 * ratio … CSS ピクセルあたりの描画ピクセル（PC・スマホ幅）/ pixels … 全体の画素数 /
 * ready … 1枚を描き終えるまでがこのミリ秒より短ければ試す / limit … 試して測り直し、これを超えたら戻す
 */
const FINE = { ratio: [1.5, 2], pixels: 3.4e6, ready: 5, limit: 9 };

export interface StageHandle {
  readonly kind: StageRenderer['kind'];
  destroy(): void;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const damp = (x: number, y: number, k: number, dt: number) => lerp(x, y, 1 - Math.exp(-k * dt));
const smooth = (t: number) => t * t * (3 - 2 * t);
/** [位置, 値] の折れ線 */
function along(path: [number, number][], p: number): number {
  let i = 0;
  while (i < path.length - 2 && p > path[i + 1][0]) i++;
  const [p0, x0] = path[i];
  const [p1, x1] = path[i + 1];
  return lerp(x0, x1, clamp01((p - p0) / (p1 - p0)));
}
/** 空の色を補間し、dark を掛けて out（上端・下端・地平の光）に書く */
function skyColors(p: number, dark: number, out: [number, number, number][]): void {
  let i = 0;
  while (i < SKY.length - 2 && p > SKY[i + 1].at) i++;
  const [a, b] = [SKY[i], SKY[i + 1]];
  const t = clamp01((p - a.at) / (b.at - a.at));
  out.forEach((c, k) => {
    for (let n = 0; n < 3; n++) c[n] = lerp(a.colors[k][n], b.colors[k][n], t) * dark;
  });
}

async function createRenderer(canvas: HTMLCanvasElement, small: boolean, nightmare: boolean, onLost: () => void): Promise<StageRenderer | null> {
  const force = new URLSearchParams(location.search).get('stage');
  if (force !== 'webgl2' && 'gpu' in navigator) {
    try {
      const { createWebGPU } = await import('./webgpu');
      const r = await createWebGPU(canvas, small, nightmare, onLost);
      if (r) return r;
    } catch (e) {
      console.warn('[stage] WebGPU を使えないため WebGL2 で描きます', e);
    }
  }
  const { createWebGL2 } = await import('./webgl2');
  return createWebGL2(canvas, small, nightmare, onLost);
}

export async function initStage(canvas: HTMLCanvasElement): Promise<StageHandle | null> {
  const still = reducedMotion();
  const small = matchMedia('(max-width: 760px)').matches;
  const html = document.documentElement;
  /** 404 ページ。空と月の代わりに、霧に沈んだ街（abyss.ts）を描く */
  const nightmare = !!document.querySelector('[data-moonless]');

  // 絵の素材は、描画の準備と並行して取りに行く
  const moonImage = loadGlobe('moon');
  const starTable = nightmare ? null : loadStars();

  let lost = () => {};
  const renderer = await createRenderer(canvas, small, nightmare, () => lost()).catch(() => null);
  if (!renderer) return null;

  const frame = createFrame();
  const pose = createPose();
  const sky = createSky(frame);
  const cleanup: (() => void)[] = [];
  const listen = <K extends keyof WindowEventMap>(name: K, fn: (e: WindowEventMap[K]) => void) => {
    addEventListener(name, fn, { passive: true });
    cleanup.push(() => removeEventListener(name, fn));
  };

  /* 画面に短い知らせを出す（Base.astro の [data-stage-toast]。role="status" なので読み上げにも届く） */
  const toast = document.querySelector<HTMLElement>('[data-stage-toast]');
  let toastTimer = 0;
  const notify = (message: string) => {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-on'), 4200);
  };
  cleanup.push(() => clearTimeout(toastTimer));

  const play = createPlay(frame, notify);
  const points = createPoints((data) => renderer.setData('points', data));
  const seaside = createSeaside((image) => renderer.setImage('atlas', image), play.splash, nightmare);
  const mascots = createMascots(points);
  cleanup.push(() => play.destroy(), () => seaside.destroy());

  /* ── 404 ページ: 月の出ていない海から始め、押すかキー入力で赤い月を起こす（<html data-moon> = below → up） ── */
  const abyss = nightmare ? createAbyss(still) : null;
  if (abyss) renderer.setImage('earth', drawRuins(small));
  if (abyss?.asleep) html.dataset.moon = 'below';
  const raiseMoon = () => {
    abyss?.wake();
    html.dataset.moon = 'up';
  };

  /* ── 大きさと品質。canvas は高さ 100lvh なので、スマホのアドレスバーが動いても作り直さない ── */
  let width = 0;
  let height = 0;
  let aspect = 1;
  let ratio = 1;
  let level = 0;
  let fine = false;
  const fineRatio = () => Math.min(devicePixelRatio || 1, FINE.ratio[small ? 1 : 0], Math.sqrt(FINE.pixels / (width * height)));
  const applyQuality = () => {
    ratio = fine && level === 0 ? fineRatio() : Math.min(devicePixelRatio || 1, 1) * QUALITY[level].scale;
    renderer.resize(width, height, ratio);
  };

  /* ── 文書の中の位置。リサイズとレイアウトの変化のときだけ測る ── */
  const journeyEls = Array.from(document.querySelectorAll<HTMLElement>('[data-journey]'));
  const gapEls = Array.from(document.querySelectorAll<HTMLElement>('[data-interlude]'));
  const heroEl = document.querySelector<HTMLElement>('.hero');
  const footerEl = document.querySelector<HTMLElement>('.site-footer');
  const sunriseEl = document.querySelector<HTMLElement>('[data-sunrise]');
  const label = document.querySelector<HTMLElement>('[data-star-name]');
  /** 星座の名前を重ねたくない文字（空が見える所にあるもの） */
  const textEls = Array.from(
    document.querySelectorAll<HTMLElement>(':is(.hero, [data-interlude], [data-sunrise], .site-footer) :is(h1, h2, p, a, button)'),
  );
  interface Span { top: number; bottom: number; left: number; right: number }
  let keys: JourneyKey[] = [];
  let gaps: Span[] = [];
  let texts: Span[] = [];
  let pageHeight = 1;
  let firstView = 1;
  let footerTop = Infinity;
  /** 最後の章（日の出のある章）と、その1つ前の章の上端 */
  let finaleSpan: [number, number] | null = null;
  const measure = () => {
    const span = (el: HTMLElement): Span => {
      const r = el.getBoundingClientRect();
      return { top: r.top + scrollY, bottom: r.bottom + scrollY, left: r.left, right: r.right };
    };
    const spans = journeyEls.map((el) => ({ ...span(el), v: Number(el.dataset.journey) }));
    keys = journeyKeys(spans, height);
    gaps = gapEls.map(span);
    texts = label ? textEls.map(span) : [];
    pageHeight = html.scrollHeight;
    firstView = Math.min(heroEl?.offsetHeight ?? height, height);
    footerTop = footerEl ? span(footerEl).top : Infinity;
    const last = sunriseEl ? journeyEls.indexOf(sunriseEl) : -1;
    finaleSpan = last > 0 ? [spans[last - 1].top, spans[last].top] : null;
    requestFrame();
  };
  const resize = () => {
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    if (w !== width || h !== height) {
      [width, height, aspect] = [w, h, w / h];
      applyQuality();
    }
    measure();
  };
  // FAQ の開閉やフォントの読み込みで本文の高さが変わったときも測り直す
  const ro = new ResizeObserver(measure);
  cleanup.push(() => ro.disconnect());

  /* ── 入力 ── */
  /** ポインタの位置（画面の割合。左下が 0,0）・画面上にあるか・速さ */
  const pointer = { x: 0.5, y: 0.5, on: 0, goal: 0, speed: 0, at: 0, open: false, moved: 0 };
  const toInput = (e: PointerEvent) => ({ x: e.clientX / width, y: 1 - e.clientY / height, clientX: e.clientX, clientY: e.clientY, mouse: e.pointerType === 'mouse' });
  const element = (e: Event) => (e.target instanceof Element ? e.target : null);
  listen('pointermove', (e) => {
    const p = toInput(e);
    pointer.moved += Math.hypot((p.x - pointer.x) * width, (p.y - pointer.y) * height);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.goal = e.pointerType === 'touch' ? 0.6 : 1;
    pointer.at = performance.now();
    pointer.open = p.mouse && !element(e)?.closest(`${INTERACTIVE},p,h1,h2,h3,h4,li,dt,dd`);
    if (!still) play.move(p);
    requestFrame();
  });
  listen('pointerdown', (e) => {
    if (e.button !== 0) return;
    const target = element(e);
    const interactive = !!target?.closest(INTERACTIVE);
    if (abyss) {
      if (interactive || still) return;
      const p = toInput(e);
      if (abyss.asleep) raiseMoon();
      else if (p.y < frame[S.sea * 4]) play.splash(p.x, p.y, 1.6);
      else abyss.poke(p.x, p.y);
      return;
    }
    if (!still) play.down(toInput(e), target, interactive);
  });
  listen('pointerup', () => play.up());
  listen('pointercancel', () => play.cancel());
  listen('dblclick', (e) => {
    if (!still && !abyss && !element(e)?.closest(INTERACTIVE)) play.shower(element(e));
  });
  // 穴へ落ちる演出（src/lib/plunge.ts）に、いまの穴の場所を CSS ピクセルで教える
  const tellHole = (e: Event) => {
    if (abyss?.open) Object.assign((e as CustomEvent).detail, { x: frame[S.abyss * 4] * innerWidth, y: (1 - frame[S.abyss * 4 + 1]) * innerHeight, r: frame[S.abyss * 4 + 2] * innerHeight });
  };
  addEventListener('stage:hole', tellHole);
  cleanup.push(() => removeEventListener('stage:hole', tellHole));
  // ゲームを始めた（true）/ 戻ってきた（false）
  const onSail = (e: Event) => abyss?.sail((e as CustomEvent<boolean>).detail);
  addEventListener('stage:sail', onSail);
  cleanup.push(() => removeEventListener('stage:sail', onSail));
  listen('scroll', () => requestFrame());
  listen('resize', resize);
  listen('keydown', (e) => {
    if (abyss?.asleep && !['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) raiseMoon();
  });
  const onLeave = () => (pointer.goal = 0);
  document.addEventListener('pointerleave', onLeave);
  cleanup.push(() => document.removeEventListener('pointerleave', onLeave));
  // 見出しの点火し直し（motion.ts が知らせる）
  const onReignite = () => !still && play.greet();
  document.addEventListener('ember:reignite', onReignite);
  cleanup.push(() => document.removeEventListener('ember:reignite', onReignite));

  /* Tech の技術名（[data-mascot]）に触れると、右の空に形が組み上がる（マウスのときだけ） */
  const mascot = { key: '', from: [0, 0] as [number, number] };
  const mascotEls = !still && canHover() ? Array.from(document.querySelectorAll<HTMLElement>('[data-mascot]')) : [];
  let mascotsReady = !mascotEls.length;
  for (const el of mascotEls) {
    const enter = () => {
      const r = el.getBoundingClientRect();
      mascot.key = el.dataset.mascot ?? '';
      mascot.from = [(r.left + r.width / 2) / width, 1 - (r.top + r.height / 2) / height];
    };
    const leave = () => {
      if (mascot.key === el.dataset.mascot) mascot.key = '';
    };
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    cleanup.push(() => {
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
    });
  }

  /* ── 素材 ── */
  let images = 0;
  let stars: StarTable | null = null;
  const useGlobe = (name: 'moon' | 'earth', bit: number, image: ImageBitmap | null) => {
    if (!alive || !image) return;
    renderer.setImage(name, image);
    image.close();
    images |= bit;
    requestFrame();
  };
  let earthAsked = false;
  const askEarth = () => {
    if (earthAsked) return;
    earthAsked = true;
    void loadGlobe('earth').then((image) => useGlobe('earth', 2, image));
  };

  /* ── 星座の名前（Base.astro の [data-star-name]）。指した星座の線が灯り、名前が添えられる ── */
  const pick = { index: -1, level: 0, w: 0, h: 0, move: '' };
  /** 名前をポインタの右下・左下・右上・左上の順に試し、画面に収まって本文の文字に重ならない所へ置く */
  const placeName = (el: HTMLElement): boolean => {
    const { w, h } = pick;
    const [x, y] = [pointer.x * width, (1 - pointer.y) * height];
    for (const [l, t] of [[x + 26, y + 16], [x - 26 - w, y + 16], [x + 26, y - 16 - h], [x - 26 - w, y - 16 - h]]) {
      // 左端は時刻、上端はヘッダーのぶんを空ける
      if (l < 64 || l + w > width - 12 || t < 76 || t + h > height - 12) continue;
      const top = t + scrollY;
      if (texts.some((s) => l < s.right + 8 && l + w > s.left - 8 && top < s.bottom + 6 && top + h > s.top - 6)) continue;
      const move = `translate(${l.toFixed(1)}px, ${t.toFixed(1)}px)`;
      if (move !== pick.move) el.style.transform = pick.move = move;
      return true;
    }
    return false;
  };
  const pickFigure = (dt: number, canSee: boolean, horizon: number) => {
    const hit = stars && canSee ? sky.figureAt(stars, pointer.x, pointer.y, horizon) : null;
    const same = hit?.index === pick.index;
    pick.level = damp(pick.level, hit && same ? 1 : 0, same ? 5 : 9, dt);
    if (hit && !same && pick.level < 0.06) {
      pick.index = hit.index;
      if (label) {
        label.textContent = hit.name;
        [pick.w, pick.h] = [label.offsetWidth, label.offsetHeight];
      }
    }
    label?.classList.toggle('is-on', !!hit && same && pick.level > 0.1 && placeName(label));
    put(frame, S.pick, pick.index, pick.level, canSee ? 1 : 0, 0);
  };

  /* ── 旅の時刻（Base.astro の [data-night-clock]。旅のあるページだけ） ── */
  const clock = document.querySelector('[data-voyage]') && document.querySelector<HTMLElement>('[data-night-clock]');
  let shown = '';
  const showClock = () => {
    if (!clock) return;
    // 突入の炎の間は、通信が途切れたように消える
    clock.classList.toggle('is-on', frame[J.fx * 4] < 0.3);
    const now = nightClock(travel, sunrise);
    if (now !== shown) clock.textContent = shown = now;
  };

  /* ── 1枚ぶんの値を進めて描く ── */
  let time = 0;
  let travel = 0;
  let scrollSmooth = 0;
  let leave = 0;
  let finale = 0;
  let sunrise = 0;
  let focus = still ? FOCUS.boat : FOCUS.start;
  let wind = 0;
  let scrollVel = 0;
  let lastScrollY = scrollY;
  const parallax: [number, number] = [0, 0];
  const colors: [number, number, number][] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const draws: Draw[] = [];

  const draw = (now: number, dt: number) => {
    const y = scrollY;
    const wide = aspect >= 0.95;
    const scrollMax = Math.max(1, pageHeight - innerHeight);
    const scrollP = clamp01(y / scrollMax);
    const goal = journeyAt(y + height * 0.5, keys);
    // 最後の章へ移る度合い（1つ前の章の後半から始まる）
    const [from, to] = finaleSpan ?? [0, 0];
    const finaleGoal = finaleSpan ? clamp01(((y + height * 0.55 - from) / Math.max(1, to - from) - 0.5) / 0.5) : 0;
    const atEnd = !!sunriseEl && y >= scrollMax - 8 && finaleGoal > 0.7;
    if (still) {
      travel = goal;
      scrollSmooth = scrollP;
      leave = clamp01(y / (height * 0.9));
      finale = finaleGoal;
      sunrise = atEnd ? 1 : 0;
    } else {
      time += dt;
      travel = damp(travel, goal, 3.4, dt);
      scrollSmooth = damp(scrollSmooth, scrollP, 4, dt);
      leave = damp(leave, clamp01(y / (height * 0.9)), 6, dt);
      finale = damp(finale, finaleGoal, 3.2, dt);
      sunrise = damp(sunrise, atEnd ? 1 : 0, atEnd ? 0.7 : 2.5, dt);
      if (dt > 0) {
        // スクロールの速さ（画面の高さ / 秒）を風にする
        scrollVel = damp(scrollVel, Math.max(-6, Math.min(6, (y - lastScrollY) / height / dt)), 6, dt);
        wind = Math.max(-5, Math.min(5, scrollVel * 1.8));
        pointer.speed = damp(pointer.speed, Math.min(1, pointer.moved / dt / 1500), 10, dt);
        pointer.moved = 0;
      }
      lastScrollY = y;
      if (now - pointer.at > 2400) pointer.goal = 0;
      pointer.on = damp(pointer.on, pointer.goal, 5, dt);
      parallax[0] = damp(parallax[0], pointer.on * (pointer.x * 2 - 1), 2.5, dt);
      parallax[1] = damp(parallax[1], pointer.on * (pointer.y * 2 - 1), 2.5, dt);
    }
    // 空が明るくなったら <html data-dawn>（左の余白の時刻を明るい色に切り替える）
    const dawn = sunrise > 0.45;
    if (dawn !== ('dawn' in html.dataset)) html.toggleAttribute('data-dawn', dawn);

    const fin = clamp01(finale * 1.6);

    /* 配置: Hero の海は下へ沈み、雲を抜けると高い水平線から降りてきて、最後はフッターの海へつながる */
    const footerH = Math.min(0.6, Math.max(0, 1 - (footerTop - y) / height));
    const heroSea = 1 - ((1 - HERO_SEA[wide ? 0 : 1]) * firstView) / height;
    const place = (horizon: number) => {
      poseAt(travel, pose, frame, { aspect, time, wind, px: parallax[0], py: parallax[1], horizon, height: height * ratio, ready: images });
      return Math.max(footerH, heroSea * pose.leaveSea, pose.arriveH);
    };
    const horizon = place(footerH);
    place(horizon);
    const sea = Math.max(pose.sea, fin);
    const under = travel > 5.56;
    const lightX = under ? 0.72 : pose.moon[0];
    const lightY = under ? 1.2 : pose.moon[1];
    const out = smooth(leave);
    // 幅の狭い PC では Hero の本文が船の高さまで来るので、出発位置を本文の右へずらす
    const boatX = along(wide ? BOAT_WIDE : BOAT_TALL, travel) + (wide && width <= 1100 ? 0.085 * (1 - out) : 0);
    const boatScale = sea * horizon > 0.005 ? pose.boatScale * (wide ? 1 : 0.62) : 0;

    /* 文字の裏の抑え。Tech は右が空いているので、左の列だけ抑えて月と雲を見せる */
    const bodyRight = wide && travel > 3.7 && travel < 4.75 ? 0.62 + 0.38 * smooth(clamp01((travel - 4.4) / 0.35)) : 1;
    const bodyMask = out * (1 - fin);
    // 文字のない区間のうち、いちばん広く見えているもの
    const gap = [2, 2];
    let best = 0;
    for (const g of gaps) {
      const top = Math.max(0, g.top - y);
      const bottom = Math.min(height, g.bottom - y);
      if (bottom - top > best) {
        best = bottom - top;
        gap[0] = bottom >= height ? -1 : 1 - bottom / height;
        gap[1] = top <= 0 ? 2 : 1 - top / height;
      }
    }

    /* 値を並べる。宇宙へ出るほど、空は暗い */
    skyColors(scrollSmooth, 1 - pose.space, colors);
    const omen = abyss?.update({ dt, time, aspect, height, horizon, pointer }, frame);
    if (abyss?.open && !html.dataset.hole) html.dataset.hole = 'open';
    put(frame, S.view, width, height, time, aspect);
    put(frame, S.ptr, pointer.x, pointer.y, pointer.on, pointer.speed * pointer.on);
    // 縦長の画面では本文が海の上に乗るので、光の道を水平線の近くだけに落とす
    if (omen) put(frame, S.moon, omen.x, omen.y, omen.light, wide ? 1.1 : 3.6);
    else put(frame, S.moon, lightX, lightY, pose.moon[2] * (1 - fin) * (1 + play.flash * 0.7), under ? (wide ? 3 : 24) : wide ? 0.9 : 3.6);
    if (!still && time > FOCUS.wait) {
      const touching = pointer.on > 0.3 && pointer.y < horizon * 0.8;
      focus = damp(focus, touching ? Math.min(0.92, seaDepth(pointer.y, horizon)) : FOCUS.boat, touching ? 2.2 : 1.7, dt);
    }
    const ship: [number, number, number?, number?] = omen ? omen.boat : [boatX, boatScale];
    const [shipX, shipScale] = ship;
    put(frame, S.boat, shipX, shipScale > 0 ? 1 : 0, sea, travel > 5 ? 0 : focus);
    put(frame, S.top, ...colors[0], omen ? 1 + omen.red : 0);
    put(frame, S.bottom, ...colors[1], wind);
    put(frame, S.glow, ...colors[2], scrollSmooth);
    put(frame, S.light, lightX, lightY, 1, 0);
    put(frame, S.body, bodyRight, bodyMask, gap[0], gap[1]);
    sky.update(travel, { aspect, horizon, sunrise, px: parallax[0], py: parallax[1], light: 1 });
    const day = at(DAWNING, travel) * sea;
    const elevation = lerp(at(SUN_EL, travel), SUN.up, sunrise);
    const sunX = sky.bearing(SUN_AZ);
    put(frame, S.sea, horizon, sunrise, sunX, horizon + Math.tan((elevation * Math.PI) / 180) * frame[S.right * 4 + 3]);
    put(frame, S.dawn, day, sky.turnTo(SUN_AZ), (elevation * Math.PI) / 180, Math.exp(at(EXPOSURE, elevation)));
    const cityX = wide ? sky.bearing(CITY_AZ) : 0.5 + (sky.bearing(CITY_AZ) - 0.5) * 0.36;
    put(frame, S.city, cityX, at(CITY_SCALE, travel) * (wide ? 1 : 0.62) * (travel > 6.2 ? 1 : 0), at(CITY_LIGHT, travel) * (1 - sunrise * 0.72), 0);
    const beaconX = sky.bearing(BEACON_AZ[wide ? 0 : 1]);
    const beacon = horizon > 0.02 && beaconX > -0.1 && beaconX < 1.1 ? at(BEACON, travel) * sea * (1 - fin) : 0;
    put(frame, S.beam, beaconX, still ? 1.1 : (time / BEACON_TURN) * Math.PI * 2, beacon, horizon + (BEACON_LAMP * (wide ? 1 : 0.7)) / height);
    const clear = !abyss && pointer.open && (bodyMask < 0.5 || (pointer.y > gap[0] && pointer.y < gap[1]));
    pickFigure(dt, clear && pointer.on > 0.3 && sunrise < 0.3, horizon);

    /* 描くものを、奥から順に並べる */
    draws.length = 0;
    const share = QUALITY[level].count;
    const add = (layer: LayerName, count: number) => {
      if (count > 0) draws.push({ layer, count });
    };
    const many = (layer: keyof typeof COUNT) => add(layer, Math.round(COUNT[layer][small ? 1 : 0] * share));
    const starry = !abyss && frame[S.light * 4 + 2] > 0.01;
    const air = travel < 0.7 || travel > 5.8;
    const acts = still ? { meteors: 0, fireworks: 0, trail: 0 } : play.update({ width, height, time, dt, horizon, sea, air, sunrise: Math.max(sunrise, at(NIGHT_ENDS, travel)) });
    add(abyss ? 'abyss' : 'sky', 1);
    if (day > 0.003) add('dawn', 1);
    if (starry) many('band');
    if (starry) many('dust');
    if (stars && starry && sunrise < 0.98) {
      if (frame[S.ahead * 4 + 3] > 0.01 || pick.level > 0.01) add('figures', stars.lines);
      draws.push({ layer: 'stars', count: stars.stars, first: 1 });
    }
    if (!abyss) {
      add('meteors', acts.meteors);
      if (pose.active) add('globes', 1);
      add('fireworks', acts.fireworks);
      add('trail', acts.trail);
    }
    // 最初の海は点描、旅の終わりの海は立体の波。見え方を変えて、最後の海を見せ場にする
    if (horizon > 0.002 && sea > 0.004) add(travel > 5 ? 'ocean' : 'sea', travel > 5 ? 1 : seaCells(small) * Math.max(1, Math.round(seaPer(small) * share)));
    // 404 の影の気配。半分あまりは体のうしろに、残りと灯の光は手前に描く
    const haunt = abyss && !still ? Math.round(COUNT.aura[small ? 1 : 0] * share) : 0, behind = Math.round(haunt * 0.6);
    if (haunt) draws.push({ layer: 'aura', count: behind, first: 2 });
    seaside.update({ width, height, time, dt, still, horizon, sunrise, ending: travel > 5, sea, boat: ship, beacon: [beaconX, beacon] }, frame, draws);
    if (haunt) draws.push({ layer: 'aura', count: 2 }, { layer: 'aura', count: haunt - behind, first: 2 + behind });
    if (mascotEls.length) mascots.update({ width, height, dt, key: mascot.key, from: mascot.from, to: MASCOT_AT }, frame, draws);
    renderer.render(frame, draws, day > 0.003 ? 'dawnSky' : pose.clouds ? 'clouds' : null);
    showClock();

    // 先に使う絵を、近づいてから用意する
    if (travel > 0.35) askEarth();
    if (!mascotsReady && travel > 2.4) {
      mascotsReady = true;
      void mascots.prepare();
    }
  };

  /* ── ループ ── */
  let raf = 0;
  let last = performance.now();
  let tick = last;
  let lastDraw = 0;
  /** 画面の更新何回につき1枚描くか。更新が 120Hz なら 2 回に 1 枚 */
  let every = 1;
  let skipped = 0;
  const intervals: number[] = [];
  const pace = (delta: number) => {
    intervals.push(delta);
    if (intervals.length < 30) return;
    // 負荷で間延びした分に引きずられないよう、短いほうから数えて決める（60Hz より遅い画面はないとみなす）
    const refresh = Math.min(17, Math.max(3, intervals.sort((a, b) => a - b)[7]));
    every = Math.max(1, Math.floor(16.9 / refresh + 0.2));
    intervals.length = 0;
  };

  // 測ったフレーム時間で品質の段階を上げ下げする（上げるときは慎重に、ばたつかないように）
  let ema = 16.7;
  let slowSince = 0;
  let fastSince = 0;
  let trial: { at: number; before: number } | null = null;
  let holdUntil = 0;
  /* GPU の空きを 24 枚ぶん測り、余裕があれば細かく描く。細かくしたあとにもう一度測って、重ければ戻す */
  let probing = renderer.probe ? 1 : 0;
  let probeFrom = performance.now() + 2500;
  let costs: number[] = [];
  const setFine = (on: boolean, now: number) => {
    fine = on;
    costs = [];
    probeFrom = now + 400;
    applyQuality();
  };
  const measuring = (now: number) => probing > 0 && now > probeFrom && level === 0 && costs.length < 24 && fineRatio() >= 1.2;
  const tryFine = (now: number) => {
    if (costs.length < 24) return;
    const cost = costs.sort((a, b) => a - b)[12];
    if (probing === 1 && cost < FINE.ready && ema < 18) {
      probing = 2;
      setFine(true, now);
    } else {
      if (fine && cost > FINE.limit) setFine(false, now);
      probing = 0;
      costs = [];
    }
  };
  const adaptQuality = (now: number, interval: number) => {
    ema = lerp(ema, interval, 0.08);
    if (fine && ema > 21) {
      probing = 0;
      setFine(false, now);
      return;
    }
    tryFine(now);
    if (trial && now - trial.at > 1500) {
      // 下げても速くならないなら、重さのせいではない（省電力モードなど）。元に戻して、しばらく触らない
      if (ema > trial.before * 0.92 && level > 0) {
        level--;
        holdUntil = now + 30000;
        applyQuality();
      }
      trial = null;
    }
    if (ema > 21 && level < QUALITY.length - 1) {
      fastSince = 0;
      slowSince ||= now;
      if (now - slowSince > 1200 && now > holdUntil && !trial) {
        trial = { at: now, before: ema };
        level++;
        slowSince = 0;
        applyQuality();
      }
    } else if (ema < 17.5 && level > 0) {
      slowSince = 0;
      fastSince ||= now;
      if (now - fastSince > 8000) {
        level--;
        fastSince = 0;
        applyQuality();
      }
    } else {
      slowSince = 0;
      fastSince = 0;
    }
  };

  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    if (now - tick < 100) pace(now - tick);
    tick = now;
    if (++skipped < every) return;
    skipped = 0;
    const interval = now - lastDraw;
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    lastDraw = now;
    // 大きさを変えると canvas は空になるので、描く前に判定する。タブから戻った直後などの長い間隔は数えない
    if (interval < 100) adaptQuality(now, interval);
    draw(now, dt);
    if (measuring(now)) void renderer.probe?.().then((ms) => costs.push(ms));
  };
  const start = () => {
    last = tick = performance.now();
    raf = requestAnimationFrame(loop);
  };

  // 動きを減らす設定用: 次のフレームで1回だけ描く
  let pending = false;
  let alive = true;
  function requestFrame() {
    if (!still || pending || !alive) return;
    pending = true;
    requestAnimationFrame((now) => {
      pending = false;
      if (alive) draw(now, 0);
    });
  }

  const destroy = () => {
    if (!alive) return;
    alive = false;
    cancelAnimationFrame(raf);
    cleanup.forEach((fn) => fn());
    renderer.destroy();
    html.classList.remove('has-ember');
    for (const key of ['stage', 'dawn', 'moon', 'hole'] as const) delete html.dataset[key];
  };
  // GPU との接続が切れたら、CSS の背景に戻す
  lost = destroy;

  try {
    resize();
    // 途中から読み込んだとき（再読み込み・アンカー付き URL）は、いまの位置から始める
    travel = journeyAt(scrollY + height * 0.5, keys);
    scrollSmooth = clamp01(scrollY / Math.max(1, pageHeight - innerHeight));
    leave = clamp01(scrollY / (height * 0.9));
    draw(performance.now(), 0);
  } catch (e) {
    console.warn('[stage] 描けませんでした', e);
    destroy();
    return null;
  }
  html.classList.add('has-ember');
  html.dataset.stage = renderer.kind;
  ro.observe(document.body);

  // 動きを減らす設定では、層がそろったところで描き直す
  void renderer.ready.then(requestFrame);
  void moonImage.then((image) => useGlobe('moon', 1, image));
  void starTable?.then((table) => {
    if (!alive || !table) return;
    stars = table;
    renderer.setData('stars', table.data);
    requestFrame();
  });

  // 上に重なる画面（src/lib/depths/）が開いている間は、描くのを休む
  let resting = !!document.querySelector('dialog[open]');
  const onRest = (e: Event) => {
    resting = (e as CustomEvent<boolean>).detail;
    cancelAnimationFrame(raf);
    if (!resting && !still) start();
  };
  addEventListener('stage:rest', onRest);
  cleanup.push(() => removeEventListener('stage:rest', onRest));

  let hiddenAt = 0;
  const onVisibility = () => {
    if (resting) return;
    cancelAnimationFrame(raf);
    if (document.hidden) {
      hiddenAt = performance.now();
      return;
    }
    if (still) return;
    start();
    // しばらく別のタブにいて戻ってきたら、流れ星で迎える
    if (hiddenAt && performance.now() - hiddenAt > 5000) {
      play.greet();
      notify(abyss ? 'ずっと、見ていました。' : 'おかえりなさい');
    }
  };
  document.addEventListener('visibilitychange', onVisibility);
  cleanup.push(() => document.removeEventListener('visibilitychange', onVisibility));
  if (!still && !resting) start();

  return { kind: renderer.kind, destroy };
}
