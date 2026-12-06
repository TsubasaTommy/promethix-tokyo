/**
 * 演出モジュール（ui-chrome.ts / motion.ts / ember.ts）が共有する小さな部品。
 * three.js などに依存しないので、最初に読み込むバンドルからも遅延チャンクからも使える。
 */

/** 動きを減らす設定。結果はページの寿命中は変えない（途中で切り替わったら再読み込みで反映） */
export const reducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** マウスなどホバーできるポインタがあるか（タッチ端末では false） */
export const canHover = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

type FrameTask = () => void;
const tasks = new Set<FrameTask>();
let scheduled = false;

const run = () => {
  scheduled = false;
  tasks.forEach((fn) => fn());
};
const schedule = () => {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(run);
};

/**
 * スクロールとリサイズの購読口を1つにまとめる。何度イベントが来ても処理は1フレームに1回で、
 * 登録した関数はすべて同じ rAF の中で順に呼ばれる（レイアウトの読み書きがフレーム内で揃う）。
 * 登録直後にも1回呼ぶ。返り値で登録を解除する。
 */
export function onScrollFrame(fn: FrameTask): () => void {
  if (!tasks.size) {
    addEventListener('scroll', schedule, { passive: true });
    addEventListener('resize', schedule, { passive: true });
  }
  tasks.add(fn);
  fn();
  return () => {
    tasks.delete(fn);
    if (!tasks.size) {
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
    }
  };
}
