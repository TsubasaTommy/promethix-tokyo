/**
 * 主人公の絵。立体の姿勢（./poses.ts）を横から見た向きで平らに写し、部位ごとに切った絵を骨に沿って置く。
 * 絵は public/karu/hero/（姿ごとに1枚）、部位の場所と関節は hero.json。どちらも public/karu/ に置く。
 */
import type { Pose, V3 } from './pose';
import { load, type P } from './art';
import { createGrain, type Grain } from './grain';
import { createHabits, NONE, type Quirk } from './habits';
import { createKin, type Body } from './kin';
import { createParts } from './parts';
import { clamp01 } from '../env';
import sheets from './hero.json';

export const HERO = 1280, SPAN = 6.4, BASE = 1.6, TALL = 1.9;
type V = V3;
/** シートの中の x, y, 幅, 高さ と、骨の始まり・終わり（切り抜きの左上から） */
type Part = number[];
type Name = 'cape' | 'torso' | 'head' | 'arm1' | 'arm2' | 'thighF' | 'shinF' | 'thighR' | 'shinR' | 'lamp';
const SHEETS = sheets as unknown as Record<Name, Part>[];
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V, b: V): V => add(a, b, -1);
const nrm = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const rot = (v: V, [x, y, z]: V3): V => {
  let [a, b, c] = v;
  [a, b] = [a * Math.cos(z) - b * Math.sin(z), a * Math.sin(z) + b * Math.cos(z)];
  [b, c] = [b * Math.cos(x) - c * Math.sin(x), b * Math.sin(x) + c * Math.cos(x)];
  return [a * Math.cos(y) + c * Math.sin(y), b, -a * Math.sin(y) + c * Math.cos(y)];
};
const bend = (a: V, goal: V, l1: number, l2: number, pole: V): [V, V] => {
  const d0 = sub(goal, a), d = Math.min((l1 + l2) * 0.995, Math.max(0.05, Math.hypot(...d0))), u = nrm(d0), k = pole[0] * u[0] + pole[1] * u[1] + pole[2] * u[2], w = nrm(add(pole, u, -k)), c = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  return [add(add(a, u, l1 * c), w, l1 * Math.sqrt(1 - c * c)), add(a, u, d)];
};
/** 武器の [長さ, 握る所（絵の左端からの割合）, 太さ, 柄の高さ（絵の上端からの割合。省くと真ん中）] */
const ARMS = [[0.7, 0.1, 1], [0.86, 0.1, 1], [0.92, 0.1, 1.05], [0.98, 0.1, 1.1], [0.92, 0.1, 1.05], [0.96, 0.15, 1.1, 0.37], [1, 0.1, 1.05], [1.02, 0.1, 1], [1, 0.1, 1], [1.05, 0.1, 1]];
/** 立体の姿勢を写す向き。真横から、少しだけこちらへ向ける */
const YAW = 0.42;
/** 絵の中の1ピクセルが、体のどれだけにあたるか */
const UNIT = 1 / 555;
/** 倒れた絵の、幅（背丈に対して）・体の中心・地面の高さ（絵に対する割合） */
const FALL = { wide: 1.34, mid: 0.5, foot: 0.9 };

