/**
 * 体の細部。強化を打つたびに、主人公のどこかが少しずつ変わる。
 * 力=剣 / 手数=腕 / 力=足（剣と一緒に育つ） / 魂呼び=腰の名札と目 / 技=胸の刻み / 転生の札=外套の刺繍 / 体の段の合計=腰の灯 / いまの姿の技の段=影 / 越えた夜=息 / 全部の姿の技の段=肩の町 / 越えた夜=棲みつく生き物（この2つを描くのは kin.ts）。
 * 段（STEPS・ARTS・CARDS）を越えるごとに見えるものが1つ増え、その間は明るさだけがなめらかに伸びる。
 * 体の強化は転生で0に戻るので、夜ごとにまた育つ。技と札のぶんは残る。
 */
import type { P } from './art';
import type { Word } from './data';
import { clamp01 } from '../env';
import { bodyLevels, mark, type Save } from './sim';

/** 力と手数の段 / 魂呼びの段 */
export const STEPS = [1, 2, 4, 6, 9, 12, 16, 20, 26, 32, 40, 50, 60, 70, 80, 92], CALLS = [1, 2, 3, 4, 6, 8, 10, 12, 15, 18, 21, 24, 28, 32, 36, 40], ARTS = [1, 3, 6, 10, 16, 24, 34, 50, 70, 95, 125, 160], CARDS = [1, 3, 6, 10, 20, 35, 55, 80, 110, 140, 175, 205];
export const FIRE = [3, 8, 16, 26, 38, 52, 68, 86, 104, 124, 146, 168, 192, 216], SHADE = [1, 4, 10, 18, 28, 40, 55, 72, 92, 115, 140, 170], NIGHTS = [1, 2, 3, 5, 7, 10, 14, 19, 26, 35, 47, 62];
/** 肩の町（全部の姿の技の段の合計）と、棲みつく生き物（越えた夜の数） */
export const HOME = [6, 16, 32, 60, 100, 160, 240, 340, 460, 600, 760, 940, 1140, 1360, 1600, 1860], KIN = [1, 2, 3, 5, 7, 10, 14, 19, 26, 34, 43, 52, 61, 70, 80, 89];
const WORDS: [name: Word, at: number[], lines: string[]][] = [
  [['刃', 'やいば'], STEPS, ['刃に灯の色がひとすじ映る', '刃のふちがほのかに赤い', '鍔もとに読めない字がひとつ浮く', '字が二つに増える', '剣がわずかに伸びる', '切っ先に火が残る', '刃のふちが焼けた鉄の色になる', '振らなくても刃が熱い', '字が刃の半分まで届く', '刃が金色に変わる', '切っ先の火が大きくなる', '剣がまた伸びる', '字が切っ先まで埋まる', '剣にもうひとつの剣が重なって見える', '刃が白く透ける', '重なった剣が少し遅れて動く']],
  [['腕', 'うで'], STEPS, ['手首に細い紐が巻かれる', '紐の先が風になびく', '手甲に刻みが一本入る', '紐が二本になる', '刻みが肘まで伸びる', '紐が少し長くなる', '刻みが灯の色に光る', '三本目の紐が結ばれる', '刻みが二の腕へ渡る', '紐の先が焦げている', '振った腕が残像を連れる', '四本目の紐は誰が結んだのか分からない', '刻みが肩まで届く', '残像が二つになる', '紐の先が燃えている', '残像が三つになる']],
  [['足', 'あし'], STEPS, ['踏んだ所に火の粉が立つ', '足あとが少しのあいだ赤い', '脛当てに筋が一本光る', '足あとがはっきり残る', '筋が膝まで伸びる', '膝に灯が入る', '小石が足もとで浮く', '足あとが長く残る', '筋が腿へ渡る', '浮く石が増える', '足あとに小さな炎が立つ', '石が膝の高さまで昇る', '足あとの炎が高くなる', '石が光を帯びる', '足あとがなかなか消えない', '足もとがいつも明るい']],
  [['名札', 'なふだ'], CALLS, ['腰に斬った名の札が下がる', '二枚目の名札。歩くたびに鳴る', '三枚目は字がかすれている', '四枚目はていねいな字で書いてある', '五枚目に見覚えがある', '六枚目を拾った覚えがない', '名札の一枚が薄く光る', '八枚目はまだ温かい', '名札がひとりでに揺れる', '十枚目で紐を替えた', '名札がみな同じ方を向く', '十二枚目には何も書いていない', '半分の名札が光っている', '十四枚目が小さな声を出す', '十五枚目に「騎士」と書いてある', '最後の一枚は裏が鏡になっている']],
  [['目', 'め'], CALLS, ['赤い目が一度だけ強く光る', '目の赤が鎧の縁に映る', '目の光が呼吸に合わせて揺れる', '赤い目を見た悪魔が後ずさる', '振り向くと目の光が跡を引く', '目の赤に金が混じる', '瞳の中に小さな瞳がある', '目の光が兜の内側を照らす', '目の色が金に変わる', '目の跡が長くなる', '面の隙間から、光が漏れる', '目から、火の粉がこぼれる', '瞳が二つに割れる', '目の色が白に近づく', '額に三つ目の光が開く', '目を閉じても光っている']],
  [['胸', 'むね'], ARTS, ['胸当てに傷のような光が走る', '光の傷が枝分かれする', '傷があばらの形をなぞる', '傷が鼓動に合わせて明るむ', '傷が背へ回る', '傷のひとつが字に見える', '傷が喉もとへ昇る', '傷どうしがつながり始める', '胸の真ん中に光が集まる', '傷が紋の形になっていく', '鎧のほうが傷に合わせて動く', '鎧の下に光しか見えない']],
  [['外套', 'がいとう'], CARDS, ['外套に金の糸がひと針入る', '糸が三針に増える', '針目が列になる', '列の端が角を曲がる', '刺繍が二段になる', '刺繍が裾へ下りていく', '糸が風のないときも光る', '刺繍の中に道が見える', '道のところどころに灯がある', '刺繍が外套の半分を埋める', '道がはじめの場所へ戻っている', '刺繍が最後のひと針を残して止まる']],
  [['灯', 'ともしび'], FIRE, ['腰の灯の火が指ひとつぶん伸びる', '火の先がうしろへなびく', '灯のまわりを火の粉が回り始める', '火の芯に青い色が混じる', '火が二股に分かれる', '灯から、光の筋がひとつ漏れる', '光の筋が三つに増える', '回る火の粉が輪になる', '火が灯の外まで伸びる', '体が揺れても火は揺れない', '火の中に小さな角の影が見える', '火の粉の輪が二重になる', '光の筋が肩に届く', '火が進む方へ引かれている']],
  [['影', 'かげ'], SHADE, ['足もとの影がはっきり見える', '影が濃くなる', '影にも目が灯る', '影が灯とは別に揺れる', '影のふちが燃えている', '影のほうが背が高い', '影がときどき揺れてほどける', '影が二つになる', '二つ目の影は違う方を指す', '影がときどき振り向く', '影が三つになる', '影のほうに色がある']],
  [['息', 'いき'], NIGHTS, ['吐く息が白く見える', '息に火の粉が混じる', '息が灯の色になる', '息が二筋に分かれる', '息が濃くなる', '息が長く尾を引く', '息の中で火が弾ける', '息が字の形にほどける', '次の息までが長くなる', '息が、上へ昇らず、下へ落ちる', '吐いた息が羽の形になる', 'もう息をしていない。灯だけが息をしている']],
  [['肩', 'かた'], HOME, ['肩当ての継ぎ目に苔が生える', '苔が広がって、小さな白い花が咲く', '苔に、細い木が一本、根を張る', '木のそばに指先ほどの家が一軒建つ', '家の窓に灯がともる', '煙突から、煙が上がる', '長屋が建つ', '礼拝堂が建つ', '風車が建つ。走ると速く回る', '屋根から屋根へ明かりの紐が渡る', '時計塔が建つ。針は少しだけ進んでいる', '夜が更けると窓の灯がひとつずつ消える', '町の上に豆粒ほどの月が昇る', '家が背中のほうまで続いている', '町の端で悪魔が山に祈っている。山とはこの体のことらしい', '町で祭りが始まる。花火が耳のそばで小さく開く']],
  [['棲みつくもの', 'すみつくもの'], KIN, ['腰の灯に蛾が一匹寄ってくる', '蛾が二匹になる', '鴉が一羽、背にとまる。剣を振ると飛び立ち、静かになると戻る', '外套の内側で蝙蝠が眠っている', '鴉が二羽になる', '背の後ろに枝で編んだ巣ができる', '巣の卵が孵る。雛は剣の音で鳴きやむ', '白い梟が頭の上で目を閉じている', '外套の裾に蛍が棲みつく', '黒い猫が肩当ての上で寝ている。斬っても起きない', '鴉が五羽になる。一羽だけ、いつも遅れて戻る', '外套の布の中を魚の群れが泳ぐ', '小さな鹿が後ろをついて歩く', '雛が巣立って、鴉の列に混じる', '蛾が灯のまわりに輪をつくる', '鴉たちがもう飛び立たない。剣の動きを覚えてしまった']],
];
export interface Turn { id: string; name: Word; text: string }
export const TURNS: Turn[] = WORDS.flatMap(([name, at, lines], w) => at.map((_, i) => ({ id: `${w}.${i}`, name, text: lines[i] })));
const passed = (at: number[], l: number) => { let n = 0; while (n < at.length && l >= at[n]) n++; return n; };
export interface Grain { /** 体の強化5つの段 */ lv: number[]; /** 覚えた技と節目の合計 */ arts: number; cards: number; form: number; /** いまの姿の技の段の合計 */ craft: number; nights: number; /** 全部の姿の、技の段の合計 */ learned: number; /** 目。shut は、まだ光らない（最初の夜）。cursed は、呪いの目が開いたとき */ eye?: 'shut' | 'cursed'; }
export const grainOf = (s: Save, form: number): Grain => ({ lv: s.body, arts: s.best.flat().reduce((a, l) => a + (l ? 1 + mark(l) : 0), 0), cards: s.fates.length, form, craft: s.skill[form]?.reduce((a, l) => a + l, 0) ?? 0, nights: s.night, learned: s.best.flat().reduce((a, l) => a + l, 0) });
/** その部位を動かしている数 */
const valueOf = (g: Grain, w: number): number => (w < 5 ? g.lv[w] : [g.arts, g.cards, bodyLevels(g.lv), g.craft, g.nights, g.learned, g.nights][w - 5]);
/** いま、どこまで変わっているか（TURNS の id の一覧） */
export const turnsOf = (g: Grain): string[] => WORDS.flatMap(([, at], w) => Array.from({ length: passed(at, valueOf(g, w)) }, (_, i) => `${w}.${i}`));

