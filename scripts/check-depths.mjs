// 「海図の外」（src/lib/depths/）を画面なしで確かめる。
//
//   node scripts/check-depths.mjs
//
// 1. 地図: 升目がそろっているか、置いたものが歩ける場所・本物の壁に付いているか、文章がそろっているか
// 2. 通し: 最初から3つの結末まで、実際の操作（歩く・向く・調べる・灯）だけで遊び通せるか
// 3. 影: 灯に気づいて追う・暗がりでは気づかない・家へは入れない・捕まっても続けられる・「追われない」では来ない
// 4. 記録: どの燭台からでも、つづきを遊べるか
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// src/ の import は拡張子を省いてあるので、.ts を補う
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && context.parentURL) {
      const url = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(url))) return { url: url.href, format: 'module-typescript', shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { LEVELS, NARROW, NORMAL, SOLID, cellAt, placeOf, toCell, toWorld, floorAt, pitPath } = await import('../src/lib/depths/levels.ts');
const { createGame, newSave, REACH } = await import('../src/lib/depths/game.ts');
const { LABELS, LINES, NOTES, WRITING } = await import('../src/lib/depths/story.ts');

let failed = 0;
let passed = 0;
const check = (name, ok, more = '') => {
  if (ok) passed++;
  else {
    failed++;
    console.log(`  ✗ ${name}${more ? ` … ${more}` : ''}`);
  }
};

/* ── 地図 ── */
for (const level of Object.values(LEVELS)) {
  const width = level.map[0].length;
  level.map.forEach((row, z) => check(`${level.id} の ${z} 行めの幅`, row.length === width, `${row.length} / ${width}`));
  const locked = new Set((level.locks ?? []).map((l) => l.at.join()));
  // 壁のない所から外へ出られないこと
  level.map.forEach((row, z) => [...row].forEach((c, x) => {
    if (!SOLID.has(c)) check(`${level.id} の ${x},${z} が外に面していない`, x > 0 && z > 0 && x < width - 1 && z < level.map.length - 1);
  }));
  const open = (x, z) => !SOLID.has(cellAt(level, x, z));
  const seen = new Set([level.start.at.join()]);
  const queue = [level.start.at];
  for (const [x, z] of queue) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const k = [x + dx, z + dz];
    if (open(...k) && !seen.has(k.join())) { seen.add(k.join()); queue.push(k); }
  }
  for (const t of level.things) {
    const cell = [toCell(toWorld(t.at[0])), toCell(toWorld(t.at[1]))];
    check(`${level.id}/${t.id} が歩ける場所にある`, open(...cell), cell.join());
    check(`${level.id}/${t.id} まで行ける`, seen.has(cell.join()));
    if (t.side) {
      const [nx, nz] = NORMAL[t.side];
      const back = [cell[0] - nx, cell[1] - nz];
      check(`${level.id}/${t.id} の後ろが壁`, !open(...back) || locked.has(back.join()), back.join());
    }
    if (t.kind === 'note') check(`${t.id} の文章`, !!NOTES[t.text]);
    else if (t.kind === 'look') check(`${t.id} の一文`, !!LINES[t.text]);
    else if (['carved', 'glow', 'letter'].includes(t.kind)) check(`${t.id} の字`, !!WRITING[t.text] || t.text.length === 1);
    if (!['carved', 'glow', 'letter'].includes(t.kind)) check(`${t.kind} の呼び名`, !!LABELS[t.kind]);
  }
  for (const p of level.props) check(`${level.id} の ${p.kind} が歩ける場所か水の上にある`, open(toCell(toWorld(p.at[0])), toCell(toWorld(p.at[1]))) || p.kind === 'boat' || p.kind === 'shelf' || p.kind === 'clock' || p.kind === 'altar', p.at.join());
}
{
  const d = LEVELS.deep;
  const path = pitPath(d.pit);
  let last = 0;
  let jump = 0;
  for (let i = 0; i < path.length - 1; i++) for (let t = 0; t <= 1; t += 0.1) {
    const y = floorAt(d, toWorld(path[i][0]) + (path[i + 1][0] - path[i][0]) * 2 * t, toWorld(path[i][1]) + (path[i + 1][1] - path[i][1]) * 2 * t);
    jump = Math.max(jump, Math.abs(y - last));
    last = y;
  }
  check('坂に大きな段差がない', jump < 0.5, jump.toFixed(2));
}

