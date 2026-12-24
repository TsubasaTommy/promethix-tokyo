/** 『名を刈る夜』の音。ファイルは使わず、すべて Web Audio で合成する。同じ音が重なりすぎないように間引く。 */
import type { Event } from './sim';

/** given を渡すと、その上に組み立てる（書き出して確かめるとき） */
export function createAudio(given?: AudioContext) {
  const ctx = given ?? new AudioContext();
  const master = ctx.createGain(), squash = ctx.createDynamicsCompressor();
  squash.threshold.value = -18;
  squash.ratio.value = 6;
  master.gain.value = 0;
  master.connect(squash).connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const room = ctx.createConvolver(), ir = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const q = ir.getChannelData(c);
    let low = 0;
    for (let i = 0; i < q.length; i++) {
      const t = i / q.length;
      low += (Math.random() * 2 - 1 - low) * (0.5 * (1 - t) ** 2 + 0.04);
      q[i] = low * (1 - t) ** 3;
    }
  }
  room.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.55;
  room.connect(wet).connect(master);

  const env = (peak: number, attack: number, decay: number, t: number, echo: number) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(master);
    if (echo) {
      const e = ctx.createGain();
      e.gain.value = echo;
      g.connect(e).connect(room);
    }
    return g;
  };
  const hiss = (type: BiquadFilterType, from: number, to: number, q: number, peak: number, attack: number, decay: number, echo = 0.2, wait = 0) => {
    const t = ctx.currentTime + wait, s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noise;
    s.loop = true;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    s.connect(f).connect(env(peak, attack, decay, t, echo));
    s.start(t, Math.random());
    s.stop(t + attack + decay + 0.05);
  };
  const tone = (from: number, to: number, peak: number, attack: number, decay: number, type: OscillatorType = 'sine', echo = 0.2, wait = 0) => {
    const t = ctx.currentTime + wait, o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    o.connect(env(peak, attack, decay, t, echo));
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  };
  const bell = (f: number, sec: number, peak: number) => [[0.5, 0.5, 1.2], [1, 1, 1], [1.19, 0.5, 0.8], [1.5, 0.35, 0.6], [2, 0.5, 0.6], [2.52, 0.2, 0.4], [3.01, 0.15, 0.3]].forEach(([k, g, s]) => tone(f * k, f * k * 0.998, peak * g, 0.005, sec * s, 'sine', 0.8));
  const boom = (k = 1) => {
    tone(110 * k, 32, 0.75, 0.004, 0.5, 'sine', 0.35);
    hiss('lowpass', 1400, 90, 0.6, 0.6, 0.003, 0.45, 0.4);
  };

  /* 風と、低いうなり */
  const wind = ctx.createBufferSource(), wf = ctx.createBiquadFilter(), wg = ctx.createGain();
  wind.buffer = noise;
  wind.loop = true;
  wf.type = 'bandpass';
  wf.frequency.value = 320;
  wf.Q.value = 0.7;
  wg.gain.value = 0.05;
  wind.connect(wf).connect(wg).connect(master);
  wind.start();
  for (const [f, g] of [[41.2, 0.05], [61.9, 0.022], [82.6, 0.012]]) {
    const o = ctx.createOscillator(), q = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
    o.frequency.value = f;
    q.gain.value = g;
    l.frequency.value = 0.05 + Math.random() * 0.06;
    lg.gain.value = g * 0.5;
    l.connect(lg).connect(q.gain);
    o.connect(q).connect(master);
    o.start();
    l.start();
  }

  const last: Record<string, number> = {};
  const gate = (k: string, sec: number) => {
    const t = ctx.currentTime;
    if (t - (last[k] ?? -9) < sec) return false;
    last[k] = t;
    return true;
  };
  let form = 0;
  return {
    set form(f: number) { form = f; },
    /** k は音の大きさ（0〜1） */
    on(v: boolean, k = 1) {
      void ctx.resume();
      master.gain.setTargetAtTime(v ? 0.6 * k : 0, ctx.currentTime, 0.25);
    },
    /** 音を足すための部品（/karu の曲と、出来事の音） */
    voices: { ctx, master, out: squash, room, noise, tone, hiss, bell, boom },
    hide(h: boolean) { void (h ? ctx.suspend() : ctx.resume()); },
    play(e: Event) {
      const j = 0.9 + Math.random() * 0.2;
      if (e.type === 'swing' && gate('swing', 0.1)) hiss('bandpass', 500 * j, 2600 * j, 1.1, 0.13 + form * 0.03, e.time * 0.38, 0.16, 0.1);
      if (e.type === 'hit') {
        if (e.first && gate('hit', 0.07)) {
          tone(170 * j, 55, 0.35, 0.002, 0.13, 'triangle', 0.1);
          hiss('bandpass', 2600 * j, 900, 0.8, 0.22, 0.001, 0.09, 0.15);
          if (form) [2110, 3370, 5030].forEach((f, i) => tone(f * j, f * j * 0.99, 0.022, 0.001, 0.2 - i * 0.04, 'sine', 0.4));
        } else if (gate('soft', 0.045)) tone(130 * j, 48, 0.12, 0.002, 0.09, 'triangle', 0.05);
        if (e.kill && gate('ember', 0.16)) tone(620 * j, 1240 * j, 0.022, 0.05, 0.4, 'sine', 0.6);
      }
      if (e.type === 'cast') {
        if (e.skill === 'jakou' && gate('chain', 0.2)) for (let i = 0; i < 9; i++) tone(1500 + Math.random() * 1900, 1300, 0.035, 0.001, 0.05, 'square', 0.2, 0.1 + i * 0.035);
        if (e.skill === 'shigure') for (let i = 0; i < 9; i++) tone(2600 + Math.random() * 1500, 2300, 0.03, 0.001, 0.12, 'triangle', 0.3, 0.5 + i * 0.075);
        if (e.skill === 'senjin') for (let i = 0; i < 16; i++) hiss('bandpass', 5200, 2200, 3, 0.07, 0.004, 0.06, 0.3, 0.18 + i * 0.058);
        if (e.skill === 'shukuchi') hiss('highpass', 900, 6500, 0.7, 0.16, 0.22, 0.12, 0.6);
        if (e.skill === 'zangetsu') { hiss('bandpass', 700, 3000, 1, 0.3, 0.32, 0.5, 0.7); tone(220, 440, 0.06, 0.3, 0.9, 'sine', 0.8); }
      }
      if (e.type === 'blast') {
        if (e.skill === 'kabuto' && gate('boom', 0.06)) boom(1);
        if (e.skill === 'bakurin' && gate('boom', 0.06)) boom(0.8);
        if (e.skill === 'kuruma' && gate('spin', 0.1)) hiss('bandpass', 700, 2400, 1, 0.2, 0.05, 0.12, 0.2);
        if (e.skill === 'sekka') hiss('highpass', 1800, 5200, 0.8, 0.2, 0.01, 0.22, 0.4);
        if (e.skill === 'hasami' && gate('trap', 0.05)) { tone(880 * j, 760, 0.12, 0.001, 0.24, 'square', 0.4); boom(1.6); }
        if (e.skill === 'shukuchi') [1760, 2637, 3520].forEach((f) => tone(f, f * 0.995, 0.05, 0.002, 1.1, 'sine', 0.9));
      }
      if (e.type === 'land' && e.speed > 5 && gate('land', 0.09)) tone(95 * j, 40, 0.16, 0.002, 0.12, 'sine', 0.1);
      if (e.type === 'boss') {
        if (e.how === 'come') bell(98, 5, 0.3);
        if (e.how === 'fall') { boom(0.6); bell(146.8, 6, 0.24); }
        if (e.how === 'leave') tone(196, 98, 0.12, 0.05, 1.4, 'sine', 0.8);
      }
      if (e.type === 'break') { boom(0.75); [523, 831, 1244, 1980].forEach((f, i) => tone(f * j, f * 0.97, 0.07, 0.001, 0.9 - i * 0.15, 'triangle', 0.7)); hiss('bandpass', 3400, 700, 0.7, 0.3, 0.001, 0.4, 0.5); }
      if (e.type === 'bell') bell(123.5, 3.4, 0.2);
      if (e.type === 'combo') [587, 880, 1319].forEach((f, i) => tone(f, f, 0.045, 0.003, 0.5, 'sine', 0.7, i * 0.05));
      if (e.type === 'dodge' && gate('dodge', 0.12)) hiss('bandpass', 900, 2200, 1, 0.09, 0.05, 0.1, 0.1);
      if (e.type === 'rebirth') { bell(73.4, 8, 0.34); hiss('lowpass', 300, 4000, 0.5, 0.2, 1.4, 1.2, 0.8); }
      if (e.type === 'buy' && gate('buy', 0.05)) {
        const f = 392 * Math.pow(2, [0, 3, 5, 7, 10][e.level % 5] / 12);
        tone(f, f, 0.05, 0.003, 0.22, 'sine', 0.5);
        if (e.step) bell(196, 2.4, 0.16);
      }
    },
  };
}
export type Audio = ReturnType<typeof createAudio>;
export type Voices = Audio['voices'];
