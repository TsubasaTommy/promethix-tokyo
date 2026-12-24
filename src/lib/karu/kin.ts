/**
 * 主人公の体に棲みつくもの。肩の町（全部の姿の技の段で育つ）と、生き物（転生の回数で増える）。
 * 段と言葉は grain.ts。ここは描くだけで、強さには関わらない。絵は public/karu/kin.webp（4×4、1マス256。design/yoru/art/kin.py）。
 */
import { rnd, tinted, type P } from './art';

/** 絵の番号 */
const CROW = 0, UP = 1, DOWN = 2, NEST = 3, OWL = 4, MOTH = 5, BAT = 6, CAT = 7, COTTAGE = 8, ROW = 9, CHAPEL = 10, CLOCK = 11, TREE = 12, MOSS = 13, DEER = 14, MILL = 15;
/** 絵ごとの色（灰色の絵に掛ける） */
const TINT = ['#59627a', '#59627a', '#59627a', '#a08a6c', '#e6e6ee', '#d8c8a8', '#5a5468', '#4c4a58', '#d6cdc6', '#cfcad0', '#ccd2e6', '#c6cbe0', '#a89e96', '#a9c48e', '#c9d6ea', '#cdbfae'];
/** 町の建物。[絵, 肩からの場所 x（後ろが負）, y, 大きさ, 建つ段]。奥から順 */
const HOUSES: [number, number, number, number, number][] = [[TREE, -30, 1, 34, 3], [CLOCK, -17, 1, 47, 11], [ROW, -39, 9, 27, 14], [CHAPEL, -28, 4, 35, 8], [MILL, 2, 3, 27, 9], [ROW, -14, 4, 25, 7], [COTTAGE, -50, 17, 19, 14], [COTTAGE, -5, 6, 18, 4]];
/** 窓の場所（1マスに対する割合） */
const PANES: Record<number, P[]> = { [COTTAGE]: [[0.29, 0.7], [0.32, 0.47], [0.79, 0.71]], [ROW]: [[0.25, 0.42], [0.25, 0.59], [0.51, 0.36], [0.51, 0.57], [0.51, 0.77], [0.76, 0.62], [0.1, 0.72]], [CHAPEL]: [[0.49, 0.38], [0.71, 0.71], [0.33, 0.77]], [CLOCK]: [[0.49, 0.53], [0.49, 0.74]], [MILL]: [[0.5, 0.7]] };
/** 鴉のとまる場所。首もとからの x（後ろが負）と y */
const PERCH: P[] = [[-20, 5], [-37, 23], [-47, 41], [-12, 0], [-54, 59], [-28, 13]];
interface Bird { x: number; y: number; vx: number; vy: number; up: boolean; t: number }
/** その瞬間の体。neck・shoulder・head・hip は絵の中の場所、lean は体の傾き（まっすぐ立つと 0） */
export interface Body { neck: P; shoulder: P; head: P; hip: P; lamp: P; floor: number; face: number; lean: number; speed: number; roll: number; busy: boolean; centre: P }