/* ── 遊び手 ── */
const DT = 1 / 30;
const player = (settings = { chase: true }, save = newSave()) => {
  const log = [];
  const game = createGame((e) => log.push(e), settings, save);
  const idle = { side: 0, ahead: 0, run: false };
  const bot = {
    game, log,
    tick: (input = idle) => game.step(DT, input),
    wait(s, until = () => false) {
      for (let i = 0; i < s / DT; i++) { bot.tick(); if (until()) return true; }
      return false;
    },
    /** 升目をたどって歩く。run で走る。止まったら false */
    walk(x, z, { run = false, near = 0.35, limit = 90, stop = () => false } = {}) {
      const { player: p } = game;
      const level = game.level;
      const open = (cx, cz) => !SOLID.has(cellAt(level, cx, cz)) && !(level.locks ?? []).some((l) => l.at[0] === cx && l.at[1] === cz && !game.flags.has(l.until));
      const goal = [toCell(toWorld(x)), toCell(toWorld(z))];
      // 家具でふさがっている升目はよける
      const full = (cx, cz) => level.things.some((t) => t.kind === 'candle' && toCell(toWorld(t.at[0])) === cx && toCell(toWorld(t.at[1])) === cz) || level.props.some((q) => q.r && Math.hypot(toWorld(q.at[0]) - toWorld(cx), toWorld(q.at[1]) - toWorld(cz)) < q.r + 0.4);
      const plan = () => {
        const from = new Map([[`${toCell(p.x)},${toCell(p.z)}`, null]]);
        const q = [[toCell(p.x), toCell(p.z)]];
        for (const c of q) {
          if (c.join() === goal.join()) break;
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const n = [c[0] + dx, c[1] + dz];
            if (open(...n) && cellAt(level, ...n) !== 'o' && (n.join() === goal.join() || !full(...n)) && !from.has(n.join())) { from.set(n.join(), c); q.push(n); }
          }
        }
        if (!from.has(goal.join())) return null;
        const out = [];
        for (let c = goal; c; c = from.get(c.join())) out.unshift(c);
        return out.slice(1).map(([a, b]) => [toWorld(a), toWorld(b)]);
      };
      const way = plan();
      if (!way) return false;
      way.push([toWorld(x), toWorld(z)]);
      for (let i = 0; i < limit / DT; i++) {
        if (stop() || game.level !== level) return true;
        while (way.length && Math.hypot(way[0][0] - p.x, way[0][1] - p.z) < (way.length > 1 ? 0.75 : near)) way.shift();
        if (!way.length) return true;
        if (game.mode === 'play') {
          const to = Math.atan2(way[0][0] - p.x, -(way[0][1] - p.z));
          game.turn(Math.atan2(Math.sin(to - p.yaw), Math.cos(to - p.yaw)), -p.pitch);
        }
        bot.tick({ side: 0, ahead: 1, run });
      }
      return false;
    },
    thing: (id) => game.level.things.find((t) => t.id === id),
    face(id) {
      const t = bot.thing(id);
      const q = placeOf(t);
      const { player: p } = game;
      const x = q.x + q.nx * 0.25;
      const z = q.z + q.nz * 0.25;
      const to = Math.atan2(x - p.x, -(z - p.z));
      game.turn(Math.atan2(Math.sin(to - p.yaw), Math.cos(to - p.yaw)), Math.atan2((t.y ?? 1.1) - 1.58, Math.hypot(x - p.x, z - p.z)) - p.pitch);
      bot.tick();
    },
    /** そばまで歩いて、向いて、調べる */
    use(id, options = {}) {
      const t = bot.thing(id);
      if (!t) return false;
      const q = placeOf(t);
      // 壁から 1m ほど手前か、物のとなりの歩ける所
      const spots = t.side
        ? [[t.at[0] + q.nx * 0.05, t.at[1] + q.nz * 0.05]]
        : [[0, 0.75], [0.75, 0], [-0.75, 0], [0, -0.75], [0, 1.1], [1.1, 0], [-1.1, 0], [0, -1.1]].map(([a, b]) => [t.at[0] + a, t.at[1] + b]);
      for (const [x, z] of spots) {
        if (SOLID.has(cellAt(game.level, toCell(toWorld(x)), toCell(toWorld(z))))) continue;
        bot.walk(x, z, { near: 0.5, limit: 40, ...options });
        bot.face(id);
        if (game.focus?.id === id) { game.use(); bot.tick(); return true; }
      }
      return false;
    },
    light(on) { if (game.player.light !== on) game.toggle(); bot.tick(); },
    said: (key) => log.some((e) => e.type === 'say' && e.lines === LINES[key]),
  };
  return bot;
};
const must = (name, ok, bot) => check(name, ok, bot ? `${bot.game.level.id} ${(bot.game.player.x / 2 - 0.5).toFixed(1)},${(bot.game.player.z / 2 - 0.5).toFixed(1)} 影:${bot.game.him.on ? bot.game.him.mode : '-'} 油:${bot.game.oil.toFixed(2)}` : '');

