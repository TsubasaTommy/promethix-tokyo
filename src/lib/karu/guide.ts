/**
 * 転生の器の使い方。はじめて器が開いたときに1度だけ、押す所を光らせて、順に教える。戦いは止めない。
 * 段: 0 器の画面を開く / 1 点を割り振る / 2 輪が満ちると何が起きるか / 3 これからも自分で割り振ること。0 と 1 は、実際に押すと進む
 */
import { REBIRTHS } from './data';
import { RITES } from './rites';
import type { Sim } from './sim';

const STEPS = 4;
export function createGuide(box: HTMLElement, button: HTMLElement, bowl: { readonly open: boolean; readonly at: number }, root: HTMLElement, sim: Sim, done: () => void) {
  let step = -1, lit: HTMLElement | null = null, drawn = '', still = 0, since = 0;
  const seen = () => sim.save.said.includes('guide'), light = (el: HTMLElement | null) => { if (lit === el) return; lit?.classList.remove('is-guided'); (lit = el)?.classList.add('is-guided'); };
  const hide = () => { light(null); box.hidden = true; drawn = ''; };
  const finish = () => { step = -1; hide(); sim.once('guide'); done(); };
  const next = document.createElement('button'), text = document.createElement('p'), title = document.createElement('b'); next.type = 'button'; box.append(title, text, next);
  next.addEventListener('click', () => { if (++step >= STEPS) finish(); else { draw(); if (!box.hidden) next.focus({ preventScroll: true }); } });
  const words = (k: number): [string, string][] => { const c = REBIRTHS[k].coin[0]; return [
    ['転生の器', `転生でもらった${c}を使うと、得る魂を増やせる。<br>ここを押して、器を開く。`],
    [`${c}を使う`, `4つのうち、強くしたいものを押す。<br>どれからでもよい。`],
    ['輪が満ちると', `外側の輪は、時間がたつと満ちる。<br>満ちると「${RITES[k].event[0]}」が起きて、しばらくのあいだ、得る魂がさらに増える。`],
    ['転生したら、また使う', `${c}は、転生でまた手に入る。<br>器は自動では強くならない。残りがあると、「転生の器」に数が出る。`],
  ]; };
  const draw = () => {
    const el = step === 0 ? button : root.querySelector<HTMLElement>(['', '[data-b-ups]', '.bowl__ring', '[data-b-points]'][step])!; light(el);
    const sig = `${step}|${bowl.at}`; if (sig !== drawn) { drawn = sig; const [a, b] = words(bowl.at)[step]; title.textContent = a; text.innerHTML = b; next.hidden = step < 2; next.textContent = step === STEPS - 1 ? 'わかった' : '次へ'; box.hidden = false; box.dataset.step = String(step); }
    if (step) { box.style.left = box.style.top = ''; return; } // 器の画面では、真ん中の下に置く（karu.astro）
    const r = button.getBoundingClientRect(), w = box.offsetWidth; box.style.left = `${Math.round(Math.max(16, Math.min(innerWidth - w - 16, r.left + r.width / 2 - w / 2)))}px`; box.style.top = `${Math.round(r.top - box.offsetHeight - 18)}px`;
  };
  return {
    /** 点を割り振った */ poured() { if (step === 1) { step = 2; draw(); } },
    /** 0.08 秒ごとに呼ぶ。free は場面の間でないとき、calm は、大きな題や心の声も出ていないとき。器を開いているあいだは、いつでも出す */
    draw(free: boolean, calm: boolean) {
      if (seen()) return;
      if (bowl.open) { if (step < 1) step = sim.rite.ready(bowl.at) ? 1 : 2; return draw(); }
      if (step >= 2) return finish(); // 割り振ったあとで閉じたら、もう出さない
      if (!free || !sim.rite.any()) { still = since = 0; step = -1; return hide(); }
      since++; still = calm ? still + 1 : 0; if (step < 0 && still < 20 && since < 330) return; // 2秒ほど落ち着くか、26秒ほどたったら出す。出したあとは、題が出ても消さない
      step = 0; draw();
    },
  };
}
