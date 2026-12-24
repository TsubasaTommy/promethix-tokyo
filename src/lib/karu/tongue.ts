/**
 * 悪魔の言葉。意味は読めないが、何か喋っていることはわかる。書体は design/yoru/art/tongue_font.py が作る。
 * 縦に続けて書く字で、言葉ごとに頭（角）と終わり（尾）が付く。もとの文は lines.ts に日本語で置き、ここで字に変える。
 */
export const TONGUE = 'Karu Tongue';
const HEAD = '\uE000', TAIL = '\uE001', FIRST = 0xe010, COUNT = 48, LONG = 5;
/** 文 → 悪魔の字。行の変わり目は言葉の変わり目。turn を変えると、同じ長さの別の言葉になる */
export const tongue = (text: string, turn = 0): string => text.split(/\s+/).filter(Boolean).map((w) => HEAD + [...w].slice(0, LONG).map((c, i) => String.fromCharCode(FIRST + ((c.codePointAt(0)! * 7 + turn * 11 + i * 5) % COUNT))).join('') + TAIL).join('\n');
let ready: Promise<boolean> | null = null;
/** 書体が使えるか。使えないときは、四角や別の字を出さず、何も映さない */
export const readable = (): Promise<boolean> => (ready ??= document.fonts.load(`40px "${TONGUE}"`, HEAD).then((l) => l.length > 0).catch(() => false));

/** 喋る声。低い唸りを、口の形（2つの響き）を変えながら鳴らす。pitch: 高さ / n: 音節の数 */
export function babble(ctx: AudioContext, out: AudioNode, pitch: number, n: number, loud: number, wait = 0, pan = 0): void {
  const MOUTH = [[730, 1090], [270, 2290], [300, 870], [530, 1840], [570, 840], [440, 1020]], rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const t0 = ctx.currentTime + 0.02 + wait, saw = ctx.createOscillator(), low = ctx.createOscillator(), growl = ctx.createOscillator(), rough = ctx.createGain(), all = ctx.createGain(), side = ctx.createStereoPanner(), f = [0, 1].map(() => ctx.createBiquadFilter());
  saw.type = 'sawtooth'; low.type = 'square'; growl.frequency.value = 31; rough.gain.value = 0.6; growl.connect(rough.gain); saw.connect(rough); low.connect(rough); all.gain.value = 0; side.pan.value = pan;
  f.forEach((b, i) => { b.type = 'bandpass'; b.Q.value = 7 - i; rough.connect(b).connect(all); }); all.connect(side).connect(out);
  let t = t0; for (let i = 0; i < n; i++) { const d = rnd(0.09, 0.2) * (i === n - 1 ? 2.2 : 1), m = MOUTH[Math.floor(Math.random() * MOUTH.length)], p = pitch * rnd(0.86, 1.2) * (1 - (i / n) * 0.18); for (const o of [saw, low]) { o.frequency.setTargetAtTime(o === low ? p / 2 : p, t, 0.025); o.frequency.setTargetAtTime((o === low ? p / 2 : p) * 0.86, t + d * 0.6, 0.05); } f.forEach((b, k) => b.frequency.setTargetAtTime(m[k] * 0.72, t, 0.03)); all.gain.setTargetAtTime(loud, t, 0.014); all.gain.setTargetAtTime(loud * 0.06, t + d * 0.7, 0.025); t += d + (Math.random() < 0.22 ? rnd(0.08, 0.2) : 0.01); }
  all.gain.setTargetAtTime(0, t, 0.06); for (const o of [saw, low, growl]) { o.start(t0); o.stop(t + 0.5); } saw.onended = () => side.disconnect();
}
