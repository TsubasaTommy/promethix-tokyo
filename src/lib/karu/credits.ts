/** 結びのスタッフロール。下から上へ流し、最後に作った会社の名を中央に残して消す。押している間は速く、Esc か Enter でとばす */
import { after } from './clock';

export async function roll(root: HTMLElement, calm: boolean): Promise<void> {
  const list = root.querySelector<HTMLElement>('.roll__list')!, made = root.querySelector<HTMLElement>('.roll__made')!, wait = (ms: number) => new Promise<void>((r) => after(ms, r));
  root.classList.add('is-on'); let over = false, rate = 1, now: Animation | null = null;
  const pace = (v: number) => { rate = v; if (now) now.playbackRate = v; }, down = () => pace(6), up = () => pace(1), key = (e: KeyboardEvent) => { if (e.key !== 'Escape' && e.key !== 'Enter') return; e.preventDefault(); over = true; now?.finish(); };
  root.addEventListener('pointerdown', down); addEventListener('pointerup', up); addEventListener('keydown', key);
  const run = async (n: HTMLElement, frames: Keyframe[], duration: number) => { if (over) return; now = n.animate(frames, { duration, fill: 'both' }); now.playbackRate = rate; await now.finished.catch(() => {}); };
  await wait(900); const far = innerHeight + list.offsetHeight;
  if (calm) { list.style.top = '12vh'; await run(list, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }], 14000); }
  else await run(list, [{ transform: 'none' }, { transform: `translateY(${-far}px)` }], (far / innerHeight) * 9500);
  await run(made, [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.78 }, { opacity: 0 }], 7000);
  root.removeEventListener('pointerdown', down); removeEventListener('pointerup', up); removeEventListener('keydown', key);
  root.classList.remove('is-on'); for (const n of [list, made]) { n.getAnimations().forEach((a) => a.cancel()); n.style.top = ''; }
}