const chapters = {
  gate(b) {
    must('はじめは灯がない', !b.game.player.light && b.game.level.id === 'gate', b);
    must('灯を拾える', b.use('lantern') && b.game.player.light, b);
    must('手紙を読める', b.use('letter') && b.game.notes.includes('letter'), b);
    b.walk(7, 14);
    b.wait(3);
    must('廊下の奥に影が立つ', b.said('firstSight'), b);
    b.light(false);
    b.wait(3);
    must('灯を消すと影がいなくなる', !b.game.him.on && b.said('firstGone'), b);
    b.light(true);
    must('右の扉で廊下に戻る', b.use('door-right') && (b.wait(2), b.game.level.id === 'gate' && b.game.player.z > toWorld(14)), b);
    must('まんなかの扉は壁', b.use('door-middle') && b.said('doorMiddle') && b.game.level.id === 'gate', b);
    must('左の扉で先へ進む', b.use('door-left') && (b.wait(3), b.game.level.id === 'hall'), b);
  },
  hall(b) {
    b.use('hull');
    must('船長室は鍵がかかっている', b.use('cabin') && b.said('captainLocked'), b);
    must('町の門は閉まっている', b.use('town-gate') && b.said('townLocked') && b.game.level.id === 'hall', b);
    for (const id of ['survey1', 'crew', 'duty', 'cook']) must(`${id} を読める`, b.use(id) && b.game.notes.includes(id), b);
    must('鐘を鳴らせる', b.use('ship-bell'), b);
    b.wait(1); b.game.use();
    b.wait(3);
    must('2回では開かない', !b.game.flags.has('cabin') && b.said('bellWrong'), b);
    b.light(false);
    must('影が来る', b.wait(12, () => b.game.him.on), b);
    must('灯を消して待つと、影は帰る', b.wait(70, () => !b.game.him.on) && b.game.caught === 0, b);
    b.light(true);
    b.use('ship-bell'); b.wait(1); b.game.use(); b.wait(1); b.game.use(); b.wait(3);
    must('3回で船長室が開く', b.game.flags.has('cabin'), b);
    b.light(false);
    b.wait(6);
    b.wait(70, () => !b.game.him.on);
    b.light(true);
    must('航海日誌を読める', b.use('captain'), b);
    must('鍵を取れる', b.use('key') && b.game.flags.has('key'), b);
    must('町へ出られる', b.use('town-gate') && (b.wait(4), b.game.level.id === 'town'), b);
  },
  town(b, { sneak = true } = {}) {
    b.light(false);
    must('門の前に影がいる', !sneak || (b.game.him.on && b.game.him.mode === 'post'), b);
    must('待合室で「る」が見つかる', b.use('letter-ru'), b);
    b.light(true); must('走り書きを読める', b.use('engineer'), b); b.light(false);
    must('家で「と」が見つかる', b.use('letter-to'), b);
    must('背くらべの柱を調べられる', b.use('marks') && b.said('marks'), b);
    b.light(true); must('机の手紙を読める', b.use('to-wait'), b); b.light(false);
    must('学校で「お」が見つかる', b.use('letter-o') && b.game.letters() === 3, b);
    b.light(true); must('教員の記録を読める', b.use('school'), b); b.light(false);
    b.wait(25);
    if (sneak) {
      b.walk(23, 20);
      b.light(true);
      must('常夜灯をつけられる', b.use('lamp-south') && b.game.lamps.has('lamp-south'), b);
      b.light(false);
      b.walk(22, 17, { near: 0.8 });
      must('影が常夜灯へ向かう', b.game.him.mode === 'errand', b);
      b.wait(60, () => b.game.him.z > toWorld(14));
    }
    must('北の門を通れる', b.use('north-gate') && (b.wait(4), b.game.level.id === 'church'), b);
  },
  church(b) {
    b.light(true);
    for (const id of ['bells', 'shino', 'survey2']) must(`${id} を読める`, b.use(id), b);
    for (const id of ['shino-look', 'ban-look', 'kuga-look', 'empty-look']) must(`${id} を調べられる`, b.use(id), b);
    must('格子は閉じている', b.use('crypt') && !b.game.flags.has('crypt'), b);
    must('綱を引ける', b.use('rope-1'), b);
    b.light(false);
    b.walk(7, 12);
    must('順をまちがえると影が来る', b.wait(8, () => b.game.him.on), b);
    b.wait(60, () => !b.game.him.on);
    for (let i = 0; i < 4; i++) {
      must(`綱 ${i} を引ける`, b.use(`rope-${i}`), b);
      if (b.game.him.on) b.wait(60, () => !b.game.him.on);
      if (i === 1) { b.wait(4); b.wait(60, () => !b.game.him.on); }
    }
    b.wait(3);
    must('東・南・西・北で格子が上がる', b.game.flags.has('crypt'), b);
    b.light(true);
    for (const [i, turns] of [[0, 1], [1, 3], [2, 5]]) for (let n = 0; n < turns; n++) must(`輪 ${i} を回せる`, b.use(`wheel-${i}`), b);
    must('「とおる」で扉が開く', b.game.flags.has('dial'), b);
    b.wait(1);
    must('底へ進める', b.use('deep-door') && (b.wait(4), b.game.level.id === 'deep'), b);
  },
  deep(b) {
    must('底まで下りられる', b.walk(12, 12, { near: 1.2, limit: 120 }) && b.game.player.y < -20, b);
    b.wait(1);
    must('灯台の火に近づける', b.use('heart') && b.log.at(-1).type === 'choice', b);
  },
};
const last = (b, type) => b.log.filter((e) => e.type === type).at(-1);

