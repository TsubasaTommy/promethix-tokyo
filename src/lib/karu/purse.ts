/**
 * 燠の受け渡し。敵を倒すと、群れの中にある燠（sim の air）がその粒に乗り、粒が体に触れた割合だけ手に入る。
 * 粒が画面の外で消えたり、しばらく倒せなかったりしても、最後には必ず全部が手に入る（合計は時間で入るときと変わらない）。
 */
import { big } from './format';
import { add, type Sim } from './sim';

const NONE = -99, L = Math.log10, $ = (q: string) => document.querySelector<HTMLElement>(q)!;
export function createPurse(sim: Sim, calm: boolean) {
  const ember = $('[data-ember]'), gains = $('[data-gains]');
  let air = NONE, fly = NONE, n = 0, dry = 0, hungry = 0, sum = NONE, showIn = 0, flash = 0;
  const pay = (v: number) => { if (v <= -90) return; sim.earn(v); sum = add(sum, v); };
  return {
    /** t は、前のフレームからの人数（render.ts の tally）。at は体の画面での場所（0〜1）、hue は粒の色。音は鳴らさない（続くと耳につく） */
    frame(dt: number, t: { got: number; born: number }, at: [number, number], hue: string) {
      air = add(air, sim.take()); dry += dt; hungry += dt; showIn -= dt; flash -= dt; n *= Math.exp(-dt / 8);
      if (t.born) { fly = add(fly, air); air = NONE; n += t.born; hungry = 0; }
      if (t.got) { const k = Math.min(1, t.got / Math.max(n, t.got)); pay(fly + L(k)); fly = k > 0.999 ? NONE : fly + L(1 - k); n = Math.max(0, n - t.got); dry = 0; }
      if (dry > 3 && fly > -90) { pay(fly); fly = NONE; n = 0; }
      if (hungry > 3) { pay(air); air = NONE; }
      if (showIn > 0 || sum < -1) return; // 0.1 たまるまでは出さない
      showIn = 0.42; const got = sum; sum = NONE;
      if (calm) return;
      const p = document.createElement('p'); p.innerHTML = `+${big(got)}`; p.style.cssText = `left:${at[0] * 100 + (Math.random() - 0.5) * 3}%;top:${at[1] * 100}%;--c:${hue}`; gains.append(p); while (gains.children.length > 5) gains.firstElementChild!.remove();
      p.animate([{ opacity: 0, transform: 'translate(-50%, 6px) scale(1.35)' }, { opacity: 1, transform: 'translate(-50%, 0)', offset: 0.12 }, { opacity: 1, transform: 'translate(-50%, -26px)', offset: 0.6 }, { opacity: 0, transform: 'translate(-50%, -46px)' }], { duration: 1050, easing: 'cubic-bezier(.2,.8,.4,1)' }).onfinish = () => p.remove();
      if (flash <= 0) { flash = 0.4; ember.animate([{ color: `rgb(${hue})`, transform: 'scale(1.07)' }, { color: 'inherit', transform: 'none' }], { duration: 380, easing: 'ease-out' }); }
    },
    /** まだ手に入れていないぶん（保存するときに足す） */
    get held() { return add(air, fly); },
    /** 全部受け取る / 消す（転生） */
    settle() { sim.earn(add(air, fly)); air = fly = sum = NONE; n = 0; },
    drop() { air = fly = sum = NONE; n = 0; },
  };
}
