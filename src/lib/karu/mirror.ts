/**
 * 姿見。強化で少しずつ変わった体を、近くで眺める画面。戦いの絵とは別に、もう1体を描く。
 * 部位を選ぶと鏡が寄り、これまでに見つけた変化が並ぶ。前の姿も映せる。眺めるだけで、強さには関わらない。
 */
import { CHIEFS } from './chiefs';
import { FORMS, GAINS, PLACES, type Word } from './data';
import { nextTurn, turnsOf, TURNS, WHERE, type Grain } from './grain';
import { NONE } from './habits';
import { createHero, HERO, type Hero } from './hero';
import { SHELLS } from './husks';
import { kept, WISHES } from './lines';
import { tongue } from './tongue';
import { FOUND, WAYS } from './ways';
import { GONE } from './wayside';
import type { Sim } from './sim';
import { stand } from './poses';

const W = 720, H = 900;
/** ひとりでに増えるものの分け方（data.ts の GAINS の種類）と、その見出し */
const SORTS = [['遺愛', '体に下げている品'], ['余習', 'いつのまにか身についたしぐさ'], ['宿痾', '治らない癖'], ['禁戒', '一晩、守りとおしたこと'], ['血脈', '血に混ざったもの'], ['識閾', '見えるようになったもの']] as const;
/** 部位ごとの寄り方（TURNS の並び）。0 は全身 */
const NEAR = [1.75, 3, 2.9, 3.9, 5.2, 2.9, 1.8, 3.6, 1.9, 3.6, 4.2, 2.1, 2.5], WHOLE = 1.32;
export function createMirror(root: HTMLElement, sim: Sim, hue: (form: number) => string, grainOf: () => Grain, ruby: (w: Word) => string, calm: boolean) {
  root.innerHTML = `<div class="tree__top"><h2>姿見</h2><p data-m-what></p><button type="button" class="tree__close" data-m-close>戦いへ戻る</button></div><div class="mirror__parts" data-m-parts></div><canvas width="${W}" height="${H}" aria-hidden="true"></canvas><div class="mirror__tell" data-m-tell aria-live="polite"></div><div class="mirror__forms" data-m-forms></div>`;
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(`[data-m-${q}]`)!, c = root.querySelector('canvas')!, g = c.getContext('2d')!;
  let hero: Hero | null = null, asked = false, open = false, part = -1, form = 0, time = 0, seen = -1, sig = '', before: HTMLElement | null = null, fog = 1, cam = { x: HERO / 2, y: HERO / 2, k: WHOLE };
  const names: Word[] = [...new Map(TURNS.map((t) => [+t.id.split('.')[0], t.name])).values(), ['持ちもの', 'もちもの']], OWN = names.length - 1;
  const arch = (o: number) => { const l = 40 + o, r = W - 40 - o, b = H - 26 - o, s = 330; g.beginPath(); g.moveTo(l, b); g.lineTo(l, s); g.bezierCurveTo(l, 170, W / 2 - 90, 70 + o, W / 2, 18 + o * 1.5); g.bezierCurveTo(W / 2 + 90, 70 + o, r, 170, r, s); g.lineTo(r, b); g.closePath(); };

  const list = () => {
    const s = sim.save, found = new Set(s.turns), now = new Set(turnsOf(grainOf())), mine = TURNS.filter((t) => found.has(t.id)), next = `${part}|${form}|${s.turns.length}|${now.size}|${s.bosses}|${s.chiefs.join()}|${s.husks.join()}|${s.ways.join()}|${s.gains}|${part >= 0 && part !== OWN ? nextTurn(grainOf(), part) : ''}`; if (next === sig) return; sig = next;
    $('what').textContent = `体に見つけた変化 ${mine.length}`;
    [...$('parts').children].forEach((b, i) => { const l = mine.filter((t) => t.id.startsWith(`${i - 1}.`)); const own = i - 1 === OWN; (b as HTMLElement).hidden = own ? !s.gains : i > 0 && !l.length; b.setAttribute('aria-pressed', String(i - 1 === part)); b.querySelector('span')!.textContent = own ? GAINS[s.gains - 1]?.[2] ?? '' : i ? l.at(-1)?.text ?? '' : FORMS[form].name[0]; });
    if (part < 0) { const t = sim.titles(); $('tell').innerHTML = `<h3>${ruby(FORMS[form].name)}</h3><p>${FORMS[form].note}</p>${t.length ? `<h4>緋い布に縫い込まれた通り名</h4><ul class="mirror__titles">${t.map((v, i) => { const w = s.felled[i]; return `<li>${v}${w && PLACES[w[1]] ? `<small>${w[0] < 3600 ? `${Math.floor(w[0] / 60) + 1}分目` : `${Math.floor(w[0] / 3600)}時間目`}の夜、${PLACES[w[1]].name[0]}で</small>` : ''}${WISHES[i] ? `<small class="tongue" role="img" aria-label="最後に言い残した、読めない言葉">${tongue(WISHES[i]).replace(/\n/g, ' ')}</small>` : ''}</li>`; }).join('')}</ul>` : ''}${s.ways.some(Boolean) ? `<h4>夜の終わり方</h4><ul class="mirror__ties">${WAYS.map((w, i) => (s.ways[i] ? `<li><b>${w.name[0]}</b>${w.end}<small>${s.ways[i]}度</small></li>` : '')).join('')}</ul>${s.inns.length ? `<h4>眠った町</h4><ul class="mirror__titles">${s.inns.map((v) => `<li>${PLACES[v].name[0]}</li>`).join('')}</ul>` : ''}${s.ways[GONE] ? `<h4>懐に増えていたもの</h4><ul class="mirror__titles">${FOUND.slice(0, s.ways[GONE]).map((v) => `<li>${v}</li>`).join('')}</ul>` : ''}` : ''}${s.husks.some(Boolean) ? `<h4>道に残した姿</h4><ul class="mirror__ties">${SHELLS.map((l, k) => (s.husks[k] ? `<li><b>${FORMS[k].name[0]}</b>${l[Math.min(s.husks[k], l.length) - 1]}</li>` : '')).join('')}</ul>` : ''}${s.chiefs.some(Boolean) ? `<h4>倒した長</h4><ul class="mirror__titles">${s.chiefs.map((n, i) => (n ? `<li>${CHIEFS[i].name[0]}<small>${n}度</small></li>` : '')).join('')}</ul>` : ''}${s.night ? `<h4>口に出さなかった言葉</h4><ul class="mirror__titles">${kept(sim.form, sim.place()).map((v) => `<li>${v}</li>`).join('')}</ul>` : ''}`; return; }
    if (part === OWN) { const have = GAINS.slice(0, s.gains).reverse(); $('tell').innerHTML = `<h3>${ruby(names[OWN])}</h3>${SORTS.map(([k, title]) => { const l = have.filter((v) => v[1] === k); return l.length ? `<h4>${title}</h4><ul class="mirror__ties">${l.map((v) => `<li><b>${ruby([v[2], v[3]])}</b>${v[4]}</li>`).join('')}</ul>` : ''; }).join('')}`; return; }
    const l = mine.filter((t) => t.id.startsWith(`${part}.`)), rest = nextTurn(grainOf(), part);
$('tell').innerHTML = `<h3>${ruby(names[part])}</h3>${rest ? `<p class="mirror__next">次の変化まで、${WHERE[part]}</p>`.replace('%', String(rest)) : ''}<ul>${l.reverse().map((t) => `<li${now.has(t.id) ? ' class="is-now"' : ''}>${t.text}</li>`).join('')}</ul>`; // 新しいものを上に
  };
  const pick = (i: number) => { part = i; list(); };
  const wear = (f: number) => { if (f !== form) fog = 1; form = f; [...$('forms').children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === f))); list(); };
  $('parts').append(...['全身', ...names.map((n) => n[0])].map((n, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<b>${n}</b><span></span>`; b.addEventListener('click', () => pick(i - 1)); return b; }));

  const show = () => {
    if (open) return; before = document.activeElement as HTMLElement; open = true; root.hidden = false; fog = 1; sig = ''; part = -1; cam = { x: HERO / 2, y: HERO / 2, k: WHOLE }; seen = sim.save.turns.length;
    if (!hero && !asked) { asked = true; createHero(sim.form).then((h) => (hero = h)).catch((e) => { asked = false; console.warn('[karu]', e); }); }
    $('forms').hidden = !sim.form; $('forms').replaceChildren(...FORMS.slice(0, sim.form + 1).map((f, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = f.name[0]; b.style.setProperty('--hue', hue(i)); b.addEventListener('click', () => wear(i)); return b; }));
    wear(sim.form); $('close').focus({ preventScroll: true });
  };
  const hide = () => { if (!open) return; open = false; root.hidden = true; seen = sim.save.turns.length; before?.focus?.({ preventScroll: true }); };
  $('close').addEventListener('click', hide);

  return {
    show, hide, get open() { return open; }, pick, wear,
    /** 前に見たときから、変化が増えているか */
    get news() { if (seen < 0) seen = sim.save.turns.length > 3 ? sim.save.turns.length : 0; return !open && sim.save.turns.length > seen; },
    frame(raw: number) {
      if (!open) return; list(); const dt = Math.min(raw, 0.05); time += calm ? 0 : dt; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
      const rgb = hue(form); root.style.setProperty('--hue', rgb);
      g.save(); arch(0); g.clip();
      const q = g.createRadialGradient(W / 2, H * 0.52, 30, W / 2, H * 0.52, H * 0.62); q.addColorStop(0, `rgba(${rgb},.34)`); q.addColorStop(0.35, `rgba(${rgb},.13)`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = '#070912'; g.fillRect(0, 0, W, H); g.fillStyle = q; g.fillRect(0, 0, W, H);
      if (hero) {
        const own = form === sim.form, h = hero.draw(stand(time, form), Math.max(dt, 0.001), time, 0.55, form, sim.save.bosses, rgb, 0, 0, { ripe: own ? sim.ripe() : 1, big: own ? 0.72 + 0.28 * sim.ripe() : 1, spread: 1, grain: { ...grainOf(), form }, speed: 0, quirk: { ...NONE, own: sim.save.gains, night: sim.save.night }, mirror: true });
        const [x, y] = part < 0 ? [HERO / 2 - (form > 5 ? 40 : 20), HERO * (form > 5 ? 0.52 : 0.6)] : h.spots[part], k = part < 0 ? (form > 5 ? 0.9 : WHOLE) : NEAR[part], u = calm ? 1 : 1 - Math.exp(-dt * 5);
        cam.x += (x - cam.x) * u; cam.y += (y - cam.y) * u; cam.k *= (k / cam.k) ** u;
        const s = (cam.k * W) / HERO * 1.32; g.save(); g.translate(W / 2, H * 0.52); g.scale(-s, s); g.imageSmoothingQuality = 'high'; g.drawImage(hero.canvas, -cam.x, -cam.y); g.restore();
        fog *= calm ? 0 : Math.exp(-dt * 2.4);
      }
      // 鏡の面。くもりと、斜めの照り返し
      if (fog > 0.01) { g.fillStyle = `rgba(150,160,180,${0.6 * fog})`; g.fillRect(0, 0, W, H); }
      g.globalCompositeOperation = 'lighter'; const m = g.createLinearGradient(0, 0, W, H * 0.7), o = 0.5 + 0.03 * Math.sin(time * 0.5); for (const [a, v] of [[o - 0.2, 0], [o - 0.09, 0.045], [o - 0.05, 0.02], [o, 0.06], [o + 0.05, 0]]) m.addColorStop(a, `rgba(190,205,235,${v})`); g.fillStyle = m; g.fillRect(0, 0, W, H);
      g.restore(); g.globalCompositeOperation = 'source-over';
      g.lineJoin = 'round'; arch(0); g.strokeStyle = '#15110d'; g.lineWidth = 20; g.stroke(); g.strokeStyle = 'rgba(196,158,96,.85)'; g.lineWidth = 2; g.stroke(); arch(10); g.strokeStyle = 'rgba(196,158,96,.4)'; g.lineWidth = 1; g.stroke();
    },
  };
}
