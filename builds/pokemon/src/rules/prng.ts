/** Mulberry32 — deterministic 32-bit PRNG. */
export function nextRng(state: number): { state: number; value: number } {
  let t = (state + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { state: t >>> 0, value };
}

export function seedToState(seed: number): number {
  const s = seed >>> 0;
  return s === 0 ? 0x9e3779b9 : s;
}

export function shuffleInPlace<T>(items: T[], rngState: number): { items: T[]; rngState: number } {
  let state = rngState;
  for (let i = items.length - 1; i > 0; i--) {
    const step = nextRng(state);
    state = step.state;
    const j = Math.floor(step.value * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return { items, rngState: state };
}

export function coinFlip(rngState: number): { rngState: number; heads: boolean } {
  const step = nextRng(rngState);
  return { rngState: step.state, heads: step.value < 0.5 };
}
