/**
 * 止められる時計。画面を離れている間と、オプションを開いている間は、遊びの中の時間が1秒も進まない。
 * 待ち（setTimeout）と時刻（performance.now）は、画面に出るものなら、必ずここを通す。動いている DOM のアニメーションも、いっしょに止める。
 */
interface Wait { due: number; f: () => void; id: number }
const waits = new Map<number, Wait>(); let next = 1, lag = 0, stopped = 0, held = false, frozen: Animation[] = [];

/** 止まっていた間を抜いた時刻（ミリ秒） */
export const now = () => (held ? stopped : performance.now()) - lag;
const arm = (key: number, w: Wait) => { w.id = window.setTimeout(() => { waits.delete(key); w.f(); }, Math.max(0, w.due - now())); };
/** ms ミリ秒あとに f。止めている間は待つ */
export const after = (ms: number, f: () => void): number => { const key = next++, w = { due: now() + ms, f, id: 0 }; waits.set(key, w); if (!held) arm(key, w); return key; };
export const cancel = (key: number) => { clearTimeout(waits.get(key)?.id); waits.delete(key); };
export const isHeld = () => held;
/** 止める / 動かす。keep の中（オプションの画面）のアニメーションは、そのまま動かす */
export function hold(on: boolean, keep?: HTMLElement) {
  if (on === held) return;
  if (on) {
    stopped = performance.now(); held = true; for (const w of waits.values()) clearTimeout(w.id);
    frozen = document.getAnimations().filter((a) => a.playState === 'running' && !keep?.contains((a.effect as KeyframeEffect | null)?.target ?? null)); for (const a of frozen) a.pause();
  } else {
    lag += performance.now() - stopped; held = false; for (const [key, w] of waits) arm(key, w);
    for (const a of frozen) if (a.playState === 'paused') a.play(); frozen = [];
  }
}
