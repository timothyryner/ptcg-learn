let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(value: boolean): void {
  muted = value;
}

export function isMuted(): boolean {
  return muted;
}

export function unlockAudio(): void {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
}

function blip(freq: number, duration: number, type: OscillatorType = 'square', gain = 0.05): void {
  if (muted) return;
  unlockAudio();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.value = gain;
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start();
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  osc.stop(ctx.currentTime + duration);
}

export const sfx = {
  attach: () => blip(520, 0.08, 'triangle'),
  play: () => blip(360, 0.1, 'sine'),
  evolve: () => {
    blip(440, 0.08);
    setTimeout(() => blip(660, 0.1), 70);
  },
  attack: () => blip(180, 0.16, 'sawtooth', 0.04),
  prize: () => blip(740, 0.18, 'triangle'),
  win: () => {
    blip(523, 0.12);
    setTimeout(() => blip(659, 0.12), 100);
    setTimeout(() => blip(784, 0.18), 200);
  },
  illegal: () => blip(120, 0.14, 'square', 0.04),
};
