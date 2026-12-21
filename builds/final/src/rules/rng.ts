import type { GameState } from './types';

/** mulberry32. The generator's state lives in the match, so seed + actions = the same game every time. */
export function nextRandom(holder: { rng: number }): number {
  holder.rng = (holder.rng + 0x6d2b79f5) >>> 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const randomInt = (h: { rng: number }, n: number) => Math.floor(nextRandom(h) * n);
export const flipCoin = (s: GameState) => nextRandom(s) < 0.5;

export function shuffle<T>(h: { rng: number }, list: T[]): void {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(h, i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
}
