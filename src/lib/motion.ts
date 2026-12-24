/**
 * DOM 側の演出（背面のステージ以外）。依存ライブラリなし。
 *
 * DOM 契約:
 *   .ignite             … 一字ずつ火がつく見出し。画面に入ると .is-lit を付ける
 *                         （Hero の見出しは [data-ignite-now] を付けて読み込み時に点火。
 *                         .hero__title をクリックすると点火し直し、document に ember:reignite を送る）
 *   [data-glow]         … ポインタ位置を --mx / --my（px）として書き込む（CSS の火影用）
 *   [data-flow]         … 工程リスト。スクロール量に応じて --p（0〜1）を書き込み、
 *                         子の [data-flow-step] のうち火が届いたものに .is-reached を付ける
 *   .site-header        … 最上部から離れると data-scrolled="true"、下へスクロール中は
 *                         data-hidden="true"、上へ戻ると "false"
 *
 * 要素が無い機能は黙ってスキップする。prefers-reduced-motion では
 * 点火を即座に終わらせ、工程の火は最後まで届いた状態にする。
 * スクロールに連動する処理は env.ts の onScrollFrame で1フレーム1回にまとめている。
 */

import { canHover, clamp01, onScrollFrame, reducedMotion } from '@/lib/env';

type Cleanup = () => void;

function initIgnite(cleanup: Cleanup[]): void {
  const els = Array.from(document.querySelectorAll<HTMLElement>('.ignite'));
  if (!els.length) return;
  if (reducedMotion()) {
    els.forEach((el) => el.classList.add('is-lit'));
    return;
  }
  const later = els.filter((el) => {
    if (!el.hasAttribute('data-ignite-now')) return true;
    el.classList.add('is-lit');
    return false;
  });

  const obs = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-lit');
        obs.unobserve(entry.target);
      });
    },
    { threshold: 0.2, rootMargin: '0px 0px -10% 0px' }
  );
  later.forEach((el) => obs.observe(el));
  cleanup.push(() => obs.disconnect());

  // Hero の見出しをクリックすると、もう一度一字ずつ点火する（背面のステージにも ember:reignite で知らせ、流れ星が流れる）
  const hero = document.querySelector<HTMLElement>('.hero__title');
  if (hero) {
    const relight = () => {
      const els = hero.querySelectorAll<HTMLElement>('.ignite');
      els.forEach((el) => {
        el.classList.remove('is-lit');
        el.style.setProperty('--ignite-delay', '0ms');
      });
      void hero.offsetWidth; // 1回だけレイアウトを確定させて、アニメーションを最初からやり直させる
      els.forEach((el) => el.classList.add('is-lit'));
      document.dispatchEvent(new CustomEvent('ember:reignite'));
    };
    hero.addEventListener('click', relight);
    cleanup.push(() => hero.removeEventListener('click', relight));
  }
}

/** 要素の矩形は pointerenter で1回だけ測り、書き込みは rAF で1フレーム1回に間引く */
function initGlow(cleanup: Cleanup[]): void {
  if (!canHover()) return;
  document.querySelectorAll<HTMLElement>('[data-glow]').forEach((el) => {
    let rect = el.getBoundingClientRect();
    let mx = 0;
    let my = 0;
    let raf = 0;
    const write = () => {
      raf = 0;
      el.style.setProperty('--mx', `${mx.toFixed(0)}px`);
      el.style.setProperty('--my', `${my.toFixed(0)}px`);
    };
    const enter = () => (rect = el.getBoundingClientRect());
    const move = (e: PointerEvent) => {
      mx = e.clientX - rect.left;
      my = e.clientY - rect.top;
      if (!raf) raf = requestAnimationFrame(write);
    };
    el.addEventListener('pointerenter', enter, { passive: true });
    el.addEventListener('pointermove', move, { passive: true });
    cleanup.push(() => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointermove', move);
    });
  });
}

function initFlow(cleanup: Cleanup[]): void {
  const lists = Array.from(document.querySelectorAll<HTMLElement>('[data-flow]')).map((list) => ({
    list,
    steps: Array.from(list.querySelectorAll<HTMLElement>('[data-flow-step]')),
    visible: false,
  }));
  if (!lists.length) return;

  if (reducedMotion()) {
    lists.forEach(({ list, steps }) => {
      list.style.setProperty('--p', '1');
      steps.forEach((s) => s.classList.add('is-reached'));
    });
    return;
  }

  const update = () => {
    // 画面の 60% の高さを「火の先端」とし、リストのどこまで届いたかを求める。
    // 先にすべて読み、あとでまとめて書く（読み書きが交互になると、そのたびにレイアウトが走る）
    const tip = innerHeight * 0.6;
    lists.forEach((item) => {
      if (!item.visible) return;
      const r = item.list.getBoundingClientRect();
      const p = clamp01((tip + innerHeight * 0.15 - r.top) / Math.max(1, r.height));
      const rects = item.steps.map((s) => s.getBoundingClientRect());
      // 横並び（広い画面）は進み具合で、縦並びは火の先端の高さで届いたかを決める
      const inRow = rects.length > 1 && Math.abs(rects[0].top - rects[1].top) < 2;
      const across = clamp01((innerHeight * 0.85 - r.top) / (innerHeight * 0.45));
      const reached = rects.map((b, i) => (inRow ? across > i / rects.length + 0.02 : b.top + 12 < tip + innerHeight * 0.15));
      item.list.style.setProperty('--p', (inRow ? across : p).toFixed(4));
      item.steps.forEach((s, i) => s.classList.toggle('is-reached', reached[i]));
    });
  };
  // 画面から遠いあいだは計算しない
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const item = lists.find((l) => l.list === entry.target);
        if (item) item.visible = entry.isIntersecting;
      });
      update();
    },
    { rootMargin: '50% 0px' }
  );
  lists.forEach(({ list }) => io.observe(list));

  cleanup.push(onScrollFrame(update), () => io.disconnect());
}

function initHeaderAutoHide(cleanup: Cleanup[]): void {
  const header = document.querySelector<HTMLElement>('.site-header');
  if (!header) return;
  let lastY = scrollY;
  // 値が変わったときだけ書く（毎回 dataset を書くとスタイルの再計算が走る）
  const set = (key: 'scrolled' | 'hidden', value: boolean) => {
    const v = value ? 'true' : 'false';
    if (header.dataset[key] !== v) header.dataset[key] = v;
  };
  const update = () => {
    const y = scrollY;
    set('scrolled', y > 24);
    // メニューを開いている間は隠さない
    if (header.dataset.open === 'true') {
      lastY = y;
      return;
    }
    if (Math.abs(y - lastY) < 6) return;
    set('hidden', y > lastY && y > innerHeight * 0.6);
    lastY = y;
  };
  // キーボード操作でヘッダー内にフォーカスが入ったら必ず見せる
  const onFocus = () => set('hidden', false);
  header.addEventListener('focusin', onFocus);
  cleanup.push(onScrollFrame(update), () => header.removeEventListener('focusin', onFocus));
}

export function initMotion(): { destroy(): void } {
  const cleanup: Cleanup[] = [];
  initIgnite(cleanup);
  initGlow(cleanup);
  initFlow(cleanup);
  initHeaderAutoHide(cleanup);
  return {
    destroy() {
      cleanup.forEach((fn) => fn());
      cleanup.length = 0;
    },
  };
}
