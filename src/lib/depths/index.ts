/**
 * 「海図の外」の入口。404 ページの NEW GAME から開く（/karu に入れない画面のとき）（src/pages/404.astro）。設計は design/depths.md。
 * 画面の部品・操作・毎フレームの進行を受け持つ。物語の進み方は game.ts、描画は render.ts、音は audio.ts。
 *
 * 調整用の URL: ?depths=town … その場所から始める（gate / hall / town / church / deep / shore）
 */
import './depths.css';
import { reducedMotion } from '@/lib/env';
import { createAudio, type Audio } from './audio';
import { createGame, newSave, type EndingId, type Game, type GameEvent, type Save } from './game';
import type { LevelId, ThingKind } from './levels';
import { loadFigures } from './figures';
import { createRenderer, type Renderer } from './render';
import { CHOICES, ENDINGS, KANA, LABELS, NAME, NOTES, UI, WRITING } from './story';

const STORE = 'umi-no-soto';
interface Settings { sound: boolean; chase: boolean; bright: number; speed: number }
interface Kept { save: Save | null; settings: Settings }

const load = (): Kept => {
  const settings: Settings = { sound: true, chase: true, bright: 1, speed: 1 };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Partial<Kept> | null;
    return { save: raw?.save?.v === 1 ? raw.save : null, settings: { ...settings, ...raw?.settings } };
  } catch {
    return { save: null, settings };
  }
};

type State = 'title' | 'play' | 'note' | 'pause' | 'journal' | 'choice' | 'ending';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};

let opened = false;

