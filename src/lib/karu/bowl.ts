/** 転生の器の画面と、左上に並ぶ器の印。点を割り振る順は自由で、最後には全部埋まる。計算は sim.ts、言葉は rites.ts */
import { REBIRTHS, type Word } from './data';
import { holdable } from './feel';
import { CAPS, DOES, RITES, UPS, riteCost, riteForce, riteRead, riteSays } from './rites';
import type { Sim } from './sim';

const R = 236, NS = 'http://www.w3.org/2000/svg', TICKS = 20;
const arc = (r: number, a: number, b: number) => `M${Math.cos(a) * r} ${Math.sin(a) * r}A${r} ${r} 0 0 1 ${Math.cos(b) * r} ${Math.sin(b) * r}`;
/** 札の置き場所（左上・右上・左下・右下）と、輪の中で受け持つ弧の始まり */
const FROM = [Math.PI, -Math.PI / 2, Math.PI / 2, 0];
export function createBowl(root: HTMLElement, row: HTMLElement, sim: Sim, hue: (form: number) => string, act: (key: string) => void, ruby: (w: Word) => string, calm: boolean) {
  const color = (k: number) => hue(Math.min(10, k + 1)), opened = () => RITES.map((_, k) => k).filter((k) => sim.rite.open(k));
  root.innerHTML = `<div class="tree__top"><h2 data-b-name></h2><p data-b-what></p><div class="tree__tabs" data-b-tabs></div><button type="button" class="tree__close" data-b-close>戦いへ戻る</button></div><div class="bowl__ring"><svg viewBox="-300 -300 600 600" aria-hidden="true"></svg><b data-b-seal></b><p data-b-event></p></div><div class="bowl__ups" data-b-ups></div><p class="bowl__points" data-b-points></p><button type="button" class="tree__sweep" data-b-all>残りをまとめて割り振る</button>`;
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(`[data-b-${q}]`)!, svg = root.querySelector('svg')!, tabs = $('tabs'), ups = $('ups');
  let open = false, k = 0, before: HTMLElement | null = null, ticks: SVGPathElement[][] = [], ring: SVGCircleElement, sig = '';
  const path = (d: string, cls: string) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); svg.append(p); return p; };
  const build = (to: number) => {
    k = to; sig = ''; const r = RITES[k], n = Math.min(TICKS, CAPS[k]); root.style.setProperty('--hue', color(k)); svg.replaceChildren();
    for (const [rad, cls] of [[R - 34, 'bowl__line'], [R + 22, 'bowl__line'], [R + 38, 'bowl__gauge']] as [number, string][]) { const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', String(rad)); c.setAttribute('class', cls); c.setAttribute('pathLength', '1'); svg.append(c); ring = c; }
    ticks = FROM.map((a) => Array.from({ length: n }, (_, i) => { const w = (Math.PI / 2 - 0.12) / n, b = a + 0.06 + i * w; return path(arc(R, b + w * 0.14, b + w * 0.86), 'bowl__tick'); }));
    $('name').innerHTML = ruby(r.name);  $('seal').textContent = r.seal; $('event').innerHTML = `満ちると <b>${ruby(r.event)}</b><br>${r.tell}`;
    ups.replaceChildren(...r.ups.map((u, j) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<b>${ruby([u[0], u[1]])}</b><i></i><span>${DOES[j]}</span><strong></strong><em></em>`; holdable(b, () => { act(`p:${k}:${j}`); draw(); }, true, 360, 90); return b; }));
    const l = opened(); tabs.replaceChildren(...l.map((i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = RITES[i].seal; b.title = RITES[i].name[0]; b.setAttribute('aria-label', RITES[i].name[0]); b.style.setProperty('--hue', color(i)); if (i === k) b.setAttribute('aria-current', 'true'); b.addEventListener('click', () => { build(i); (tabs.children[i] as HTMLElement).focus(); }); return b; }));
    if (l.length < RITES.length) { const p = document.createElement('p'); p.className = 'bowl__next'; p.title = '次の器は、まだ名がない'; p.innerHTML = '<span class="sr-only">次の器は、まだ名がない</span>'; tabs.append(p); }
    if (!calm) root.querySelector('.bowl__ring')!.animate([{ opacity: 0, transform: 'translate(-50%,-50%) rotate(-24deg) scale(.86)' }, { opacity: 1, transform: 'translate(-50%,-50%)' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
    draw();
  };
  const draw = () => {
    const s = sim.save.rites[k], p = sim.rite.points(k), now = `${s}|${p}`, h = sim.rite.hot(k); ring.style.strokeDashoffset = String(h > 0 ? 0 : 1 - sim.rite.gauge(k)); ring.classList.toggle('is-hot', h > 0);
    opened().forEach((i) => tabs.children[i]?.classList.toggle('is-wait', sim.rite.ready(i)));
    if (now === sig) return; sig = now; $('what').innerHTML = riteSays(k, s, sim.rite.wait(k)); $('points').innerHTML = `${ruby(REBIRTHS[k].coin)} <b>${p}</b>`;
    for (let j = 0; j < UPS; j++) {
      const b = ups.children[j] as HTMLButtonElement, full = s[j] >= CAPS[k], can = sim.rite.can(k, j), n = ticks[j].length; ticks[j].forEach((t, i) => t.classList.toggle('is-on', i < (CAPS[k] === Infinity && s[j] ? ((s[j] - 1) % n) + 1 : s[j])));
      const [was, to] = riteRead(k, s, j, riteForce(k, s).wait / sim.rite.wait(k)); b.querySelector('i')!.textContent = `${s[j]}段`; b.querySelector('strong')!.innerHTML = full ? `いま ${was}` : `いま ${was} → 次の段で ${to}`; b.querySelector('em')!.textContent = full ? '埋まった' : `点を${riteCost(s[j])}つ使って強くする`; b.classList.toggle('is-can', can); b.classList.toggle('is-full', full); b.setAttribute('aria-disabled', String(!can));
    }
    $('all').hidden = !sim.rite.ready(k);
  };
  const show = (to?: number) => { const l = opened(); if (!l.length) return; if (!open) before = document.activeElement as HTMLElement; open = true; root.hidden = false; build(to ?? l.filter(sim.rite.ready).at(-1) ?? l.at(-1)!); $('close').focus({ preventScroll: true }); };
  const hide = () => { if (!open) return; open = false; root.hidden = true; before?.focus?.({ preventScroll: true }); };
  $('close').addEventListener('click', hide); $('all').addEventListener('click', () => { act(`p:${k}:all`); draw(); });

  /* 左上の印。器ごとに1つ増えていく。輪が満ちると、起こりが始まる */
  const seals: HTMLButtonElement[] = [];
  return {
    show, hide, get open() { return open; }, /** いま見ている器 */ get at() { return k; }, /** まだ割り振っていない点の合計 */ get spare() { return opened().filter(sim.rite.ready).reduce((n, i) => n + sim.rite.points(i), 0); },
    /** 注いだ。輪の目盛りと札が光る */
    poured(i: number, j: number) { if (!open || i !== k) return; draw(); if (calm) return; ups.children[j].animate([{ transform: 'scale(1.06)', color: '#fff' }, {}], { duration: 260, easing: 'ease-out' }); const t = ticks[j].filter((q) => q.classList.contains('is-on')).at(-1); t?.animate([{ stroke: '#fff', strokeWidth: '34' }, {}], { duration: 420, easing: 'ease-out' }); $('seal').animate([{ transform: 'scale(1.09)' }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.1,.9,.2,1)' }); },
    draw() {
      if (open) draw(); const l = opened(); row.hidden = !l.length;
      while (seals.length < l.length) { const i = seals.length, b = document.createElement('button'); b.type = 'button'; b.textContent = RITES[i].seal; b.style.setProperty('--hue', color(i)); b.addEventListener('click', () => show(i)); row.append(b); seals.push(b); if (!calm) b.animate([{ opacity: 0, transform: 'scale(3)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
      seals.forEach((b, i) => { const h = sim.rite.hot(i) > 0, w = sim.rite.ready(i); b.style.setProperty('--p', String(h ? 1 : sim.rite.gauge(i))); b.classList.toggle('is-hot', h); b.classList.toggle('is-wait', w); b.setAttribute('aria-label', `${RITES[i].name[0]}${w ? '、割り振れる点がある' : ''}`); });
    },
  };
}
