/**
 * 「海図の外」の音。音のファイルは使わず、すべて Web Audio で合成する。
 * 急に大きな音は出さない（どの音も立ち上がりをなめらかにし、最後に圧縮器を通す）。
 */
import type { LevelId } from './levels';
import type { SoundName } from './game';

export type Audio = ReturnType<typeof createAudio>;

/** 場所ごとの、低くうなる音の高さ・風の強さ・しずくの間隔（秒） */
const PLACES: Record<LevelId, { root: number; wind: number; drip: number }> = {
  gate: { root: 41.2, wind: 0.05, drip: 3.4 },
  hall: { root: 36.7, wind: 0.07, drip: 2.6 },
  town: { root: 38.9, wind: 0.12, drip: 7 },
  church: { root: 32.7, wind: 0.05, drip: 6 },
  deep: { root: 27.5, wind: 0.09, drip: 9 },
  shore: { root: 0, wind: 0.1, drip: 0 },
};

export function createAudio() {
  const ctx = new AudioContext();
  const now = () => ctx.currentTime;
  const master = ctx.createGain();
  const squash = ctx.createDynamicsCompressor();
  squash.threshold.value = -20;
  squash.ratio.value = 5;
  master.gain.value = 0;
  master.connect(squash).connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  {
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  // 石の広間の響き
  const room = ctx.createConvolver();
  {
    const length = ctx.sampleRate * 3.6;
    const ir = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let low = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // 後になるほど、高い音から消えてゆく
        const k = 0.5 * Math.pow(1 - t, 2) + 0.03;
        low += (Math.random() * 2 - 1 - low) * k;
        d[i] = low * Math.pow(1 - t, 3.2) * (i < 900 ? i / 900 : 1);
      }
    }
    room.buffer = ir;
  }
  const wet = ctx.createGain();
  wet.gain.value = 0.9;
  room.connect(wet).connect(master);

  /** 出口。場所のある音は、耳の位置から向きと遠さを付ける */
  const out = (gain: number, echo: number, at?: { x: number; z: number }): GainNode => {
    const g = ctx.createGain();
    g.gain.value = gain;
    let last: AudioNode = g;
    if (at) {
      const p = ctx.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = 2.2;
      p.rolloffFactor = 1.1;
      p.positionX.value = at.x;
      p.positionZ.value = at.z;
      p.positionY.value = 1.5;
      g.connect(p);
      last = p;
    }
    last.connect(master);
    const send = ctx.createGain();
    send.gain.value = echo;
    last.connect(send).connect(room);
    return g;
  };
  const env = (g: AudioParam, peak: number, attack: number, decay: number, t = now()) => {
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  };
  /** ノイズをこした音 */
  const hiss = (to: AudioNode, type: BiquadFilterType, from: number, till: number, q: number, peak: number, attack: number, decay: number, t = now()) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(till, t + attack + decay);
    const g = ctx.createGain();
    env(g.gain, peak, attack, decay, t);
    s.connect(f).connect(g).connect(to);
    s.start(t, Math.random() * 2);
    s.stop(t + attack + decay + 0.05);
  };
  const tone = (to: AudioNode, freq: number, till: number, peak: number, attack: number, decay: number, type: OscillatorType = 'sine', t = now()) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, till), t + attack + decay);
    const g = ctx.createGain();
    env(g.gain, peak, attack, decay, t);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  };
  const strike = (to: AudioNode, f: number, seconds: number, peak: number) => {
    // 鐘の、整数倍でない倍音
    [[0.5, 0.5, 1.2], [1, 1, 1], [1.19, 0.55, 0.8], [1.5, 0.4, 0.62], [2, 0.6, 0.6], [2.52, 0.24, 0.4], [3.01, 0.2, 0.3], [4.1, 0.12, 0.2]].forEach(([k, g, d]) => tone(to, f * k, f * k * 0.999, peak * g, 0.004, seconds * d));
    hiss(to, 'bandpass', f * 5, f * 3, 1, peak * 0.4, 0.002, 0.08);
  };

  /* ── ずっと鳴っている音 ── */
  const bed = ctx.createGain();
  bed.gain.value = 0;
  bed.connect(master);
  const drones = [1, 1.006, 1.498, 2.01].map((k, i) => {
    const o = ctx.createOscillator();
    o.type = i < 2 ? 'triangle' : 'sine';
    const g = ctx.createGain();
    g.gain.value = [0.2, 0.17, 0.05, 0.03][i];
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.04 + i * 0.023;
    const depth = ctx.createGain();
    depth.gain.value = g.gain.value * 0.6;
    lfo.connect(depth).connect(g.gain);
    lfo.start();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 190;
    o.connect(f).connect(g).connect(bed);
    o.start();
    return { o, k };
  });
  const wind = ctx.createBufferSource();
  wind.buffer = noise;
  wind.loop = true;
  const windF = ctx.createBiquadFilter();
  windF.type = 'bandpass';
  windF.frequency.value = 260;
  windF.Q.value = 0.8;
  const windG = ctx.createGain();
  windG.gain.value = 0;
  const windL = ctx.createOscillator();
  windL.frequency.value = 0.07;
  const windD = ctx.createGain();
  windD.gain.value = 130;
  windL.connect(windD).connect(windF.frequency);
  windL.start();
  wind.connect(windF).connect(windG).connect(master);
  wind.start();
  // 気配。近づくほど大きくなる、低い唸りと鼓動
  const fear = ctx.createGain();
  fear.gain.value = 0;
  const fearF = ctx.createBiquadFilter();
  fearF.type = 'lowpass';
  fearF.frequency.value = 220;
  for (const f of [55, 58.3, 61.7]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.value = 0.06;
    o.connect(g).connect(fearF);
    o.start();
  }
  fearF.connect(fear).connect(master);

  let place: LevelId = 'gate';
  let on = true;
  let nextDrip = 2;
  let nextBeat = 0;
  let nextFar = 18;
  let level = 0;

  const play = (name: SoundName, at?: { x: number; z: number }, gain = 1): void => {
    if (!on || ctx.state !== 'running') return;
    const r = 0.9 + Math.random() * 0.2;
    switch (name) {
      case 'step': {
        const o = out(0.5 * gain, 0.35);
        tone(o, 120 * r, 62, 0.22, 0.004, 0.09);
        hiss(o, 'lowpass', 1500 * r, 500, 0.7, 0.13, 0.003, 0.07);
        break;
      }
      case 'splash': {
        const o = out(0.6 * gain, 0.4);
        hiss(o, 'bandpass', 700 * r, 1500 * r, 1.2, 0.26, 0.012, 0.2);
        hiss(o, 'lowpass', 420, 200, 0.7, 0.26, 0.01, 0.12);
        break;
      }
      case 'plank': {
        const o = out(0.55 * gain, 0.12);
        tone(o, 176 * r, 92, 0.3, 0.003, 0.1, 'triangle');
        hiss(o, 'lowpass', 900, 300, 1, 0.12, 0.003, 0.06);
        if (Math.random() < 0.14) tone(o, 310 * r, 250 * r, 0.05, 0.07, 0.24, 'sawtooth');
        break;
      }
      case 'him': {
        // 重い足が、ぬれた石を引きずる
        const o = out(1.1 * gain, 0.7, at);
        tone(o, 62 * r, 34, 0.7, 0.012, 0.32);
        hiss(o, 'lowpass', 360, 120, 0.8, 0.34, 0.02, 0.24);
        hiss(o, 'bandpass', 900 * r, 420, 2, 0.05, 0.12, 0.34, now() + 0.16);
        break;
      }
      case 'light': {
        const o = out(0.5, 0.2);
        hiss(o, 'bandpass', 3000, 900, 0.8, 0.2, 0.02, 0.2);
        tone(o, 150, 90, 0.12, 0.03, 0.24);
        break;
      }
      case 'snuff':
        hiss(out(0.45, 0.2), 'bandpass', 1600, 300, 0.7, 0.2, 0.01, 0.3);
        break;
      case 'paper': {
        const o = out(0.35, 0.1);
        for (const d of [0, 0.07, 0.17]) hiss(o, 'highpass', 2400 * r, 4200, 0.7, 0.14, 0.01, 0.07, now() + d);
        break;
      }
      case 'bell':
        strike(out(0.32, 0.8), 612, 3.4, 0.5);
        break;
      case 'toll':
        strike(out(0.5, 1), 98, 8, 0.55);
        break;
      case 'door': {
        const o = out(0.6, 0.7, at);
        for (let i = 0; i < 9; i++) tone(o, (150 + Math.random() * 120) * (1 + i * 0.03), 120, 0.05, 0.02, 0.07 + Math.random() * 0.08, 'sawtooth', now() + i * 0.085 + Math.random() * 0.04);
        tone(o, 84, 42, 0.5, 0.01, 0.4, 'sine', now() + 0.85);
        break;
      }
      case 'heavy': {
        const o = out(0.75 * gain, 0.9, at);
        hiss(o, 'lowpass', 180, 90, 1.2, 0.6, 0.3, 1.7);
        hiss(o, 'bandpass', 640, 340, 3, 0.07, 0.4, 1.3);
        tone(o, 48, 30, 0.6, 0.02, 0.7, 'sine', now() + 1.8);
        break;
      }
      case 'wheel': {
        const o = out(0.5, 0.6);
        for (const d of [0, 0.11, 0.22]) {
          tone(o, 240 * r, 130, 0.2, 0.002, 0.07, 'triangle', now() + d);
          hiss(o, 'bandpass', 1900, 1100, 3, 0.12, 0.002, 0.04, now() + d);
        }
        break;
      }
      case 'key':
        for (const [d, f] of [[0, 2100], [0.08, 2760], [0.15, 1880]]) tone(out(0.2, 0.5), f * r, f, 0.14, 0.002, 0.3, 'sine', now() + d);
        break;
      case 'letter': {
        // 子守唄のはじめの3音
        const o = out(0.4, 1);
        [440, 523.25, 659.25].forEach((f, i) => {
          tone(o, f, f, 0.16, 0.01, 1.6, 'sine', now() + i * 0.34);
          tone(o, f * 3, f * 3, 0.025, 0.005, 0.6, 'sine', now() + i * 0.34);
        });
        break;
      }
      case 'lamp': {
        const o = out(0.7, 0.4, at);
        hiss(o, 'bandpass', 500, 1500, 0.7, 0.34, 0.12, 0.6);
        tone(o, 90, 60, 0.3, 0.08, 0.5);
        break;
      }
      case 'oil': {
        const o = out(0.4, 0.2);
        for (let i = 0; i < 6; i++) tone(o, 320 + i * 55 + Math.random() * 60, 560 + i * 60, 0.07, 0.02, 0.09, 'sine', now() + i * 0.12);
        break;
      }
      case 'near': {
        const o = out(0.5 * gain, 0.9);
        for (const f of [110, 116.5, 164.8, 174.6]) tone(o, f, f * 0.985, 0.1, 0.9, 2.4, 'triangle');
        break;
      }
      case 'vanish':
        hiss(out(0.5 * gain, 1, at), 'bandpass', 240, 900, 1, 0.24, 0.7, 0.25);
        break;
      case 'breath': {
        const o = out(0.6, 0.6, at);
        hiss(o, 'bandpass', 420, 640, 2.4, 0.2, 0.7, 0.5);
        hiss(o, 'bandpass', 560, 300, 2.4, 0.22, 0.4, 1.1, now() + 1.4);
        break;
      }
      case 'caught': {
        const o = out(0.7, 0.9);
        tone(o, 70, 30, 0.6, 0.12, 1.8);
        hiss(o, 'lowpass', 700, 80, 0.8, 0.34, 0.15, 1.4);
        break;
      }
      case 'dawn': {
        const o = out(0.32, 1);
        [[196, 0], [246.9, 1.2], [293.7, 2.4], [392, 3.8], [493.9, 5.6]].forEach(([f, d]) => tone(o, f, f, 0.12, 2.2, 7, 'triangle', now() + d));
      }
    }
  };

  return {
    play,
    resume: () => ctx.resume(),
    /** 音の入切と、ひと休みの間の静けさ */
    set(playing: boolean, quiet: boolean) {
      on = playing;
      master.gain.setTargetAtTime(playing ? (quiet ? 0.22 : 0.95) : 0, now(), 0.25);
    },
    enter(id: LevelId) {
      place = id;
      const p = PLACES[id];
      bed.gain.setTargetAtTime(p.root ? 0.55 : 0, now(), 1.6);
      if (p.root) drones.forEach((d) => d.o.frequency.setTargetAtTime(p.root * d.k, now(), 1.4));
      windG.gain.setTargetAtTime(p.wind, now(), 1.6);
      wet.gain.setTargetAtTime(id === 'shore' ? 0.12 : id === 'town' ? 0.55 : 0.95, now(), 0.5);
    },
    update(dt: number, listener: { x: number; z: number; yaw: number }, dread: number) {
      if (!on || ctx.state !== 'running') return;
      const l = ctx.listener;
      const [fx, fz] = [Math.sin(listener.yaw), -Math.cos(listener.yaw)];
      if (l.positionX) {
        l.positionX.value = listener.x;
        l.positionZ.value = listener.z;
        l.positionY.value = 1.6;
        l.forwardX.value = fx;
        l.forwardZ.value = fz;
        l.forwardY.value = 0;
      } else {
        l.setPosition(listener.x, 1.6, listener.z);
        l.setOrientation(fx, 0, fz, 0, 1, 0);
      }
      level += (dread - level) * (1 - Math.exp(-dt * 1.5));
      fear.gain.setTargetAtTime(level * level * 0.8, now(), 0.2);
      nextBeat -= dt;
      if (level > 0.2 && nextBeat <= 0) {
        nextBeat = 1.15 - 0.5 * Math.min(1, level);
        const o = out(0.5 * Math.min(1, level), 0);
        tone(o, 58, 40, 0.55, 0.012, 0.13);
        tone(o, 52, 36, 0.4, 0.012, 0.15, 'sine', now() + 0.22);
      }
      const p = PLACES[place];
      nextDrip -= dt;
      if (p.drip && nextDrip <= 0) {
        nextDrip = p.drip * (0.4 + Math.random() * 1.3);
        const a = Math.random() * 6.3;
        const f = 900 + Math.random() * 900;
        tone(out(0.2, 1.2, { x: listener.x + Math.sin(a) * 6, z: listener.z + Math.cos(a) * 6 }), f, f * 1.7, 0.3, 0.004, 0.07);
      }
      nextFar -= dt;
      if (nextFar <= 0) {
        nextFar = 22 + Math.random() * 26;
        if (place === 'shore') return;
        // 遠くの音。石のきしみか、だれかの引きずる音
        const a = Math.random() * 6.3;
        const o = out(0.4, 1.4, { x: listener.x + Math.sin(a) * 22, z: listener.z + Math.cos(a) * 22 });
        if (Math.random() < 0.5) hiss(o, 'lowpass', 200, 110, 2, 0.6, 1.2, 2.4);
        else tone(o, 92 + Math.random() * 30, 74, 0.4, 1.1, 2.6, 'triangle');
      }
      // 浜では、寄せては返す波
      if (place === 'shore' && nextBeat < -4.5) {
        nextBeat = 0;
        hiss(out(0.35, 0.1), 'lowpass', 300, 1100, 0.6, 0.34, 2, 3.4);
      }
    },
    close: () => void ctx.close(),
  };
}
