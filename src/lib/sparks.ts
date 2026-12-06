/**
 * DOM の小さな火の粉（背面のステージとは別。Web Animations API で transform と opacity だけを動かす）。
 *
 *   - 見出しやボタンにマウスを乗せると、ポインタの位置から火の粉が立ちのぼる（マウスのときだけ）
 *   - メールをコピーできたら（ember:copied）、ボタンから火花が弾ける
 *   - 数字のカウントアップが終わったら（ember:counted）、数字から火花が散る
 *   - FAQ の質問を開いたら、開いた質問の印から火の粉が舞う
 * 動きを減らす設定では何も出さない。要素は使い回し、同時に最大 MAX 個。本文を読む邪魔にならないよう小さく短く消える。
 */

import { canHover, reducedMotion } from '@/lib/env';

/** マウスを乗せると火の粉が出る要素 */
const SELECTOR = '.ignite, h2, h3, .statement, .btn';
const MAX = 60;

export function initSparks(): () => void {
  if (reducedMotion() || typeof Element.prototype.animate !== 'function') return () => {};

  const layer = document.createElement('div');
  layer.className = 'sparks';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);

  const free: HTMLElement[] = [];
  let live = 0;

  /** (x, y) から (dx, dy) だけ飛んで消える火の粉を1つ */
  const emit = (x: number, y: number, dx: number, dy: number, duration: number, size = 0.6 + Math.random() * 0.8) => {
    if (live >= MAX) return;
    const el = free.pop() ?? layer.appendChild(document.createElement('span'));
    live++;
    const anim = el.animate(
      [
        { transform: `translate(${x}px, ${y}px) scale(${size})`, opacity: 1 },
        { transform: `translate(${x + dx * 0.45}px, ${y + dy * 0.55}px) scale(${size * 0.8})`, opacity: 0.85, offset: 0.45 },
        { transform: `translate(${x + dx}px, ${y + dy}px) scale(0.15)`, opacity: 0 },
      ],
      { duration, easing: 'cubic-bezier(.2,.6,.3,1)' }
    );
    anim.onfinish = () => {
      live--;
      free.push(el);
    };
  };
  /** 立ちのぼる火の粉 */
  const rise = (x: number, y: number) => emit(x, y, (Math.random() - 0.5) * 36, -(34 + Math.random() * 46), 700 + Math.random() * 600);
  /** 点から四方へ弾ける火花（少し上向き） */
  const burst = (x: number, y: number, n: number, reach: number) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = reach * (0.5 + Math.random() * 0.6);
      emit(x, y, Math.cos(a) * r, Math.sin(a) * r * 0.8 - reach * 0.35, 600 + Math.random() * 600, 0.7 + Math.random() * 0.9);
    }
  };
  const centerOf = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r };
  };

  const cleanup: (() => void)[] = [];
  const on = <K extends keyof DocumentEventMap>(type: K, fn: (e: DocumentEventMap[K]) => void, capture = false) => {
    document.addEventListener(type, fn, capture);
    cleanup.push(() => document.removeEventListener(type, fn, capture));
  };

  if (canHover()) {
    let last = 0;
    on('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      // 間引きを先に見て、要素の探索は 70ms に1回だけにする
      const now = performance.now();
      if (now - last < 70) return;
      const t = e.target instanceof Element ? e.target.closest(SELECTOR) : null;
      if (!t) return;
      last = now;
      rise(e.clientX + (Math.random() - 0.5) * 14, e.clientY - 4);
      if (Math.random() < 0.5) rise(e.clientX + (Math.random() - 0.5) * 14, e.clientY);
    });
  }

  on('ember:copied' as keyof DocumentEventMap, (e) => {
    const el = (e as CustomEvent<Element>).detail;
    if (!el) return;
    const { x, y, r } = centerOf(el);
    burst(x, y, 26, Math.max(60, r.width * 0.45));
  });

  on('ember:counted' as keyof DocumentEventMap, (e) => {
    const el = (e as CustomEvent<Element>).detail;
    if (!el) return;
    const r = el.getBoundingClientRect();
    burst(r.right, r.top + r.height * 0.3, 14, 46);
  });

  // FAQ: toggle は泡立たないので、捕捉フェーズで受ける
  on(
    'toggle',
    (e) => {
      const d = e.target;
      if (!(d instanceof HTMLDetailsElement) || !d.open || !d.matches('.faq__item')) return;
      const mark = d.querySelector('summary i') ?? d.querySelector('summary');
      if (!mark) return;
      const { x, y } = centerOf(mark);
      for (let i = 0; i < 12; i++) rise(x + (Math.random() - 0.5) * 24, y);
      burst(x, y, 8, 34);
    },
    true
  );

  return () => {
    cleanup.forEach((fn) => fn());
    layer.remove();
  };
}
