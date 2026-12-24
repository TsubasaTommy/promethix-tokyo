/**
 * 404 の穴から、夜のゲーム（/karu）へ落ちる演出。
 *   小舟が穴へ入っていく（abyss.ts の sail）→ 背面の景色ごと穴へ寄っていく → 石の門が次々に後ろへ流れる → 真っ暗な中に、灯が1つだけ残る → ページを移る
 * 着いた側（src/lib/karu/fall.ts）は、同じ灯から始める。合図は sessionStorage の FALL。
 */
import { clamp01, reducedMotion } from '@/lib/env';
import { FALL, GAME, KEY } from '@/lib/karu/gate';

/** ゲームはパソコンの広い画面と WebGPU が前提。それ以外は「海図の外」へ案内する */
export const canFall = () => 'gpu' in navigator && matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)').matches;

/** 前に遊んだ記録があるか */
export const played = () => { try { return !!localStorage.getItem(KEY); } catch { return false; } };

/** 落ちる前に、着いた先で最初に使うものを取っておく */
export function warm() {
  for (const href of [GAME, '/karu/foes.webp', '/karu/hero/00.webp', '/karu/arms/00.webp', '/karu/bg/00.webp']) {
    const l = document.createElement('link'); l.rel = 'prefetch'; l.href = href; document.head.append(l);
  }
}

/** LEAD は、小舟が穴の口に着くまで待つ秒 */
const SEC = 3.1, GATES = 15, LEAD = 1.35;
let falling = false;
export function plunge() {
  if (falling) return; falling = true;
  const go = () => { try { sessionStorage.setItem(FALL, String(Date.now())); } catch { /* 合図が無ければ、ふつうの題から始まる */ } location.assign(GAME); };
  if (reducedMotion()) return go();
  const hole = { x: innerWidth * 0.5, y: innerHeight * 0.5, r: innerHeight * 0.12 }; dispatchEvent(new CustomEvent('stage:hole', { detail: hole }));
  const stage = document.querySelector<HTMLElement>('[data-ember-canvas]'), rest = [...document.body.children].filter((e): e is HTMLElement => e instanceof HTMLElement && e !== stage && !/^(SCRIPT|STYLE)$/.test(e.tagName));
  const c = document.createElement('canvas'); c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483000'; c.setAttribute('aria-hidden', 'true');
  const k = Math.min(devicePixelRatio, 1.5), w = (c.width = innerWidth * k), h = (c.height = innerHeight * k), g = c.getContext('2d')!; document.body.append(c);
  dispatchEvent(new CustomEvent('stage:sail', { detail: true }));
  const moves = rest.map((e) => e.animate([{ opacity: getComputedStyle(e).opacity }, { opacity: 0 }], { duration: 1100, fill: 'forwards', easing: 'ease-out' }));
  if (stage) { stage.style.transformOrigin = `${hole.x}px ${hole.y}px`; moves.push(stage.animate([{ transform: 'none' }, { transform: 'scale(.97)', offset: 0.14, easing: 'cubic-bezier(.6,0,.9,.4)' }, { transform: 'scale(16)' }], { duration: 1700, delay: LEAD * 1000, fill: 'forwards', easing: 'ease-out' })); }
  // 戻るボタンで帰ってきたとき（bfcache）に、元の 404 へ戻す
  addEventListener('pageshow', (e) => { if (!e.persisted) return; moves.forEach((m) => m.cancel()); c.remove(); falling = false; dispatchEvent(new CustomEvent('stage:sail', { detail: false })); }, { once: true });

  /** 尖った石の門。(0, 0) を中心に、半分の幅を 1 とした形 */
  const gate = (s: number) => { g.beginPath(); g.moveTo(-s, s * 1.7); g.lineTo(-s, -s * 0.15); g.quadraticCurveTo(-s * 0.94, -s * 1.05, 0, -s * 1.62); g.quadraticCurveTo(s * 0.94, -s * 1.05, s, -s * 0.15); g.lineTo(s, s * 1.7); };
  const sparks = Array.from({ length: 170 }, () => ({ a: Math.random() * 6.283, z: Math.random(), r: 0.25 + Math.random() * 1.1, v: 0.7 + Math.random() }));
  let t0 = 0, gone = false;
  const draw = (now: number) => {
    t0 ||= now + LEAD * 1000; const t = Math.min(SEC, Math.max(0, (now - t0) / 1000)), dive = clamp01((t - 0.75) / 0.8), out = clamp01((t - 2.25) / 0.6), run = Math.pow(Math.max(0, t - 0.55), 2.1) * 1.5;
    const pan = clamp01((t - 0.5) / 1.4), ease = pan * pan * (3 - 2 * pan), x = (hole.x * k) * (1 - ease) + (w / 2) * ease, y = (hole.y * k) * (1 - ease) + (h / 2) * ease;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.fillStyle = `rgba(2,2,4,${dive})`; g.fillRect(0, 0, w, h); g.translate(x, y); g.rotate(Math.sin(t * 1.3) * 0.12 * dive);
    const heat = clamp01((t - 1.2) / 1.1), tone = `${Math.round(120 + 135 * heat)},${Math.round(66 + 96 * heat)},${Math.round(56 + 26 * heat)}`;
    if (dive > 0) {
      for (let i = GATES - 1; i >= 0; i--) { // 奥から手前へ
        const z = 1 - (((i + run * 2.4) % GATES) / GATES), s = (h * 0.075) / Math.max(0.012, z * z * 1.25), a = Math.min(1, (1 - z) * 2.6) * clamp01(z * 9) * dive * (1 - out); if (a <= 0.01 || s > h * 6) continue;
        gate(s); g.lineWidth = s * 0.17; g.strokeStyle = `rgba(9,8,12,${a})`; g.stroke(); g.lineWidth = Math.max(1, s * 0.016); g.strokeStyle = `rgba(${tone},${a * 0.8})`; g.stroke(); gate(s * 0.9); g.lineWidth = Math.max(1, s * 0.007); g.strokeStyle = `rgba(${tone},${a * 0.4})`; g.stroke();
      }
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      for (const p of sparks) { const z = 1 - ((p.z + run * 0.22 * p.v) % 1), d = (h * 0.09 * p.r) / Math.max(0.02, z), l = d * (0.05 + 0.13 * dive * Math.min(1, run)), a = (1 - z) * dive * (1 - out) * 0.9; g.strokeStyle = `rgba(255,${Math.round(120 + 80 * p.r)},60,${a})`; g.lineWidth = Math.min(5, 0.7 + 0.07 / z) * k; g.beginPath(); g.moveTo(Math.cos(p.a) * d, Math.sin(p.a) * d); g.lineTo(Math.cos(p.a) * (d + l), Math.sin(p.a) * (d + l)); g.stroke(); }
      // 奥の灯。近づくと一度ふくらみ、最後に小さな1点へ落ち着く
      const lamp = clamp01((t - 1.1) / 1.2), r = (26 + 230 * lamp * (1 - out) + 34 * out) * k, q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, `rgba(255,236,190,${lamp})`); q.addColorStop(0.12, `rgba(255,180,84,${0.75 * lamp})`); q.addColorStop(0.45, `rgba(255,120,40,${0.16 * lamp})`); q.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.globalCompositeOperation = 'source-over';
    }
    if (t >= SEC && !gone) { gone = true; go(); } if (!gone || c.isConnected) requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}
