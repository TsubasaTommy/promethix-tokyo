/** 強化の札。焼けた鉄の札が並び、魂がたまるほど下から赤くなる。押すと、鎚で打ったように跳ねて火の粉が散る */
import { WAYS } from './ways';
import { ART, BODY, FATES, FORMS, HONED, REBIRTHS, ULTS, partOf, type Word } from './data';
import { holdable, ruby, sparks } from './feel';
import { big, count } from './format';
import { BOONS } from './rites';
import { FATE_TIMES, bodyStep, CALL, LEAP, leaps, mark, MARKS, nextMark, type Sim } from './sim';

interface Card { key: string; group: 'body' | 'skill' | 'all' | 'fate' | 'gate'; name: Word; tag: string; next: string; cost: string; ok: boolean; bar: number; what: string; fresh?: boolean; seal?: string; /** 節目を越えた数（0〜4）。札の形が変わる */ m?: number }
interface Node { el: HTMLButtonElement; b: HTMLElement; i: HTMLElement; cost: HTMLElement; hot: HTMLElement; sig: string; bar: number }
/** 次の節目で、何が変わるか */
const ahead = (l: number, t: typeof ART) => { const m = mark(l); return t[m] ? `あと${nextMark(l) - l}段で、${t[m][0]}` : `あと${nextMark(l) - l}段で、力が跳ね上がる`; };
/** 敵の数が、もう増えないか */
const sated = (sim: Sim, l: number) => sim.save.night > 0 && sim.horde(l + LEAP) <= sim.horde(l);
/** 力と手数は、次に覚える技まで。魂呼びは、魂がまとめて増える所まで */
const step = (sim: Sim, i: number, l: number) => {
  const p = bodyStep(i, l), n = i === CALL ? LEAP - (l % LEAP) : 0; if (i === CALL && sated(sim, l)) return n === 1 ? `次の一段で、魂が${p}%増える` : `あと${n}段で、魂がまとめて増える`; if (i === CALL) return n === 1 ? `次の一段で、敵がおよそ${count(sim.horde(l + 1) - sim.horde(l))}体増え、魂が${p}%増える` : `あと${n}段で、敵も魂もまとめて増える`;
  let near = Infinity, what = ''; for (let k = 0; k <= sim.form; k++) for (let j = 0; j < 6; j++) { const [by, at] = sim.need(k, j), known = j < 5 ? sim.save.best[k][j] > 0 : sim.save.ults.includes(k); if (by === i && !known && at > l && at < near) { near = at; what = j < 5 ? '新しい技を覚える' : '必殺技に目覚める'; } }
  return near - l <= nextMark(l) - l ? `あと${near - l}段で、${what}` : ahead(l, HONED[i]);
};
function cards(sim: Sim): Card[] {
  const s = sim.save, f = sim.form, l: Card[] = [], bar = (c: number) => Math.min(1, 10 ** (s.e - c));
  if (s.night) {
    const pack = (key: string, name: string, keys: string[]) => { if (!keys.length) return; const c = Math.min(...keys.map(sim.cost)); l.push({ key, group: 'all', name: [name, ''], tag: '', next: '買えるだけ、まとめて買う', cost: big(c), ok: c <= s.e, bar: bar(c), what: '' }); };
    pack('all:b', '体', sim.bodyKeys); if (f > 1) pack('all:old', '前の姿の異能', Array.from({ length: f }, (_, k) => sim.keysOf(k)).flat());
  }
  for (const key of sim.bodyKeys) { const i = +key.slice(2), b = BODY[i], c = sim.cost(key), v = s.body[i]; l.push({ key, group: 'body', name: b.name, tag: String(v), next: step(sim, i, v), cost: big(c), ok: c <= s.e, bar: bar(c), what: b.what, m: Math.min(4, i === CALL ? leaps(v) : mark(v)) }); }
  for (const key of sim.keysOf(f)) {
    const p = partOf(f, 5), v = s.skill[f][5], best = s.best[f][5], c = sim.cost(key), more = [6, 7].find((j) => !s.best[f][j]);
    l.push({ key, group: 'skill', name: p.name, tag: v ? String(v) : '新', next: !best ? 'この姿だけの力を得る' : more ? `あと${Math.max(1, MARKS[more - 6] - v)}段で、${partOf(f, more).name[0]}` : ahead(best, []), cost: big(c), ok: c <= s.e, bar: bar(c), what: p.what, fresh: !best, m: Math.min(4, mark(best)) });
  }
  const w = sim.waiting();
  if (w.length) { const i = w[0], d = FATES[i]; l.push({ key: `fate:${i}`, group: 'fate', name: [d.name, ''], tag: w.length > 1 ? `あと${w.length}枚` : '', next: `得る魂がずっと${FATE_TIMES}倍になる<span></span>転生しても消えない`, cost: '宿す', ok: true, bar: 1, what: d.what, seal: d.seal }); }
  const r = REBIRTHS[sim.layer], ok = sim.full(), way = WAYS[sim.way()], rest = sim.rest;
  if (s.night) /* 最初の夜は、自分では終えられない */ l.push({ key: 'rebirth', group: 'gate', name: way?.name ?? r.name, tag: !ok ? '月' : rest >= 0 ? `${Math.ceil(rest)}秒` : '', next: ok ? `${s.night > 1 ? '' : '強化は最初に戻り、'}魂が ${big(sim.boost())} 倍になる<span></span>${BOONS[sim.layer]}${rest >= 0 ? '<span></span>押さなくても、ひとりでに転生する' : ''}` : sim.climb() >= 0.95 ? '大きな相手を倒すと、転生できる' : '月が真上に来ると、転生できる', cost: ok ? '転生する' : `${Math.floor(sim.climb() * 100)}%`, ok, bar: sim.climb(), what: way ? way.why : ok ? '' : r.plain });
  return l;
}
export function createDeck(sim: Sim, calm: boolean, act: (key: string) => void) {
  const $ = (q: string) => document.querySelector<HTMLElement>(q)!, nodes = new Map<string, Node>(), rows = { all: $('[data-all]'), now: $('[data-now]'), gate: $('[data-gate]') }, tell = $('[data-tell]'), fuse = $('[data-fuse]'), arts = $('[data-arts]'); let artsOf = '', charged = -1;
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
    /** 技を放った。技の並びの、その名が光る。j が 5 なら必殺技 */
    fire(k: number, j: number) { if (k !== sim.form && j !== 5) return; const n = arts.children[j] as HTMLElement | undefined; n?.animate([{ color: '#fff', textShadow: '0 0 22px rgb(var(--hue)), 0 0 6px rgb(var(--hue))', translate: calm ? '0' : '0 -7px' }, {}], { duration: j === 5 ? 1500 : 800, easing: 'cubic-bezier(.2,.8,.3,1)' }); },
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
          n.el.setAttribute('aria-disabled', String(!c.ok)); n.el.setAttribute('aria-label', [c.group === 'all' ? `${c.name[0]}をまとめて` : c.name[0], c.tag, c.what, c.next, /^(宿す|転生する|.*%)$/.test(c.cost) ? c.cost : `${c.cost.replace(/<\/?sup>/g, ' ')}魂`].filter(Boolean).join('、'));
        }
        if (Math.abs(c.bar - n.bar) > 0.004) n.el.style.setProperty('--p', String((n.bar = c.bar)));
      });
      put(rows.all, list.filter((c) => c.group === 'all')); put(rows.now, list.filter((c) => c.group === 'body' || c.group === 'skill')); put(rows.gate, list.filter((c) => c.group === 'fate' || c.group === 'gate')); rows.all.hidden = !sim.save.night;
      for (const [k, n] of nodes) if (!seen.has(k)) { n.el.remove(); nodes.delete(k); if (over === k) over = ''; }
      // 覚えた技の並び。まだの技は、何を何段まで育てれば覚えるかを出す
      const f = sim.form, s = sim.save, sig = `${f}|${s.best[f].map((v) => (v ? 1 : 0)).join('')}|${s.ults.length}`; if (sig !== artsOf) { artsOf = sig; charged = -1; arts.innerHTML = Array.from({ length: 6 }, (_, j) => { const known = j < 5 ? s.best[f][j] > 0 : s.ults.includes(f), [by, at] = sim.need(f, j), name = j < 5 ? FORMS[f].skills[j].name : ULTS[f].name; return `<span class="${j === 5 ? 'is-ult' : ''}${known ? ' is-known' : ''}">${known ? ruby(name) : `${BODY[by].name[0]}${at}段`}</span>`; }).join(''); }
      const ch = Math.round(sim.charge * 100); if (ch !== charged) { charged = ch; arts.style.setProperty('--p', String(ch / 100)); }
      // 説明は1か所にだけ出す。指している札が無ければ、いま打てる新しいもの → いちばん安いもの
      const c = list.find((v) => v.key === over) ?? list.find((v) => v.ok && (v.group === 'gate' || v.fresh)) ?? list.filter((v) => v.group === 'body' || v.group === 'skill').sort((a, b) => b.bar - a.bar || sim.cost(a.key) - sim.cost(b.key))[0];
      const t = c ? `<b>${c.group === 'all' ? `${c.name[0]}をまとめて` : c.name[0]}</b>${[c.what, c.next].filter(Boolean).join('<span></span>')}` : ''; if (t !== told) tell.innerHTML = told = t;
      const p = sim.climb(); if (Math.abs(p - burnt) > 0.0008) fuse.style.setProperty('--p', String((burnt = p))); fuse.classList.toggle('is-full', p >= 1);
    },
  };
}
