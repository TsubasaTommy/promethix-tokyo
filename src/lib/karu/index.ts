/** 『名を刈る夜』の入口。題・札・数字・言葉・保存と、毎フレームの進行。 */
import { KEY, PREFS } from './gate';
import { arrive } from './fall';
import { after, hold, isHeld, now } from './clock';
import { createMenu } from './menu';
import { TIDE_WARD, type Ward } from './wards';
import { createBowl } from './bowl';
import { CHIEFS } from './chiefs';
import { createMirror } from './mirror';
import { createWhisper } from './whisper';
import { grainOf, TURNS } from './grain';
import { createMind } from './mind';
import { createAwake } from './awake';
import { FINALE, LEARNED, movie, opening } from './movie';
import { tongue } from './tongue';
import { SHELLS } from './husks';
import { FOUND, spanOf, WAYS } from './ways';
import { END } from './wayside';
import { RITES } from './rites';
import { ART, BODY, BOSSES, FATES, FORMS, GAINS, DEATHS, DEFEATS, LAMP_OUT, ODD, PLACES, REBIRTHS, ULTS, milestones, partOf, type Word, SWELL } from './data';
import { roll } from './credits';
import { createDeck } from './deck';
import { createFeel, ruby, sever } from './feel';
import { big, count } from './format';
import { createScene, HUE, type Beat, type Scene } from './scene';
import { createPurse } from './purse';
import { add, CALL, createSim, FATE_TIMES, fresh, goalOf, HORDE, mark, type Event, type Save } from './sim';
import { createOverture, type Overture } from './overture';
import { createSound } from './sound';
import { STAY } from './figures';
import { createTree } from './tree';
import { HEAVY } from './vfx';

const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector<T>(q)!;
const Q = new URLSearchParams(location.search);

/** 保存した文字。保存を禁じた環境では、触るだけで失敗する */
const recall = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
function read(): Save | null {
  try {
    const s = JSON.parse(recall(KEY) ?? 'null') as Save | null; if (!s || s.v !== 1) return null;
    if (s.r !== 8) { localStorage.setItem(`${KEY}-long`, JSON.stringify(s)); return null; } // 転生が92回あったころの記録は、控えに移して、はじめから
    const f = fresh(), num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d), row = (a: number[], b?: number[]) => a.map((v, i) => num(b?.[i], v));
    return { ...f, ...s, ults: Array.isArray(s.ults) ? s.ults.filter((v) => FORMS[v]) : [], tide: num(s.tide, 0), peak: row(f.peak, s.peak), e: num(s.e, f.e), tot: num(s.tot, f.tot), kills: num(s.kills, f.kills), body: row(f.body, s.body), free: row(f.free, s.free), skill: f.skill.map((r, k) => row(r, s.skill?.[k])), best: f.best.map((r, k) => row(r, s.best?.[k])), turns: Array.isArray(s.turns) ? s.turns : [], chiefs: row(f.chiefs, s.chiefs), felled: Array.isArray(s.felled) ? s.felled : [], husks: Array.isArray(s.husks) ? s.husks.map((v) => num(v, 0)) : [], pointed: num(s.pointed, 0), ways: row(f.ways, s.ways), inns: Array.isArray(s.inns) ? s.inns.filter((v) => PLACES[v]) : [], lost: num(s.lost, 0), sp: num(s.sp, s.tot ?? f.sp), card: num(s.card, -1), mused: num(s.mused, -9999), said: Array.isArray(s.said) ? s.said : [], auto: s.auto !== false, fates: (s.fates ?? []).filter((i) => FATES[i]), rites: f.rites.map((r, k) => row(r, s.rites?.[k])) };
  } catch { return null; }
}
const write = (s: Save) => { s.at = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 保存できない環境でも、遊ぶことはできる */ } };