/** ahead: 次の姿の絵も、先に読んでおくか */
export async function createHero(first: number, ahead = true) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = HERO;
  const g = canvas.getContext('2d')!, K = (HERO / SPAN) * TALL, Q = HERO / 768, shade = document.createElement('canvas'), sg = shade.getContext('2d')!;
  /** 外套の先が絵の端でまっすぐ切れているときだけ、ぼろ布のように裂く */
  const tatter = ([x, y, w, h]: Part) => {
    const d = sg.getImageData(x + 3, y, 1, h).data; let y0 = -1, y1 = 0; for (let i = 0; i < h; i++) if (d[i * 4 + 3] > 128) { if (y0 < 0) y0 = i; y1 = i; } if (y1 - y0 < 30 || y0 < 0) return;
    sg.globalCompositeOperation = 'destination-out'; sg.beginPath(); sg.moveTo(x - 2, y + y0 - 40); let v = y0 - 40, i = 0;
    while (v < y1 + 40) { const r = Math.abs(Math.sin(++i * 12.9898) * 43758.5453) % 1, deep = Math.min(w * 0.3, 26 + r * 74); sg.lineTo(x + deep, y + v + 5 + r * 7); v += 13 + r * 20; sg.lineTo(x + deep * 0.12 * (i % 3), y + v); }
    sg.lineTo(x - 2, y + v); sg.fill(); sg.globalCompositeOperation = 'source-over';
  };
  /** 姿の絵。いまの姿と次の姿だけを持つ */
  const art = new Map<number, { body: ImageBitmap; far: ImageBitmap; arm: ImageBitmap | null }>(), asked = new Set<number>();
  const want = async (f: number) => {
    if (f >= SHEETS.length || asked.has(f)) return; asked.add(f);
    try {
      const n = String(f).padStart(2, '0'), [raw, arm] = await Promise.all([load(`hero/${n}`), f < ARMS.length ? load(`arms/${n}`).catch(() => null) : null]);
      shade.width = raw.width; shade.height = raw.height; sg.drawImage(raw, 0, 0); tatter(SHEETS[f].cape);
      const body = await createImageBitmap(shade); raw.close(); sg.globalCompositeOperation = 'source-atop'; sg.fillStyle = 'rgba(5,7,14,.55)'; sg.fillRect(0, 0, body.width, body.height); sg.globalCompositeOperation = 'source-over';
      art.set(f, { body, far: await createImageBitmap(shade), arm });
    } catch (e) { asked.delete(f); throw e; }
  };
  const grown = createParts(K); grown.want(first); await want(first);
  const scarf = Array.from({ length: 16 }, () => ({ x: 0, y: 0, ox: 0, oy: 0 }));
  const grain = createGrain(Q), kin = createKin(Q), habits = createHabits(Q); let hand0: P = [0, 0];
  const trail: { h: P; t: P; age: number; v: number }[] = []; // 剣の軌跡。手元と切っ先の、少し前までの場所
  let fresh = true, used = first, lean = 0, leanV = 0, old: P = [0, 0];
  let laid: ImageBitmap | null = null, laying = false;
  return {
    canvas, glint: grain.glint,
    /** 力尽きて倒れた絵（hero/fall.webp。最初の夜の終わりだけ）を読んでおく */ rest() { if (!laid && !laying) { laying = true; load('hero/fall').then((b) => { laid = b; }).catch(() => { laying = false; }); } },
    /** draw で描いた体を、倒れた絵に替える */
    lay() { if (!laid) return; const w = K * FALL.wide, h = (w * laid.height) / laid.width; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, HERO, HERO); g.drawImage(laid, HERO / 2 - w * FALL.mid, HERO - (BASE / SPAN) * HERO - h * FALL.foot, w, h); },
    draw(p: Pose, dt: number, time: number, wind: number, form: number, titles: number, lampRgb: string, roll = 0, slash = 0, body: { ripe: number; big: number; spread: number; grain: Grain; speed: number; quirk?: Quirk; /** 姿見のとき。影も絵の中に描く */ mirror?: boolean }): { lamp: P; /** 部位の場所。grain.ts の並び */ spots: P[] } {
      if (art.has(form)) { if (form !== used) { used = form; for (const k of art.keys()) if (k !== form && k !== form + 1) { art.delete(k); asked.delete(k); } } } else void want(form).catch(() => {});
      if (ahead) { void want(form + 1).catch(() => {}); grown.want(form + 1); }
      const A = art.get(used)!, parts = SHEETS[used], k0 = K * UNIT;
      g.setTransform(1, 0, 0, 1, 0, 0); if (body.mirror) grain.keep(canvas, dt); g.clearRect(0, 0, HERO, HERO); g.imageSmoothingQuality = 'high';
      const cy = Math.cos(YAW), sy = Math.sin(YAW), X0 = HERO / 2, Y0 = HERO - (BASE / SPAN) * HERO, lift = form >= 8 ? 0.06 + Math.sin(time * 1.4) * 0.02 : 0;
      const S = (v: V): P => { const c = Math.cos(p.turn), s = Math.sin(p.turn), x = v[0] * c + v[2] * s, z = -v[0] * s + v[2] * c; return [X0 + (z * cy - x * sy) * K, Y0 - (v[1] + lift) * K]; };
      const hip: V = [p.hip[0], 0.53 + p.hip[1], p.hip[2]], H1 = (v: V) => add(hip, rot(v, p.hipR)), C1 = (v: V) => H1(add([0, 0.1, 0], rot(v, p.chestR)));
      const neck = C1([0, 0.255, 0]), mid = C1([0, 0.19, 0]), sR = C1([-0.1, 0.185, 0]), sL = C1([0.1, 0.185, 0]), blade = nrm(p.blade);
      const hR = add(mid, p.hR), hL0 = add(mid, p.hL), hl = add(hR, blade, -0.085), hL = [0, 1, 2].map((i) => hL0[i] + (hl[i] - hL0[i]) * p.two) as V;
      const [eR, wR] = bend(sR, hR, 0.17, 0.16, [-0.75, -0.7, -0.45]), [eL, wL] = bend(sL, hL, 0.17, 0.16, [0.75, -0.7, -0.45]);
      const foot = (f: V3): V => [f[0], 0.05 + f[1], f[2]], jR = H1([-0.05, 0.02, 0]), jL = H1([0.05, 0.02, 0]);
      const [kR, aR] = bend(jR, foot(p.fR), 0.245, 0.24, [-0.16, 0, 1]), [kL, aL] = bend(jL, foot(p.fL), 0.245, 0.24, [0.16, 0, 1]);
      /** 向き。振り向いたときは絵を裏返し、回っている途中は細くする */
      const f0 = S(add(hip, [0, 0, 0.3]))[0] - S(hip)[0], face = f0 < 0 ? -1 : 1, thin = Math.max(0.55, Math.min(1, Math.abs(f0) / (0.24 * K)));
      /** 部位を、骨 a→b に合わせて置く。lo・hi は、奥行きで骨が短く見えるときの縮みの範囲 */
      const put = (n: Name, a: P, b: P, lo = 0.7, hi = 1.18, far = false, wide = 1) => {
        const q = parts[n], bx = q[6] - q[4], by = q[7] - q[5], l0 = Math.hypot(bx, by), l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.min(hi, Math.max(lo, l / (l0 * k0)));
        g.save(); g.translate(...a); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0])); g.scale(k0 * m, k0 * face * wide); g.rotate(-Math.atan2(by, bx)); g.drawImage(far ? A.far : A.body, q[0], q[1], q[2], q[3], -q[4], -q[5], q[2], q[3]); if (!far) grain.part(g, n, bx, by, -q[4], -q[5]); g.restore();
      };
      const nk = S(neck), hp = S(hip), hd = S(add(neck, rot([0, 0.12, 0.012], p.headR))), up = Math.atan2(nk[1] - hp[1], nk[0] - hp[0]);

      const back = S(C1([0, 0.17, -0.03])), rear = S(H1([0, 0.02, -0.05])), limbs = (far: boolean) => grown.draw(g, used, far, back, rear, up, face, thin, time, body.ripe, body.big, body.spread);
      grain.begin(body.grain, lampRgb, time, dt, face); if (body.mirror) grain.shadow(g, HERO, Y0); grain.ground(g, Y0, [[S(aR), p.fR[1] < 0.025], [S(aL), p.fL[1] < 0.025]], (body.speed * HERO) / SPAN);
      const own: Body = { neck: nk, shoulder: S(sR), head: hd, hip: hp, lamp: hp, floor: Y0, face, lean: ((up + 10.9956) % 6.2832) - 3.1416, speed: (body.speed * HERO) / SPAN, roll, busy: slash > 0 || Math.abs(roll) > 0.02, centre: [X0, Y0 - 1.05 * (HERO / SPAN)] };
      kin.begin(time, dt, ...grain.kin); habits.begin(time, dt, body.quirk ?? NONE);
      limbs(true); kin.behind(g, own); habits.behind(g, own);
      /* 外套。1枚の絵を縦に細く切り、先へ行くほど大きく波打たせる。根元はばねで遅れてついてくる */
      { const q = parts.cape, vx = fresh ? 0 : (nk[0] - old[0]) / Math.max(dt, 0.008) / K, vy = fresh ? 0 : (nk[1] - old[1]) / Math.max(dt, 0.008) / K, h = Math.min(dt, 1 / 30), goal = Math.max(-0.9, Math.min(0.9, vy * 0.22 - (wind - 0.7) * 0.12)); old = nk;
        leanV += ((goal - lean) * 70 - leanV * 9) * h; lean += leanV * h; const slow = Math.max(0.72, Math.min(1.16, 0.9 + wind * 0.08 + Math.abs(vx) * 0.03));
        const rest = Math.atan2(q[7] - q[5], q[6] - q[4]), tilt = Math.max(-0.7, Math.min(0.7, (face > 0 ? up : Math.PI - up) - rest > Math.PI ? 0 : ((face > 0 ? up : -Math.PI - up) - rest) * 0.45)), root = q[4] + (q[6] - q[4]) * 0.75, top = q[5] + (q[7] - q[5]) * 0.9, wx = nk[0], wy = nk[1] + 0.02 * K;
        g.save(); g.translate(wx, wy); g.scale(k0 * face * thin, k0); g.rotate((Number.isFinite(tilt) ? tilt : 0) + lean); const slope = (d: number) => (d / 330) * (0.24 + 0.53 * (d / 330)), worst = slope(root); // 波の傾きの上限
        /* 帯の幅は、先端の 2px と同じずれに収まるだけ、根元へ向かって広げる。どの画素も2度ずつ重なる */
        for (let x = 0, step = 2; x < q[2]; x += step) { const d = Math.max(0, root - x), u = d / 330, y = Math.sin(time * 4.2 - d * 0.021) * 15 * u * u + Math.sin(time * 7.3 - d * 0.043) * 5 * u * u, sx = u > 0 ? 1 + (slow - 1) * Math.min(1, u) : 1; step = d ? Math.max(2, Math.min(12, Math.floor((2 * worst) / slope(d)))) : q[2] - x; const w = Math.min(d ? step * 2 : step, q[2] - x); for (let i = d ? 1 : 2; i > 0; i--) g.drawImage(A.body, q[0] + x, q[1], w, q[3], (x - root) * sx, y - top, w * sx, q[3]); }
        const cloth = (x: number, y: number): P => { const d = Math.max(0, root - x), u = d / 330, sx = u > 0 ? 1 + (slow - 1) * Math.min(1, u) : 1; return [(x - root) * sx, y - top + Math.sin(time * 4.2 - d * 0.021) * 15 * u * u + Math.sin(time * 7.3 - d * 0.043) * 5 * u * u]; }; grain.cape(g, q[2], q[3], cloth); kin.cape(g, q[2], q[3], cloth);
        g.restore(); }
      limbs(false);
      /* 緋い布。倒した相手の通り名が縫い込まれ、最後まで残る */
      const seg = (9 + Math.min(12, titles * 0.45)) * Q, root: P = [nk[0] - 0.05 * K * face, nk[1] + 0.03 * K], air = wind + 0.5;
      if (fresh) scarf.forEach((c, i) => { c.x = c.ox = root[0] - i * seg * 0.8; c.y = c.oy = root[1] + i * seg * 0.3; });
      const h2 = Math.min(dt, 1 / 30) ** 2; scarf[0].x = root[0]; scarf[0].y = root[1];
      for (let i = 1; i < 16; i++) { const c = scarf[i], x = (c.x - c.ox) * 0.93, y = (c.y - c.oy) * 0.93; c.ox = c.x; c.oy = c.y; c.x += x - (900 + air * 2600 + Math.sin(time * 2.6 - i * 0.7) * 700) * Q * h2; c.y += y + (1700 - air * 700 + Math.sin(time * 3.3 - i * 0.8) * 900) * Q * h2; }
      for (let r = 0; r < 4; r++) for (let i = 1; i < 16; i++) { const c = scarf[i], b = scarf[i - 1], d = Math.hypot(c.x - b.x, c.y - b.y) || 1; c.x = b.x + ((c.x - b.x) / d) * seg; c.y = Math.min(b.y + ((c.y - b.y) / d) * seg, Y0 + 12); }
      fresh = false;
      { const L: P[] = [], R: P[] = []; scarf.forEach((c, i) => { const a = scarf[Math.max(0, i - 1)], b = scarf[Math.min(15, i + 1)], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = i / 15, w = (2.6 + u * (3 + Math.min(5, titles * 0.2)) - (u > 0.86 ? (u - 0.86) * 60 : 0)) * Q * (1 + 0.18 * Math.sin(i * 1.7 - time * 3)); L.push([c.x - ((b.y - a.y) / d) * w, c.y + ((b.x - a.x) / d) * w]); R.push([c.x + ((b.y - a.y) / d) * w, c.y - ((b.x - a.x) / d) * w]); });
        const q = g.createLinearGradient(scarf[0].x, scarf[0].y, scarf[15].x, scarf[15].y); q.addColorStop(0, '#25080b'); q.addColorStop(0.5, '#3b0c10'); q.addColorStop(1, '#541214');
        const soft = (l: P[]) => { for (let i = 1; i < l.length - 1; i++) g.quadraticCurveTo(...l[i], (l[i][0] + l[i + 1][0]) / 2, (l[i][1] + l[i + 1][1]) / 2); g.lineTo(...l.at(-1)!); };
        g.fillStyle = q; g.beginPath(); g.moveTo(...L[0]); soft(L); const B = [...R].reverse(); g.lineTo(...B[0]); soft(B); g.fill(); g.strokeStyle = 'rgba(20,4,6,.5)'; g.lineWidth = 1.4 * Q; g.beginPath(); g.moveTo(...R[0]); soft(R); g.stroke(); }
      g.strokeStyle = 'rgba(214,170,96,.62)'; g.lineWidth = 0.9 * Q; g.beginPath(); for (let i = 0; i < Math.min(28, titles); i++) { const u = 1 + (i / 28) * 13.5, c = scarf[Math.floor(u)], d = scarf[Math.floor(u) + 1], e = u % 1, l = Math.hypot(d.x - c.x, d.y - c.y) || 1, nx = -(d.y - c.y) / l, ny = (d.x - c.x) / l, w = (1.2 + (i * 7) % 3 * 0.5) * Q, x = c.x + (d.x - c.x) * e, y = c.y + (d.y - c.y) * e; g.moveTo(x - nx * w, y - ny * w); g.lineTo(x + nx * w * 0.6, y + ny * w * 0.6); } g.stroke();

      /** 武器 */
      const arm = A.arm, [len0, grip, fat, axis = 0.5] = ARMS[used] ?? [1, 0, 1], len = len0 * grain.reach, a0 = S(hR), t = S(add(hR, blade, len));
      const wield = (bmp: ImageBitmap, at: P, a: number, l: number, k: number, flip = 1) => { const s = (len * K) / (bmp.width * (1 - grip)), m = Math.max(0.35, l); g.save(); g.translate(...at); g.rotate(a); g.scale(s * m * k, s * fat * k * flip); g.drawImage(bmp, -bmp.width * grip, -bmp.height * axis); g.restore(); };
      const point = Math.atan2(t[1] - a0[1], t[0] - a0[0]), seen = Math.hypot(t[0] - a0[0], t[1] - a0[1]) / (len * K);

      put('arm1', S(sL), S(eL), 0.6, 1.15, true); put('arm2', S(eL), S(wL), 0.6, 1.15, true);
      put('thighR', S(jL), S(kL)); put('shinR', S(kL), S(aL)); put('thighF', S(jR), S(kR)); put('shinF', S(kR), S(aR));
      if (used === 7 && arm) for (let i = 0; i < 4; i++) { const an = -2.5 + i * 0.5; wield(arm, [nk[0] + Math.cos(an) * 104 * Q * face, nk[1] + Math.sin(an) * 92 * Q + Math.sin(time * 1.8 + i) * 6 * Q], face > 0 ? an + 0.15 : Math.PI - an - 0.15, 1, 0.42); } // 宙に浮く四本の剣
      put('torso', hp, nk, 0.86, 1.06, false, thin); put('head', [nk[0] + 0.01 * K * face, nk[1]], hd, 1, 1, false, 1);
      grain.gaze(g, (body.speed * HERO) / SPAN); grain.tags(g, hp, (hp[0] - hand0[0]) / K); hand0 = hp;
      if (arm) wield(arm, a0, point, seen, 1, face);
      else { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.6 * Q; g.beginPath(); g.moveTo(...a0); g.lineTo(...t); g.stroke(); }
      grain.blade(g, a0, t); grain.after(g, [S(sR), S(eR), S(wR), t], slash);
      /* 剣の軌跡。体の回転（roll）を戻した向きで覚えるので、宙返りの間も弧がつながる */
      { const [cx, cyy] = own.centre, spin = (q: P, a: number): P => { const x = q[0] - cx, y = q[1] - cyy; return [cx + x * Math.cos(a) - y * Math.sin(a), cyy + x * Math.sin(a) + y * Math.cos(a)]; }, h = spin(a0, -roll), e = spin(t, -roll), b = trail.at(-1);
        for (const q of trail) q.age += dt; while (trail.length && trail[0].age > 0.13) trail.shift();
        if (slash > 0) { let v = 0; if (b) { const A0 = Math.atan2(b.t[1] - b.h[1], b.t[0] - b.h[0]), l0 = Math.hypot(b.t[0] - b.h[0], b.t[1] - b.h[1]), l1 = Math.hypot(e[0] - h[0], e[1] - h[1]); let d = Math.atan2(e[1] - h[1], e[0] - h[0]) - A0; d = ((d + 9.4248) % 6.2832) - 3.1416; v = clamp01((Math.abs(d) / Math.max(dt, 0.004) - 11) / 14); /* 構え直すときの、ゆっくりした動きには引かない */ const m = Math.min(10, Math.ceil(Math.abs(d) / 0.12)); for (let i = 1; i < m; i++) { const u = i / m, x = b.h[0] + (h[0] - b.h[0]) * u, y = b.h[1] + (h[1] - b.h[1]) * u, l = l0 + (l1 - l0) * u, a = A0 + d * u; trail.push({ h: [x, y], t: [x + Math.cos(a) * l, y + Math.sin(a) * l], age: dt * (1 - u), v }); } } trail.push({ h, t: e, age: 0, v }); }
        g.globalCompositeOperation = 'lighter';
        let run = 0; // 描き始めは細く薄くする（切り口が四角い板に見えないように）
        for (let i = 1; i < trail.length; i++) { const p0 = trail[i - 1], p1 = trail[i], w0 = Math.min(1, run / (110 * Q)), gap = Math.hypot(p1.t[0] - p0.t[0], p1.t[1] - p0.t[1]), k0 = Math.max(0, 1 - p1.age / 0.13); run += gap; const w1 = Math.min(1, run / (110 * Q)), k = k0 * w1, at = (q: { h: P; t: P }, u: number) => spin([q.h[0] + (q.t[0] - q.h[0]) * u, q.h[1] + (q.t[1] - q.h[1]) * u], roll); if (gap < 2) continue;
          for (const [u, w, c] of [[0.3, 0.07, lampRgb], [0.45, 0.09, lampRgb], [0.58, 0.11, lampRgb], [0.7, 0.13, lampRgb], [0.8, 0.16, lampRgb], [0.88, 0.2, '255,250,235'], [0.95, 0.4, '255,250,235']] as [number, number, string][]) { g.fillStyle = `rgba(${c},${w * k * k * slash * p1.v})`; g.beginPath(); g.moveTo(...at(p0, 1 - (1 - u) * k0 * w0)); g.lineTo(...at(p0, 1)); g.lineTo(...at(p1, 1)); g.lineTo(...at(p1, 1 - (1 - u) * k)); g.fill(); } }
        if (slash > 0.05) { g.strokeStyle = `rgba(${lampRgb},${0.3 * slash})`; g.lineCap = 'round'; for (const w of [16, 7]) { g.lineWidth = w * Q; g.beginPath(); g.moveTo(a0[0] + (t[0] - a0[0]) * 0.25, a0[1] + (t[1] - a0[1]) * 0.25); g.lineTo(...t); g.stroke(); } }
        g.globalCompositeOperation = 'source-over'; }
      put('arm2', S(eR), S(wR), 0.6, 1.15); put('arm1', S(sR), S(eR), 0.6, 1.15); grain.ribbon(g, S(wR), point);

      /* 腰の灯。絵の中の灯の場所に、光を重ねる */
      const tq = parts.torso, [ox, oy] = parts.lamp, la = up - face * Math.atan2(tq[7] - tq[5], tq[6] - tq[4]);
      const lamp: P = [hp[0] + (ox * Math.cos(la) - oy * face * Math.sin(la)) * k0, hp[1] + (ox * Math.sin(la) + oy * face * Math.cos(la)) * k0], mood = habits.lamp(), glow = (40 + form * 3) * Q * Math.max(0.1, mood.k), dead = lampRgb === '0,0,0'; lamp[0] += mood.dx * Q * face; lamp[1] += mood.dy * Q;
      if (dead) { g.globalCompositeOperation = 'source-atop'; const q = g.createRadialGradient(...lamp, 4, ...lamp, 34 * Q); q.addColorStop(0, 'rgba(4,4,6,.96)'); q.addColorStop(1, 'rgba(4,4,6,0)'); g.fillStyle = q; g.fillRect(lamp[0] - glow, lamp[1] - glow, glow * 2, glow * 2); g.globalCompositeOperation = 'source-over'; }
      else { const q = g.createRadialGradient(...lamp, 1, ...lamp, glow); q.addColorStop(0, 'rgba(255,240,200,.75)'); q.addColorStop(0.14, `rgba(${lampRgb},.55)`); q.addColorStop(0.4, `rgba(${lampRgb},.16)`); q.addColorStop(1, `rgba(${lampRgb},0)`); g.fillStyle = q; g.fillRect(lamp[0] - glow, lamp[1] - glow, glow * 2, glow * 2); }
      if (!dead) grain.fire(g, lamp, (body.speed * HERO) / SPAN); own.lamp = lamp; kin.front(g, own); habits.front(g, own, S(hL)); const mouth: P = [hd[0] + 30 * Q * face, hd[1] + 26 * Q]; grain.breath(g, mouth, (body.speed * HERO) / SPAN);
      const mix = (a: P, b: P, u: number): P => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
      return { lamp, spots: [mix(a0, t, 0.55), S(wR), mix(S(kR), S(aR), 0.6), [hp[0], hp[1] + 22 * Q], [hd[0] + 20 * Q * face, hd[1] + 12 * Q], mix(hp, nk, 0.62), [nk[0] - 95 * Q * face, nk[1] + 95 * Q], lamp, [X0 - 30 * Q * face, Y0 - 10 * Q], [mouth[0] + 6 * Q * face, mouth[1]], [own.shoulder[0] - 18 * Q * face, own.shoulder[1] - 16 * Q], [nk[0] - 24 * Q * face, nk[1] + 6 * Q], [hp[0] - 12 * Q * face, hp[1] + 4 * Q]] };
    },
  };
}
export type Hero = Awaited<ReturnType<typeof createHero>>;
