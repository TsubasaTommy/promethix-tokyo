/**
 * トップページのインタラクション（イントロ・スクロール出現・カーソル・ヘッダー進捗・
 * カウンタ・経過年数・コピー UI）をまとめた依存ライブラリなしのモジュール。
 *
 * 元実装は React コンポーネントのメソッド群だったが、DOM 操作しかしていないため
 * ここでは素の関数として移植している。各機能は
 *   - 対象の DOM（data-* 属性）が無ければ黙って何もしない
 *   - `prefers-reduced-motion: reduce` を尊重する
 *   - 追加したタイマー / リスナー / IntersectionObserver を `destroy()` で必ず解除する
 * という3点を共通ルールにしている。
 */

import { yearsSince } from '@/data/site';

export interface UiChromeHandle {
  destroy(): void;
}

export interface UiChromeOptions {
  /** false を渡すとイントロオーバーレイのアニメーションをスキップし、即座に隠す */
  introOverlay?: boolean;
}

type Cleanup = () => void;

const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** `--ac`（CSS カスタムプロパティ、6桁hexを想定）を [r,g,b] (0-255) に変換する。
 *  形式が不正なときは既定のアクセント色 #1f6feb にフォールバックする。 */
function accentRgb(): [number, number, number] {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--ac');
  const m = /^#?([0-9a-f]{6})$/i.exec(raw.trim());
  const n = m ? parseInt(m[1], 16) : 0x1f6feb;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/* ── 1. イントロオーバーレイ ──
 * DOM 契約:
 *   [data-intro]      … オーバーレイのルート要素（必須）
 *   [data-intro-num]  … [data-intro] の子孫。000→100 のカウンタ表示（無くても動く）
 */
function runIntro(cleanup: Cleanup[], options: UiChromeOptions): void {
  const el = document.querySelector<HTMLElement>('[data-intro]');
  if (!el) return;

  if (options.introOverlay === false) {
    el.style.display = 'none';
    return;
  }

  if (reducedMotion()) {
    el.style.opacity = '0';
    el.style.visibility = 'hidden';
    el.style.display = 'none';
    return;
  }

  const num = el.querySelector<HTMLElement>('[data-intro-num]');
  const t0 = performance.now();
  let raf = 0;
  let hideTimer = 0;

  const tick = (now: number) => {
    const p = Math.min(1, (now - t0) / 700);
    if (num) num.textContent = String(Math.round(p * 100)).padStart(3, '0');
    if (p < 1) {
      raf = requestAnimationFrame(tick);
    } else {
      // ここで visibility も切ると即座に消えてフェードが見えないため、opacity だけを変える。
      // 実際の非表示化はトランジション完了後（800ms）にまとめて行う
      el.style.opacity = '0';
      hideTimer = window.setTimeout(() => {
        el.style.visibility = 'hidden';
        el.style.display = 'none';
      }, 800);
    }
  };
  raf = requestAnimationFrame(tick);

  cleanup.push(() => {
    cancelAnimationFrame(raf);
    window.clearTimeout(hideTimer);
  });
}

/* ── 2. スクロール出現アニメーション ──
 * DOM 契約:
 *   [data-reveal="wipe"|任意]  … 出現させたい要素。値が "wipe" なら clip-path のワイプ、
 *                                それ以外なら translateY のフェードアップになる
 *   [data-reveal-delay]        … 任意。出現を遅らせるミリ秒（数値文字列）
 */
function initReveal(cleanup: Cleanup[]): void {
  const els = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
  if (!els.length) return;

  if (reducedMotion()) {
    els.forEach((el) => {
      el.style.opacity = '1';
      el.style.transform = 'none';
      if (el.getAttribute('data-reveal') === 'wipe') {
        el.style.clipPath = 'inset(0 0 -20% 0)';
      }
    });
    return;
  }

  els.forEach((el) => {
    const kind = el.getAttribute('data-reveal');
    el.style.opacity = '0';
    if (kind === 'wipe') {
      el.style.clipPath = 'inset(0 0 112% 0)';
      el.style.transform = 'translateY(0.16em)';
    } else {
      el.style.transform = 'translateY(26px)';
    }
    el.style.transition =
      'opacity .85s cubic-bezier(.16,1,.3,1), transform .85s cubic-bezier(.16,1,.3,1), clip-path 1s cubic-bezier(.16,1,.3,1)';
  });

  const timers = new Set<number>();
  const onIntersect: IntersectionObserverCallback = (entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target as HTMLElement;
      observer.unobserve(el);
      const delay = parseInt(el.getAttribute('data-reveal-delay') || '0', 10);
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        el.style.opacity = '1';
        el.style.transform = 'none';
        if (el.getAttribute('data-reveal') === 'wipe') {
          el.style.clipPath = 'inset(0 0 -20% 0)';
        }
      }, delay);
      timers.add(timer);
    });
  };
  const rootMargin = '0px 0px -6% 0px';
  const obs = new IntersectionObserver(onIntersect, { threshold: 0.1, rootMargin });
  // wipe は clip-path で全面を切った状態から始まる。Chrome は clip-path を交差判定に含めるため
  // 交差率が常に 0 になり、threshold 0.1 では永遠に出現しない。wipe だけ threshold 0 で見る
  const obsWipe = new IntersectionObserver(onIntersect, { threshold: 0, rootMargin });
  els.forEach((el) => (el.getAttribute('data-reveal') === 'wipe' ? obsWipe : obs).observe(el));

  cleanup.push(() => {
    obs.disconnect();
    obsWipe.disconnect();
    timers.forEach((t) => window.clearTimeout(t));
    timers.clear();
  });
}

