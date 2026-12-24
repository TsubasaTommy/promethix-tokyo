/** 止めている間に出す、オプションの画面。音・画面の揺れと光・全画面・キーの一覧。決めたことは覚えておく */
export interface Settings { /** 曲と、そのほかの音の大きさ（0〜1。0.8 がふつう） */ song: number; rest: number; /** 画面の揺れ / 画面全体の強い光 */ shake: boolean; flash: boolean }
type What = keyof Settings;
interface Act { close(): void; home(): void; change(what: What): void }
const PLAIN = 0.8;

export function createMenu(box: HTMLElement, /** 前の「音を消す」を引き継ぐ */ mute: boolean, key: string, act: Act) {
  const root = box.parentElement!, $ = <T extends HTMLElement>(q: string) => box.querySelector<T>(q)!, back = $<HTMLButtonElement>('[data-back]'), home = $('[data-home]'), wideButton = $('[data-screen]');
  let old: Partial<Settings> = {}; try { old = JSON.parse(localStorage.getItem(`${key}-set`) ?? '{}') ?? {}; } catch { /* 読めなければ、はじめの値で */ }
  const loud = (v: unknown) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : mute ? 0 : PLAIN), at: Settings = { song: loud(old.song), rest: loud(old.rest), shake: old.shake !== false, flash: old.flash !== false };
  const changed = (what: What) => { try { localStorage.setItem(`${key}-set`, JSON.stringify(at)); } catch { /* 覚えられなくてもよい */ } act.change(what); };
  for (const what of ['song', 'rest'] as const) {
    const bar = $<HTMLInputElement>(`[data-set="${what}"]`), draw = () => { bar.style.setProperty('--p', String(at[what])); bar.setAttribute('aria-valuetext', at[what] ? `${Math.round(at[what] * 10)}` : '鳴らさない'); };
    bar.value = String(at[what] * 10); draw(); bar.addEventListener('input', () => { at[what] = +bar.value / 10; draw(); changed(what); });
  }
  for (const what of ['shake', 'flash'] as const) { const b = $(`[data-set="${what}"]`), draw = () => { b.setAttribute('aria-checked', String(at[what])); b.textContent = at[what] ? 'あり' : 'なし'; }; draw(); b.addEventListener('click', () => { at[what] = !at[what]; draw(); changed(what); }); }
  /** 全画面のときも Esc を受け取れるように、使えるブラウザでは Esc を預かる */
  const screen = () => { wideButton.setAttribute('aria-checked', String(!!document.fullscreenElement)); wideButton.textContent = document.fullscreenElement ? 'している' : 'していない'; };
  wideButton.addEventListener('click', () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().then(() => (navigator as unknown as { keyboard?: { lock?(k: string[]): Promise<void> } }).keyboard?.lock?.(['Escape'])).catch((e) => console.warn('[karu]', e)); }); screen();
  back.addEventListener('click', () => act.close()); home.addEventListener('click', () => act.home());
  let before: HTMLElement | null = null;
  return {
    get set(): Settings { return { ...at, song: at.song / PLAIN, rest: at.rest / PLAIN }; }, screen,
    /** playing でなければ、題の上に出ている */
    show(playing: boolean) {
      before = document.activeElement as HTMLElement | null; back.textContent = playing ? '戦いへ戻る' : '閉じる'; home.hidden = !playing;
      for (const k of box.querySelectorAll<HTMLElement>('[data-key]')) k.hidden = !playing || document.querySelector<HTMLElement>(k.dataset.key === 'auto' ? '[data-auto]' : `[data-${k.dataset.key}-open]`)!.hidden;
      for (const c of root.children) if (c !== box) (c as HTMLElement).inert = true; box.hidden = false; back.focus({ preventScroll: true });
    },
    hide() { box.hidden = true; for (const c of root.children) (c as HTMLElement).inert = false; before?.focus({ preventScroll: true }); before = null; },
  };
}