/** 影の、いくつ目の変化まで来ているか */
export const shadeOf = (g: Grain): number => passed(SHADE, g.craft);
/** 次の変化まで、あといくつ打つか（もう無ければ 0）と、その言い方 */
export const nextTurn = (g: Grain, w: number): number => { const v = valueOf(g, w), a = WORDS[w][1].find((x) => x > v); return a ? Math.ceil(a - v) : 0; };
export const WHERE = ['力をあと%段', '手数をあと%段', '力をあと%段', '魂呼びをあと%段', '魂呼びをあと%段', '技の習得か節目をこれまでの最高よりあと%つ多く', '転生の札をあと%枚', '体の強化をどれでもあと%段', 'いまの姿の技をあわせてあと%段', '夜をあと%回越える', 'どの姿の技でもこれまでの最高よりあわせてあと%段高く', '夜をあと%回越える'];

/** 目の隙間の両端（hero.json の head の絵の中の場所） */
const EYES: [number, number, number, number][] = [[65, 47, 99, 68], [141, 87, 177, 104], [98, 77, 138, 92], [63, 47, 93, 69], [125, 61, 159, 83], [46, 70, 61, 78], [38, 102, 65, 122], [42, 94, 64, 108], [68, 83, 96, 102], [90, 86, 115, 109], [149, 118, 172, 126]];
/** 段に応じた、焼けた鉄の色 */
const HEAT: [number, number, number, number][] = [[0, 130, 22, 12], [5, 215, 40, 18], [12, 255, 92, 30], [24, 255, 170, 60], [48, 255, 214, 120], [90, 255, 246, 226]];
/** 最後の姿の目。冒頭で開いた目・最後の相手の目と同じ赤 */
const CURSED = '255,44,38';
const heat = (l: number, hue: number[]): string => { let i = 0; while (i < HEAT.length - 2 && l >= HEAT[i + 1][0]) i++; const a = HEAT[i], b = HEAT[i + 1], u = clamp01((l - a[0]) / (b[0] - a[0])), v = Math.min(0.55, Math.max(0, (l - 90) / 80)); return [1, 2, 3].map((k) => Math.round((a[k] + (b[k] - a[k]) * u) * (1 - v) + (hue[k - 1] * 0.5 + 127) * v)).join(','); };
const rnd = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