/* ── 3. カーソルリング & マグネットボタン ──
 * DOM 契約:
 *   [data-cursor]     … ポインタに追従するリング要素（fixed 想定、CSS で見た目を作る）
 *   [data-magnetic]    … ポインタに引き寄せられるボタン等。[data-cursor] が無いと無効
 *   a, button, [data-magnetic] … これらの上にポインタが乗るとリングが拡大 + 背景色が付く
 * `(hover: hover) and (pointer: fine)` を満たさない環境（タッチ端末等）では何もしない。
 */
function initCursor(cleanup: Cleanup[]): void {
  if (reducedMotion()) return;
  if (typeof matchMedia !== 'function' || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const ring = document.querySelector<HTMLElement>('[data-cursor]');
  if (!ring) return;

  const [ar, ag, ab] = accentRgb();
  const hoverBg = `rgba(${ar}, ${ag}, ${ab}, 0.12)`;

  let x = innerWidth / 2;
  let y = innerHeight / 2;
  let tx = x;
  let ty = y;
  let s = 1;
  let ts = 1;
  let raf = 0;

  const move = (e: PointerEvent) => {
    tx = e.clientX;
    ty = e.clientY;
    ring.style.opacity = '1';
  };
  const over = (e: PointerEvent) => {
    const target = e.target instanceof Element ? e.target : null;
    const hit = target ? target.closest('a,button,[data-magnetic]') : null;
    ts = hit ? 1.9 : 1;
    ring.style.background = hit ? hoverBg : 'transparent';
  };
  const loop = () => {
    x += (tx - x) * 0.16;
    y += (ty - y) * 0.16;
    s += (ts - s) * 0.14;
    ring.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${s.toFixed(3)})`;
    raf = requestAnimationFrame(loop);
  };

  addEventListener('pointermove', move, { passive: true });
  addEventListener('pointerover', over, { passive: true });
  loop();

  cleanup.push(() => {
    cancelAnimationFrame(raf);
    removeEventListener('pointermove', move);
    removeEventListener('pointerover', over);
  });

  const mags = Array.from(document.querySelectorAll<HTMLElement>('[data-magnetic]'));
  mags.forEach((el) => {
    const enter = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) * 0.28;
      const dy = (e.clientY - (r.top + r.height / 2)) * 0.36;
      el.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;
      el.style.transition = 'transform .12s ease-out, background .2s ease, border-color .2s ease';
    };
    const leave = () => {
      el.style.transform = 'translate(0,0)';
      el.style.transition =
        'transform .45s cubic-bezier(.16,1,.3,1), background .2s ease, border-color .2s ease';
    };
    el.addEventListener('pointermove', enter);
    el.addEventListener('pointerleave', leave);
    cleanup.push(() => {
      el.removeEventListener('pointermove', enter);
      el.removeEventListener('pointerleave', leave);
    });
  });
}

/* ── 4. ヘッダー進捗バー & ナビのアクティブ表示 ──
 * DOM 契約:
 *   [data-progress]        … 幅でスクロール進捗(%)を表す要素（任意、無ければ進捗表示は無効）
 *   [data-nav]              … ナビリンク。値は対応する section の id と一致させる
 *   section[id]              … 監視対象のセクション。[data-nav] と section[id] 双方が
 *                              揃っていないとアクティブ切り替えは無効
 * アクティブなリンクには `aria-current="page"` が付与される（見た目は CSS 側で当てる）。
 */
function initChrome(cleanup: Cleanup[]): void {
  const bar = document.querySelector<HTMLElement>('[data-progress]');
  const links = Array.from(document.querySelectorAll<HTMLElement>('[data-nav]'));
  const sections = Array.from(document.querySelectorAll<HTMLElement>('section[id]'));

  if (bar) {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? scrollY / max : 0;
      bar.style.width = `${(p * 100).toFixed(2)}%`;
    };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    cleanup.push(() => removeEventListener('scroll', onScroll));
  }

  if (links.length && sections.length) {
    const obs = new IntersectionObserver(
      (entries) => {
        // 上下のセクションが同じバッチでバンドを跨ぐことがあるため、entry を順に
        // 適用すると最後のものが勝ってしまい現在地が1つ先へ飛ぶ。
        // バッチ内で「ビューポート中央に最も近い1つ」を選んでから反映する
        const mid = innerHeight / 2;
        let winner: Element | null = null;
        let best = Infinity;
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const r = entry.boundingClientRect;
          const d = Math.abs((r.top + r.bottom) / 2 - mid);
          if (d < best) {
            best = d;
            winner = entry.target;
          }
        });
        if (winner) {
          const id = (winner as Element).id;
          links.forEach((a) => {
            if (a.getAttribute('data-nav') === id) a.setAttribute('aria-current', 'page');
            else a.removeAttribute('aria-current');
          });
        }
      },
      { rootMargin: '-45% 0px -45% 0px' }
    );
    sections.forEach((s) => obs.observe(s));
    cleanup.push(() => obs.disconnect());
  }
}

/* ── 5. 経過年数 ──
 * DOM 契約:
 *   [data-years-since]  … 'YYYY-MM' 形式の起点。textContent をその起点からの満年数に書き換える。
 *                          [data-count] も持つ要素では目標値（属性）も同じ値に更新する。
 * HTML に入っているのはビルド時点の年数なので、ここで「今日」から計算し直す。
 * これにより、再ビルドしないまま年が明けても「9年」のまま古くならない。
 * 形式が不正な値はスキップする（NaN を表示しない）。
 */
function initElapsedYears(): void {
  const now = new Date();
  document.querySelectorAll<HTMLElement>('[data-years-since]').forEach((el) => {
    const years = yearsSince(el.dataset.yearsSince ?? '', now);
    if (!Number.isFinite(years)) return;
    el.textContent = String(years);
    // カウントアップ対象なら、0 から数え上げる目標値もこの値に揃える
    if (el.hasAttribute('data-count')) el.setAttribute('data-count', String(years));
  });
}

/* ── 6. 数値カウンタ ──
 * DOM 契約:
 *   [data-count]  … 目標値（整数の文字列）を持つ要素。textContent を書き換える。
 *                    値が数値として解釈できない場合はその要素をスキップする（NaN 非表示）。
 * 表示に入ってから 2100ms 待って 1400ms のイージングでカウントアップする。
 */
function initCounters(cleanup: Cleanup[]): void {
  const els = Array.from(document.querySelectorAll<HTMLElement>('[data-count]')).filter((el) => {
    const raw = el.getAttribute('data-count');
    return raw !== null && Number.isFinite(parseInt(raw, 10));
  });
  if (!els.length) return;

  if (reducedMotion()) {
    els.forEach((el) => {
      const to = parseInt(el.getAttribute('data-count') as string, 10);
      el.textContent = String(to);
    });
    return;
  }

  const timers = new Set<number>();
  const rafs = new Set<number>();

  const obs = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target as HTMLElement;
        obs.unobserve(el);
        const to = parseInt(el.getAttribute('data-count') as string, 10);
        const t0 = performance.now();
        // 1要素につき最新の rAF id だけを保持する（毎フレーム add すると Set に
        // 完了済み id が溜まり続けるため）
        let frame = 0;
        const tick = (now: number) => {
          rafs.delete(frame);
          const p = Math.min(1, (now - t0) / 1400);
          el.textContent = String(Math.round(to * (1 - Math.pow(1 - p, 3))));
          if (p < 1) {
            frame = requestAnimationFrame(tick);
            rafs.add(frame);
          }
        };
        const timer = window.setTimeout(() => {
          timers.delete(timer);
          frame = requestAnimationFrame(tick);
          rafs.add(frame);
        }, 1250);
        timers.add(timer);
      });
    },
    { threshold: 0.4 }
  );
  els.forEach((el) => obs.observe(el));

  cleanup.push(() => {
    obs.disconnect();
    timers.forEach((t) => window.clearTimeout(t));
    rafs.forEach((r) => cancelAnimationFrame(r));
    timers.clear();
    rafs.clear();
  });
}

/* ── 7. クリップボードコピー ──
 * DOM 契約:
 *   [data-copy]          … クリックでコピーするボタン。data-copy 属性の値がコピー対象文字列
 *   [data-copy-badge]    … [data-copy] の子孫（任意）。状態に応じて textContent と
 *                            data-state（'idle' | 'ok' | 'error'）が書き換わる
 */
function initCopy(cleanup: Cleanup[]): void {
  // 1つ目だけでなく全ての [data-copy] を対象にする（フッター等にコピー用ボタンを
  // 追加したときに黙って動かない、という事故を防ぐ）
  const buttons = Array.from(document.querySelectorAll<HTMLElement>('[data-copy]'));
  if (!buttons.length) return;

  buttons.forEach((btn) => {
    const badge = btn.querySelector<HTMLElement>('[data-copy-badge]');
    let timer = 0;

    const reset = () => {
      if (!badge) return;
      badge.textContent = 'Click to copy';
      badge.dataset.state = 'idle';
    };

    const onClick = async () => {
      window.clearTimeout(timer);
      try {
        await navigator.clipboard.writeText(btn.getAttribute('data-copy') || '');
      } catch {
        if (badge) {
          badge.textContent = 'コピーできませんでした';
          badge.dataset.state = 'error';
        }
        timer = window.setTimeout(reset, 2600);
        return;
      }
      if (badge) {
        badge.textContent = 'コピーしました';
        badge.dataset.state = 'ok';
      }
      timer = window.setTimeout(reset, 2000);
    };

    btn.addEventListener('click', onClick);
    cleanup.push(() => {
      btn.removeEventListener('click', onClick);
      window.clearTimeout(timer);
    });
  });
}

/**
 * ページ読み込み後に1回呼ぶ。対象の DOM が無い機能は各関数の中で黙ってスキップする。
 * 返り値の `destroy()` で、登録したタイマー・リスナー・IntersectionObserver を
 * まとめて解除できる（SPA 的な再マウントを行う場合に使う）。
 */
export function initUiChrome(options: UiChromeOptions = {}): UiChromeHandle {
  const cleanup: Cleanup[] = [];

  runIntro(cleanup, options);
  initReveal(cleanup);
  initCursor(cleanup);
  initChrome(cleanup);
  initElapsedYears();
  initCounters(cleanup);
  initCopy(cleanup);

  return {
    destroy(): void {
      cleanup.forEach((fn) => {
        try {
          fn();
        } catch {
          /* 後片付け中の例外は無視する（元実装と同じ方針） */
        }
      });
      cleanup.length = 0;
    },
  };
}
