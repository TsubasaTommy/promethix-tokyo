/**
 * 育ちの樹。姿（強化の種類）ごとに1本あり、転生で新しい姿になるたびに、新しい樹が増える。
 * 根＝体の強化、枝＝技と異能（その先に 5・10・16・24 段の節）、実＝転生の札。枝分かれはしても、全部取れる。
 * 技は、力と手数を育てるとひとりでに覚える。押せるのは、根（力・手数・魂呼び）と、その姿の異能だけ。買うのは sim.ts の仕事。
 */
import { ART, BODY, FATES, FATE_AT, FORMS, LAMP_OUT, partOf, type Word } from './data';
import { holdable } from './feel';
import { big } from './format';
import { CALL, FATE_TIMES, formAt, MARKS as STEPS, nextMark, type Sim } from './sim';

const W = 1600, H = 860, BASE = [800, 690] as const, ROOTS = [0, 1, CALL], SLOT = [0, 5, 1, 6, 2, 3, 7, 4];
type P = [number, number];
interface Node { id: string; kind: 'skill' | 'step' | 'fate' | 'body'; x: number; y: number; bough: number; t: number; a: number; b: number }
const rnd = (n: number) => { const x = Math.sin(n * 91.7 + 3.1) * 43758.5; return x - Math.floor(x); };
/** 枝の曲線。幹の上から、扇の形に広がる */
const boughAt = (slot: number, t: number): P => {
  const u = (slot - 3.5) / 3.5, a = u * 1.36, tip: P = [BASE[0] + Math.sin(a) * 690, 585 - Math.cos(a) * 520 - (slot % 2) * 14], from: P = [BASE[0] + u * 12, BASE[1]];
  const mid: P = [BASE[0] + Math.sin(a) * 130, 500 - Math.cos(a) * 60], q = 1 - t, w = Math.sin(t * 9 + slot * 2.3) * 7 * t;
  return [q * q * from[0] + 2 * q * t * mid[0] + t * t * tip[0] + w, q * q * from[1] + 2 * q * t * mid[1] + t * t * tip[1] + w * 0.6];
};
const rootAt = (i: number, t: number): P => { const x = BASE[0] + (i - 1) * 330, q = 1 - t; return [q * q * BASE[0] + 2 * q * t * (BASE[0] + (i - 1) * 130) + t * t * x, q * q * 700 + 2 * q * t * 792 + t * t * 782]; };
const side = (slot: number, t: number, off: number): P => { const [x, y] = boughAt(slot, t), [x1, y1] = boughAt(slot, t + 0.01), l = Math.hypot(x1 - x, y1 - y) || 1; return [x - ((y1 - y) / l) * off, y + ((x1 - x) / l) * off]; };

/** その樹になる札。転生した先の姿で分ける */
const fatesOf = (k: number) => FATES.map((_, i) => i).filter((i) => formAt(FATE_AT[i]) === k);
function nodesOf(k: number): Node[] {
  const l: Node[] = [];
  SLOT.forEach((j, slot) => {
    const t0 = slot % 2 ? 0.55 : 0.44, [x, y] = boughAt(slot, t0); l.push({ id: `s:${k}:${j}`, kind: 'skill', x, y, bough: slot, t: t0, a: k, b: j });
    STEPS.forEach((n, i) => { const t = t0 + ((1 - t0) * (i + 1)) / 4, [px, py] = boughAt(slot, t); l.push({ id: `to:${k}:${j}:${n}`, kind: 'step', x: px, y: py, bough: slot, t, a: j, b: n }); });
  });
  fatesOf(k).forEach((f, n) => { const slot = (n * 3 + 1) % 8, row = Math.floor(n / 8), t0 = slot % 2 ? 0.55 : 0.44, t = t0 + (1 - t0) * [0.87, 0.62, 0.87, 0.62][row % 4], [x, y] = side(slot, t, (row < 2 ? 1 : -1) * (slot < 4 ? 1 : -1) * 38); l.push({ id: `fate:${f}`, kind: 'fate', x, y, bough: slot, t, a: f, b: 0 }); });
  ROOTS.forEach((i, n) => { const [x, y] = rootAt(n, 1); l.push({ id: `b:${i}`, kind: 'body', x, y, bough: -1 - n, t: 1, a: i, b: 0 }); });
  return l;
}