/** 刺繍の道の、i 番目の針目の場所。外套の上を、角を曲がりながら折り返して下りていく */
const road = (i: number, w: number, h: number): P => { const row = Math.floor(i / 14), k = i % 14, u = (row % 2 ? 13 - k : k) / 13, step = ((Math.floor(k / 3) + row) % 2) * 0.026, d = 0.12 + row * 0.056 + step; return [w * (0.8 - d * 0.86), h * (0.2 + d * 0.16 + u * (0.3 + d * 0.42))]; };

export function createGrain(Q: number) {
  let G: Grain = { lv: [0, 0, 0, 0, 0], arts: 0, cards: 0, form: 0, craft: 0, nights: 0, learned: 0 }, n = [0, 0, 0, 0, 0], nArt = 0, nFire = 0, nShade = 0, nAir = 0, hue = [255, 180, 80], time = 0, dt = 0.016, face = 1;
  const glint = Array(12).fill(0) as number[], prints: { x: number; t: number; seed: number }[] = [], eyes: P[] = [], arms: P[][] = [], tears: { x: number; y: number; t: number; v: number }[] = [], tag = { a: 0, v: 0 }; let armIn = 0, down = [false, false];
  const fine = (i: number) => Math.min(1, Math.log10(1 + G.lv[i]) / 1.9), dot = (g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, a: number) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.35, `rgba(${c},${a * 0.4})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  /** 骨に沿った光の刻み。u は、どこまで伸びたか */
  const seam = (g: CanvasRenderingContext2D, bx: number, by: number, u: number, c: string, a: number, seed: number) => {
    if (u <= 0) return; const l = Math.hypot(bx, by), nx = -by / l, ny = bx / l; g.lineCap = 'round';
    for (const [w, k] of [[7, 0.16], [2.2, 0.85]]) { g.strokeStyle = `rgba(${c},${a * k})`; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= 8 * u; i++) { const t = 0.08 + i * 0.105, o = (rnd(seed + i) - 0.5) * 9; i ? g.lineTo(bx * t + nx * o, by * t + ny * o) : g.moveTo(bx * t + nx * o, by * t + ny * o); if (i % 3 === 2) { const s = rnd(seed + i * 3) > 0.5 ? 1 : -1; g.lineTo(bx * (t - 0.05) + nx * (o + s * 13), by * (t - 0.05) + ny * (o + s * 13)); g.moveTo(bx * t + nx * o, by * t + ny * o); } } g.stroke(); }
  };
  /* 影。1コマ前までの自分の姿を小さく覚えておき、地面に伏せて描く */
  const S = 144, past = Array.from({ length: 24 }, () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; }), ink = document.createElement('canvas'); ink.width = ink.height = S; let head = 0, shotIn = 0; const breaths: { x: number; y: number; t: number; seed: number }[] = []; let airIn = 1;
  return {
    /** 描き直す前の姿を、影のために覚える */
    keep(from: HTMLCanvasElement, d: number) { if (!nShade || (shotIn -= d) > 0) return; shotIn = 0.03; head = (head + 1) % past.length; const q = past[head].getContext('2d')!; q.clearRect(0, 0, S, S); q.drawImage(from, 0, 0, S, S); },
    /** 姿見の中の、足もとの影（戦いの画面では、地面の側で描く。gpu.wgsl の silhouette）。灯は前にあるので、後ろの奥へ伸びる。size は絵の一辺、floor は地面の高さ */
    shadow(g: CanvasRenderingContext2D, size: number, floor: number) {
      const m = nShade; if (!m) return; const c = hue.map((v) => Math.round(v)).join(','), q = ink.getContext('2d')!, turn = m >= 10 && Math.sin(time * 0.37) > 0.86 ? -1 : 1;
      for (let i = m >= 11 ? 2 : m >= 8 ? 1 : 0; i >= 0; i--) {
        const late = i ? (m >= 9 ? 9 + i * 5 : 5 * i) : m >= 4 ? 5 : 0, src = past[(head - late + past.length * 2) % past.length], f = (floor / size) * S, tint = m >= 12 ? hue.map((v) => Math.round(v * 0.24)).join(',') : '3,3,7';
        q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, S, S); q.drawImage(src, 0, 0, S, f, 0, 0, S, f); q.globalCompositeOperation = 'source-in'; q.fillStyle = `rgb(${tint})`; q.fillRect(0, 0, S, S);
        const tall = (m >= 6 ? 0.17 : 0.13) * (1 - i * 0.22), lean = ((m >= 6 ? 1.35 : 1.05) + i * 0.4) * face, a = (0.4 + Math.min(0.42, m * 0.05) + glint[8] * 0.2) / (1 + i * 0.7), wob = m >= 7 ? Math.sin(time * 1.9 + i) * 0.1 : 0;
        for (const [grow, alpha, col] of (m >= 5 ? [[1.03, 0.12 / (1 + i), c], [1, a, '']] : [[1, a, '']]) as [number, number, string][]) { g.save(); g.globalAlpha = Math.min(1, alpha); if (col) { q.globalCompositeOperation = 'source-in'; q.fillStyle = `rgba(${col},.8)`; q.fillRect(0, 0, S, S); }
          g.translate(size / 2, floor + 3 * Q); g.transform(turn, 0, lean + wob, tall * grow, 0, 0); g.drawImage(ink, 0, 0, S, f, -size / 2 * grow, -floor * grow, size * grow, floor * grow); g.restore(); if (col) { q.globalCompositeOperation = 'source-in'; q.fillStyle = `rgb(${tint})`; q.fillRect(0, 0, S, S); } }
        if (m >= 3 && !i) { const v = size * 0.272; g.globalCompositeOperation = 'lighter'; dot(g, size / 2 - (lean + wob) * v + 14 * Q * face * turn, floor - v * tall, 9 * Q, heat(6 + G.lv[4] + G.form * 2, hue), 0.9); g.globalCompositeOperation = 'source-over'; }
      }
    },
    /** 腰の灯の火。at は灯の場所、top は体の上の方 */
    fire(g: CanvasRenderingContext2D, at: P, speed: number) {
      const m = nFire; if (!m) return; const c = hue.map((v) => Math.round(v * 0.8 + 51)).join(','), k = 1 + glint[7] * 0.8, still = m >= 10 ? 0.25 : 1, breath = nAir >= 12 ? 0.7 + 0.5 * Math.sin(time * 1.6) : 1; g.save(); g.translate(at[0], at[1]); g.globalCompositeOperation = 'lighter';
      const rays = m >= 7 ? 3 : m >= 6 ? 1 : 0, far = (m >= 13 ? 150 : 74) * Q; for (let i = 0; i < rays; i++) { const a = -2.3 + i * 0.95 + Math.sin(time * 0.5 + i * 2) * 0.16, w = 0.05 + 0.02 * Math.sin(time * 2 + i), l = g.createRadialGradient(0, 0, 4 * Q, 0, 0, far); l.addColorStop(0, `rgba(${c},${0.42 * breath})`); l.addColorStop(1, `rgba(${c},0)`); g.fillStyle = l; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a - w) * far, Math.sin(a - w) * far); g.lineTo(Math.cos(a + w) * far, Math.sin(a + w) * far); g.fill(); }
      const tall = (m >= 9 ? 46 : 13 + m * 1.7) * Q * k * breath, tongue = (x: number, h: number, w: number, col: string, a: number) => { const lean = (m >= 14 ? 0.5 : m >= 2 ? -0.35 : 0) * h * face * Math.min(1.4, 0.5 + speed * 0.002), s = Math.sin(time * 11 + x) * h * 0.1 * still, q = g.createLinearGradient(0, 4 * Q, 0, -h); q.addColorStop(0, `rgba(${col},0)`); q.addColorStop(0.2, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.beginPath(); g.moveTo(x - w, 3 * Q); g.quadraticCurveTo(x - w * 1.1, -h * 0.5, x + lean + s, -h); g.quadraticCurveTo(x + w * 1.3, -h * 0.42, x + w, 3 * Q); g.fill(); };
      for (const x of m >= 5 ? [-3.6 * Q, 3.6 * Q] : [0]) { tongue(x, tall * (x > 0 ? 0.8 : 1), 5.4 * Q, c, 0.85); tongue(x, tall * 0.55, 2.8 * Q, '255,250,232', 0.9); if (m >= 4) tongue(x, tall * 0.26, 4 * Q, '90,150,255', 0.85); }
      if (m >= 3) { const n = m >= 8 ? 14 : 5; for (let i = 0; i < n * (m >= 12 ? 2 : 1); i++) { const b = i >= n, r = (b ? 40 : 25) * Q, a = time * (b ? -1.1 : 1.7) + (i / n) * 6.283 + (m < 8 ? rnd(i) * 4 : 0), z = Math.sin(a); g.fillStyle = `rgba(${c},${0.35 + 0.5 * (z * 0.5 + 0.5)})`; const s = (1.3 + z * 0.6) * Q; g.fillRect(Math.cos(a) * r - s / 2, z * r * (b ? 0.5 : 0.3) + (b ? Math.cos(a) * 9 * Q : 0), s, s * 1.5); } }
      g.globalCompositeOperation = 'source-over'; if (m >= 11) { g.fillStyle = 'rgba(40,12,6,.8)'; const y = -tall * 0.2; g.beginPath(); g.arc(0, y - 6.4 * Q, 1.5 * Q, 0, 7); g.fill(); g.fillRect(-1.6 * Q, y - 5 * Q, 3.2 * Q, 5.4 * Q); g.fillRect(-1.6 * Q, y, 1.2 * Q, 3.6 * Q); g.fillRect(0.4 * Q, y, 1.2 * Q, 3.6 * Q); }
      g.restore();
    },
    /** 吐く息。at は口もと */
    breath(g: CanvasRenderingContext2D, at: P, speed: number) {
      const m = nAir; if (!m || m >= 12 && !breaths.length) return; if ((airIn -= dt) <= 0 && m < 12) { airIn = m >= 9 ? 5.2 : 2.7; for (let i = 0; i < 9; i++) breaths.push({ x: at[0], y: at[1], t: -i * 0.055, seed: rnd(time + i) * 99 }); }
      const c = m >= 3 ? hue.map((v) => Math.round(v * 0.75 + 60)).join(',') : '196,206,224', life = m >= 6 ? 2.5 : 1.5, dens = (m >= 5 ? 0.34 : 0.24) + glint[9] * 0.2, down = m >= 10;
      for (let i = breaths.length - 1; i >= 0; i--) { const p = breaths[i]; p.t += dt; if (p.t < 0) { p.x = at[0]; p.y = at[1]; continue; } const u = p.t / life; if (u >= 1) { breaths.splice(i, 1); continue; }
        const side = m >= 4 ? (i % 2 ? 1 : -0.6) : 0.2; p.x += (((34 + 76 * rnd(p.seed)) * (1 - u) ** 2) * Q - speed * 0.55 * u) * dt * face; p.y += ((down ? 34 : -20) * u + side * 15 + (rnd(p.seed + 2) - 0.5) * 16) * Q * dt; const r = (5 + u * 24) * Q, a = dens * Math.sin(Math.min(1, u * 5) * 1.57) * (1 - u);
        dot(g, p.x, p.y, r, c, a * 2.2); g.globalCompositeOperation = 'lighter';
        if (m >= 2 && i % 2) { g.fillStyle = `rgba(255,170,80,${(1 - u) * 0.9})`; g.fillRect(p.x + Math.sin(p.seed + p.t * 5) * 9 * Q, p.y - u * 14 * Q, 1.7 * Q, 2.3 * Q); }
        if (m >= 7 && i % 4 === 0 && u > 0.3 && u < 0.45) dot(g, p.x, p.y, 15 * Q, '255,214,150', 0.8);
        if (m >= 11 && i % 2 === 0) { g.strokeStyle = `rgba(${c},${(1 - u) * 0.75})`; g.lineWidth = 1.2 * Q; const l = 13 * Q, w = Math.sin(p.t * 2 + p.seed) * 0.7; g.save(); g.translate(p.x, p.y); g.rotate(w); g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -4 * Q, l, 0); for (let k = -3; k < 4; k++) { g.moveTo(k * 3 * Q, -1.6 * Q); g.lineTo(k * 3 * Q - 4 * Q, 4.4 * Q); } g.stroke(); g.restore(); }
        else if (m >= 8 && i % 3 === 0) { g.strokeStyle = `rgba(${c},${Math.sin(u * 3.14) * 0.85})`; g.lineWidth = 1.3 * Q; g.beginPath(); for (let k = 0; k < 4; k++) { g.moveTo(p.x + (rnd(p.seed + k) - 0.5) * 17 * Q, p.y + (rnd(p.seed + k + 4) - 0.5) * 17 * Q); g.lineTo(p.x + (rnd(p.seed + k + 8) - 0.5) * 17 * Q, p.y + (rnd(p.seed + k + 12) - 0.5) * 17 * Q); } g.stroke(); }
        g.globalCompositeOperation = 'source-over'; }
    },
    /** 肩の町と、棲みつく生き物の段・光り具合 */
    get kin(): [number, number, [number, number]] { return [passed(HOME, G.learned), passed(KIN, G.nights), [glint[10], glint[11]]]; },
    /** その細部が、いま変わった。少しのあいだ強く光る */
    glint(w: number) { glint[w] = 1; },
    /** 剣の長さの倍率 */
    get reach() { return 1 + (n[0] >= 5 ? 0.03 : 0) + (n[0] >= 12 ? 0.04 : 0) + fine(0) * 0.05; },
    begin(next: Grain, rgb: string, t: number, d: number, f: number) { if (f !== face) { eyes.length = 0; arms.length = 0; } G = next; time = t; dt = d; face = f; const h = rgb.split(',').map(Number); hue = h.some(Boolean) ? h : [60, 60, 70]; n = [0, 1, 2, 3, 4].map((i) => passed(i < 3 ? STEPS : CALLS, G.lv[i])); n[4] = G.eye === 'shut' ? 0 : Math.max(G.eye ? 8 : 4, n[4]) /* 目覚めてからは、いつも光っている */; nArt = passed(ARTS, G.arts); nFire = passed(FIRE, valueOf(G, 7)); nShade = passed(SHADE, G.craft); nAir = passed(NIGHTS, G.nights); for (let i = 0; i < 12; i++) glint[i] *= Math.exp(-d * 1.8); },
    /** 足あと・火の粉・浮く石。体より先に描く。floor は地面の高さ、feet は両足の場所と、地面に着いているか */
    ground(g: CanvasRenderingContext2D, floor: number, feet: [P, boolean][], speed: number) {
      const m = n[2], c = heat(G.lv[2], hue), keep = [0, 0.4, 0.9, 1.1, 1.5, 1.6, 1.7, 1.8, 2.4, 2.5, 2.6, 2.9, 3, 3.2, 3.4, 5, 5.5][m];
      feet.forEach(([p, on], i) => { if (on && !down[i] && m) { prints.push({ x: p[0], t: 0, seed: rnd(time) * 99 }); if (prints.length > 24) prints.shift(); } down[i] = on; });
      g.globalCompositeOperation = 'lighter';
      for (const p of prints) {
        p.t += dt; p.x -= speed * dt * face; const k = Math.max(0, 1 - p.t / keep), a = k * k * (0.35 + 0.45 * fine(2) + glint[2] * 0.4); if (k <= 0) continue;
        if (m > 1) { g.fillStyle = `rgba(${c},${a * 0.8})`; g.beginPath(); g.ellipse(p.x, floor + 3 * Q, 15 * Q, 3.2 * Q, 0, 0, 7); g.fill(); g.fillStyle = `rgba(${c},${a * 0.22})`; g.beginPath(); g.ellipse(p.x, floor + 3 * Q, 30 * Q, 7 * Q, 0, 0, 7); g.fill(); }
        for (let i = 0; i < 3 + m / 2; i++) { const s = p.seed + i * 7.7, u = p.t * (0.9 + rnd(s)) * 1.6; if (u > 1) continue; g.fillStyle = `rgba(${c},${(1 - u) * 0.8})`; g.fillRect(p.x + (rnd(s + 1) - 0.5) * 46 * Q * (0.4 + u), floor - u * (14 + rnd(s + 2) * 26 + m * 2) * Q, 1.7 * Q, 2.8 * Q); }
        if (m >= 11) for (let i = 0; i < 3; i++) { const h = (m >= 13 ? 34 : 19) * Q * k * (0.6 + 0.4 * Math.sin(time * 13 + i * 2 + p.seed)), x = p.x + (i - 1) * 8 * Q; const q = g.createLinearGradient(0, floor + 3 * Q, 0, floor - h); q.addColorStop(0, `rgba(${c},${0.55 * k})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.beginPath(); g.moveTo(x - 5 * Q, floor + 3 * Q); g.quadraticCurveTo(x - 3 * Q, floor - h * 0.5, x + Math.sin(time * 9 + i) * 4 * Q, floor - h); g.quadraticCurveTo(x + 4 * Q, floor - h * 0.4, x + 5 * Q, floor + 3 * Q); g.fill(); }
      }
      while (prints.length && prints[0].t > keep) prints.shift();
      const mid = (feet[0][0][0] + feet[1][0][0]) / 2; if (m >= 16) { g.save(); g.translate(mid, floor); g.scale(1, 0.16); dot(g, 0, 0, 130 * Q, c, 0.5); g.restore(); }
      g.globalCompositeOperation = 'source-over';
      const stones = m >= 10 ? 9 : m >= 7 ? 4 : 0; for (let i = 0; i < stones; i++) { const s = i * 3.3, h = ((m >= 12 ? 70 : 30) * (0.35 + rnd(s)) + Math.sin(time * (0.8 + rnd(s + 1)) + i) * 7) * Q, x = mid + (rnd(s + 2) - 0.5) * 170 * Q, r = (2 + rnd(s + 3) * 3.6) * Q; g.save(); g.translate(x, floor - h); g.rotate(time * (rnd(s + 4) - 0.5) + i); g.fillStyle = m >= 14 ? `rgba(${c},.9)` : '#14161d'; g.strokeStyle = `rgba(${c},.55)`; g.lineWidth = Q; g.beginPath(); for (let k = 0; k < 5; k++) { const a = k * 1.257, d = r * (0.7 + rnd(s + k) * 0.6); g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); g.fill(); g.stroke(); g.restore(); }
    },
    /** 外套の刺繍。いまの変換の中で、絵の x, y を置き場所に直す関数を受け取る。w, h は外套の絵の大きさ */
    cape(g: CanvasRenderingContext2D, w: number, h: number, at: (x: number, y: number) => P) {
      if (!G.cards) return; g.globalCompositeOperation = 'source-atop'; const live = G.cards >= 55, lit = G.cards >= 110; g.lineCap = 'round';
      for (const pass of live || glint[6] > 0.05 ? [0, 1] : [1]) { g.strokeStyle = pass ? `rgba(232,186,104,${0.72 + glint[6] * 0.28})` : `rgba(255,190,90,${0.13 + 0.06 * Math.sin(time * 1.3) + glint[6] * 0.35})`; g.lineWidth = pass ? 1.9 : 7; g.beginPath();
        // 首もとから裾へ、折り返しながら下りていく1本の道
        for (let i = 0; i < Math.min(210, G.cards); i++) { const [x0, y0] = road(i, w, h), [x1, y1] = road(i + 1, w, h); g.moveTo(...at(x0, y0)); g.lineTo(...at(x0 + (x1 - x0) * 0.72, y0 + (y1 - y0) * 0.72)); if (i % 7 === 3) { const nx = (y1 - y0) * 0.55, ny = (x0 - x1) * 0.55; g.moveTo(...at(x0 - nx, y0 - ny)); g.lineTo(...at(x0 + nx, y0 + ny)); } } g.stroke(); }
      if (lit) for (let i = 9; i < Math.min(210, G.cards); i += 19) { const [x, y] = at(...road(i, w, h)); dot(g, x, y, 11, '255,206,120', 0.55 + 0.3 * Math.sin(time * 2 + i)); }
      g.globalCompositeOperation = 'source-over';
    },
    /** 部位の上の光。原点は骨の始まり、bx, by は骨の終わり。ox, oy は絵の左上 */
    part(g: CanvasRenderingContext2D, name: string, bx: number, by: number, ox: number, oy: number) {
      const beat = 0.75 + 0.25 * Math.sin(time * 3.1); g.globalCompositeOperation = 'source-atop';
      if (name === 'arm2' && n[1] >= 3) seam(g, bx, by, n[1] >= 5 ? 1 : 0.5, heat(G.lv[1], hue), (n[1] >= 7 ? 0.9 : 0.45) + glint[1], 3);
      if (name === 'arm1' && n[1] >= 9) seam(g, bx, by, n[1] >= 13 ? 1 : 0.55, heat(G.lv[1], hue), 0.85 + glint[1], 17);
      if (name === 'shinF' && n[2] >= 3) seam(g, bx, by, n[2] >= 5 ? 1 : 0.5, heat(G.lv[2], hue), 0.6 + fine(2) * 0.4 + glint[2], 31);
      if (name === 'thighF' && n[2] >= 9) seam(g, bx, by, 0.5 + fine(2) * 0.5, heat(G.lv[2], hue), 0.8 + glint[2], 47);
      if (name === 'torso' && nArt) {
        const c = hue.map((v) => Math.round(v * 0.75 + 60)).join(','), a = (0.4 + nArt * 0.05) * (nArt >= 4 ? beat : 1) + glint[5] * 0.7, l = Math.hypot(bx, by), ux = bx / l, uy = by / l, nx = -uy, ny = ux; g.lineCap = 'round';
        for (const [w, k] of [[8, 0.13], [2, 0.85]]) { g.strokeStyle = `rgba(${c},${Math.min(1, a) * k})`; g.lineWidth = w; g.beginPath();
          for (let i = 0; i < nArt; i++) { const s = i * 5.1, t = 0.3 + (i % 6) * 0.115, side = i % 2 ? 1 : -1, len = 26 + rnd(s) * 34; let x = ux * l * t, y = uy * l * t; g.moveTo(x, y); for (let q = 1; q < 5; q++) { x += (nx * side * len) / 4 + ux * (rnd(s + q) - 0.35) * 15; y += (ny * side * len) / 4 + uy * (rnd(s + q) - 0.35) * 15; g.lineTo(x, y); if (q === 2 && nArt > 1) { g.lineTo(x + ux * 12, y + uy * 12); g.moveTo(x, y); } } }
          g.stroke(); }
        if (nArt >= 9) { g.globalCompositeOperation = 'lighter'; dot(g, bx * 0.62, by * 0.62, 30 + nArt * 2, c, 0.5 * beat); }
      }
      if (name === 'head') {
        const m = n[4], floor = 6 + G.form * 2, l = G.lv[4] + floor; if (!m) { g.globalCompositeOperation = 'source-over'; return; } const [ax, ay, cx, cy] = EYES[G.form] ?? EYES[0], X = (u: number) => ox + ax + (cx - ax) * u, Y = (u: number) => oy + ay + (cy - ay) * u, c = G.form > 9 || G.eye ? CURSED : heat(l, hue), blink = rnd(Math.floor(time * 5)) > 0.985 && m < 16 ? 0.1 : 1, a = Math.min(1, 0.45 + fine(4) * 0.55 + glint[4]) * blink, wide = Math.hypot(cx - ax, cy - ay);
        if (m >= 8) { g.globalCompositeOperation = 'source-atop'; dot(g, X(0.55), Y(0.55) + 4, wide * (0.9 + fine(4) * 0.6), c, 0.42 * a); }
        g.globalCompositeOperation = 'lighter'; if (m >= 3) for (const [w, k] of [[5.5, 0.22], [2.1, 0.9]]) { g.strokeStyle = `rgba(${c},${a * k})`; g.lineWidth = w; g.lineCap = 'round'; const u = Math.min(0.38, 0.12 + m * 0.03); g.beginPath(); g.moveTo(X(0.58 - u), Y(0.58 - u)); g.lineTo(X(0.58 + u), Y(0.58 + u)); g.stroke(); }
        dot(g, X(0.58), Y(0.58), 7 + fine(4) * 12 + glint[4] * 16, c, a);
        if (m >= 11) for (let i = 0; i < 4; i++) { const x = X(0.35 + i * 0.17), y = Y(0.35 + i * 0.17) + 7; g.strokeStyle = `rgba(${c},${0.3 * a})`; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5, y + 12 + Math.sin(time * 5 + i) * 3); g.stroke(); }
        g.fillStyle = `rgba(255,252,240,${a})`; if (m >= 7) for (const o of m >= 13 ? [-0.13, 0.13] : [0]) { g.beginPath(); g.arc(X(0.58 + o), Y(0.58 + o), 1.7 + fine(4), 0, 7); g.fill(); }
        if (m >= 15 && G.form < 10) { const x = X(0.7) + (cy - ay) * 0.7, y = Y(0.7) - (cx - ax) * 0.62; dot(g, x, y, 15, c, 0.95); g.beginPath(); g.arc(x, y, 1.7, 0, 7); g.fill(); }
        const q = g.getTransform(); eyes.push([q.a * X(0.58) + q.c * Y(0.58) + q.e, q.b * X(0.58) + q.d * Y(0.58) + q.f]); while (eyes.length > (m >= 10 ? 22 : 12)) eyes.shift();
      }
      g.globalCompositeOperation = 'source-over';
    },
    /** 目の光の跡と、こぼれる火の粉 */
    gaze(g: CanvasRenderingContext2D, speed: number) {
      const m = n[4], c = G.form > 9 || G.eye ? CURSED : heat(6 + G.lv[4] + G.form * 2, hue), e = eyes.at(-1); if (!e) return; g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; const len = eyes.length;
      if (m >= 5) for (let i = 1; i < len; i++) { const k = i / len, back = (j: number) => (len - 1 - j) * speed * 0.016 * face, [a, b] = [eyes[i - 1], eyes[i]]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 150 * Q) continue; g.strokeStyle = `rgba(${c},${k * k * 0.42})`; g.lineWidth = (0.6 + k * 3.4) * Q; g.beginPath(); g.moveTo(a[0] - back(i - 1), a[1]); g.lineTo(b[0] - back(i), b[1]); g.stroke(); }
      if (m >= 12 && tears.length < 14 && Math.random() < dt * 9) tears.push({ x: e[0], y: e[1], t: 0, v: rnd(time * 9) }); for (let i = tears.length - 1; i >= 0; i--) { const p = tears[i]; p.t += dt * 1.3; p.x -= (speed * 0.7 + 20 * p.v) * dt * face; p.y += (26 * p.v + p.t * 46) * dt * Q; if (p.t > 1) { tears.splice(i, 1); continue; } g.fillStyle = `rgba(${c},${1 - p.t})`; g.fillRect(p.x, p.y, 2.2 * Q, 2.2 * Q); }
      g.globalCompositeOperation = 'source-over';
    },
    /** 腰の名札。歩みと振りで揺れる */
    tags(g: CanvasRenderingContext2D, at: P, vx: number) {
      const m = n[3]; if (!m) return; const h = Math.min(dt, 1 / 30); tag.v += ((-vx * 0.5 - 0.12 * face - tag.a) * 60 - tag.v * 6) * h; tag.a = Math.max(-1.3, Math.min(1.3, tag.a + tag.v * h)); const lit = m >= 16 ? 16 : m >= 13 ? 8 : m >= 7 ? 1 : 0, c = heat(G.lv[3], hue);
      for (let i = 0; i < m; i++) { const s = i * 2.7, x = at[0] - (i * 3.1 - 8) * Q * face, l = (13 + rnd(s) * 20 + (i % 3) * 5) * Q, a = tag.a * (0.7 + rnd(s + 1) * 0.6) + Math.sin(time * (2.2 + rnd(s + 2)) + i) * (m >= 9 ? 0.13 : 0.05), w = (4.4 + rnd(s + 3) * 1.6) * Q, hgt = (9 + rnd(s + 4) * 4) * Q; g.save(); g.translate(x, at[1] + 5 * Q); g.rotate(m >= 11 ? a * 0.5 : a); g.strokeStyle = 'rgba(96,74,52,.9)'; g.lineWidth = 0.9 * Q; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, l); g.stroke();
        const on = i < lit; g.fillStyle = on ? `rgb(${c})` : ['#7b6a52', '#6a5a47', '#8a785d'][i % 3]; g.fillRect(-w / 2, l, w, hgt); g.strokeStyle = 'rgba(12,9,8,.75)'; g.lineWidth = 0.8 * Q; g.strokeRect(-w / 2, l, w, hgt); if (i !== 11) { g.beginPath(); for (let k = 0; k < 3; k++) { g.moveTo(-w * 0.24, l + hgt * (0.25 + k * 0.24)); g.lineTo(w * 0.24, l + hgt * (0.28 + k * 0.24)); } g.stroke(); } if (on || glint[3] > 0.05 && i === m - 1) { g.globalCompositeOperation = 'lighter'; dot(g, 0, l + hgt / 2, 15 * Q, c, on ? 0.4 : glint[3]); g.globalCompositeOperation = 'source-over'; } g.restore(); }
    },
    /** 手首の紐。at は手首、vx は手の速さ */
    ribbon(g: CanvasRenderingContext2D, at: P, a0: number) {
      const m = n[1]; if (!m) return; const k = m >= 12 ? 4 : m >= 8 ? 3 : m >= 4 ? 2 : 1, len = (m < 2 ? 9 : m >= 6 ? 50 : 30) * Q * (1 + fine(1) * 0.35), burn = m >= 15; g.lineCap = 'round'; void a0;
      for (let i = 0; i < k; i++) { const pts: P[] = []; for (let j = 0; j <= 7; j++) { const u = j / 7; pts.push([at[0] - u * len * (0.85 + i * 0.13) * face, at[1] + (u * (7 + i * 5) + Math.sin(time * (5.5 + i) - u * 4.4 + i * 1.7) * 7 * u) * Q]); } g.strokeStyle = ['#6d1417', '#8a6a34', '#59131a', '#a58a55'][i]; g.lineWidth = 2.5 * Q; g.beginPath(); pts.forEach((p, j) => (j ? g.lineTo(...p) : g.moveTo(...p))); g.stroke();
        if (m >= 10) { const e = pts[7]; g.strokeStyle = '#100a09'; g.beginPath(); g.moveTo(...pts[6]); g.lineTo(...e); g.stroke(); if (burn) { g.globalCompositeOperation = 'lighter'; dot(g, e[0], e[1], (10 + Math.sin(time * 17 + i) * 3) * Q, heat(G.lv[1], hue), 0.95); g.globalCompositeOperation = 'source-over'; } } }
      if (glint[1] > 0.05) { g.globalCompositeOperation = 'lighter'; dot(g, at[0], at[1], 30 * Q, heat(G.lv[1], hue), glint[1]); g.globalCompositeOperation = 'source-over'; }
    },
    /** 振った腕の残像。shoulder, elbow, wrist, tip の順 */
    after(g: CanvasRenderingContext2D, arm: P[], swing: number) {
      const k = n[1] >= 16 ? 3 : n[1] >= 14 ? 2 : n[1] >= 11 ? 1 : 0; armIn += dt; if (armIn > 0.03) { armIn = 0; arms.push(arm); if (arms.length > 8) arms.shift(); } if (!k || swing <= 0) return; const c = heat(G.lv[1], hue); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round';
      for (let i = 1; i <= k; i++) { const p = arms.at(-1 - i * 2); if (!p) continue; g.strokeStyle = `rgba(${c},${(0.3 * swing) / i})`; g.lineWidth = 11 * Q; g.beginPath(); g.moveTo(...p[0]); g.lineTo(...p[1]); g.lineTo(...p[2]); g.stroke(); g.lineWidth = 2 * Q; g.beginPath(); g.moveTo(...p[2]); g.lineTo(...p[3]); g.stroke(); } g.globalCompositeOperation = 'source-over';
    },
    /** 剣の上の光。a は手元、t は切っ先 */
    blade(g: CanvasRenderingContext2D, a: P, t: P) {
      const m = n[0]; if (!m) return; const c = heat(G.lv[0], hue), at = (u: number, o = 0): P => { const l = Math.hypot(t[0] - a[0], t[1] - a[1]) || 1; return [a[0] + (t[0] - a[0]) * u - ((t[1] - a[1]) / l) * o, a[1] + (t[1] - a[1]) * u + ((t[0] - a[0]) / l) * o]; }, k = Math.min(1, 0.25 + fine(0) * 0.6 + glint[0]); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      for (const [w, q] of [[9 + m * 0.7, 0.1], [4, 0.24], [1.5, 0.85]]) { g.strokeStyle = `rgba(${c},${q * k})`; g.lineWidth = w * Q; g.beginPath(); g.moveTo(...at(m < 2 ? 0.55 : 0.2, 2 * Q * face)); g.lineTo(...at(m < 2 ? 0.8 : 0.97, 1.2 * Q * face)); g.stroke(); }
      const runes = m < 3 ? 0 : m === 3 ? 1 : m < 9 ? m - 2 : m < 13 ? m : 16; g.strokeStyle = `rgba(${heat(G.lv[0] + 24, hue)},${0.6 + 0.3 * Math.sin(time * 2.3)})`; g.lineWidth = 1.2 * Q; g.beginPath(); for (let i = 0; i < runes; i++) { const u = 0.24 + i * 0.044, s = i * 4.4; for (let q = 0; q < 3; q++) { g.moveTo(...at(u + rnd(s + q) * 0.022, (rnd(s + q + 3) - 0.5) * 9 * Q)); g.lineTo(...at(u + rnd(s + q + 5) * 0.024, (rnd(s + q + 7) - 0.5) * 9 * Q)); } } g.stroke();
      if (m >= 6) { const r = (m >= 11 ? 30 : 17) * Q * (0.85 + 0.15 * Math.sin(time * 15)); dot(g, t[0], t[1], r, c, 0.85); for (let i = 0; i < 3; i++) { const u = (time * 1.6 + i / 3) % 1; g.fillStyle = `rgba(${c},${1 - u})`; g.fillRect(t[0] + Math.sin(i * 9 + time * 3) * 7 * Q - u * 18 * Q * face, t[1] - u * (m >= 11 ? 44 : 24) * Q, 2 * Q, 2.6 * Q); } }
      if (m >= 14) for (let i = 1; i <= (m >= 16 ? 2 : 1); i++) { const o = i * (6 + Math.sin(time * 2.1) * 3) * Q; g.strokeStyle = `rgba(${c},${0.32 / i})`; g.lineWidth = 3 * Q; g.beginPath(); g.moveTo(...at(0.12, o)); g.lineTo(...at(1.06, o)); g.stroke(); } g.globalCompositeOperation = 'source-over';
    },
  };
}