/* ── 通し ── */
const bot = player();
chapters.gate(bot);
chapters.hall(bot);
const atTown = bot.game.save();
chapters.town(bot);
chapters.church(bot);
const atDeep = bot.game.save();
chapters.deep(bot);
const save = bot.game.save();
must('一度も捕まらずに来られる', save.caught === 0, bot);
bot.game.answer('final', 3);
must('まだ決めない、を選べる', bot.game.mode === 'play', bot);
bot.use('heart');
bot.game.answer('final', 0);
bot.game.answer('who', 0);
must('ちがう名を答えると、首を振る', bot.game.mode === 'play', bot);
bot.use('heart');
bot.game.answer('final', 0);
bot.game.answer('who', 3);
bot.wait(16);
must('夜明けの浜に着く', bot.game.level.id === 'shore', bot);
must('見つけた', bot.use('boy') && last(bot, 'ending')?.id === 'found', bot);
for (const [n, id] of [[1, 'forgot'], [2, 'watch']]) {
  const b = player({ chase: true }, atDeep);
  chapters.deep(b);
  b.game.answer('final', n);
  must(`結末 ${id}`, last(b, 'ending')?.id === id && b.game.save().endings.includes(id), b);
}
console.log(`通しの所要（移動だけ）: ${Math.round(save.seconds / 60)} 分`);

