import { expect, it } from 'vitest';
import { describeFailure, simulate } from '../../src/ai/simulate';

it('400 unattended matches, hostile: legal at every move, always a correct winner', () => {
  const failures: string[] = [];
  let tried = 0;
  for (let seed = 20001; seed < 20001 + 400; seed++) {
    const o = { seed, decks: seed % 2 ? 'starter' as const : 'random' as const, hostile: true };
    const r = simulate(o);
    tried += r.attempts;
    if (r.problems.length) failures.push(describeFailure(r, o));
  }
  expect(failures).toEqual([]);
  expect(tried).toBeGreaterThan(100_000); // illegal moves, every one refused for the right reason
});
