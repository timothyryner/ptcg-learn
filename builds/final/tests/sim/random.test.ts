import { expect, it } from 'vitest';
import { describeFailure, simulate } from '../../src/ai/simulate';

it('600 unattended matches, random decks: legal at every move, always a correct winner', () => {
  const failures: string[] = [];
  for (let seed = 10001; seed < 10001 + 600; seed++) {
    const o = { seed, decks: 'random' as const };
    const r = simulate(o);
    if (r.problems.length) failures.push(describeFailure(r, o));
  }
  expect(failures).toEqual([]);
});