/* ── 影 ── */
{
  const b = player({ chase: true }, atTown);
  b.light(true);
  b.walk(13, 11);
  b.wait(4);
  must('灯に気づいて追ってくる', b.game.him.mode === 'hunt', b);
  b.game.turn(Math.PI, 0);
  must('目を離していると捕まる', b.wait(40, () => b.game.caught === 1), b);
  b.wait(4);
  must('捕まると、油が満ちて燭台の前に戻る', b.game.oil > 0.95 && b.game.mode === 'play' && b.game.level.id === 'town' && b.game.player.z > toWorld(19), b);
}
{
  const b = player({ chase: true }, atTown);
  b.light(false);
  b.walk(13, 5);
  b.wait(20);
  must('暗がりで離れていれば気づかれない', b.game.him.mode === 'post' && b.game.caught === 0, b);
  b.walk(13, 1.4, { limit: 12, stop: () => b.game.caught > 0 || b.game.mode !== 'play' });
  b.wait(6);
  must('すぐそばまで行くと捕まる', b.game.caught === 1, b);
}
{
  const b = player({ chase: true }, atTown);
  b.light(true);
  b.walk(13, 11);
  b.wait(20, () => Math.hypot(b.game.him.x - b.game.player.x, b.game.him.z - b.game.player.z) < 8);
  const { him, player: p } = b.game;
  let still = 0;
  let before = Math.hypot(him.x - p.x, him.z - p.z);
  for (let i = 0; i < 60; i++) {
    b.game.turn(Math.atan2(him.x - p.x, -(him.z - p.z)) - p.yaw, 0);
    b.tick();
    const d = Math.hypot(him.x - p.x, him.z - p.z);
    if (Math.abs(d - before) < 1e-3) still++;
    before = d;
  }
  must('正面から照らすと止まる', still > 50, b);
}
{
  const b = player({ chase: true }, atTown);
  b.light(true);
  b.walk(6, 7);
  let inside = 0;
  b.wait(60, () => { const c = cellAt(b.game.level, toCell(b.game.him.x), toCell(b.game.him.z)); if (NARROW.has(c)) inside++; return false; });
  must('影は家に入れない', inside === 0, b);
}
{
  const b = player({ chase: false }, atTown);
  b.light(true);
  for (const [x, z] of [[13, 11], [20, 7], [13, 11], [13, 2]]) b.walk(x, z);
  must('「追われない」では捕まらない', b.game.caught === 0 && b.game.him.mode !== 'hunt', b);
  const c = player({ chase: false });
  chapters.gate(c); chapters.hall(c); chapters.town(c, { sneak: false }); chapters.church(c); chapters.deep(c);
  must('「追われない」で底まで行ける', c.game.level.id === 'deep' && c.game.caught === 0, c);
}

/* ── 記録 ── */
for (const level of Object.values(LEVELS)) for (const id of ['start', ...level.things.filter((t) => t.kind === 'candle').map((t) => t.id)]) {
  const b = player({ chase: true }, { ...atDeep, level: level.id, spawn: id });
  const before = [b.game.player.x, b.game.player.z];
  const moved = Array.from({ length: 4 }, () => { b.game.turn(Math.PI / 2, 0); for (let i = 0; i < 15; i++) b.tick({ side: 0, ahead: 1, run: false }); return Math.hypot(b.game.player.x - before[0], b.game.player.z - before[1]); });
  must(`${level.id}/${id} から動ける`, Math.max(...moved) > 0.5, b);
}
check('届く距離', REACH > 1);

console.log(failed ? `${failed} 件の問題があります（${passed} 件は問題なし）` : `問題はありません（${passed} 件）`);
process.exit(failed ? 1 : 0);
