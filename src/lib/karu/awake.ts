/**
 * 死んでから目を覚ますまでの、画面を覆う絵と言葉。まぶたが落ち、憎しみだけが残り、炎が尽きるように死ぬ。暗がりに青い魂が字になって集まり（souls.ts）、目が開く。
 * 体の動きは rouse.ts、いつ呼ぶかは index.ts。待ちは clock.ts を通すので、Esc と別タブの間は止まる。
 */
import { after } from './clock';
import { SOULS, souls, wane } from './souls';

const wait = (ms: number) => new Promise<void>((r) => after(ms, r)), rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** 死ぬ間際によぎる絵（冒頭の話の絵。public/karu/mov/）と、出すまでの間（ミリ秒）・出している長さ */
const LAST: [art: string, gap: number, len: number][] = [['2', 500, 620], ['3', 520, 560], ['5', 420, 480], ['3', 300, 260], ['2', 240, 220], ['5', 190, 180], ['3', 150, 150], ['2', 110, 130], ['3', 90, 420]];
const HATE = '憎い';
/** 斬ったあとの静けさの中で、自分に起きたことを知る。[始まる秒, 言葉]。冒頭で目を覚ましたときは、はじめのひとことだけ */
const HUSH: [number, string][] = [[0.9, '……死んだはずだ'], [3, 'この魂は...'], [5.3, '...']];

export function createAwake(root: HTMLElement, calm: boolean, cue: (i: number) => void) {
  const put = (cls: string, text = '', into: HTMLElement = root) => { const n = document.createElement('div'); n.className = `rouse__${cls}`; n.textContent = text; into.append(n); return n; };
  const url = (n: string) => `/karu/mov/${n}.webp`; let turn = 0;
  const fade = (n: HTMLElement, from: number, to: number, ms: number, delay = 0) => n.animate([{ opacity: from }, { opacity: to }], { duration: ms, delay, fill: 'both', easing: 'ease-in-out' });
  const clear = () => { turn++; root.hidden = true; root.replaceChildren(); };
  return {
    clear, /** 絵を先に読んでおく */ ready() { for (const n of ['2', '3', '5', '6', '7']) new Image().src = url(n); new Image().src = '/karu/cut/00.webp'; },
    /** 倒れたまま、体が動かない */
    limp() { clear(); root.hidden = false; const n = put('low', '……動け'); void wait(700).then(() => { fade(n, 0, 1, 500); return wait(1900); }).then(() => fade(n, 1, 0, 500)); fade(n, 0, 0, 1); },
    /** 目の前が暗くなり、死ぬ。魂が集まり、赤い目が開く。shut: すっかり暗くなった。終わると、真っ暗なまま返す（reveal で明ける） */
    async dark(shut: () => void) {
      const me = ++turn, gone = () => me !== turn; root.replaceChildren(); root.hidden = false; const lids = [put('lid'), put('lid is-low')];
      lids.forEach((n, i) => { const at = (v: number) => ({ transform: `translateY(${(i ? 1 : -1) * v}%)` }); n.animate(calm ? [{ opacity: 0 }, { opacity: 1 }] : [{ ...at(100), easing: 'ease-in' }, { ...at(38), offset: 0.26, easing: 'ease-out' }, { ...at(72), offset: 0.44, easing: 'ease-in-out' }, { ...at(12), offset: 0.7, easing: 'ease-out' }, { ...at(26), offset: 0.8, easing: 'ease-in' }, at(0)], { duration: 3400, fill: 'both' }); });
      cue(8); await wait(3500); if (gone()) return; put('black'); shut();
      for (const [art, gap, len] of LAST) { await wait(gap); if (gone()) return; const p = put('art'); p.style.backgroundImage = `url('${url(art)}')`; p.style.backgroundPosition = `50% ${rnd(35, 60)}%`; if (calm) fade(p, 0, 0.7, 300); else p.animate([{ transform: `scale(${rnd(1.15, 1.3)})`, opacity: 0.95 }, { transform: 'scale(1.04)', opacity: 0.6 }], { duration: len, fill: 'both' }); await wait(calm ? 700 : len); p.remove(); }
      if (gone()) return; const hate = put('hate', HATE); hate.animate(calm ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'scale(1.5)', opacity: 0, easing: 'cubic-bezier(.1,.9,.2,1)' }, { transform: 'scale(1)', opacity: 1, offset: 0.12 }, { transform: 'scale(1.07)', opacity: 1 }], { duration: 2100, fill: 'both' }); await wait(2100); if (gone()) return;
      cue(-2); hate.remove(); await wait(1700); if (gone()) return; // 音も言葉も、いちどに消える
      cue(11); await wane(root, calm, gone); if (gone()) return; await wait(900); if (gone()) return;
      cue(10); after((SOULS.loose + 0.1) * 1000, () => { if (!gone()) cue(9); }); await souls(root, calm, [0.345, 0.34], gone); if (gone()) return; const eye = put('art'); eye.style.backgroundImage = `url('${url('6')}')`;
      const slit = (h: number) => `ellipse(62% ${h}% at 34.5% 34%)`; eye.animate(calm ? [{ opacity: 0 }, { opacity: 1 }] : [{ clipPath: slit(0), transform: 'scale(1.5)', easing: 'cubic-bezier(.7,0,.2,1)' }, { clipPath: slit(7), transform: 'scale(1.46)', offset: 0.2, easing: 'ease-in-out' }, { clipPath: slit(4), transform: 'scale(1.42)', offset: 0.34, easing: 'cubic-bezier(.2,.9,.2,1)' }, { clipPath: slit(110), transform: 'scale(1.3)', offset: 0.5, easing: 'linear' }, { clipPath: slit(110), transform: 'scale(1.06)' }], { duration: 3000, fill: 'both' });
      await wait(2950); eye.remove();
    },
    /** 真っ暗にしておく */ veil() { clear(); root.hidden = false; put('black'); },
    /** 暗がりから、戦いの場へ戻す */
    async reveal() { const me = turn; for (const n of root.children) fade(n as HTMLElement, 1, 0, 500); await wait(520); if (me === turn) clear(); },
    /** 静けさの中の、ひとりごと */
    async hush(first: boolean) { clear(); const me = turn; root.hidden = false; for (const [t, text] of first ? HUSH.slice(0, 1) : HUSH) void wait(t * 1000).then(() => { if (me !== turn) return; const n = put('low', text); fade(n, 0, 1, 600); void wait(1750).then(() => { fade(n, 1, 0, 350); return wait(400); }).then(() => n.remove()); }); },
  };
}
