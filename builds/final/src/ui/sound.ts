import type { Style } from './strike';
// Little blips made on the spot with Web Audio. No sound files.
type Note = [freq: number, at: number, length: number, shape?: OscillatorType, to?: number];
const SOUNDS: Record<string, Note[]> = {
  tap: [[520, 0, 0.05]],
  draw: [[420, 0, 0.07, 'triangle', 620]],
  place: [
    [300, 0, 0.08, 'triangle'],
    [450, 0.05, 0.08, 'triangle'],
  ],
  attach: [
    [600, 0, 0.09, 'sine', 900],
    [1200, 0.08, 0.14],
  ],
  evolve: [
    [392, 0, 0.12, 'triangle'],
    [523, 0.1, 0.12, 'triangle'],
    [659, 0.2, 0.12, 'triangle'],
    [1047, 0.3, 0.3, 'triangle'],
  ],
  ko: [
    [440, 0, 0.14, 'triangle', 330],
    [330, 0.14, 0.14, 'triangle', 220],
    [220, 0.28, 0.3, 'triangle', 110],
  ],
  heal: [
    [523, 0, 0.1],
    [784, 0.1, 0.2],
  ],
  coin: [
    [988, 0, 0.07],
    [1319, 0.07, 0.25],
  ],
  prize: [
    [784, 0, 0.09],
    [988, 0.09, 0.09],
    [1319, 0.18, 0.25],
  ],
  no: [
    [220, 0, 0.09, 'triangle'],
    [175, 0.1, 0.14, 'triangle'],
  ],
  turn: [
    [523, 0, 0.1, 'triangle'],
    [659, 0.1, 0.16, 'triangle'],
  ],
  win: [
    [523, 0, 0.14, 'triangle'],
    [659, 0.13, 0.14, 'triangle'],
    [784, 0.26, 0.14, 'triangle'],
    [1047, 0.39, 0.5, 'triangle'],
  ],
};
let ctx: AudioContext | null = null;
let on = true;

/** Safari only allows sound after a touch, and pauses it again after calls or app switches. */
export function unlockSound() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  } catch {
    /* no audio on this device: play silently */
  }
}
export const setSound = (v: boolean) => {
  on = v;
  if (!v) silenceStrike();
};
export function play(name: keyof typeof SOUNDS | string) {
  if (!on || !ctx || ctx.state !== 'running') return;
  for (const [freq, at, length, shape = 'sine', to] of SOUNDS[name] ?? []) {
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = shape;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(shape === 'sawtooth' || shape === 'square' ? 0.07 : 0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }
}

// A short synthesized score with a wind-up, travel and impact. No samples or network.
let bus: GainNode | undefined;
export function silenceStrike() {
  bus?.disconnect();
  bus = undefined;
}
export function strikeSound(style: Style, hit: number, power: number, gift: boolean) {
  if (!on || !ctx || ctx.state !== 'running') return;
  const ac = ctx,
    start = ac.currentTime;
  const out = (bus = ac.createGain());
  out.gain.value = 0.55;
  out.connect(ac.destination);
  const voice = (node: AudioScheduledSourceNode, at: number, duration: number, volume: number, filter?: AudioNode) => {
    const t = start + at,
      gain = ac.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + Math.min(0.018, duration * 0.15));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    (filter ? node.connect(filter) : node).connect(gain).connect(out);
    node.start(t);
    node.stop(t + duration + 0.01);
  };
  const tone = (at: number, from: number, to: number, d = 0.22, vol = 0.21, wave: OscillatorType = 'sine') => {
    const osc = ac.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, start + at);
    osc.frequency.exponentialRampToValueAtTime(to, start + at + d);
    voice(osc, at, d, vol);
  };
  const hiss = (at: number, from: number, to: number, d: number, vol: number) => {
    const noise = ac.createBufferSource(),
      filter = ac.createBiquadFilter();
    const clip = ac.createBuffer(1, Math.ceil(ac.sampleRate * d), ac.sampleRate);
    const samples = clip.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    noise.buffer = clip;
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(from, start + at);
    filter.frequency.exponentialRampToValueAtTime(to, start + at + d);
    voice(noise, at, d, vol, filter);
  };
  switch (style) {
    case 'fire':
    case 'sun':
      hiss(0, 260, 2400, hit + 0.12, 0.8);
      hiss(hit, 1900, 140, 0.52, 1);
      tone(0.05, 95, 410, hit, 0.17, 'triangle');
      if (style === 'sun') tone(hit, 880, 1760, 0.42, 0.16);
      break;
    case 'water':
    case 'bubble':
      hiss(0, 480, 2000, hit + 0.1, 0.42);
      hiss(hit, 3400, 500, 0.44, 0.63);
      for (let i = 0; i < 7; i++) tone((i * hit) / 6, 270 + i * 94, 970 + i * 112, 0.12, 0.17);
      break;
    case 'bolt':
      tone(0, 420, 1450, hit, 0.085, 'sawtooth');
      for (let i = 0; i < 6; i++) hiss(hit * (0.48 + i * 0.1), 4500, 540, 0.08, 0.66);
      tone(hit, 890, 72, 0.25, 0.14, 'square');
      break;
    case 'leaf':
    case 'spore':
      for (let i = 0; i < 5; i++) {
        hiss((hit * i) / 5, 2700, 840, 0.16, 0.45);
        tone((hit * i) / 5, style === 'leaf' ? 720 : 410, 340 + i * 170, 0.16, 0.15, 'triangle');
      }
      break;
    case 'blade':
    case 'crown':
      hiss(hit * 0.22, 800, 5100, hit, 0.58);
      for (const n of [523, 784, 1047, 1570]) tone(style === 'blade' ? hit : hit * (n / 1570), n, n * 0.99, 0.54, 0.13);
      break;
    case 'roar':
      for (const hz of [115, 121, 170]) tone(0, hz, 39, hit + 0.42, 0.19, 'sawtooth');
      hiss(0.03, 660, 115, hit + 0.48, 0.96);
      break;
    case 'fist':
    case 'claw':
      hiss(0, 230, 2100, hit, 0.7);
      for (let i = 0; i < 3; i++) hiss(hit * 0.74 + i * 0.055, style === 'fist' ? 710 : 3800, 150, 0.18, 0.85);
      tone(hit, 285, 45, 0.34, 0.35, 'triangle');
      break;
    default:
      (style === 'song' ? [784, 659, 523, 392] : [523, 659, 784, 1047]).forEach((n, i) =>
        tone((i * hit) / 3, n, n, 0.36, 0.19),
      );
  }
  if (!gift) tone(hit, 175 + 75 * power, 49, 0.23 + 0.21 * power, 0.32 + 0.12 * power);
  else tone(hit, 1318, 1568, 0.38, 0.15);
}
