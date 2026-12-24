/** 強化の札。焼けた鉄の札が並び、燠がたまるほど下から赤くなる。押すと、鎚で打ったように跳ねて火の粉が散る */
import { WAYS } from './ways';
import { ART, BODY, FATES, HONED, PARTS, REBIRTHS, partOf, type Word } from './data';
import { holdable, ruby, sparks } from './feel';
import { big } from './format';
import { BOONS } from './rites';
import { bodyStep, called, mark, nextMark, PUSH, type Sim } from './sim';

interface Card { key: string; group: 'body' | 'skill' | 'all' | 'fate' | 'gate'; name: Word; tag: string; next: string; cost: string; ok: boolean; bar: number; what: string; fresh?: boolean; seal?: string; /** 節目を越えた数（0〜4）。札の形が変わる */ m?: number }
interface Node { el: HTMLButtonElement; b: HTMLElement; i: HTMLElement; cost: HTMLElement; hot: HTMLElement; sig: string; bar: number }
/** 次の節目で、何が変わるか */
const ahead = (l: number, t: typeof ART) => { const m = mark(l); return t[m] ? `あと${nextMark(l) - l}段で、${t[m][0]}` : `あと${nextMark(l) - l}段で、力が跳ね上がる`; };
/** 呼び声と燠見は、一段ごとに何が増えるかを言う。節目の1つ手前だけ、節目のことを言う */
const step = (i: number, l: number, f: number) => { const p = bodyStep(i, l), d = called(l + 1, f) - called(l, f); return i < 3 || nextMark(l) - l === 1 || p < 1 ? ahead(l, HONED[i]) : i === 3 ? `次の一段で、${d ? `敵が${d}体増え、` : ''}燠が${p}%増える` : `次の一段で、燠が${p}%増える`; };
function cards(sim: Sim): Card[] {
  const s = sim.save, f = sim.form, l: Card[] = [], bar = (c: number) => Math.min(1, 10 ** (s.e - c));
  if (s.night) {
    const pack = (key: string, name: string, keys: string[]) => { if (!keys.length) return; const c = Math.min(...keys.map(sim.cost)); l.push({ key, group: 'all', name: [name, ''], tag: '', next: '買えるだけ、まとめて買う', cost: big(c), ok: c <= s.e, bar: bar(c), what: '' }); };
    pack('all:b', '体', sim.bodyKeys); pack(`all:${f}`, 'いまの技', sim.keysOf(f)); if (f) pack('all:old', '前の姿の技', Array.from({ length: f }, (_, k) => sim.keysOf(k)).flat());
  }
  if (f < 6) BODY.forEach((b, i) => { if (i === PUSH) return; const c = sim.cost(`b:${i}`), v = s.body[i]; l.push({ key: `b:${i}`, group: 'body', name: b.name, tag: String(v), next: step(i, v, f), cost: big(c), ok: c <= s.e, bar: bar(c), what: b.what, m: Math.min(4, mark(v)) }); });
  for (let j = 0; j < PARTS; j++) {
    if (!sim.shown(f, j)) continue; const p = partOf(f, j), v = s.skill[f][j], best = s.best[f][j], c = sim.cost(`s:${f}:${j}`);
    l.push({ key: `s:${f}:${j}`, group: 'skill', name: p.name, tag: v ? String(v) : '新', next: !best ? '新しく覚える' : ahead(best, j < 5 ? ART : []), cost: big(c), ok: c <= s.e, bar: bar(c), what: p.what, fresh: !best, m: Math.min(4, mark(best)) });
  }
  const w = sim.waiting();
  if (w.length) { const i = w[0], d = FATES[i]; l.push({ key: `fate:${i}`, group: 'fate', name: [d.name, ''], tag: w.length > 1 ? `あと${w.length}枚` : '', next: '一度宿せば、転生しても消えない', cost: '宿す', ok: true, bar: 1, what: d.what, seal: d.seal }); }
  const r = REBIRTHS[sim.layer], ok = sim.full(), way = WAYS[sim.way()], moons = sim.moons();
  if (ok || s.night || sim.climb() > 0.05) l.push({ key: 'rebirth', group: 'gate', name: way?.name ?? r.name, tag: moons > 1 ? `月${moons}つ` : ok ? '' : '月', next: ok ? `${s.night ? '' : '強化は最初に戻り、'}燠が ${big(sim.boost())} 倍になる<span></span>${BOONS[sim.layer]}<span></span>${moons > 1 ? `${moons}つの夜をまとめて越える` : sim.more() ? '残って強化すると、月がもう一つ満ちる' : ''}` : '月が真上に来ると、転生できる', cost: ok ? '転生する' : `${Math.floor(sim.climb() * 100)}%`, ok, bar: sim.waxing(), what: way ? way.why : ok ? '' : r.plain });
  return l;
}
export function createDeck(sim: Sim, calm: boolean, act: (key: string) => void) {
  const $ = (q: string) => document.querySelector<HTMLElement>(q)!, nodes = new Map<string, Node>(), rows = { all: $('[data-all]'), now: $('[data-now]'), gate: $('[data-gate]') }, tell = $('[data-tell]'), fuse = $('[data-fuse]');
  let over = '', told = '', sparkAt = 0, burnt = -1;
  const make = (c: Card): Node => {
    const el = document.createElement('button'); el.type = 'button'; el.className = `card card--${c.group}${c.name[0].length > 4 && c.group === 'skill' ? ' is-tight' : ''}`; if (c.seal) el.dataset.seal = c.seal;
    el.innerHTML = '<i></i><b></b><span class="card__cost"></span><em></em>';
    holdable(el, () => act(c.key), c.group !== 'gate' && c.group !== 'fate'); // 押し続けると、続けて買う
    for (const n of ['pointerenter', 'focus']) el.addEventListener(n, () => { over = c.key; });
    for (const n of ['pointerleave', 'blur']) el.addEventListener(n, () => { if (over === c.key) over = ''; });
    return { el, b: el.querySelector('b')!, i: el.querySelector('i')!, cost: el.querySelector('.card__cost')!, hot: el.querySelector('em')!, sig: '', bar: -1 };
  };
  const flash = (n: Node, k: number, ms: number) => n.hot.animate([{ opacity: k }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
  return {
    /** 打った。step は節目を越えたとき */
    pulse(key: string, step: boolean) {
      const n = nodes.get(key); if (!n) return; flash(n, 1, step ? 900 : 420); if (calm) return;
      n.el.animate([{ transform: 'translateY(9px) scale(1.04, .95)' }, { transform: `translateY(${step ? -42 : -22}px)`, offset: 0.3 }, {}], { duration: step ? 620 : 300, easing: 'cubic-bezier(.2,.8,.3,1)' }); n.i.animate([{ transform: 'scale(1.8)', color: '#fff' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
      if (performance.now() - sparkAt < 90) return; sparkAt = performance.now(); const b = n.el.getBoundingClientRect(); sparks(b.left + b.width / 2, b.top + 12, step ? 34 : 9, undefined, step ? 2 : 1);
    },
    /** 自動の強化が打った。手で打ったときより、控えめに光る */
    glow(key: string, step: boolean) { const n = nodes.get(key); if (!n) return; flash(n, step ? 0.8 : 0.42, step ? 700 : 300); if (calm) return; n.el.animate([{ transform: `translateY(${step ? -26 : -18}px)` }, {}], { duration: step ? 480 : 240, easing: 'cubic-bezier(.2,.8,.3,1)' }); if (!step || performance.now() - sparkAt < 400) return; sparkAt = performance.now(); const b = n.el.getBoundingClientRect(); sparks(b.left + b.width / 2, b.top + 12, 12, undefined, 1); },
    /** その札の技が放たれた。札も一緒に光る */
    fire(key: string) { const n = nodes.get(key); if (!n) return; flash(n, 0.38, 520); if (!calm) n.el.animate([{ transform: 'translateY(-14px)' }, {}], { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' }); },
    draw() {
      const list = cards(sim), seen = new Set<string>();
      const put = (row: HTMLElement, l: Card[]) => l.forEach((c, i) => {
        seen.add(c.key); let n = nodes.get(c.key);
        if (!n) { nodes.set(c.key, (n = make(c))); n.el.animate([{ opacity: 0, transform: 'translateY(120px)' }, { opacity: 1, transform: 'translateY(-16px)', offset: 0.6 }, {}], { duration: calm ? 1 : 620, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
        if (row.children[i] !== n.el) row.insertBefore(n.el, row.children[i] ?? null);
        const sig = `${c.name[0]}|${c.tag}|${c.next}|${c.cost}|${c.ok}|${c.m}`;
        if (sig !== n.sig) {
          if (!n.sig.startsWith(`${c.name[0]}|`)) n.b.innerHTML = ruby(c.name); if (n.sig && c.ok && !n.el.classList.contains('is-ok')) flash(n, 0.7, 500); // 打てるようになった
          n.sig = sig; if (c.m) n.el.dataset.m = String(c.m); else delete n.el.dataset.m; n.i.textContent = c.tag; n.cost.innerHTML = c.group === 'all' ? c.cost : c.cost.replace(/^([\d.,]+)([^\d.,].{2,})$/, (m, a, u) => (u.startsWith('<') ? m : `${a}<br>${u}`)); n.el.classList.toggle('is-ok', c.ok); n.el.classList.toggle('is-new', !!c.fresh); n.el.classList.toggle('is-long', c.cost.replace(/<.*?>/g, '').length > 5);
          n.el.setAttribute('aria-disabled', String(!c.ok)); n.el.setAttribute('aria-label', [c.group === 'all' ? `${c.name[0]}をまとめて` : c.name[0], c.tag, c.what, c.next, /^(宿す|転生する|.*%)$/.test(c.cost) ? c.cost : `${c.cost.replace(/<\/?sup>/g, ' ')}燠`].filter(Boolean).join('、'));
        }
        if (Math.abs(c.bar - n.bar) > 0.004) n.el.style.setProperty('--p', String((n.bar = c.bar)));
      });
      put(rows.all, list.filter((c) => c.group === 'all')); put(rows.now, list.filter((c) => c.group === 'body' || c.group === 'skill')); put(rows.gate, list.filter((c) => c.group === 'fate' || c.group === 'gate')); rows.all.hidden = !sim.save.night;
      for (const [k, n] of nodes) if (!seen.has(k)) { n.el.remove(); nodes.delete(k); if (over === k) over = ''; }
      // 説明は1か所にだけ出す。指している札が無ければ、いま打てる新しいもの → いちばん安いもの
      const c = list.find((v) => v.key === over) ?? list.find((v) => v.ok && (v.group === 'gate' || v.fresh)) ?? list.filter((v) => v.group === 'body' || v.group === 'skill').sort((a, b) => b.bar - a.bar || sim.cost(a.key) - sim.cost(b.key))[0];
      const t = c ? `<b>${c.group === 'all' ? `${c.name[0]}をまとめて` : c.name[0]}</b>${[c.what, c.next].filter(Boolean).join('<span></span>')}` : ''; if (t !== told) tell.innerHTML = told = t;
      const p = sim.climb(); if (Math.abs(p - burnt) > 0.0008) fuse.style.setProperty('--p', String((burnt = p))); fuse.classList.toggle('is-full', p >= 1);
    },
  };
}
