// 『名を刈る夜』（/karu）を、最初から終わりまで自動で遊ばせる。描画はしない。全部で1分ほど。
//   node scripts/check-karu.mjs   いろいろな遊び方で、止まらないか・上手いほど早いか・転生するほど早くなるか・取りこぼしがないかを調べる
//   --only=watch / styles / auto / away / early で分けて、同時に走らせられる。--log を付けると、夜ごとの長さと、言葉の出た順も出す
// 遊び終わるまでの長さは、目標を決めていない（遊び方で変わる）。ここでも、長さそのものは合否に使わない。
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && context.parentURL) {
      const url = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(url))) return { url: url.href, format: 'module-typescript', shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { createSim, fresh, mark, nextMark, hourOf, formAt, BOSS_AT, FOE_HP, BOSS_HP, NEED, LOSSES, HORDE, hordeOf } = await import('../src/lib/karu/sim.ts');
const { PLAN, FATES, FATE_AT, FORMS, BOSSES, GAINS, PLACES, LAMP_OUT } = await import('../src/lib/karu/data.ts');
const { RITES, CAPS } = await import('../src/lib/karu/rites.ts');
const { END } = await import('../src/lib/karu/wayside.ts');
const { createTalk, allLines, CHAT } = await import('../src/lib/karu/lines.ts');
const log = process.argv.includes('--log'), N = PLAN.length, t0 = performance.now(), only = process.argv.find((a) => a.startsWith('--only='))?.slice(7), part = (k) => !only || only === k;
const problems = [], clock = (sec) => (sec < 60 ? `${Math.round(sec)}秒` : sec < 3600 ? `${(sec / 60).toFixed(1)}分` : `${(sec / 3600).toFixed(1)}時間`);

/* ── 買い方 ── */
const keys = (sim) => { const l = [...sim.bodyKeys]; for (let k = 0; k <= sim.form; k++) l.push(...sim.keysOf(k)); return l; };
const pour = (sim) => { for (let k = 0; k < RITES.length && sim.rite.open(k); k++) sim.buy(`p:${k}:all`); }, lodge = (sim, last = true) => { for (let i; (i = sim.fate()) >= 0 && (last || i !== LAMP_OUT); ) sim.buy(`fate:${i}`); };
const cheap = (sim, l) => { let b = '', c = Infinity; for (const k of l) { const v = sim.cost(k); if (v < c) { c = v; b = k; } } return c <= sim.save.e && sim.buy(b) ? 1 : 0; };
/** 買えるものを、すぐに全部買う */
const shop = (sim) => { pour(sim); lodge(sim); return sim.sweep(keys(sim)); };
const level = (s, key) => { const [t, a, b] = key.split(':'); return t === 'b' ? s.body[+a] : s.skill[+a][+b]; };
/** 節目に近い札から買う */
const keen = (sim) => { pour(sim); lodge(sim); let n = 0; for (; n < 400; n++) { let b = '', c = Infinity; for (const k of keys(sim)) { if (sim.cost(k) > sim.save.e) continue; const l = level(sim.save, k), d = nextMark(l) - l; if (d < c) { c = d; b = k; } } if (!b || !sim.buy(b)) break; } return n + sim.sweep(keys(sim)); };

/* ── 遊び方。[買い方, 何秒ごとに打つか（0 はずっと。別のタブにいる間は時計が止まるので、「留守」の遊び方は無い）, 自動の強化を使うか] ── */
const STYLES = {
  watch: { ずっと見る: [shop, 0] },
  styles: {
    節目を狙う: [keen, 0], 一秒に一度だけ打つ: [(sim) => { pour(sim); lodge(sim); return cheap(sim, keys(sim)); }, 0], 器をたまに割り振る: [(sim) => { if (sim.save.time % 45 < 1) pour(sim); lodge(sim); return sim.sweep(keys(sim)); }, 0],
    札を宿さない: [(sim) => { pour(sim); return sim.sweep(keys(sim)); }, 0], 体だけ打つ: [(sim) => { pour(sim); lodge(sim); let n = 0; while (n < 30 && cheap(sim, sim.bodyKeys)) n++; return n; }, 0], 
  },
  // 最初の夜だけ手で打ち、あとは転生と器と札だけを押す / 自動の強化を切って、手だけで打つ
  auto: { 自動に任せる: [(sim) => { pour(sim); lodge(sim); return sim.save.night ? 0 : cheap(sim, keys(sim)); }, 0], 自動を切って手で打つ: [shop, 0, false], '自動を切って30秒ごと': [shop, 30, false] },
  away: { '30秒ごとにまとめて打つ': [shop, 30], '3分ごとにまとめて打つ': [shop, 180] },
};
const took = {};
function play(name, [buy, every, auto = true], full = false) {
  const s = { ...fresh(), auto }, sim = createSim(s), learn = [], opened = {}, nights = [], seen = { gain: 0 }; let last = 0, wait = 0, waitAt = 0;
  // 戦いの中の言葉。画面と同じ決まりで言わせ、全部が1度ずつ出るかを見る
  const talk = createTalk(sim), spoke = [], streets = new Set(); let turn = 0;
  const utter = () => { const know = []; for (let k = 0; k <= sim.form; k++) for (let j = 0; j < 5; j++) if (s.best[k][j]) know.push([k, j]); const c = know[turn++ % Math.max(1, know.length)], v = (c && turn % 3 === 0 && talk.cast(...c)) || talk.next(); if (v) spoke.push([s.time, v, s.night]); };
  const drain = () => { for (const e of sim.events) { if (e.type === 'learn') learn.push([s.time, e.kind, e.part]); if (e.type in seen) seen[e.type]++; if (e.type === 'rebirth' && e.awake) nights.push([0, s.time, 1]); if (e.type === 'buy') last = s.time; if (e.type === 'place') streets.add(e.i); } sim.events.length = 0; };
  const reborn = () => { if (!sim.full()) return; const n = s.night, t = s.nt; sim.buy('rebirth'); nights.push([n, t, s.night - n]); if (formAt(s.night) > formAt(n)) opened[formAt(s.night)] = s.time; last = s.time; };
  const tick = (dt) => { sim.step(dt); if (full) utter(); reborn(); if (buy(sim)) last = s.time; else if (s.time - last > wait) { wait = s.time - last; waitAt = s.time; } drain(); };
  while (s.night < N && nights.length < 400 && s.time < 400 * 86400) { if (every) { for (let i = 1; i < every; i++) { sim.step(1); drain(); } tick(1); } else tick(Math.min(1, Math.max(0.5, s.nt * 0.004))); if (performance.now() - t0 > 170e3) break; }
  if (s.night < N) { problems.push(`${name}: ${s.night}夜で止まった（${clock(s.time)}）`); return; }
  took[name] = s.time; const mean = (a, b) => { const l = nights.filter(([n]) => n >= a && n < b); return l.reduce((v, x) => v + x[1], 0) / Math.max(1, l.length); };
  console.log(`■ ${name.padEnd(13, '　')} 結末まで ${clock(s.time).padStart(7)}・転生 ${String(nights.length).padStart(2)}回・夜の平均 ${[[0, 1], [1, 7], [7, 13], [13, N]].map(([a, b]) => clock(mean(a, b))).join(' → ')}・買えない時間 最長 ${clock(wait)}（${clock(waitAt)}のところ）`);
  if (log) console.log('   ', nights.map(([n, t, k]) => `${n + 1}:${Math.round(t)}${k > 1 ? `×${k}` : ''}`).join(' '));
  if (every) return; if (s.time < 12 * 60 || s.time > 24 * 60) problems.push(`${name}: 通しが20分前後に収まらない（${clock(s.time)}）`); if (wait > 60) problems.push(`${name}: 買えるものがない時間が長い（${clock(waitAt)}のところで ${clock(wait)}）`);
  if (!full) return;
  console.log('  姿が変わる時刻', Object.entries(opened).map(([k, t]) => `${FORMS[k].name[0]} ${clock(t)}`).join(' / '));
  if (streets.size < PLACES.length - 1) problems.push(`最後の転生までに着かない場所がある（${streets.size}/${PLACES.length}）`);
  // 前の姿の言い残しは、最後の姿になってから少しのあいだに言い終える（いちばん早く進む人でも、30分まで）
  const owed = () => allLines().filter((id) => !s.said.includes(id) && !/^(w|n10|d10|c10|p17)/.test(id)), late = owed().length; let paid = late ? 0 : s.time;
  // 転生のあと、もう少し進めて、最後の種類が開くことも見る
  const from = s.time; while (s.time < from + 6 * 3600) { sim.step(5); utter(); buy(sim); if (sim.full()) sim.buy('rebirth'); drain(); if (!paid && !owed().length) paid = s.time; }
  if (!paid || paid - from > 1800) problems.push(`前の姿の言い残しが、なかなか終わらない（${late}個、${clock((paid || s.time) - from)}）`);
  console.log(`  最後の姿になったときの言い残し ${late}個・言い終わるまで ${clock(paid - from)}`);
  console.log('  技が開く時刻（種類ごと、技1〜5｜異能1〜3）'); for (let k = 0; k < FORMS.length; k++) { const at = (j) => { const l = learn.find((x) => x[1] === k && x[2] === j); return l ? clock(l[0]) : '—'; }; console.log('   ', FORMS[k].name[0].padEnd(7, '　'), [0, 1, 2, 3, 4].map(at).join(' '), '｜', [5, 6, 7].map(at).join(' ')); }
  const shut = FORMS.length * 8 - s.best.flat().filter(Boolean).length; if (shut) problems.push(`開かない札が ${shut} 枚`);
  if (seen.gain < GAINS.length || s.bosses < BOSSES.length || s.fates.length < FATES.length || !s.ended) problems.push(`取りこぼし: 育つもの ${seen.gain}/${GAINS.length}、相手 ${s.bosses}/${BOSSES.length}、札 ${s.fates.length}/${FATES.length}、終わり ${s.ended}`);
  const never = allLines().filter((id) => !s.said.includes(id) && !id.startsWith('w')), per = FORMS.map(() => []); for (const [t, v, n] of spoke) per[formAt(n)].push(t); if (never.length) problems.push(`1度も出ない言葉が ${never.length}（${never.slice(0, 12).join(' ')}）`); if (new Set(spoke.map((v) => v[1].id)).size < spoke.length) problems.push('同じ言葉が、2度出た');
  console.log(`  言葉 ${spoke.length}（うち雑談 ${spoke.filter((v) => v[1].kind === CHAT).length}）・姿ごとの数と平均の間隔`, per.map((l) => `${l.length}（${l.length > 1 ? clock((l.at(-1) - l[0]) / (l.length - 1)) : '—'}）`).join(' ')); if (log) for (const [t, v, n] of spoke) console.log(`    ${clock(t).padStart(7)} ${FORMS[formAt(n)].name[0]} ${v.id} ${v.text.replace(/\n/g, ' ')}${v.reply ? ` → ${v.reply.replace(/\n/g, ' ')}` : ''}`);
  s.rites.forEach((r, k) => { if (k < 9 && Math.min(...r) < CAPS[k]) problems.push(`器「${RITES[k].name[0]}」が埋まりきらない（${r.join('/')}、上限 ${CAPS[k]}）`); });
}
if (FATES.length !== FATE_AT.length || FATE_AT.at(-1) !== N) problems.push(`札 ${FATES.length} 枚の配り方が、転生 ${N} 回と合わない`);
if (FATE_AT[LAMP_OUT] !== N) problems.push('結末の札が、最後の転生より前に出る');
if (PLACES.at(-1).at > hourOf(N)) problems.push('結末の札が、最後の場所より前に出る');
for (const [k, l] of Object.entries(STYLES)) if (part(k)) for (const [name, how] of Object.entries(l)) play(name, how, k === 'watch');
if (took.節目を狙う > took.一秒に一度だけ打つ * 1.04) /* 札が3枚しか無いので、差は小さい */ problems.push('節目を狙っても、早くならない');
if (took['30秒ごとにまとめて打つ'] > took['3分ごとにまとめて打つ']) problems.push('こまめに打っても、早くならない');
if (!only || only === 'early') { // 序盤の1分ごと
  const s = fresh(), sim = createSim(s), b = []; while (s.time < 900) { sim.step(0.25); const c = [...sim.bodyKeys, ...sim.keysOf(0)].filter((k) => sim.cost(k) <= s.e).sort((x, y) => sim.cost(x) - sim.cost(y))[0]; if (c && s.time - (b.at(-1)?.[0] ?? -9) >= 0.7) { sim.buy(c); b.push([s.time, c]); } }
  console.log('\n■ 最初の15分  最初の強化', b[0][0], '秒 / 1分ごとの回数', Array.from({ length: 15 }, (_, i) => b.filter((x) => x[0] >= i * 60 && x[0] < i * 60 + 60).length).join(' '));
  if (b[0][0] > 6) problems.push('最初の強化まで6秒を超える');
}
if (!only || only === 'early') { // 画面との受け渡し。ここが食い違うと、進み方は正しいのに、見た目だけが置いていかれる
  const reach = (n) => { const s = fresh(), sim = createSim(s); for (let g = 0; g < 2e5 && s.night < n; g++) { sim.step(Math.max(1, s.nt * 0.01)); shop(sim); if (sim.full()) sim.buy('rebirth'); } sim.events.length = 0; return [sim, s]; };
  { const [sim] = reach(6); for (let g = 0; g < 2e5 && !sim.boss; g++) { sim.step(0.5); shop(sim); if (sim.full() && !sim.boss) sim.buy('rebirth'); } const i = sim.boss?.i; sim.events.length = 0; sim.events.push({ type: 'tide', level: 1 });
    const had = JSON.stringify({ ...sim.save, lost: 0 }), foe = JSON.stringify(sim.boss), moon = sim.climb(), rate = sim.rate; sim.miss(86400); // 1日離れても、何ひとつ進まない
    if (JSON.stringify({ ...sim.save, lost: 0 }) !== had || JSON.stringify(sim.boss) !== foe || i === undefined || sim.climb() !== moon || sim.rate !== rate || sim.events.length !== 1) problems.push('離れている間に、何かが進む'); sim.events.length = 0;
    for (let g = 0; g < 400 && !sim.events.some((e) => e.type === 'boss' && e.how !== 'come'); g++) sim.step(0.1); if (!sim.events.some((e) => e.type === 'boss' && (e.how === 'fall' || e.how === 'repel') && e.i === i)) problems.push('離れて戻ったあと、大きな相手との決着がつかない'); }
  { const [sim, s] = reach(8); s.e = s.tot = sim.cost('b:0') + 6; const from = mark(s.body[0]); s.body[0] = 0; sim.events.length = 0; sim.sweep(['b:0']); const top = mark(s.body[0]), told = Math.max(0, ...sim.events.filter((e) => e.type === 'buy' && e.key === 'b:0').map((e) => e.mark)); if (!top || told !== top) problems.push(`まとめて打つと、節目が伝わらない（越えた ${top}、伝わった ${told}、前 ${from}）`); }
  { // 最初の夜は、どれだけ強くしても、最初の大きな相手に敗れて終わる。画面が合図するまでは何も進まず、起き上がると、必殺技を持って次の夜にいる
    for (const buyer of [shop, (sim) => cheap(sim, sim.bodyKeys)]) {
      const s = fresh(), sim = createSim(s); sim.live = true; let come = 0, doom = 0, other = 0; const hear = () => { for (const e of sim.events.splice(0)) { if (e.type === 'boss') e.how === 'come' ? come++ : other++; if (e.type === 'doom') doom++; if (e.type === 'full' || e.type === 'ult' || (e.type === 'learn' && e.part === 8)) other++; } };
      while (!doom && s.time < 4 * 3600) { sim.step(0.5); sim.earn(sim.take()); buyer(sim); if (sim.buy('rebirth')) other++; hear(); }
      const at = s.time, left = sim.boss?.hp ?? 0, rate = sim.rate; if (!doom || come !== 1 || other || s.bosses || s.ults.length) problems.push(`最初の夜が、敗れて終わらない（来た ${come}、敗れた ${doom}、ほか ${other}、倒した ${s.bosses}）`);
      const had = JSON.stringify(s); for (let i = 0; i < 200; i++) sim.step(0.5); if (JSON.stringify(s) !== had || sim.events.length) problems.push('敗れた場面の間に、何かが進む');
      sim.awaken(); const order = sim.events.splice(0).filter((e) => ['boss', 'rebirth'].includes(e.type)).map((e) => e.how ?? (e.awake ? 'awake' : 'rebirth')).join(' '); if (order !== 'fall awake' || s.night !== 1 || s.bosses !== 1 || s.ults[0] !== 0 || sim.form !== 1) problems.push(`起き上がったあとが、おかしい（${order}、${s.night}夜、倒した ${s.bosses}）`);
      sim.awaken(); if (s.night !== 1) problems.push('二度、起き上がる'); console.log(`  最初の相手に敗れるまで ${clock(at)}・残った体力 ${Math.round(left * 100)}%・起き上がる前の稼ぎ ${rate.toFixed(1)} 桁`); while (!sim.full() && s.nt < 7200) { sim.step(0.5); sim.earn(sim.take()); buyer(sim); } console.log(`  次の夜が満ちるまで ${clock(s.nt)}`); }
    const s = fresh(), sim = createSim(s); while (!s.night && s.time < 7200) { sim.step(0.5); shop(sim); } if (s.night !== 1) problems.push('景色が無いとき、最初の夜から先へ進めない'); }
  { // 敵と大きな相手の体力は、先へ行くほど上がる。技と必殺技は、早い番号の姿ほど低い段で覚える
    if (FOE_HP.some((v, i) => i && v <= FOE_HP[i - 1])) problems.push('大きな相手を倒しても、敵の体力が上がらない所がある'); if (BOSS_HP.some((v, i) => i && v <= BOSS_HP[i - 1])) problems.push('大きな相手の体力が、前より低い所がある'); if (BOSS_AT.some((v, i) => i && v < BOSS_AT[i - 1])) problems.push('大きな相手の来る夜が、前後している');
    if (NEED.some((l) => [0, 1].some((by) => l.slice(0, 5).filter((v) => v[0] === by).some((v, i, all) => i && v[1] < all[i - 1][1])))) problems.push('後の技を、先に覚える姿がある'); }
  { // 必殺技。覚えたあとは間を空けて放ち、薙いだ数が多いほど、もらえる魂も多い。場面を見せている間は放たない
    const s = fresh(), sim = createSim(s); while (!s.ults.length && s.time < 7200) { sim.step(0.5); shop(sim); } const at = []; let owed = 0; sim.live = true; const got = [10, 1000].map((n) => { let v = 0; for (let g = 0; g < 4000 && !v; g++) { sim.step(0.1); for (const e of sim.events.splice(0)) { if (e.type === 'ult') { at.push(s.time); owed++; sim.reap(n, true); } if (e.type === 'spoils' && e.big) v = e.amount; } for (const e of sim.events.splice(0)) if (e.type === 'spoils' && e.big) v = e.amount; } return v; });
    if (at.length < 2 || at[1] - at[0] < 15) problems.push(`必殺技の間が空かない（${at.map((v) => v.toFixed(0)).join(' ')}）`); if (!(got[1] > got[0])) problems.push('必殺技でたくさん薙いでも、魂が増えない'); if (sim.reap(9999, true)) problems.push('必殺技を放っていないのに、魂がもらえる');
    sim.held = true; sim.events.length = 0; for (let i = 0; i < 2000; i++) sim.step(0.1); if (sim.events.some((e) => e.type === 'ult')) problems.push('場面を見せている間に、必殺技を放つ'); }
  { // 最後の相手。会った夜から何度も敗れ、転生を重ねてから倒す。どの夜も、満月までに必ず一度は挑む
    const [sim, s] = reach(N), lost = new Set(), t = s.time; let met = 0; for (let g = 0; g < 2e5 && s.bosses < BOSSES.length && s.night < N + 9; g++) { sim.step(0.5); shop(sim); for (const e of sim.events.splice(0)) if (e.type === 'boss' && e.i === BOSSES.length - 1) { if (e.how === 'come') met++; else if (e.how === 'repel') lost.add(s.night); } if (sim.full() && !sim.boss && s.bosses < BOSSES.length && lost.has(s.night) && s.nt > 70) sim.buy('rebirth'); }
    if (met !== 1 + LOSSES.at(-1)) problems.push(`最後の相手が ${met} 回来る（${1 + LOSSES.at(-1)} 回のはず）`);
    console.log(`  最後の相手に敗れた夜 ${lost.size}・倒すまで ${((s.time - t) / 60).toFixed(1)}分`); if (lost.size !== LOSSES.at(-1) || s.night !== N + LOSSES.at(-1)) problems.push(`最後の相手に敗れる回数が違う（敗れた夜 ${[...lost].join(' ')}、倒した夜 ${s.night}）`); }
  { const [sim, s] = reach(FATE_AT[LAMP_OUT]); lodge(sim, false); if (sim.offered(LAMP_OUT)) problems.push('最後の相手を倒す前に、結末の札を取れる'); for (let g = 0; g < 2e5 && s.bosses < BOSSES.length; g++) { sim.step(0.5); shop(sim); if (sim.full() && !sim.boss) sim.buy('rebirth'); }
    s.auto = false; s.fates = s.fates.filter((i) => i !== LAMP_OUT); s.ended = false; sim.events.length = 0; if (sim.full()) problems.push('最後の相手を倒したあとも、転生できてしまう'); if (!sim.offered(LAMP_OUT) || !sim.buy(`fate:${LAMP_OUT}`) || !s.ended || !sim.events.some((e) => e.type === 'end')) problems.push('最後の相手を倒しても、結末へ行けない'); sim.events.length = 0; for (let t = 0; t < END.scene; t += 0.1) sim.step(0.1); if (sim.events.some((e) => e.type === 'boss' || e.type === 'rush')) problems.push('終わりの場面の間に、敵が来る'); }
  { // 30秒ごとに器だけ割り振れば、ほかは触らなくても、最後まで行ける。中ボスは毎夜来て、倒すと魂と倍率が増える
    const s = fresh(), sim = createSim(s), n = { rush: 0, slain: 0, leap: 0 }; for (let i = 0; !s.ended && s.time < 7200; i++) { sim.step(0.1); if (i % 300 === 0) pour(sim); for (const e of sim.events.splice(0)) if (e.type in n) n[e.type]++; } console.log(`  器だけ割り振って、結末まで ${clock(s.time)}・中ボスの波 ${n.rush}・倒した中ボス ${n.slain}・跳ね上がり ${n.leap}`); if (!s.ended || s.time > 25 * 60) problems.push(`器だけ割り振っていると、25分までに終わらない（${clock(s.time)}、${s.night}夜）`); if (n.rush < N * 2 || n.slain < N * 6) problems.push(`中ボスが少ない（波 ${n.rush}、倒した ${n.slain}）`);
    const w = fresh(), z = createSim(w); while (w.night < 3) z.step(0.5); if (w.rites.flat().some(Boolean)) problems.push('転生の器を、ひとりでに割り振っている'); z.reading = true; const n0 = w.night; for (let i = 0; i < 1200; i++) z.step(0.5); if (w.night !== n0) problems.push('器を開いている間に、ひとりでに転生した');
    const q = fresh(), t = createSim(q); while (q.night < 2) { t.step(0.1); } while (!t.pack || q.tide > 5) t.step(0.05); t.live = true; const was = [q.tot, q.tide, t.surge()]; t.slay(); if (q.tot <= was[0] || q.tide !== was[1] + 1 || t.surge() <= was[2]) problems.push('中ボスを倒しても、魂か倍率が増えない'); }
}
if (!only || only === 'early') { // 主人公の体力と、押し寄せる敵の数
  const s = fresh(), sim = createSim(s); sim.hurt(5); if (sim.vigor < 1 || sim.events.some((e) => e.type === 'broken')) problems.push('最初の夜に、体力が減る');
  const until = (f) => { for (let g = 0; g < 2e5 && !f(); g++) { sim.step(0.5); shop(sim); if (sim.full() && s.night < 3) sim.buy('rebirth'); } }; until(() => s.night === 3 && s.tide >= 5);
  const was = s.tide, had = [s.e, s.tot, s.body.join(), s.night].join('/'); sim.events.length = 0; sim.hurt(0.6); if (s.tide !== was || sim.vigor > 0.41) problems.push('体力の減り方がおかしい'); sim.hurt(0.6);
  if (s.tide || sim.vigor !== 1 || sim.events.filter((e) => e.type === 'broken').length !== 1) problems.push('体力が尽きても、勢いが最初に戻らない'); if ([s.e, s.tot, s.body.join(), s.night].join('/') !== had) problems.push('体力が尽きると、魂か強化が減る');
  const at = s.nt; let jump = 0, last = 0; for (let g = 0; g < 1200 && s.tide < was; g++) { sim.step(0.1); jump = Math.max(jump, s.tide - last); last = s.tide; } console.log(`  押し切られてから、勢い ${was} に戻るまで ${clock(s.nt - at)}`); if (s.tide < was || jump > 1) problems.push(`勢いが、一段ずつ戻らない（${s.tide}/${was}、一度に ${jump}）`);
  sim.hurt(0.5); for (let i = 0; i < 300; i++) sim.step(0.1); if (sim.vigor < 1) problems.push('打たれていないのに、体力が戻らない');
  const most = [13, 14, 60].map((v) => hordeOf(2, 7, v, 99)); if (most[0] >= HORDE || most[1] !== HORDE || most[2] !== HORDE || hordeOf(1, 7, 60, 99) >= HORDE) problems.push(`敵の数の上がり方がおかしい（魂呼び 13・14・60段で ${most.join('・')}）`);
}
if (part('auto') && took.自動に任せる < took.ずっと見る) problems.push('自動に任せたほうが、手で打つより早い');
if (!only || only === 'early') { // 自動の強化。最初の夜から打つ・切れば打たない・切れば、ひとりでに転生しない
  { const s = fresh(), sim = createSim(s); for (let i = 0; i < 60; i++) sim.step(0.5); if (!s.body.some(Boolean)) problems.push('最初の夜に、自動で強化しない'); }
  const s = fresh(), sim = createSim(s); while (s.night < 1) sim.step(0.5); s.peak.fill(0); s.best.forEach((r) => r.fill(0)); s.auto = false; const had = s.body.map((v, i) => v - s.free[i]).join(); for (let i = 0; i < 300; i++) { sim.step(0.5); s.peak.fill(0); } if (s.body.map((v, i) => v - s.free[i]).join() !== had) problems.push('自動の強化を切っても、買っている');
  while (!sim.full() && s.nt < 7200) { sim.step(0.5); shop(sim); } for (let i = 0; i < 200; i++) sim.step(0.5); if (s.night !== 1) problems.push('自動の強化を切っても、ひとりでに転生している');
}
console.log(`\n${((performance.now() - t0) / 1000).toFixed(1)}秒`);
console.log(problems.length ? `問題:\n- ${problems.join('\n- ')}` : '問題は見つからなかった。');
process.exit(problems.length ? 1 : 0);
