/** 群れの上に、かすかに浮かぶもの。うめき声の言葉、空白の札、同じ筆跡の名。ときどき出て、すぐ消える（habits.ts の識閾） */
import { after } from './clock';
import { BLANK, GROAN, MUTE, OFFERING, ROSTER } from './habits';

export function createWhisper(root: HTMLElement, titles: () => string[], hud: HTMLElement, calm: boolean) {
  /** text が空なら、何も書かれていない名札 */
  const float = (text: string, x: number, y: number, delay: number, kind: string) => {
    const el = document.createElement('span'); el.textContent = text; el.className = kind; el.style.left = `${x}%`; el.style.top = `${y}%`; root.append(el);
    const a = el.animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0', offset: 0.25 }, { opacity: 1, offset: 0.65 }, { opacity: 0, translate: calm ? '0' : '-14px -12px' }], { duration: 3000, delay, fill: 'both', easing: 'ease-out' }); a.onfinish = () => el.remove();
  };
  const spread = (n: number, f: (x: number, y: number, i: number) => void) => { for (let i = 0; i < n; i++) f(44 + (i / n) * 44 + Math.random() * 4, 34 + ((i * 37) % 24) + Math.random() * 4, i); };
  const mark = (name: string, sec: number) => { hud.dataset[name] = ''; after(sec * 1000, () => delete hud.dataset[name]); };
  return (i: number) => {
    if (i === GROAN) spread(7, (x, y, k) => float('消せ', x, y, k * 130, 'is-word'));
    if (i === BLANK) spread(9, (x, y, k) => float('', x, y + 6, k * 70, 'is-tag'));
    if (i === ROSTER) { const t = titles(); spread(Math.min(9, t.length), (x, _y, k) => float(t[t.length - 1 - k], x, 14, k * 160, 'is-row')); }
    if (i === MUTE) mark('mute', 9); if (i === OFFERING) mark('offer', 6);
  };
}