export async function start() {
  const root = $('[data-karu]'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, enter = $<HTMLButtonElement>('[data-enter]'), resume = $<HTMLButtonElement>('[data-resume]'), load = $('[data-load]');
  const saved = read(), sim = createSim(saved ?? fresh()); sim.step(0); sim.events.length = 0;
  if (saved) $('[data-again]').textContent = `Night ${sim.save.night + 1}`;
  let sound: ReturnType<typeof createSound> | null = null, scene: Scene | null = null;
  const plain = (why: string) => { console.warn('[karu]', why); scene = null; root.dataset.plain = ''; };
  let wire = (_: Scene) => {}, retry = 0, /** 遊び始めたか。それまで（題・話の間）は、景色を止めておく */ started = false;
  /** 題のうしろの、止まった1枚。構えと霞が落ち着くまで進めてから止める */
  const still = () => { for (let i = 0; i < 40; i++) scene?.frame(0.05); };
  /** 景色を用意する。途中で GPU が途切れたら、キャンバスを取り替えて、3回まで描き直す（進み方は止まらない） */
  const raise = async (): Promise<void> => {
    try {
      const made = await createScene($<HTMLCanvasElement>('[data-stage]'), sim, calm, (k, id) => sound?.cry(k, id), (why) => {
        plain(why); if (retry++ >= 3) return; const old = $('[data-stage]'); old.replaceWith(old.cloneNode()); setTimeout(() => void raise(), 1200 * retry);
      });
      if (!made) return plain('WebGPU が使えない'); scene = made; delete root.dataset.plain; wire(made); if (!started) still();
    } catch (e) { console.error('[karu]', e); plain('景色を用意できなかった'); }
  };
  await raise();
  // 景色を描けない環境でも、強化と進み方はそのまま遊べる
  load.textContent = scene ? '' : 'The night cannot be drawn in this browser. Open it in a recent Chrome or Edge to see it. You can still play.';
  const html = document.documentElement, replay = $<HTMLButtonElement>('[data-replay]'); let tune: Overture | null = null, veiled = false;
  /** 音を起こす。ブラウザは、押される前には音を鳴らさせないので、題の釦から呼ぶ */
  const wake = () => { if (sound) return; try { sound = createSound(); sound.form = Math.min(2, sim.form); volume(); } catch { sound = null; } };
  /** 話の音を用意する / 鳴らす（-2 で、いま鳴っているものをすぐに止める） */
  const tuned = () => { try { if (sound) { tune ??= createOverture(sound.voices.ctx); volume(); } } catch { tune = null; } }, cue = (i: number) => (i < -1 ? tune?.end(0.04) : tune?.cue(i as -1));
  /** はじまりの話。話の間は曲を止め、絵ごとの音だけにする */
  const story = async () => {
    wake(); sound?.hold(true); root.dataset.state = 'movie'; tuned();
    const veil = (on: boolean) => { veiled = on; }; try { await opening($('[data-opening]'), calm, cue, veil); await movie($('[data-movie]'), calm, cue, veil); } catch (e) { console.warn('[karu]', e); } veil(false); tune?.end(2.4); sound?.hold(false);
  };
  /** 結末の話。スタッフロールのあと、真っ暗な中に一言だけ出して、題へ戻る（押せば、すぐに戻る） */
  const finale = async () => {
    playing = false; root.dataset.state = 'movie'; sound?.hold(true); tuned();
    el.end.hidden = false; el.end.classList.remove('is-on'); try { await movie($('[data-movie]'), calm, cue, (on) => { veiled = on; }, FINALE); } catch (e) { console.warn('[karu]', e); }
    tune?.end(2.4); root.dataset.state = 'play'; sound?.hold(false); sound?.mood({ form: sim.form, learned: 5, place: sim.place(), dawn: true, boss: false, awe: false, hush: false }); await roll($('[data-roll]'), calm); el.end.classList.add('is-on'); store(); const back = () => location.reload(); for (const n of ['pointerdown', 'keydown'] as const) addEventListener(n, back, { once: true }); after(6500, () => { el.end.classList.add('is-gone'); after(1800, back); });
  };
  const titled = () => { delete html.dataset.fall; root.dataset.state = 'ready'; enter.hidden = replay.hidden = false; resume.hidden = !saved; (saved ? resume : enter).focus({ preventScroll: true }); };
  replay.addEventListener('click', () => void story().then(titled));

  /* ── 止める。オプションを開いている間と、別のタブにいる間は、戦いも文字も音も止まる。画面を開いている間は、触らなくても進む ── */
  let paused = false, hearing = 0; const pausedBox = $('[data-menu]');
  const quieten = () => { const on = paused || document.hidden; hold(on, pausedBox); root.toggleAttribute('data-held', paused); sound?.hide(document.hidden || (paused && !hearing)); };
  const pause = (on: boolean) => { if (paused === on) return; paused = on; clearTimeout(hearing); hearing = 0; if (on) { quieten(); menu.show(playing); } else { menu.hide(); quieten(); } };
  /** 音量。止めている間に動かしたときは、少しのあいだだけ音を鳴らして確かめられる */
  const volume = () => { const { song, rest } = menu.set; sound?.level(song, rest); tune?.level(Math.max(song, rest)); if (isHeld()) quieten(); };
  const menu = createMenu(pausedBox, recall(`${PREFS}-sound`) === 'off', PREFS, {
    close: () => pause(false), home: () => { keep(); location.reload(); },
    change(what) {
      if (scene) Object.assign(scene.feel, { shake: menu.set.shake, flash: menu.set.flash }); if (what !== 'song' && what !== 'rest') return;
      wake(); clearTimeout(hearing); hearing = window.setTimeout(() => { hearing = 0; quieten(); }, 1600); volume(); if (what === 'rest') sound?.cry('buy', '20');
    },
  });
  // 404 から続けて入ったときなど、ブラウザが音を止めていたら、最初の操作で鳴らし始める
  for (const n of ['pointerdown', 'keydown'] as const) addEventListener(n, () => { if (sound?.voices?.ctx.state === 'suspended') quieten(); }, { passive: true });
  for (const b of document.querySelectorAll('[data-menu-open]')) b.addEventListener('click', () => pause(true));

  /* ── 言葉。ひとことは下に、出来事は中央に、1つずつ順に出す ── */
  const line = $('[data-line]'), queue: string[] = []; let showing = 0;
  const say = (t: string) => void (queue.length < 16 && queue.push(t));
  const speak = (dt: number) => { if ((showing -= dt) > 0) return; const t = queue.shift(); line.classList.toggle('is-on', !!t); if (t) { line.textContent = t; showing = 3.2 + t.length * 0.17; } };
  const box = $('[data-big]'), news: { name: Word; note: string; cls: string; sec: number; /** 出ている間の、群れの払い方 */ ward?: Ward | null }[] = []; let newsIn = 0;
  let victim: [i: number, again: boolean] | null = null; // 倒したが、まだ名を出していない相手。心の声と重ねない
  const bury = () => { if (!victim || !mind.free) return; const [i, again] = victim, b = BOSSES[i]; victim = null; box.className = 'big'; const sec = feel.fell(b.name, again ? '' : b.title, () => sound?.cry('cast', 'senjin')); newsIn = Math.max(newsIn, sec); reading = now() + sec * 1000; if (!again) mind.fell(i); };
  let reading = 0; // 倒した相手の名を出している間（clock.ts の now()）。急ぎの題も、読み終わるまで待たせる
  const tell = (name: Word, note: string, cls = '', sec = 4, soon = false, ward: Ward | null = null) => { if (soon && now() > reading) news.length = newsIn = 0; if (news.length < 5) news.push({ name, note, cls, sec, ward }); };
  const announce = (dt: number) => { if ((newsIn -= dt) > 0 || scene?.meeting || scene?.striking) return; const n = news.shift(); if (!n) return; newsIn = n.sec + 0.15; box.innerHTML = `<b>${ruby(n.name)}</b><span>${n.note}</span>`; box.style.setProperty('--sec', `${n.sec}s`); box.className = `big ${n.cls}`; void box.offsetWidth; box.classList.add('is-on'); if (n.ward && scene && !scene.cine) scene.ward(n.ward, n.sec - 0.4); };

  /** 小さな知らせ。左の数字の下に、2つまで。続けて来たら順番を待たせ、待ちが長いときは早めに送る。あふれたぶんは数だけを伝える */
  const notes = $('[data-notes]'), waiting: [Word, string][] = []; let noteIn = 0, over = 0;
  const note = (name: Word, text: string) => { waiting.push([name, text]); if (waiting.length > 3) { waiting.shift(); over++; } };
  const post = (dt: number) => {
    if ((noteIn -= dt) > 0 || notes.children.length > 0 || scene?.meeting) return; let l = waiting.shift(); if (!l && over) { l = [['ほかの知らせ', 'ほかのしらせ'], `${over}つ。体の変化は、姿見で見られる`]; over = 0; } if (!l) return;
    noteIn = 0.9; const n = document.createElement('p'); n.innerHTML = `<b>${ruby(l[0])}</b>${l[1]}`; notes.append(n);
    n.animate(calm ? [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.9 }, { opacity: 0 }] : [{ opacity: 0, transform: 'translateX(-18px)' }, { opacity: 1, transform: 'none', offset: 0.08 }, { opacity: 1, transform: 'none', offset: 0.9 }, { opacity: 0, transform: 'none' }], { duration: 4200 + l[1].length * 130, easing: 'ease-out' }).onfinish = () => n.remove();
  };
  /** 抜け殻の、言葉。右の空に、縦書きで添える */
  const shellText = $('[data-shell]'); let shellT = 0;
  const beside = (dt: number) => { if (shellT <= 0 || !scene) return; shellT -= dt; const on = shellT > 0.6 && !scene.cine; shellText.classList.toggle('is-on', on); root.toggleAttribute('data-meet', on && scene.meeting); if (!on) shellT = 0; mind.hush(); };
  /** 雑談。頭の横に、小さく添える */
  const chat = $('[data-chat]'); let chatT = 0;
  const chatter = (text: string) => { chat.innerHTML = text.split('\n').map((l) => `<span>${l}</span>`).join(''); return (chatT = 1.6 + text.length / 6.5); };
  const mutter = (dt: number) => { if (chatT <= 0) return; chatT -= dt; const on = chatT > 0.5 && !scene?.cine && !scene?.over; chat.classList.toggle('is-on', on); if (!on) { chatT = 0; return; } const [x, y] = scene?.crown ?? [0.2, 0.4]; chat.style.translate = `${Math.round(Math.min(0.62, Math.max(0.2, x + 0.045)) * innerWidth)}px ${Math.round(Math.min(0.56, Math.max(0.2, y + 0.02)) * innerHeight)}px`; };

  const deck = createDeck(sim, calm, (key) => void sim.buy(key)), purse = createPurse(sim, calm), store = () => write({ ...sim.save, e: add(sim.save.e, purse.held), tot: add(sim.save.tot, purse.held) }), feel = createFeel(calm, (n) => { scene?.wave(6 + n * 2, n > 2); sound?.cry('step', '20'); });
  let streak = 0, waveAt = 0; // 続けて打った回数と、最後に衝撃波を出した時刻
  const tree = createTree($('[data-tree]'), sim, (f) => HUE[f], (key) => void sim.buy(key), ruby, calm), treeButton = $<HTMLButtonElement>('[data-tree-open]');
  const bowl = createBowl($('[data-bowl]'), $('[data-seals]'), sim, (f) => HUE[f], (key) => void sim.buy(key), ruby, calm), bowlButton = $<HTMLButtonElement>('[data-bowl-open]');
  bowlButton.addEventListener('click', () => bowl.show());
  const mirror = createMirror($('[data-mirror]'), sim, (f) => HUE[f], () => grainOf(sim.save, sim.form), ruby, calm), mirrorButton = $<HTMLButtonElement>('[data-mirror-open]'); mirrorButton.addEventListener('click', () => mirror.show());
  treeButton.addEventListener('click', () => tree.show());
  const closeAll = () => { tree.hide(); bowl.hide(); mirror.hide(); };
  // Esc。開いているものがあれば閉じ、無ければ止めてオプションを出す。話の間は、話をとばす（movie.ts）
  addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.repeat || !['ready', 'play'].includes(root.dataset.state!)) return; e.preventDefault(); if (paused) pause(false); else if (tree.open || bowl.open || mirror.open) closeAll(); else pause(true); });
  // 全画面では、Esc がブラウザに取られて全画面が解けることがある。そのときも止める
  document.addEventListener('fullscreenchange', () => { menu.screen(); if (!document.fullscreenElement && playing) pause(true); });
  addEventListener('keydown', (e) => { if (!playing || paused || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; const key = e.key.toLowerCase(); if (e.key === 'Escape') return; else if (key === 'a') { if (!autoButton.hidden) turnAuto(); } else if (key === 'm') { tree.hide(); bowl.hide(); if (mirror.open) mirror.hide(); else if (!mirrorButton.hidden) mirror.show(); } else if (key === 't') { bowl.hide(); mirror.hide(); tree.open ? tree.hide() : tree.show(); } else if (key === 'u') { tree.hide(); mirror.hide(); bowl.open ? bowl.hide() : bowl.show(); } });
  const el = { ember: $('[data-ember]'), rate: $('[data-rate]'), kills: $('[data-kills]'), horde: $('[data-horde]'), fates: $('[data-fates]'), place: $('[data-place]'), hours: $('[data-hours]'), form: $('[data-form]'), titles: $('[data-titles]'), boss: $('[data-boss]'), bossName: $('[data-boss-name]'), bossHp: $('[data-boss-hp]'), end: $('[data-end]') };
  let bossOf = -1, bossIn = 0, shownForm = -1, deckIn = 0, saveIn = 8, playing = false, boughtAt = 0;
  const formUp = (f: number) => { shownForm = f; el.form.innerHTML = ruby(FORMS[f].name); root.dataset.form = String(f); root.style.setProperty('--hue', HUE[f]); if (sound) sound.form = Math.min(2, f); };
  wire = (scene) => {
    scene.onForm = (f) => { if (f !== shownForm) { formUp(f); newsIn = 1.5; news.unshift({ name: FORMS[f].name, note: FORMS[f].arms === 'なし' || FORMS[f].note.includes(FORMS[f].arms) ? FORMS[f].note : `${FORMS[f].note}<br>${FORMS[f].arms}`, cls: 'big--form', sec: 5.5 }); } };
    scene.onChief = (i, how) => { if (how === 'fall') sim.slay(); if (how === 'come') { sound?.cry('chief', String(i)); } else { const n = ++sim.save.chiefs[i]; sound?.cry('chieffall'); if (n < 2) note(CHIEFS[i].name, CHIEFS[i].text); } };
    scene.onShell = (k, n) => { shellText.innerHTML = `<b>${ruby(['抜け殻', 'ぬけがら'])}</b><span>${SHELLS[k][n]}</span>`; shellT = STAY; if (scene.meeting) box.className = 'big'; };
    scene.onPointed = (t) => note(['差すもの', 'さすもの'], t);
    scene.onHabit = createWhisper($('[data-whisper]'), () => sim.titles(), $('.hud'), calm);
    scene.onOmen = (o) => note(o.name, o.text);
    scene.onShout = (t, k) => feel.shout(t, k, HUE[2]);
    scene.title = !playing; scene.onRouse = (b) => void roused(b);
    scene.onUlt = (k, sec) => { news.length = newsIn = 0; box.className = 'big'; feel.cutin(ULTS[k].name, `/karu/cut/${String(k).padStart(2, '0')}.webp`, HUE[k], sec); deck.fire(k, 5); };
    scene.onKing = (sec) => { news.length = newsIn = 0; box.className = 'big'; feel.cutin(ULTS[ULTS.length - 1].name, '/karu/cut/king.webp', HUE[ULTS.length - 1], sec); };
    scene.onCast = (k, j) => { const d = FORMS[k].skills[j]; feel.call(d.name, HEAVY.has(d.id), HUE[k], newsIn <= 0 && !sim.boss); deck.fire(k, j); if (newsIn <= 0 && !sim.boss) mind.cast(k, j); };
  };
  if (scene) wire(scene);
  /* ── 死と目覚め。話のすぐあとに殺され、憎しみで目を覚ましてから遊び始める（slain → dawn）。最初の夜の終わりにも敗れて死に、起き上がって斬る（doomed）。体の動きは scene.ts、暗い画面は awake.ts ── */
  const gloom = createAwake($('[data-rouse]'), calm, cue); let rousing = false, /** 冒頭の、殺されて目を覚ますまで。この間は、何も進まない */ prelude = false; const past = $<HTMLButtonElement>('[data-past]');
  const doomed = () => {
    if (!scene) return; rousing = true; closeAll(); tuned(); gloom.ready(); feel.reset(); purse.drop(); mind.leave(); victim = null; queue.length = news.length = 0; newsIn = showing = 0; chatT = 0; chat.classList.remove('is-on'); line.classList.remove('is-on'); box.className = 'big'; root.dataset.awaken = '';
  };
  /** 途中で景色が途切れたら、場面を畳んで、そのまま次の夜へ進む */
  const spared = () => { rousing = waking = veiled = false; quiet = 7; gloom.clear(); delete root.dataset.awaken; tune?.end(0.6); sound?.hold(false); };
  const roused = async (beat: Beat) => {
    if (!rousing) return;
    if (beat === 'silent') sound?.hold(true); if (beat === 'limp') gloom.limp(); if (beat === 'hush') void gloom.hush(prelude); if (beat === 'woke') return risen();
    if (beat === 'dark') { await gloom.dark(() => { veiled = true; }); veiled = false; if (rousing && scene) { if (prelude) scene.wake(); else scene.rise(); void gloom.reveal(); } }
    if (beat === 'cut') feel.cutin([tongue('憎憎憎憎'), ''], '/karu/cut/00.webp', '255, 40, 34', 1.26, true); // 言葉を忘れているので、名は読めない
    if (beat === 'learn') { after(1200, () => rousing && gloom.veil()); try { await movie($('[data-movie]'), calm, cue, (on) => { veiled = on; }, LEARNED); } catch (e) { console.warn('[karu]', e); } veiled = false; tune?.end(2.4); if (rousing && scene) { scene.hunt(); void gloom.reveal(); } }
    if (beat === 'burst') { sim.awaken(); waking = true; quiet = 0; after(420, () => mind.vow('従え')); sound?.hold(false); }
    if (beat === 'flood') delete root.dataset.awaken; if (beat === 'done') spared();
  };
  /** 話のすぐあと。最後の一人が、大きな相手に殺される */
  const slain = () => { const veil = $('[data-fall-veil]'); html.dataset.fall = ''; doomed(); prelude = true; root.dataset.state = 'play'; past.hidden = false; scene!.slay(); veil.querySelector<HTMLElement>('i')!.style.opacity = '0'; veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1100, fill: 'forwards' }).onfinish = () => { delete html.dataset.fall; }; };
  /** 目を覚ました（とばしたときも、ここへ来る） */
  const risen = () => { if (!prelude) return; prelude = rousing = veiled = false; past.hidden = true; gloom.clear(); tune?.end(1.2); dawn(); };
  past.addEventListener('click', risen);
  /** 自動の強化が手に入ったことを、1度だけ伝える。下の知らせや雑談とは重ねず、いま出ている題のすぐ次に出し、読み終わるまで次の題に譲らない */
  const taught = () => {
    if (sim.save.said.includes('auto') || !sim.save.auto) return;
    if (rousing || !sim.save.body[0] || showing > 0 || queue.length || chatT > 0 || !mind.free || scene?.cine || scene?.meeting) return after(400, taught);
    sim.once('auto'); const sec = 6; reading = now() + (Math.max(0, newsIn) + sec + 0.3) * 1000;
    news.unshift({ name: ['自動の強化', ''], note: '眺めているだけでも強くなり、転生もひとりでに進む<br>札の右上でいつでも切れる', cls: 'big--skill', sec });
  };
  const autoButton = $<HTMLButtonElement>('[data-auto]'), turnAuto = () => { sim.save.auto = !sim.save.auto; sound?.cry('buy', '20'); autoLook(); store(); };
  const autoLook = () => { const { night, auto } = sim.save; autoButton.hidden = !night && !sim.save.body[0]; autoButton.setAttribute('aria-checked', String(auto)); }; autoButton.addEventListener('click', turnAuto);
  /** 起き上がったあとの夜。必殺技の名・姿・はじめての器・自動の強化を、戦いが戻ってから、1つずつ伝える */
  const reborn = (e: Event & { type: 'rebirth' }) => {
    const r = REBIRTHS[e.layer], rite = RITES[e.layer]; victim = null; purse.drop(); closeAll(); formUp(e.form); if (!scene && rousing) spared(); sim.save.felled[0] ??= [Math.floor(sim.save.time), sim.place()];
    after(scene ? 4600 : 0, () => { victim = [0, false]; }); after(scene ? 9000 : 200, () => { tell(FORMS[e.form].name, FORMS[e.form].note, 'big--form', 5); tell(ULTS[0].name, `必殺技<br>${ULTS[0].what}`, 'big--form', 5); if (e.gifts[e.layer]) tell(rite.name, `新しい器が開いた。${rite.what}`, 'big--skill', 4); say('死しても憎しみは忘れない。それが彼の呪いの力'); say(`${r.coin[0]}を手に入れた。`); say(`新しい樹「${FORMS[e.form].name[0]}の樹」が生えた。`); }); after(26000, taught); store();
  };
  const on = (e: Event) => {
    scene?.react(e); if (e.type === 'doom') return doomed(); if (e.type === 'rebirth' && e.awake) return reborn(e); if (rousing && e.type === 'boss') return;
    if (e.type === 'buy' && !e.auto) { scene?.lift(e.mark ? 0.09 : 0.022); deck.pulse(e.key, !!e.mark); tree.bought(e.key, !!e.mark); const t = now(); streak = t - waveAt < 700 ? streak + 1 : 0; if (e.mark || t - waveAt > 170) { waveAt = t; scene?.wave(streak, !!e.mark); } if (t - boughtAt > 60) { boughtAt = t; sound?.cry(e.mark ? 'step' : 'buy', String(e.level)); } }
    if (e.type === 'buy' && e.self) { deck.glow(e.key, !!e.mark); const t = now(); if (e.mark && e.felt && t - boughtAt > 1500) { boughtAt = t; sound?.cry('step', String(e.level)); } }
    if (e.type === 'learn' && (e.part === 8 || !sim.save.night || news.length < 1)) { const p = e.part === 8 ? ULTS[e.kind] : partOf(e.kind, e.part); tell(p.name, e.part === 8 ? `必殺技<br>${p.what}` : p.what, e.part === 8 ? 'big--form' : 'big--skill', e.part === 8 ? 2.8 : 2); }
    if (e.type === 'hone' && e.mark < 5 && !news.length && newsIn <= 0 && sim.once(`a${e.mark}`)) tell(partOf(e.kind, e.part).name, ART[e.mark - 1][1], 'big--skill', 3.4);
    if (e.type === 'ult' && !scene) feel.call(ULTS[e.k].name, true, HUE[e.k], true);
    if (e.type === 'spoils') { feel.spoils(e.n, big(e.amount), e.big); if (e.big) sound?.cry('step', '40'); }
    if (e.type === 'tide' && sim.save.night && !scene?.over) feel.surge(sim.surge(), true);
    if (e.type === 'rush' && !scene?.over) { feel.rush(e.n); if (sim.once('rush')) say('中ボスを倒すと、魂がまとめて入り、倍率も上がる。'); }
    if (e.type === 'slain') { feel.bounty(big(e.amount), e.left); sound?.cry('step', '30'); }
    if (e.type === 'leap' && !scene?.over) { feel.leap(e.by.map((n, j) => [BODY[[0, 1, CALL][j]].name[0], n]), big(e.times), (i) => { const l = [0, 1, CALL]; deck.glow(`b:${l[i % 3]}`, i % 5 === 4); if (i % 2 === 0) sound?.cry('buy', String(8 + i * 3)); }); after(1000, () => { scene?.wave(12, true); sound?.cry('step', '40'); }); }
    if (e.type === 'broken' && !scene?.over) { feel.surge(1, false); if (sim.once('broken')) tell(['押し切られた', ''], '体力が尽きて、魂の倍率が最初に戻る', 'big--boss', 3.2, true); else note(['押し切られた', ''], '魂の倍率が最初に戻る'); }
    if (e.type === 'tide' && !scene?.over && !sim.save.night) { const w = 0, l = SWELL[w]; /* 2つめの夜からは、倍率だけを見せる */ if (sim.once(`t${w}.${e.level}`)) { box.className = 'big'; tell(l[e.level - 1][0], l[e.level - 1][1], 'big--tide', 3.8, true, TIDE_WARD[w][e.level - 1]); } }
    if (e.type === 'buy' && e.mark && e.felt && e.mark < 5 && (!e.self || (!news.length && newsIn <= 0))) { const next = milestones(e.key).slice(0, e.mark).find(([id]) => sim.once(id)); if (next) tell(sim.name(e.key), next[1], 'big--skill', 3.4); /* まだ見せていない、いちばん手前の節目 */ }
    if (e.type === 'fate') { tree.bought(`fate:${e.i}`, true); sound?.cry('fate'); note([FATES[e.i].name, ''], `得る魂がずっと${FATE_TIMES}倍になる`); }
    if (e.type === 'settle' && sim.once('settle')) say('開いたままの札は、しばらくするとひとりでに宿る。');
    if (e.type === 'way' && sim.once(`y${e.i}`)) say(WAYS[e.i].sign);
    if (e.type === 'full' && sim.once(`f${e.layer}`)) { say(`${REBIRTHS[e.layer].why}。`); }
    if (e.type === 'gain') { const g = GAINS[e.i]; note([g[2], g[3]], g[4]); }
    if (e.type === 'place' && playing) tell(PLACES[e.i].name, PLACES[e.i].note, 'big--skill', 3.2);
    if (e.type === 'odd') note(ODD[e.i].name, ODD[e.i].note);
    if (e.type === 'boss') { const b = BOSSES[e.i]; if (e.how === 'come') { if (!e.again && e.tries === 1) tell(b.name, e.i === BOSSES.length - 1 ? 'あの夜と同じ 赤い目だ' : '大きな悪魔が道をふさいだ', 'big--boss', 4, true); } else if (e.how === 'repel') { if (e.i === BOSSES.length - 1 && !e.again) { const n = DEFEATS.findIndex((_, i) => sim.once(`k${i}`)); after(scene ? 5200 : 0, () => tell(['敗れた', 'やぶれた'], DEFEATS[n] ?? '強くなってもう一度挑む', 'big--boss', 3.6, true)); } else if (!e.again) { tell(['押し返された', ''], e.sealed ? '傷がふさがっていく。この体では殺しきれない' : '力が足りない。強くなってもう一度挑む', 'big--boss', 3.6, true); if (e.sealed && sim.once('sealed')) say('転生して 体ごと強くなるしかない。'); } } /* 2度目からは、上の札の名だけ */ else { sim.save.felled[e.i] ??= [Math.floor(sim.save.time), sim.place()]; victim = [e.i, !!e.again]; } }
    if (e.type === 'rebirth') { feel.surge(1, true); feel.reset(); purse.drop(); queue.length = 0; showing = 0; line.classList.remove('is-on'); mind.leave(); if (victim && !victim[1]) mind.fell(victim[0]); victim = null; }
    if (e.type === 'rite') { const r = RITES[e.k]; feel.call(r.event, true, HUE[Math.min(10, e.k + 1)], e.first && newsIn <= 0); if (e.first) tell(r.event, r.tell, 'big--skill', 3); }
    if (e.type === 'pour') { bowl.poured(e.k, e.j); sound?.cry(e.level % 5 ? 'buy' : 'step', '12'); }
    if (e.type === 'rebirth') {
      /** 最後の相手に敗れたあとの転生。憎しみだけが残る */ const dying = () => (sim.save.bosses === BOSSES.length - 1 && sim.save.said.includes('k0') ? DEATHS.find((_, i) => sim.once(`x${i}`)) : undefined);
      const r = REBIRTHS[e.layer], rite = RITES[e.layer], way = WAYS[e.way], clock = spanOf(e.layer, e.first, e.way, calm, !!scene), { aside, lead, body, from } = clock;
      /** 場面の始まりから、ほかの知らせを待たせる秒。はじめての転生・ふつうの転生。寄り道では、場面の終わりまで */
      const wait = (first: number, again: number) => lead + (e.first ? first : aside ? body : again);
      reading = now() + (scene ? wait(10, body) : 0) * 1000; newsIn = scene ? wait(4.9, body) : 0; closeAll(); news.length = 0; box.className = 'big';
      if (way) after(((aside ? body : 0) + 1.2) * 1000, () => { const n = sim.save.ways[e.way]; if (n < 2) note(way.name, way.after); if (way.found) note(['懐の中', 'ふところのなか'], FOUND[(n - 1) % FOUND.length]); });
      feel.rebirth(way?.name ?? r.name, `<small>${e.over > 1 ? `${sim.save.night - e.over + 1}度目から${sim.save.night}度目までの夜が` : `${sim.save.night}度目の夜が`}終わる</small>${dying() ?? (sim.once(way ? `z${e.way}` : `r${e.layer}`) ? way?.end ?? r.end : '')}`, `${e.gifts.map((n, k) => (n ? `<span>${ruby(REBIRTHS[k].coin)} <em>＋${n}</em></span>` : '')).join('')}<strong>魂 <em>${big(e.power)} 倍</em></strong>`, HUE[Math.min(10, e.layer + 1)], e.first, way ? 1 : sim.save.night % 5, clock, aside ? body * 0.72 : e.first && lead ? from - 0.15 : lead + 2.7);
      if (sim.save.rites[e.layer].every((v) => !v) && sim.rite.points(e.layer) === e.gifts[e.layer]) after(wait(6.5, body) * 1000, () => tell(rite.name, `新しい器が開いた。${rite.what}`, 'big--skill', 3.6));
      if (!scene) { formUp(e.form); if (e.first) tell(FORMS[e.form].name, FORMS[e.form].note, 'big--form', 4); }
      after(wait(10.5, body) * 1000, taught);
      if (e.first) after((lead + 7) * 1000, () => { say(`${r.coin[0]}を手に入れた。`); say(`新しい樹「${FORMS[e.form].name[0]}の樹」が生えた。`); });
    }
    if (e.type === 'end') { closeAll(); victim = null; quiet = newsIn = news.length = 0; box.className = 'big'; after(4400, () => mind.end()); after(END.card * 1000, () => void finale()); }
    if (e.type === 'rebirth' || e.type === 'boss' || e.type === 'fate') store();
  };
  /* 体の変化。はじめて起きたものだけ、ひとことで知らせる（毎夜の育ち直しでは、光るだけ） */
  const word = new Map(TURNS.map((t) => [t.id, t])), told: string[] = []; let turnsNow = new Set<string>(), turnIn = 0;
  const watch = (dt: number) => {
    if ((turnIn -= dt) > 0 || !scene) return; const now = scene.turns(), first = !turnsNow.size && now.length > 3;
    for (const id of now) { if (turnsNow.has(id)) continue; if (!first) scene.glint(+id.split('.')[0]); if (!sim.save.turns.includes(id)) { sim.save.turns.push(id); if (!first && sim.save.tide > 1) told.push(id); } } turnsNow = new Set(now);
    const id = told.shift(); if (id) { const t = word.get(id)!; note(t.name, t.text); turnIn = told.length > 6 ? 0.5 : 1.4; } else turnIn = 0.12;
  };
  const drawn = new Map<HTMLElement, string>(), put = (n: HTMLElement, html: string) => { if (drawn.get(n) !== html) { drawn.set(n, html); n.innerHTML = html; } }; // 変わったときだけ書く
  const hud = () => {
    const s = sim.save; put(el.ember, big(s.e)); put(el.rate, `1秒におよそ ${big(sim.rate)}`); put(el.horde, s.night && !sim.doomed ? `${count(Math.min(HORDE, sim.horde()))}<small>体</small>` : ''); el.horde.parentElement!.hidden = !s.night; put(el.kills, `${s.kills < 3 ? Math.floor(10 ** s.kills + 1e-6) : big(s.kills)}<small>体</small>`); put(el.fates, s.fates.length ? `宿した札 ${s.fates.length}枚${sim.shades() ? `　影の転生 ${sim.shades()}回` : ''}` : '');
    put(el.hours, `${s.night + 1}度目の夜`); put(el.place, ruby(PLACES[sim.place()].name)); put(el.titles, sim.titles().at(-1) ?? ''); if (shownForm < 0) formUp(sim.form);
    const b = sim.boss; el.boss.classList.toggle('is-on', !!b); if (b) { if (b.i !== bossOf) el.bossName.innerHTML = ruby(BOSSES[(bossOf = b.i)].name); if ((bossIn -= 0.08) <= 0) { bossIn = 0.42; el.bossHp.style.setProperty('--p', String(Math.max(0, b.hp))); if (!calm) el.boss.animate([{ translate: '0 3px' }, { translate: '0 -2px' }, { translate: '0' }], 130); } } else { bossOf = -1; el.bossHp.style.setProperty('--p', '1'); }
  };
  /* 心の声。強化で何かが変わった瞬間だけ、背景を暗くして映す */
  const mind = createMind(sim, $('[data-mind]'), calm, (f) => HUE[f], (c) => scene?.words(c), (kind) => sound?.cry('mind', String(kind)), chatter); let quiet = 7;
  let last = performance.now(); addEventListener('resize', () => { if ((isHeld() || !started) && !veiled) requestAnimationFrame(() => scene?.frame(0)); }); // 止めたまま窓の大きさを変えたら、同じ1枚を描き直す
  const loop = (t: number) => {
    requestAnimationFrame(loop); const raw = Math.min(0.1, Math.max(0, (t - last) / 1000)); last = t; if (isHeld()) return; // 画面は、最後の1枚のまま残る
    if (playing) {
      sim.live = !!scene; if (!scene && purse.held > -90) purse.settle();
      if (!prelude) sim.step(raw); const l = sim.events.splice(0); l.forEach(on); if (!rousing) { bury(); if (!mind.on || showing > 0) speak(raw); } if (!rousing && mind.free && chatT <= 0 && !scene?.over) announce(raw); root.toggleAttribute('data-over', !!scene?.over); root.toggleAttribute('data-strike', !!scene?.striking); mind.look(); mind.frame(raw, (quiet -= raw) > 0 || (rousing && !waking) || (!!scene?.cine && !scene.over && !waking) || !!scene?.meeting || shellT > 0 || showing > 0 || (newsIn > 0 && mind.kind < 0)); root.toggleAttribute('data-mindful', mind.on); if (scene) scene.shine = mind.shine; post(raw); beside(raw); mutter(raw); if (scene) { scene.talking = !mind.free || chatT > 0; scene.waiting = newsIn > 0 || !!victim; } watch(raw); const t = scene?.tally() ?? { kills: 0, got: 0, born: 0 }; feel.frame(raw, t.kills, scene?.awed || scene?.warded); if (scene) purse.frame(raw, t, scene.crown, scene.gemHue);
      sound?.mood({ form: sim.form, learned: sim.save.best[sim.form].filter(Boolean).length, place: sim.place(), dawn: sim.save.ended, boss: !!scene?.fighting, awe: !!scene?.awed && !scene.meeting, hush: !!scene?.still || !!scene?.meeting || mind.on });
      if ((deckIn -= raw) <= 0) { deckIn = 0.08; deck.draw(); autoLook(); bowl.draw(); bowlButton.hidden = !sim.rite.open(0); bowlButton.classList.toggle('is-news', sim.rite.any()); hud(); treeButton.classList.toggle('is-news', tree.news); mirrorButton.hidden = !sim.save.turns.length; mirrorButton.classList.toggle('is-news', mirror.news); }
      if ((saveIn -= raw) <= 0) { saveIn = 8; store(); }
    }
    if (started && !veiled) scene?.frame(raw); tree.frame(raw); mirror.frame(raw);
  };
  requestAnimationFrame(loop);

  /** はじめての夜。目を覚まし、うつむいた主人公から黒い気が噴き出し、ひとこと漏らして歩き出す。数字と札は、そのあとに出す */
  let waking = false;
  const dawn = () => {
    const veil = $('[data-fall-veil]'), name = () => tell(PLACES[0].name, PLACES[0].note, 'big--form', 4.2, true); if (!scene) html.dataset.fall = ''; root.dataset.awaken = ''; root.dataset.state = 'play';
    const s = scene?.awaken(); sound?.hold(false); veil.querySelector<HTMLElement>('i')!.style.opacity = '0'; if (!scene) veil.animate([{ opacity: 1 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: 1500, fill: 'forwards' }).onfinish = () => { delete html.dataset.fall; };
    waking = true; quiet = 0; const { at, go } = s ?? { at: 0.4, go: 4 }; after(at * 1000 + 350, () => mind.vow()); after(go * 1000, () => { waking = false; quiet = 7; delete root.dataset.awaken; after(900, name); });
  };
  /** 遊び始める。続きからなら、題を斬って、暗がりへ落ち、着地から始まる */
  const begin = () => {
    if (playing) return; playing = started = true; scene?.tally(); if (scene) scene.title = false; const anew = !sim.save.night && sim.save.time < 1;
    if (anew) scene ? slain() : dawn(); else { root.dataset.state = 'play'; if (scene && !calm) { sever($('.title h1'), calm, 60); after(900, () => { html.dataset.fall = ''; void arrive(root, scene, calm); }); } }
    wake(); if (sound) sound.form = Math.min(2, sim.form); after(6000, taught); if (saved?.at && !anew) sim.miss((Date.now() - saved.at) / 1000);
  };
  resume.addEventListener('click', begin);
  // はじめから。記録があるときは2回押させ、前の記録は控えに移してから、新しい夜にする
  enter.addEventListener('click', () => {
    if (playing) return;
    if (saved && enter.dataset.sure === undefined) { enter.dataset.sure = ''; enter.textContent = 'Erase the save and start'; after(4500, () => { if (root.dataset.state !== 'ready') return; delete enter.dataset.sure; enter.textContent = 'NEW GAME'; }); return; }
    if (saved) { try { localStorage.setItem(`${KEY}-old`, localStorage.getItem(KEY) ?? ''); localStorage.removeItem(KEY); } catch { /* 消せない環境では、上書きになる */ } sim.renew(); shownForm = -1; scene?.anew(); }
    void story().then(begin);
  });
  /** 続きのとき。題だけを見せて、そのまま始まる */
  const card = () => { root.dataset.state = 'ready'; root.dataset.card = ''; after(calm ? 900 : 1700, begin); };
  let left = 0; const keep = () => { if (playing) store(); };
  document.addEventListener('visibilitychange', () => { quieten(); if (document.hidden) { left = Date.now(); keep(); } else if (playing && left) { sim.miss((Date.now() - left) / 1000); left = 0; } });
  addEventListener('pagehide', keep);

  // 確認用: ?karu を付けると、window.karu から中身を触れる。skip(n) は n 回目の転生のあとまで早送りする（保存も書き換わる）
  if (Q.has('karu')) {
    const skip = (n: number, part = 0.5) => { sim.live = sim.stage = false; purse.settle(); const buyAll = () => { for (let i; (i = sim.fate()) >= 0 && i !== LAMP_OUT; ) sim.buy(`fate:${i}`); const k = [...sim.bodyKeys]; for (let j = 0; j <= sim.form; j++) k.push(...sim.keysOf(j)); sim.sweep(k); RITES.forEach((_, i) => sim.rite.open(i) && sim.buy(`p:${i}:all`)); }; for (let g = 0; g < 2e5 && (sim.save.night < n || sim.climb() < part); g++) { sim.step(Math.min(300, Math.max(1, sim.save.nt * 0.01))); buyAll(); if (sim.save.night < n && sim.full()) sim.buy('rebirth'); sim.events.length = 0; } scene?.debug.form(sim.form); scene?.debug.place(sim.place()); shownForm = -1; };
    Object.assign(window, { karu: { pause, sim, purse, bowl, mirror, feel, get scene() { return scene; }, get sound() { return sound; }, mind, tree, skip, mark, lamp: LAMP_OUT, finale, go: begin, goal: goalOf } });
  }
  document.body.dataset.ready = '1';
  // 404 の穴から落ちてきたときは（合図は karu.astro の先頭で受け取る）、NEW GAME をもう押しているので、釦を挟まない。初めてなら話から戦いへ、続きなら題から始まる
  const fell = html.dataset.fall !== undefined; titled(); if (fell) { if (saved) { wake(); card(); } else void story().then(begin); }
}
