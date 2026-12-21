import { expect, it } from 'vitest';
import { describeFailure, simulate } from '../../src/ai/simulate';

it('600 unattended matches, starter decks: legal at every move, always a correct winner', () => {
  const failures: string[] = [];
  for (let seed = 1; seed < 1 + 600; seed++) {
    const o = { seed, decks: 'starter' as const };
    const r = simulate(o);
    if (r.problems.length) failures.push(describeFailure(r, o));
  }
  expect(failures).toEqual([]);
});
