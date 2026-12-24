/** 夜へ入るときの、着き方。暗がりの灯が1つ落ち、主人公が着地した所から景色が開く */
import { after } from './clock';
import type { Scene } from './scene';

export async function arrive(root: HTMLElement, scene: Scene | null, calm: boolean) {
  const veil = root.querySelector<HTMLElement>('[data-fall-veil]')!, lamp = veil.querySelector<HTMLElement>('i')!, html = document.documentElement, wait = (ms: number) => new Promise<void>((r) => after(ms, r));
  const done = () => { delete html.dataset.fall; };
  if (calm || !scene) { await veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, fill: 'forwards' }).finished; return done(); }
  await wait(350); // 最初の1枚が描かれるのを待つ
  const land = scene.arrive(), [x, y] = [land.x * innerWidth, land.y * innerHeight];
  await lamp.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: `translate(${(x - innerWidth / 2) * 0.35}px,${-innerHeight * 0.16}px) scale(.9)`, offset: 0.42, easing: 'cubic-bezier(.7,0,1,.6)' }, { transform: `translate(${x - innerWidth / 2}px,${y - innerHeight / 2}px) scale(.7)` }], { duration: land.sec * 1000, easing: 'ease-out', fill: 'forwards' }).finished;
  veil.style.setProperty('--x', `${x}px`); veil.style.setProperty('--y', `${y}px`); veil.classList.add('is-open'); lamp.style.opacity = '0';
  await veil.animate([{ '--r': '0vmax' }, { '--r': '26vmax', offset: 0.22, easing: 'cubic-bezier(.5,0,.6,1)' }, { '--r': '125vmax' }] as unknown as Keyframe[], { duration: 1900, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'forwards' }).finished;
  done();
}
