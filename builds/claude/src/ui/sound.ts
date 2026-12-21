// Little blips made on the spot with Web Audio. No sound files.
type Note = [freq: number, at: number, length: number, shape?: OscillatorType, to?: number];
const SOUNDS: Record<string, Note[]> = {
  tap: [[520, 0, 0.05]],
  draw: [[420, 0, 0.07, 'triangle', 620]],
  place: [[300, 0, 0.08, 'triangle'], [450, 0.05, 0.08, 'triangle']],
  attach: [[600, 0, 0.09, 'sine', 900], [1200, 0.08, 0.14]],
  evolve: [[392, 0, 0.12, 'triangle'], [523, 0.1, 0.12, 'triangle'], [659, 0.2, 0.12, 'triangle'], [1047, 0.3, 0.3, 'triangle']],
  attack: [[260, 0, 0.18, 'sawtooth', 80], [140, 0.08, 0.16, 'square', 60]],
  ko: [[440, 0, 0.14, 'triangle', 330], [330, 0.14, 0.14, 'triangle', 220], [220, 0.28, 0.3, 'triangle', 110]],
  heal: [[523, 0, 0.1], [784, 0.1, 0.2]],
  coin: [[988, 0, 0.07], [1319, 0.07, 0.25]],
  prize: [[784, 0, 0.09], [988, 0.09, 0.09], [1319, 0.18, 0.25]],
  no: [[220, 0, 0.09, 'triangle'], [175, 0.1, 0.14, 'triangle']],
  turn: [[523, 0, 0.1, 'triangle'], [659, 0.1, 0.16, 'triangle']],
  win: [[523, 0, 0.14, 'triangle'], [659, 0.13, 0.14, 'triangle'], [784, 0.26, 0.14, 'triangle'], [1047, 0.39, 0.5, 'triangle']],
};
let ctx: AudioContext | null = null;
let on = true;

/** Safari only allows sound after a touch, and pauses it again after calls or app switches. */
export function unlockSound() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  } catch { /* no audio on this device: play silently */ }
}
export const setSound = (v: boolean) => { on = v; };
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