/** 開く。閉じると、もとのページに戻る */
export function openDepths(from?: LevelId): void {
  if (opened) return;
  opened = true;
  const kept = load();
  const { settings } = kept;
  const still = reducedMotion();
  const coarse = matchMedia('(pointer: coarse)').matches;
  const back = document.activeElement as HTMLElement | null;

  /* ── 画面の部品 ── */
  const root = el('dialog', 'depths');
  root.setAttribute('aria-label', UI.title);
  root.dataset.state = 'title';
  root.tabIndex = -1;
  if (coarse) root.dataset.touch = '';
  const canvas = el('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const hud = el('div', 'depths__hud');
  const goal = el('p', 'depths__goal');
  const kana = el('p', 'depths__kana');
  kana.append(...NAME.map((k) => el('span', '', k)));
  const prompt = el('p', 'depths__prompt');
  const say = el('p', 'depths__say');
  say.setAttribute('role', 'status');
  const saved = el('p', 'depths__saved', UI.saved);
  const oil = el('div', 'depths__oil');
  const oilBar = el('b');
  oil.append(el('i'), oilBar);
  hud.append(el('span', 'depths__dot'), prompt, goal, kana, oil, say, saved);
  const touch = el('div', 'depths__touch');
  const stick = el('div', 'depths__stick');
  const knob = el('i');
  stick.append(knob);
  const act = (name: string, label: string) => {
    const b = el('button', '', label);
    b.type = 'button';
    b.dataset.act = name;
    touch.append(b);
    return b;
  };
  touch.append(stick);
  const useButton = act('use', UI.use);
  act('light', UI.light);
  act('pause', UI.menu);
  const panel = el('div', 'depths__panel');
  const loading = el('p', 'depths__load', UI.loading);
  root.append(canvas, hud, touch, panel, loading);
  document.body.append(root);
  root.showModal();
  dispatchEvent(new CustomEvent('stage:rest', { detail: true }));
  const cursor = document.querySelector<HTMLElement>('[data-cursor]');
  if (cursor) cursor.style.visibility = 'hidden';

  let state: State = 'title';
  let game: Game | null = null;
  /** 題のうしろに見せる場所（続きがあれば、その場所） */
  let behind: Game | null = null;
  let renderer: Renderer | null = null;
  let audio: Audio | null = null;
  let raf = 0;
  let last = 0;
  let clock = 0;
  let shut = 1;
  let shutTo = 0;
  let shutRate = 1;
  /** 記録から開いた紙は、閉じると記録に戻る */
  let fromJournal = false;

  const store = () => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ save: kept.save, settings }));
    } catch { /* 保存できない環境では、その回だけ遊べる */ }
  };

  /* ── 一枚ものの画面 ── */
  const pick = (label: string, fn: () => void): HTMLLIElement => {
    const li = el('li');
    const b = el('button', 'depths__pick', label);
    b.type = 'button';
    b.addEventListener('click', fn);
    li.append(b);
    return li;
  };
  const list = (...items: HTMLLIElement[]) => {
    const ul = el('ul', 'depths__list');
    ul.append(...items);
    return ul;
  };
  const show = (to: State, kind: string, ...parts: HTMLElement[]) => {
    state = to;
    root.dataset.state = to;
    panel.className = `depths__panel ${kind}`;
    panel.replaceChildren(...parts);
    panel.hidden = !parts.length;
    panel.scrollTop = 0;
    keys.clear();
    release();
    if (document.pointerLockElement) document.exitPointerLock();
    audio?.set(settings.sound, to !== 'play');
    (panel.querySelector<HTMLElement>('button') ?? root).focus({ preventScroll: true });
  };
  const options = (): HTMLElement => {
    const box = el('div', 'depths__set');
    const flip = (label: string, key: 'sound' | 'chase', hint = '') => {
      const name = el('span', '', label);
      const b = el('button', '', settings[key] ? UI.on : UI.off);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(settings[key]));
      b.setAttribute('aria-label', hint ? `${label}。${hint}` : label);
      b.addEventListener('click', () => {
        settings[key] = !settings[key];
        b.textContent = settings[key] ? UI.on : UI.off;
        b.setAttribute('aria-pressed', String(settings[key]));
        audio?.set(settings.sound, true);
        store();
      });
      box.append(name, b);
    };
    const slide = (label: string, key: 'bright' | 'speed', min: number, max: number) => {
      const i = el('input');
      Object.assign(i, { type: 'range', min: String(min), max: String(max), step: '0.05', value: String(settings[key]) });
      i.setAttribute('aria-label', label);
      i.addEventListener('input', () => {
        settings[key] = Number(i.value);
        store();
      });
      box.append(el('span', '', label), i);
    };
    flip(UI.sound, 'sound');
    flip(UI.chase, 'chase', UI.chaseHint);
    slide(UI.bright, 'bright', 0.6, 2.2);
    slide(UI.speed, 'speed', 0.4, 2);
    return box;
  };
  const hints = () => {
    const box = el('div', 'depths__hint');
    box.append(el('p', '', `「${UI.chase}」を${UI.chaseHint}`), el('p', '', coarse ? UI.keysTouch : UI.keysMouse));
    return box;
  };

  const title = () => {
    const about = el('p', 'depths__about');
    UI.about.forEach((t, i) => about.append(...(i ? [el('br')] : []), t));
    const items = [pick(UI.begin, () => begin(newSave(kept.save?.endings ?? [])))];
    if (kept.save && (kept.save.level !== 'gate' || kept.save.spawn !== 'start')) items.unshift(pick(UI.resume, () => begin(kept.save!)));
    items.push(pick(UI.leave, close));
    show('title', '', el('h2', '', UI.title), about, list(...items), options(), hints());
  };
  const resume = () => {
    show('play', '');
    lock();
  };
  const pause = () => {
    if (state !== 'play') return;
    show('pause', '', el('h2', '', UI.pause), list(pick(UI.back, resume), pick(UI.journal, journal), pick(UI.leave, close)), options(), hints());
  };
  const journal = () => {
    const notes = game?.notes ?? [];
    const box = el('div', 'depths__notes');
    if (notes.length) box.append(list(...notes.map((id) => pick(NOTES[id].title, () => { fromJournal = true; note(id); }))));
    else box.append(el('p', 'depths__about', UI.journalEmpty));
    show('journal', '', el('h2', '', UI.journal), box, list(pick(UI.close, () => { state = 'play'; pause(); })));
  };
  const note = (id: string) => {
    const paper = el('article', 'depths__paper');
    paper.tabIndex = 0;
    paper.append(el('h2', '', NOTES[id].title), ...NOTES[id].body.map((t) => el('p', '', t)));
    show('note', 'depths__panel--note', paper, list(pick(UI.close, shutNote)));
    // 縦書きは、右端から読み始める
    paper.scrollLeft = paper.scrollWidth;
  };
  const shutNote = () => {
    if (fromJournal) {
      fromJournal = false;
      journal();
    } else resume();
  };
  const choice = (id: 'final' | 'who') => {
    const c = CHOICES[id];
    show('choice', 'depths__panel--ask', el('p', '', c.ask), list(...c.options.map((o, n) => pick(o, () => {
      resume();
      game?.answer(id, n);
    }))));
  };
  const ending = (id: EndingId) => {
    const e = ENDINGS[id];
    root.dataset.ending = id;
    keep();
    const parts: HTMLElement[] = [el('h2', '', e.title), ...e.body.map((t) => el('p', '', t))];
    const seen = kept.save?.endings ?? [id];
    parts.push(el('p', 'depths__hint', `${UI.endings}　${seen.map((s) => ENDINGS[s].title).join('、')}（${seen.length} / 3）`));
    parts.push(list(pick(UI.again, () => { delete root.dataset.ending; setBehind(); shut = 1; title(); }), pick(UI.leave, close)));
    parts.forEach((p, i) => p.style.setProperty('--i', String(i)));
    show('ending', 'depths__panel--end', ...parts);
  };

  /* ── 一文の表示。前の文が消えてから、次を出す ── */
  let queue: string[] = [];
  let sayLeft = 0;
  const stepSay = (dt: number) => {
    sayLeft -= dt;
    if (sayLeft > 0) return;
    if (say.classList.contains('is-on')) {
      say.classList.remove('is-on');
      sayLeft = 0.45;
    } else if (queue.length) {
      const t = queue.shift()!;
      say.textContent = t;
      say.classList.add('is-on');
      sayLeft = 1.5 + t.length * 0.105;
    }
  };

  /* ── 出来事 ── */
  let savedLeft = 0;
  const keep = () => {
    if (!game) return;
    kept.save = game.save();
    store();
  };
  const onEvent = (e: GameEvent) => {
    switch (e.type) {
      case 'say':
        queue = [...e.lines];
        if (say.classList.contains('is-on')) sayLeft = Math.min(sayLeft, 0.1);
        break;
      case 'note': note(e.id); break;
      case 'choice': choice(e.id); break;
      case 'sound': audio?.play(e.name, e.x !== undefined && e.z !== undefined ? { x: e.x, z: e.z } : undefined, e.gain); break;
      case 'level':
        audio?.enter(e.id);
        break;
      case 'fade':
        shutTo = e.dark ? 1 : 0;
        shutRate = 1 / e.seconds;
        break;
      case 'saved':
        // 記録は、game の準備ができてから
        queueMicrotask(keep);
        savedLeft = 2.4;
        break;
      case 'ending': ending(e.id); break;
      default:
    }
  };

  /** 壁の字は Canvas に書くので、書体が届いてから場所を組み立てる（届かなければ手元の書体で書く） */
  const words = Object.values(WRITING).join('') + KANA.join('') + '東西南北';
  const fonts = Promise.race([
    Promise.all(['400 40px "Zen Kaku Gothic New"', '700 40px "Zen Old Mincho"'].map((f) => document.fonts.load(f, words))).catch(() => {}),
    new Promise((r) => { setTimeout(r, 3000); }),
  ]);

  const begin = (save: Save) => {
    if (!renderer) return;
    try {
      audio ??= createAudio();
      void audio.resume();
    } catch { /* 音の出せない環境では、無音で遊ぶ */ }
    delete root.dataset.ending;
    queue = [];
    game = createGame(onEvent, settings, save);
    audio?.enter(game.level.id);
    expose();
    loading.hidden = false;
    shut = shutTo = 1;
    show('play', '');
    lock();
    // 場所を組み立てる間に「待っています」を出せるよう、1枚描いてから始める
    requestAnimationFrame(() => setTimeout(async () => {
      await fonts;
      if (!opened || !game || !renderer) return;
      renderer.prepare(game);
      loading.hidden = true;
      shutTo = 0;
      shutRate = 0.5;
      last = performance.now();
    }, 30));
  };

  /* ── 操作 ── */
  const keys = new Set<string>();
  const lock = () => {
    if (coarse || !canvas.requestPointerLock) return;
    try {
      const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => {});
    } catch { /* 固定できないときは、ドラッグで見まわす */ }
  };
  const abort = new AbortController();
  const on = <T extends Event>(target: EventTarget, type: string, fn: (e: T) => void, options: AddEventListenerOptions = {}) =>
    target.addEventListener(type, fn as EventListener, { signal: abort.signal, ...options });

  // 選択肢が消えると焦点は dialog の外へ出るので、キーは window で受ける
  on<KeyboardEvent>(window, 'keydown', (e) => {
    // dialog の cancel に任せると、続けて押したときに止められず、画面ごと閉じてしまう
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) escape();
      return;
    }
    // 焦点のある部品の動き（決定・閉じる・つまみ）は止めない。うしろのページの仕掛けにだけ届かないようにする
    if (state !== 'play' && e.code !== 'ArrowDown' && e.code !== 'ArrowUp' && !(state === 'note' && (e.code === 'KeyE' || e.code === 'Space'))) return;
    e.stopPropagation();
    if (state === 'play') {
      if (e.code === 'Tab') return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter'].includes(e.code)) e.preventDefault();
      if (!e.repeat) {
        if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') game?.use();
        else if (e.code === 'KeyF') game?.toggle();
        else if (e.code === 'KeyJ') journal();
        else if (e.code === 'KeyP') pause();
      }
      keys.add(e.code);
    } else if (state === 'note' && (e.code === 'KeyE' || e.code === 'Space') && !e.repeat) {
      e.preventDefault();
      shutNote();
    } else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      // 縦に並んだ選択肢を、矢印で移る
      const picks = [...panel.querySelectorAll<HTMLElement>('.depths__pick')];
      const i = picks.indexOf(document.activeElement as HTMLElement);
      if (i < 0) return;
      e.preventDefault();
      picks[(i + (e.code === 'ArrowDown' ? 1 : picks.length - 1)) % picks.length].focus();
    }
  }, { capture: true });
  on<KeyboardEvent>(window, 'keyup', (e) => {
    e.stopPropagation();
    keys.delete(e.code);
  }, { capture: true });
  let pausedAt = 0;
  function escape() {
    // 視点の固定を解く Esc が、キーとしても届くブラウザがある。ひと休みにした直後のぶんは数えない
    if (performance.now() - pausedAt < 250) return;
    if (state === 'title') close();
    else if (state === 'play') pause();
    else if (state === 'pause') resume();
    else if (state === 'note') shutNote();
    else if (state === 'journal') { state = 'play'; pause(); }
  }
  // Android の「戻る」など、キー以外で閉じようとしたとき
  on(root, 'cancel', (e) => {
    e.preventDefault();
    escape();
  });
  on(root, 'close', () => {
    if (!opened) return;
    root.showModal();
    if (state === 'play') pause();
  });
  let wasLocked = false;
  on(document, 'pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    // Esc で固定が外れたら、ひと休みにする
    if (wasLocked && !locked && state === 'play') {
      pause();
      pausedAt = performance.now();
    }
    wasLocked = locked;
  });
  on(window, 'blur', () => { keys.clear(); release(); });
  on(document, 'visibilitychange', () => {
    if (!document.hidden) return;
    keep();
    if (state === 'play') pause();
  });

  /** 指・マウスのドラッグ。左半分は歩く、右半分は見まわす */
  let walkId = -1;
  let lookId = -1;
  const walkFrom = { x: 0, y: 0 };
  const walkBy = { x: 0, y: 0 };
  const lookFrom = { x: 0, y: 0, moved: 0, at: 0 };
  function release() {
    walkId = lookId = -1;
    walkBy.x = walkBy.y = 0;
    stick.classList.remove('is-on');
  }
  on<PointerEvent>(canvas, 'pointerdown', (e) => {
    if (state !== 'play') return;
    if (e.pointerType === 'mouse') {
      if (document.pointerLockElement === canvas) {
        if (e.button === 0) game?.use();
        else if (e.button === 2) game?.toggle();
        return;
      }
      lock();
    }
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45 && walkId < 0) {
      walkId = e.pointerId;
      Object.assign(walkFrom, { x: e.clientX, y: e.clientY });
      stick.style.left = `${e.clientX}px`;
      stick.style.top = `${e.clientY}px`;
      stick.classList.add('is-on');
      knob.style.transform = '';
    } else if (lookId < 0) {
      lookId = e.pointerId;
      Object.assign(lookFrom, { x: e.clientX, y: e.clientY, moved: 0, at: performance.now() });
    }
  });
  on<PointerEvent>(canvas, 'pointermove', (e) => {
    if (state !== 'play') return;
    if (document.pointerLockElement === canvas) {
      game?.turn(e.movementX * 0.0022 * settings.speed, -e.movementY * 0.0022 * settings.speed);
    } else if (e.pointerId === walkId) {
      const [x, y] = [(e.clientX - walkFrom.x) / 52, (e.clientY - walkFrom.y) / 52];
      const l = Math.max(1, Math.hypot(x, y));
      walkBy.x = x / l;
      walkBy.y = y / l;
      knob.style.transform = `translate(${walkBy.x * 34}px, ${walkBy.y * 34}px)`;
    } else if (e.pointerId === lookId) {
      const [dx, dy] = [e.clientX - lookFrom.x, e.clientY - lookFrom.y];
      lookFrom.x = e.clientX;
      lookFrom.y = e.clientY;
      lookFrom.moved += Math.hypot(dx, dy);
      const k = (e.pointerType === 'mouse' ? 0.0042 : 0.0062) * settings.speed;
      game?.turn(dx * k, -dy * k);
    }
  });
  const lift = (e: PointerEvent) => {
    if (e.pointerId === walkId) {
      walkId = -1;
      walkBy.x = walkBy.y = 0;
      stick.classList.remove('is-on');
    } else if (e.pointerId === lookId) {
      lookId = -1;
      // なぞらずに軽く触れたら、調べる
      if (e.type === 'pointerup' && lookFrom.moved < 8 && performance.now() - lookFrom.at < 320) game?.use();
    }
  };
  on(canvas, 'pointerup', lift);
  on(canvas, 'pointercancel', lift);
  on(root, 'contextmenu', (e) => e.preventDefault());
  on<MouseEvent>(touch, 'click', (e) => {
    const name = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (name === 'use') game?.use();
    else if (name === 'light') game?.toggle();
    else if (name === 'pause') pause();
  });

  /* ── 毎フレーム ── */
  /** 描く細かさ。重ければ下げ、軽ければ戻す */
  let scale = coarse ? 0.9 : 1;
  const finest = coarse ? 1.15 : Math.min(1.5, devicePixelRatio);
  if (!coarse) scale = Math.min(1.25, devicePixelRatio);
  let average = 16;
  let title0 = 0;
  /** 題のうしろの景色を用意する */
  const setBehind = () => {
    const at = kept.save ?? newSave();
    behind = createGame(() => {}, { chase: false }, { ...at, spawn: at.spawn });
    const p = behind.player;
    if (at.level === 'gate' && at.spawn === 'start') Object.assign(p, { x: 17.4, z: 40.4, yaw: -0.62 });
    title0 = p.yaw;
  };
  let steady = 0;
  const fit = () => renderer?.size(Math.max(2, Math.round(innerWidth * scale)), Math.max(2, Math.round(innerHeight * scale)));
  on(window, 'resize', fit);
  let shown = '';
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const gap = now - last;
    last = now;
    if (!renderer || !loading.hidden || document.hidden) return;
    if (state === 'title' && behind) {
      const dt = Math.min(0.05, gap / 1000);
      clock += dt;
      if (!still) behind.player.yaw = title0 + 0.05 * Math.sin(clock * 0.17);
      shut = Math.max(0.12, shut - dt * 0.4);
      renderer.draw(behind, { time: clock, dt, shut, bright: settings.bright, still });
      return;
    }
    if (!game) return;
    // 紙やひと休みの後ろは、最後の1枚のまま止めておく
    const moving = state === 'play' || state === 'ending';
    if (!moving && shut === shutTo) return;
    const dt = Math.min(0.05, gap / 1000);
    clock += dt;
    if (state === 'play') {
      const down = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0);
      const turn = down('ArrowRight') - down('ArrowLeft');
      if (turn) game.turn(turn * dt * 2 * settings.speed, 0);
      const push = Math.hypot(walkBy.x, walkBy.y);
      game.step(dt, {
        side: down('KeyD') - down('KeyA') + walkBy.x,
        ahead: down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') - walkBy.y,
        run: !!down('ShiftLeft', 'ShiftRight') || (push > 0.97 && walkBy.y < -0.8),
      });
      if (!game) return;
      stepSay(dt);
      audio?.update(dt, game.player, game.dread());
    }
    const move = dt * shutRate;
    shut = shut < shutTo ? Math.min(shutTo, shut + move) : Math.max(shutTo, shut - move);
    renderer.draw(game, { time: clock, dt, shut: shut * shut * (3 - 2 * shut), bright: settings.bright, still });
    dress(dt);
    // 1枚の時間の平均で、細かさを変える
    if (gap < 100) average += (gap - average) * 0.05;
    steady += dt;
    if (steady > 1.6 && average > 21 && scale > 0.55) {
      scale = Math.max(0.55, scale * 0.86);
      steady = 0;
      average = 16;
      fit();
    } else if (steady > 9 && average < 13 && scale < finest) {
      scale = Math.min(finest, scale * 1.1);
      steady = 0;
      fit();
    }
  };
  /** 画面の文字を、変わったときだけ書き換える */
  const dress = (dt: number) => {
    if (!game) return;
    savedLeft -= dt;
    const f = game.focus;
    const label = f ? (f.id === 'glow-start' ? '' : LABELS[f.kind as ThingKind] ?? '') : '';
    const now = `${label}|${game.goal()}|${game.letters()}|${savedLeft > 0}|${Math.round(game.oil * 60)}|${game.player.light}|${game.oil < 0.18}`;
    if (now === shown) return;
    shown = now;
    root.toggleAttribute('data-focus', !!label);
    if (label) {
      prompt.textContent = coarse ? label : `${label}　E`;
      useButton.textContent = label;
    }
    goal.textContent = UI.goals[game.goal()];
    const found = ['letter-to', 'letter-o', 'letter-ru'].map((id) => game!.flags.has(id));
    [...kana.children].forEach((s, i) => s.classList.toggle('is-on', found[i]));
    saved.classList.toggle('is-on', savedLeft > 0);
    oilBar.style.transform = `scaleX(${game.oil})`;
    oil.classList.toggle('is-on', game.flags.has('lantern') && game.level.id !== 'shore');
    oil.classList.toggle('is-low', game.oil < 0.18);
  };

  function close(): void {
    if (state !== 'title') keep();
    cancelAnimationFrame(raf);
    abort.abort();
    audio?.close();
    renderer?.dispose();
    opened = false;
    root.close();
    root.remove();
    if (cursor) cursor.style.visibility = '';
    dispatchEvent(new CustomEvent('stage:rest', { detail: false }));
    back?.focus({ preventScroll: true });
  }

  /** 調整と自動の確認のため、?depths を付けたときだけ中身を外から見えるようにする */
  const expose = () => {
    if (new URLSearchParams(location.search).has('depths')) Object.assign(window, { depths: { game, renderer, audio, settings, set: (k: Partial<Settings>) => Object.assign(settings, k) } });
  };

  /* ── 始める ── */
  // 準備に少しかかるので、先に題を出す
  title();
  const figures = loadFigures().catch(() => {});
  requestAnimationFrame(() => setTimeout(async () => {
    await figures;
    if (!opened) return;
    renderer = createRenderer(canvas, coarse);
    loading.hidden = true;
    if (!renderer) {
      panel.replaceChildren(el('h2', '', UI.title), el('p', 'depths__about', UI.failed), list(pick(UI.leave, close)));
      return;
    }
    fit();
    // 描き込みが途切れたら（GPU の切り替えなど）、記録して入口に戻る
    on(canvas, 'webglcontextlost', () => { keep(); close(); });
    setBehind();
    raf = requestAnimationFrame(frame);
    if (from) {
      const all = ['lantern', ...(from === 'gate' || from === 'hall' ? [] : ['key', 'cabin']), ...(['church', 'deep', 'shore'].includes(from) ? ['letter-to', 'letter-o', 'letter-ru'] : [])];
      begin({ ...newSave(), level: from, flags: from === 'gate' ? [] : all });
    }
  }, 30));
}