export function createTree(root: HTMLElement, sim: Sim, hue: (form: number) => string, act: (key: string) => void, ruby: (w: Word) => string, calm: boolean) {
  root.innerHTML = '<div class="tree__top"><h2 data-t-name></h2><p data-t-count></p><div class="tree__tabs" data-t-tabs></div><button type="button" class="tree__close" data-t-close>戦いへ戻る</button></div><div class="tree__fit"><div class="tree__stage" data-t-stage><canvas data-t-bark></canvas><canvas data-t-spark></canvas><div data-t-nodes></div></div></div><aside class="tree__tell" data-t-tell></aside><button type="button" class="tree__sweep" data-t-sweep>この樹をまとめて育てる</button>';
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(`[data-t-${q}]`)!;
  const stage = $('stage'), bark = $<HTMLCanvasElement>('bark'), spark = $<HTMLCanvasElement>('spark'), layer = $('nodes'), tabs = $('tabs'), tell = $('tell'), sweep = $<HTMLButtonElement>('sweep');
  for (const c of [bark, spark]) { c.width = W; c.height = H; }
  const B = bark.getContext('2d')!, S = spark.getContext('2d')!, s = sim.save;
  let open = false, k = 0, nodes: Node[] = [], els = new Map<string, HTMLButtonElement>(), at: Node | null = null, sig = '', drawIn = 0, time = 0, seenForm = sim.form, before: HTMLElement | null = null;
  const bits: { x: number; y: number; vx: number; vy: number; t: number; life: number }[] = [];

  /** 押して育てる節（その姿の異能の札）か。ほかの技と異能は、ひとりでに育つ */
  const giftOf = (n: Node) => k > 0 && (n.kind === 'skill' ? n.b : n.a) === 5 && sim.shown(k, 5);
  /** 覚える条件 */
  const needOf = (j: number) => { if (j < 5) { const [by, at] = sim.need(k, j); return `${BODY[by].name[0]}を${at}段まで育てると覚える`; } return k ? `${partOf(k, 5).name[0]}を${STEPS[j - 6]}段まで育てると目覚める` : `${BODY[[0, 1, CALL][j - 5]].name[0]}を${[6, 7, 3][j - 5]}段まで育てると目覚める`; };
  /* 節の状態。on: 効いている / was: 前の夜に覚えた（転生すると眠る） / can: いま取れる / near: 名前が見えている / off: まだ見えない */
  const level = (n: Node) => (n.kind === 'body' ? s.body[n.a] : s.skill[k][n.kind === 'skill' ? n.b : n.a]);
  const state = (n: Node): 'on' | 'was' | 'can' | 'near' | 'off' => {
    if (n.kind === 'body') return sim.cost(n.id) <= s.e ? 'can' : s.body[n.a] ? 'on' : 'near';
    if (n.kind === 'fate') return s.fates.includes(n.a) ? 'on' : sim.offered(n.a) ? 'can' : 'off';
    const j = n.kind === 'skill' ? n.b : n.a, best = s.best[k][j]; if (k > sim.form || (n.kind === 'step' && !best)) return 'off';
    if (n.kind === 'skill') return s.skill[k][j] ? (giftOf(n) && sim.cost(n.id) <= s.e ? 'can' : 'on') : giftOf(n) && sim.cost(n.id) <= s.e ? 'can' : best ? 'was' : 'near';
    return s.skill[k][j] >= n.b ? 'on' : best >= n.b ? 'was' : best || s.skill[k][j] ? 'near' : 'off';
  };
  const lit = (n: Node) => { const v = state(n); return v === 'on' || v === 'was' || (v === 'can' && level(n) > 0 && n.kind !== 'fate'); };

  const describe = (n: Node | null) => {
    const have = (key: string) => `${big(sim.cost(key))}<small>魂</small>`; let h = '';
    if (!n) h = `<b>${ruby(FORMS[k].name)}の樹</b><p>根は体、枝は技、実は転生の札。技は根を育てるとひとりでに覚える。</p>`;
    else if (state(n) === 'off') h = '<b>まだ見えない</b><p>夜を進めると、ここに灯がともる。</p>';
    else if (n.kind === 'body') h = `<b>${ruby(BODY[n.a].name)}</b><i>${level(n)}段</i><p>${BODY[n.a].what}</p><p class="is-cost">${have(n.id)}</p>`;
    else if (n.kind === 'fate') h = `<b>${FATES[n.a].name}</b><p>得る魂がずっと${FATE_TIMES}倍になる</p><p>${FATES[n.a].what}</p><p class="is-cost">${s.fates.includes(n.a) ? '宿している。転生しても消えない' : '押すと宿る'}</p>`;
    else {
      const j = n.kind === 'skill' ? n.b : n.a, p = partOf(k, j), l = s.skill[k][j], best = s.best[k][j], key = `s:${k}:${j}`;
      if (n.kind === 'skill') h = `<b>${ruby(p.name)}</b><i>${l}段</i><p>${p.what}</p><p>${l ? `次の節まで あと ${nextMark(l) - l}` : best ? `いちばん高かったのは ${best}段。形は体が覚えている` : ''}</p><p class="is-cost">${giftOf(n) ? have(key) : best ? '' : needOf(j)}</p>`;
      else h = `<b>${ruby(p.name)}・${n.b}段の節</b><p>${j < 5 ? ART[STEPS.indexOf(n.b)][0] : '異能が濃くなる'}</p><p>${l >= n.b ? '灯っている' : `あと ${n.b - l}段`}</p>${l >= n.b ? '' : giftOf(n) ? '<p class="is-cost">押すと、一段進める</p>' : ''}`;
    }
    tell.innerHTML = h;
  };

  /* ── 幹と枝 ── */
  const strand = (f: (t: number) => P, a: number, b: number, w0: number, w1: number, color: string, seed: number, spread: number) => {
    B.strokeStyle = color; B.lineCap = 'round'; let [x, y] = f(a);
    for (let i = 1; i <= 26; i++) { const t = a + ((b - a) * i) / 26, [px, py] = f(t), o = (Math.sin(t * 13 + seed * 5) + Math.sin(t * 29 + seed * 11) * 0.4) * spread * (1 - t * 0.8), nx = px + o, ny = py + o * 0.5; B.lineWidth = Math.max(0.6, w0 + (w1 - w0) * t); B.beginPath(); B.moveTo(x, y); B.lineTo(nx, ny); B.stroke(); x = nx; y = ny; }
  };
  const paint = () => {
    const c = hue(k); B.clearRect(0, 0, W, H);
    const halo = B.createRadialGradient(BASE[0], 420, 20, BASE[0], 420, 425); halo.addColorStop(0, `rgba(${c},.13)`); halo.addColorStop(1, `rgba(${c},0)`); B.fillStyle = halo; B.fillRect(0, 0, W, H);
    const trunk = (t: number): P => [BASE[0] + Math.sin(t * 4) * 4, 712 - t * 130];
    for (let q = 0; q < ROOTS.length; q++) for (let r = 0; r < 3; r++) strand((t) => rootAt(q, t), 0, 1, r ? 10 : 20, r ? 1.5 : 3, r === 2 ? '#2c384f' : '#1b2333', q * 3 + r, 6);
    for (let q = 0; q < 9; q++) strand((t) => { const [x, y] = trunk(t), w = 34 * (1 - t) ** 1.6 + 12 + t * 10; return [x + ((q - 4) / 4) * w, y]; }, 0, 1, 9, 6, q % 3 ? '#1b2333' : '#33405a', q, 2.5);
    for (let slot = 0; slot < 8; slot++) for (let q = 0; q < 4; q++) strand((t) => boughAt(slot, t), 0, 1, q ? 10 : 15, q ? 1 : 2.4, q % 2 ? '#2b364b' : '#1b2332', slot * 7 + q, 8);
    for (const n of nodes) if (n.kind === 'fate') { const [x, y] = boughAt(n.bough, n.t - 0.05); B.strokeStyle = lit(n) ? `rgba(${c},.75)` : '#2b364b'; B.lineWidth = lit(n) ? 2 : 1.6; B.beginPath(); B.moveTo(x, y); B.quadraticCurveTo((x + n.x) / 2, (y + n.y) / 2 - 10, n.x, n.y); B.stroke(); }
    // 灯った所まで、枝の中を火が通る
    B.globalCompositeOperation = 'lighter'; B.shadowColor = `rgb(${c})`;
    for (const [f, end] of flows()) { B.shadowBlur = 18; strand(f, 0, end, 5, 2, `rgba(${c},.34)`, 1, 3); B.shadowBlur = 5; strand(f, 0, end, 2, 1, 'rgba(255,240,214,.7)', 1, 3); }
    B.shadowBlur = 0; B.globalCompositeOperation = 'source-over';
  };
  const flows = (): [(t: number) => P, number][] => {
    const l: [(t: number) => P, number][] = [];
    for (let slot = 0; slot < 8; slot++) { const end = Math.max(0, ...nodes.filter((n) => n.bough === slot && n.kind !== 'fate' && lit(n)).map((n) => n.t)); if (end) l.push([(t) => boughAt(slot, t), end]); }
    ROOTS.forEach((i, n) => s.body[i] && l.push([(t) => rootAt(n, t), 1])); return l;
  };
  let paths: ReturnType<typeof flows> = [];
  const sparks = (dt: number) => {
    S.clearRect(0, 0, W, H); if (calm) return; const c = hue(k); S.globalCompositeOperation = 'lighter';
    paths.forEach(([f, end], i) => { for (let q = 0; q < 3; q++) { const t = ((time * 0.16 + rnd(i * 5 + q)) % 1) * end, [x, y] = f(t), a = Math.sin((t / end) * Math.PI); S.fillStyle = `rgba(${c},${0.35 * a})`; S.beginPath(); S.arc(x, y, 7, 0, 7); S.fill(); S.fillStyle = `rgba(255,244,222,${0.9 * a})`; S.beginPath(); S.arc(x, y, 2, 0, 7); S.fill(); } });
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += dt / b.life; if (b.t >= 1) { bits.splice(i, 1); continue; } b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 130 * dt; const a = 1 - b.t; S.strokeStyle = `rgba(${b.t < 0.3 ? '255,240,210' : c},${a})`; S.lineWidth = 2.4 * a; S.beginPath(); S.moveTo(b.x, b.y); S.lineTo(b.x - b.vx * 0.05, b.y - b.vy * 0.05); S.stroke(); }
    S.globalCompositeOperation = 'source-over';
  };
  const burst = (n: Node, count: number) => { for (let i = 0; i < count && bits.length < 400; i++) { const a = Math.random() * 6.283, v = 60 + Math.random() * 230; bits.push({ x: n.x, y: n.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, t: 0, life: 0.5 + Math.random() * 0.6 }); } };

  /* ── 節 ── */
  const build = (to: number) => {
    k = to; nodes = nodesOf(k); at = null; sig = ''; bits.length = 0; layer.replaceChildren(); els = new Map(); root.style.setProperty('--hue', hue(k));
    for (const n of nodes) {
      const el = document.createElement('button'); el.type = 'button'; el.className = `node node--${n.kind}`; el.style.left = `${n.x}px`; el.style.top = `${n.y}px`;
      el.innerHTML = '<span class="node__orb"></span><span class="node__name"></span><span class="node__sub"></span>';
      holdable(el, () => { const v = state(n); if (v === 'off' || (n.kind === 'fate' && v === 'on')) return; if (n.kind === 'skill' || n.kind === 'step') { if (giftOf(n)) act(`s:${k}:5`); } else act(n.id); }, n.kind !== 'fate');
      for (const q of ['pointerenter', 'focus']) el.addEventListener(q, () => { at = n; describe(n); });
      els.set(n.id, el); layer.append(el);
    }
    $('name').innerHTML = `${ruby(FORMS[k].name)}の樹`; describe(null); refresh();
  };
  const refresh = () => {
    let on = 0, now = `${k}|${sim.form}|`;
    for (const n of nodes) {
      const el = els.get(n.id)!, v = state(n), l = n.kind === 'fate' ? 0 : level(n); if (n.kind !== 'body' && lit(n)) on++; now += `${lit(n) ? 1 : 0}`;
      const name = v === 'off' ? '' : n.kind === 'skill' ? partOf(k, n.b).name[0] : n.kind === 'body' ? BODY[n.a].name[0] : n.kind === 'step' ? '' : FATES[n.a].seal, sub = v === 'off' || n.kind === 'fate' ? '' : n.kind === 'step' ? String(n.b) : l ? `${l}段` : v === 'was' ? '眠っている' : n.kind === 'body' || giftOf(n) ? big(sim.cost(n.id)) : '';
      const mine = `${v}|${name}|${sub}`; if (el.dataset.sig === mine) continue; el.dataset.sig = mine; el.dataset.on = v; el.children[1].textContent = name; el.children[2].innerHTML = sub;
      el.classList.toggle('is-can', v === 'can'); // 技と体は、値段が動くので、下で毎回見る
      el.setAttribute('aria-label', v === 'off' ? 'まだ見えない節' : n.kind === 'step' ? `${partOf(k, n.a).name[0]} ${n.b}段の節${v === 'on' ? '、灯っている' : ''}` : n.kind === 'fate' ? `${FATES[n.a].name}${v === 'on' ? '、宿している' : ''}` : `${name} ${l}段`);
    }
    for (const n of nodes) if (n.kind === 'body' || (n.kind === 'skill' && giftOf(n))) els.get(n.id)!.classList.toggle('is-can', state(n) !== 'off' && sim.cost(n.id) <= s.e);
    $('count').textContent = `灯った節 ${on} / ${nodes.length - ROOTS.length}${sim.byShade(k) ? '　影が世話をしている' : ''}`;
    if (now !== sig) { sig = now; paint(); paths = flows(); }
    if (tabs.childElementCount !== sim.form + 1 || tabs.dataset.k !== String(k)) {
      tabs.dataset.k = String(k); tabs.replaceChildren(...Array.from({ length: sim.form + 1 }, (_, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = FORMS[i].name[0]; b.style.setProperty('--hue', hue(i)); if (i === k) b.setAttribute('aria-current', 'true'); b.addEventListener('click', () => { build(i); (tabs.children[i] as HTMLElement).focus(); }); return b; }));
    }
    const wait = new Set(sim.waiting().map((i) => formAt(FATE_AT[i])));
    for (let i = 0; i < tabs.childElementCount; i++) { const b = tabs.children[i] as HTMLElement; if (b.classList.toggle('is-wait', wait.has(i))) b.setAttribute('aria-label', `${FORMS[i].name[0]}、宿せる札がある`); else b.removeAttribute('aria-label'); }
    if (at) describe(at);
  };
  const fit = () => { const box = root.querySelector('.tree__fit')!.getBoundingClientRect(); stage.style.transform = `translate(-50%, -50%) scale(${Math.min(box.width / W, box.height / H)})`; };
  const show = () => { if (!open) before = document.activeElement as HTMLElement; open = true; root.hidden = false; seenForm = sim.form; fit(); build(sim.form); $('close').focus({ preventScroll: true }); if (!calm) stage.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420 }); };
  const hide = () => { if (!open) return; open = false; root.hidden = true; before?.focus?.({ preventScroll: true }); };
  $('close').addEventListener('click', hide); addEventListener('resize', () => open && fit());
  sweep.addEventListener('click', () => { for (const n of nodes) if (n.kind === 'fate' && state(n) === 'can' && n.a !== LAMP_OUT) act(n.id); act(`all:${k}`); });
  root.addEventListener('keydown', (e) => { // 開いている間は、外へ焦点を出さない
    if (e.key !== 'Tab') return; const l = [...root.querySelectorAll<HTMLElement>('button')], i = l.indexOf(document.activeElement as HTMLElement); if (e.shiftKey ? i === 0 : i === l.length - 1) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); }
  });
  return {
    show, hide, get open() { return open; },
    /** 取れる札が待っているか、まだ見ていない樹があるか */
    get news() { return sim.form > seenForm || sim.waiting().length > 0; },
    /** 買えたとき。節に火が入る */
    bought(key: string, big1: boolean) {
      if (!open) return; const [t, a, b] = key.split(':'); if (t === 's' && +a !== k) return; let n = nodes.find((q) => q.id === key);
      if (big1 && t === 's') n = [...nodes].reverse().find((q) => q.kind === 'step' && q.a === +b && s.skill[k][+b] >= q.b) ?? n;
      if (!n) return; burst(n, big1 || t === 'fate' ? 46 : 7); if (big1 || t === 'fate') els.get(n.id)?.animate([{ transform: 'translate(-50%,-50%) scale(1.7)' }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: 600, easing: 'cubic-bezier(.2,.8,.2,1)' });
      drawIn = Math.min(drawIn, 0.02);
    },
    frame(dt: number) { if (!open) return; time += dt; if ((drawIn -= dt) <= 0) { drawIn = 0.12; if (seenForm < sim.form) { seenForm = sim.form; build(sim.form); } else refresh(); } sparks(dt); },
  };
}