export function createKin(Q: number) {
  let cells: HTMLCanvasElement[] = []; const spark = document.createElement('canvas'); spark.width = spark.height = 32;
  { const g = spark.getContext('2d')!, q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, 'rgba(255,236,190,1)'); q.addColorStop(0.22, 'rgba(255,190,96,.75)'); q.addColorStop(1, 'rgba(255,140,50,0)'); g.fillStyle = q; g.fillRect(0, 0, 32, 32); }
  let asked = false, town = 0, life = 0, time = 0, dt = 0, calm = 0, turn = 0, glow = [0, 0], late = 0;
  const birds: Bird[] = [], smoke: { x: number; y: number; t: number }[] = []; let puff = 0;
  const fetchArt = () => { asked = true; tinted('kin', TINT).then((l) => { cells = l; }).catch((e) => { setTimeout(() => (asked = false), 20000); console.warn('[karu]', e); }); };
  /** 絵を1つ置く。x, y は足もと（middle のときは真ん中）、s は大きさ */
  const put = (g: CanvasRenderingContext2D, i: number, x: number, y: number, s: number, flip = 1, rot = 0, middle = false) => { if (!cells[i]) return; g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(flip, 1); g.drawImage(cells[i], -s / 2, middle ? -s / 2 : -s * 0.98, s, s); g.restore(); };
  const lit = (g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) => { g.globalAlpha = Math.max(0, Math.min(1, a)); g.drawImage(spark, x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };
  const flock = () => (life >= 14 ? 6 : life >= 11 ? 5 : life >= 5 ? 2 : life >= 3 ? 1 : 0);
  return {
    begin(t: number, d: number, home: number, kin: number, shine: [number, number]) { time = t; dt = Math.min(d, 0.05); town = home; life = kin; glow = shine; if (!asked && (home || kin)) fetchArt(); },
    /** 体の向こう側。巣と、頭の後ろを飛ぶ鴉 */
    behind(g: CanvasRenderingContext2D, b: Body) {
      if (!life || !cells.length) return; const f = b.face, n = flock();
      if (life >= 6) { const x = b.neck[0] - 27 * Q * f, y = b.neck[1] + 11 * Q; put(g, NEST, x, y, 25 * Q, f, b.lean * 0.6); if (life >= 7 && life < 14) for (let i = 0; i < 2; i++) { const up = Math.max(0, Math.sin(time * 1.3 + i * 2.2)) * 3 * Q; put(g, CROW, x + (i * 7 - 3) * Q, y - 9 * Q - up, 10 * Q, i ? -1 : 1); } }
      /* 鴉。剣を振る間は頭の上を回り、静かになると1羽ずつ戻る。最後の段では、もう飛び立たない */
      calm = b.busy ? 0 : calm + dt; const bold = life >= 16;
      while (birds.length < n) birds.push({ x: b.centre[0] - f * 420 * Q, y: b.neck[1] - 200 * Q, vx: 0, vy: 0, up: true, t: birds.length * 1.7 }); birds.length = n;
      if (f !== turn) { if (turn) for (const c of birds) if (!c.up) c.x = 2 * b.neck[0] - c.x; turn = f; }
      birds.forEach((c, i) => {
        const [px, py] = PERCH[i], s = Math.sin(b.lean), k = Math.cos(b.lean), hx = b.neck[0] + (px * f * k - py * s) * Q, hy = b.neck[1] + (py * k + px * f * s) * Q, wait = 0.8 + i * 0.35 + (i === 4 ? 3 : 0), size = (i === 5 ? 24 : 32) * Q, home = calm > wait || bold; c.t += dt;
        if (!c.up && !home) { c.up = true; c.vx = -f * (60 + 90 * rnd(i)) * Q; c.vy = -(150 + 90 * rnd(i + 5)) * Q; }
        if (c.up) {
          const a = c.t * (1.5 + 0.25 * rnd(i)) + i * 1.9, R = (72 + 16 * i) * Q, gx = home ? hx : b.neck[0] + Math.cos(a) * R, gy = home ? hy : b.neck[1] - (84 + 13 * i) * Q + Math.sin(a) * 24 * Q, pull = home ? 26 : 13;
          c.vx += ((gx - c.x) * pull - c.vx * (home ? 9 : 5)) * dt; c.vy += ((gy - c.y) * pull - c.vy * (home ? 9 : 5)) * dt; c.x += c.vx * dt; c.y += c.vy * dt;
          if (home && Math.hypot(hx - c.x, hy - c.y) < 9 * Q) { c.up = false; c.t = 0; }
        }
        if (!c.up) { c.x = hx; c.y = hy; const hop = bold && b.busy; put(g, hop && Math.sin(time * 9 + i) > 0.3 ? UP : CROW, hx, hy + Math.min(0, Math.sin(time * 0.9 + i * 2)) * Q, size, (Math.sin(time * 0.31 + i * 2.4) > 0.55 ? 1 : -1) * f, b.lean * 0.4); return; }
        const beat = Math.sin(time * (c.vy < 0 ? 15 : 9) + i * 2); g.save(); g.translate(...b.centre); g.rotate(-b.roll); g.translate(-b.centre[0], -b.centre[1]); if (i === 5) g.globalAlpha = 0.9; put(g, beat > 0 ? UP : DOWN, c.x, c.y - 10 * Q, size * 1.4, c.vx < 0 ? 1 : -1, Math.max(-0.5, Math.min(0.5, (c.vy / 600 / Q) * (c.vx < 0 ? -1 : 1))), true); g.restore();
      });
    },
    /** 外套の中を泳ぐ魚。外套の絵の座標で描く（at は、波打ちを足した場所） */
    cape(g: CanvasRenderingContext2D, w: number, h: number, at: (x: number, y: number) => P) {
      if (life < 12) return; g.globalCompositeOperation = 'source-atop'; g.lineCap = 'round';
      for (let i = 0; i < 9; i++) { const u = (time * (0.035 + 0.02 * rnd(i)) + rnd(i + 3)) % 1, x = w * (0.08 + 0.76 * u), y = h * (0.3 + 0.42 * rnd(i + 7) + 0.05 * Math.sin(time * 1.4 + i)), a = Math.sin(u * Math.PI) * 0.7, l = 15 + 9 * rnd(i + 1), [x1, y1] = at(x + l, y), [x0, y0] = at(x - l, y + Math.sin(time * 6 + i) * 3), [mx, my] = at(x, y);
        g.fillStyle = `rgba(150,214,232,${a})`; g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(mx, my - l * 0.42, x0, y0); g.lineTo(x0 - l * 0.45, y0 - l * 0.32); g.lineTo(x0 - l * 0.32, y0); g.lineTo(x0 - l * 0.45, y0 + l * 0.32); g.lineTo(x0, y0); g.quadraticCurveTo(mx, my + l * 0.42, x1, y1); g.fill(); g.fillStyle = `rgba(6,14,24,${a})`; g.fillRect(x1 - l * 0.42, y1 - 2, 2.4, 2.4); }
      g.globalCompositeOperation = 'source-over';
    },
    /** 体の手前。肩の町、頭の梟、首の後ろの猫、灯の蛾、外套の内の蝙蝠と蛍、後ろを歩く鹿 */
    front(g: CanvasRenderingContext2D, b: Body) {
      if (!cells.length) return; const f = b.face, fast = Math.min(1, b.speed / (400 * Q));
      if (life >= 13) { g.save(); g.translate(...b.centre); g.rotate(-b.roll); g.translate(-b.centre[0], -b.centre[1]); const step = b.speed > 40 * Q ? 1 : 0, y = b.floor + 2 * Q - Math.abs(Math.sin(time * 7)) * 7 * Q * step; put(g, DEER, b.neck[0] * 0.25 + b.centre[0] * 0.75 - f * (104 + Math.sin(time * 0.4) * 12) * Q, y, 66 * Q, -f, Math.sin(time * 7) * 0.05 * step); g.restore(); }
      if (life >= 4) { const sway = Math.sin(time * 1.1) * 0.12 - fast * f * 0.3; put(g, BAT, b.hip[0] - 27 * Q * f, b.hip[1] + 27 * Q, 25 * Q, f, sway); }
      if (town) {
        g.save(); g.translate(...b.shoulder); g.rotate(b.lean * 0.62); g.scale(f, 1); const U = Q * (0.86 + glow[0] * 0.08), base = -4 * Q; g.translate(-10 * Q, 0);
        // 苔の下に垂れる根。体から生えているように見せる
        g.lineCap = 'round'; g.strokeStyle = '#1c2417'; for (let i = 0; i < (town < 2 ? 4 : town < 14 ? 9 : 14); i++) { const x = (town < 2 ? -17 + i * 4 : 4 - i * 3.9) * U, l = (6 + 11 * rnd(i + 30)) * U * (town < 2 ? 0.5 : 1), y = base + (i > 8 ? 15 : 6) * U, w = Math.sin(time * 1.4 + i) * 1.2 * U; g.lineWidth = (0.8 + rnd(i) * 0.9) * U; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - 2 * U, y + l * 0.5, x + w, y + l); g.stroke(); }
       
        put(g, MOSS, -11 * U, base + 9 * U, (town < 2 ? 22 : 38) * U); if (town >= 14) put(g, MOSS, -38 * U, base + 18 * U, 34 * U);
        const dark = town >= 12 ? 0.5 + 0.5 * Math.sin(time * 0.21) : 0; // 夜が更けると、窓がひとつずつ消えていく
        for (const [i, x, y, s, at] of HOUSES) { if (town < at) continue; put(g, i, x * U, base + y * U, s * U);
          if (i === MILL) { g.save(); g.translate(x * U, base + (y - s * 0.6) * U); g.rotate(late); g.strokeStyle = 'rgba(206,196,176,.75)'; g.lineWidth = 0.9 * U; g.beginPath(); for (let a = 0; a < 4; a++) { const c = Math.cos(a * 1.5708), d = Math.sin(a * 1.5708), r = s * 0.46 * U; g.moveTo(0, 0); g.lineTo(c * r, d * r); g.lineTo(c * r - d * r * 0.3, d * r + c * r * 0.3); g.lineTo(c * r * 0.25 - d * r * 0.3, d * r * 0.25 + c * r * 0.3); } g.stroke(); g.restore(); }
          if (town >= 5) { g.globalCompositeOperation = 'lighter'; (PANES[i] ?? []).forEach(([u, v], k) => { const a = rnd(i * 7 + k + at) < dark * 0.85 ? 0.05 : 0.9 + 0.1 * Math.sin(time * 5 + k * 3 + i); lit(g, (x + (u - 0.5) * s) * U, base + (y - (0.98 - v) * s) * U, 2 * U, a + glow[0]); }); g.globalCompositeOperation = 'source-over'; } }
        late += dt * (0.5 + fast * 9);
        g.globalCompositeOperation = 'lighter';
        if (town >= 10) for (const [x0, y0, x1, y1] of [[-28, -26, -15, -20], [-15, -20, 1, -20], [-39, -14, -28, -22]]) { if (x0 < -30 && town < 14) continue; for (let k = 0; k < 6; k++) { const u = k / 5, sag = Math.sin(u * Math.PI) * 5; lit(g, (x0 + (x1 - x0) * u) * U, base + (y0 + (y1 - y0) * u + sag) * U, 1.7 * U, 0.65 + 0.3 * Math.sin(time * 3 + k * 2)); } }
        if (town >= 15) { const a = Math.sin(time * 2.6) * 0.8; lit(g, (9 + Math.sin(a) * 4) * U, base + (1 - Math.cos(a) * 5) * U, 4.4 * U, 1); }
        g.globalCompositeOperation = 'source-over';
        if (town >= 13) { const x = (-22 + Math.sin(time * 0.13) * 17) * U, y = base - (52 + Math.cos(time * 0.13) * 5) * U, r = 4.4 * U; lit(g, x, y, r * 3.2, 0.28); g.fillStyle = '#efe6cd'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = 'rgba(150,140,120,.35)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.2, r * 0.25, 0, 7); g.arc(x + r * 0.35, y + r * 0.3, r * 0.18, 0, 7); g.fill(); }
        if (town >= 16) { g.globalCompositeOperation = 'lighter'; for (let k = 0; k < 3; k++) { const q = time * 0.55 + k * 0.37, j = Math.floor(q) + k * 50, u = (q % 1) * 1.6; if (u > 1) continue; const x = (-44 + 48 * rnd(j)) * U, y = base - (44 + 24 * rnd(j + 9)) * U, r = (3 + 13 * Math.sqrt(u)) * U; g.strokeStyle = `rgba(${['255,190,96', '190,214,255', '255,140,120'][j % 3]},${(1 - u) * 0.95})`; g.lineWidth = 1 * U; g.beginPath(); for (let a = 0; a < 12; a++) { const c = Math.cos(a * 0.5236), d = Math.sin(a * 0.5236); g.moveTo(x + c * r * 0.7, y + d * r * 0.7 + u * u * 5 * U); g.lineTo(x + c * r, y + d * r + u * u * 6 * U); } g.stroke(); } g.globalCompositeOperation = 'source-over'; }
        g.restore();
        if (town >= 6) { if ((puff -= dt) <= 0) { puff = 0.3; const c = Math.cos(b.lean * 0.62), s = Math.sin(b.lean * 0.62), x = -10.5 * Q * f, y = -14 * Q; smoke.push({ x: b.shoulder[0] + x * c - y * s, y: b.shoulder[1] + x * s + y * c, t: 0 }); }
          for (let i = smoke.length - 1; i >= 0; i--) { const p = smoke[i]; p.t += dt / 2.2; if (p.t >= 1) { smoke.splice(i, 1); continue; } p.x -= (b.speed * 0.35 + 6 * Q) * dt * f; p.y -= 17 * Q * dt; g.fillStyle = `rgba(190,196,214,${0.3 * (1 - p.t)})`; g.beginPath(); g.arc(p.x, p.y, (1.2 + p.t * 5) * Q, 0, 7); g.fill(); } }
      }
      if (life >= 10) put(g, CAT, b.shoulder[0] + 9 * Q * f, b.shoulder[1] + (1 + Math.sin(time * 1.2) * 0.5) * Q, 22 * Q, f, b.lean * 0.6);
      if (life >= 8) put(g, OWL, b.head[0] - 3 * Q * f, b.head[1] - 5 * Q, 25 * Q, f, b.lean * 0.3 + Math.sin(time * 0.5) * 0.05);
      if (life >= 9) { g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 12; i++) { const a = time * (0.4 + 0.3 * rnd(i)) + i * 2.1, x = b.hip[0] - (52 + 40 * rnd(i + 2) + Math.cos(a) * 20) * Q * f, y = b.hip[1] + (10 + 46 * rnd(i + 4) + Math.sin(a * 1.3) * 14) * Q; lit(g, x, y, 4 * Q, Math.max(0, Math.sin(time * 1.7 + i * 1.3)) * 0.9); } g.globalCompositeOperation = 'source-over'; }
      const moths = life >= 15 ? 9 : life >= 2 ? 2 : life ? 1 : 0;
      for (let i = 0; i < moths; i++) { const ring = life >= 15, a = ring ? time * 1.5 + (i / moths) * 6.283 : time * (2.1 + i * 0.5) + i * 2.6, r = (ring ? 32 : 17 + 7 * Math.sin(time * 1.3 + i * 2)) * Q, x = b.lamp[0] + Math.cos(a) * r, y = b.lamp[1] + Math.sin(a * (ring ? 1 : 1.4)) * r * (ring ? 0.45 : 0.8), s = 13 * Q; if (!cells[MOTH]) continue; g.save(); g.translate(x, y); g.rotate(a * 0.5); g.scale(0.25 + 0.75 * Math.abs(Math.sin(time * 17 + i * 2)), 1); g.drawImage(cells[MOTH], -s / 2, -s / 2, s, s); g.restore(); }
      if (glow[1] > 0.05) { g.globalCompositeOperation = 'lighter'; lit(g, b.neck[0] - 14 * Q * f, b.neck[1], 60 * Q, glow[1] * 0.5); g.globalCompositeOperation = 'source-over'; }
    },
  };
}
