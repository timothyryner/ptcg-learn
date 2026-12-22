import { expect, it } from 'vitest';
import { cardOf, DECKS, pokemonOf } from '../../src/data';
import { quickMatch } from '../../src/learn/quick';
import { checkInvariants } from '../../src/rules/invariants';

it('"Play now" always deals a full, legal table with a good first hand', () => {
  const firsts = new Set<number>(), leads = new Set<string>();
  for (let from = 0; from < 40; from++) {
    const { state: s, first } = quickMatch(from * 1_000_003, ['A', 'B']);
    expect(checkInvariants(s)).toEqual([]);
    expect([s.phase, s.turn, s.current, s.prizeCount]).toEqual(['draw', 1, first, 3]);
    firsts.add(first);
    for (const p of s.players) {
      const lead = pokemonOf(p.active!.stack[0]);
      leads.add(lead.name);
      expect(p.bench).toHaveLength(1);
      expect(p.bench[0].stack[0].cardId).not.toBe(p.active!.stack[0].cardId);
      const hand = p.hand.map(cardOf);
      expect(hand.some((c) => c.category === 'Pokemon' && c.evolveFrom === lead.name)).toBe(true);
      expect(hand.some((c) => c.category === 'Energy' && (lead.types[0] === 'Colorless' || c.types[0] === lead.types[0]))).toBe(true);
    }
  }
  expect(firsts.size).toBe(2);
  expect(leads.size).toBeGreaterThan(5);
});
it('the same seed always deals the same table, even the largest one', () => {
  expect(quickMatch(77, ['A', 'B'])).toEqual(quickMatch(77, ['A', 'B']));
  expect(() => quickMatch(0xffffffff, ['A', 'B'])).not.toThrow();
});

it('can auto-set up every ordered matchup offered by Shuffle teams', () => {
  for (const a of DECKS) for (const b of DECKS) {
    if (a.id === b.id) continue;
    const { state } = quickMatch(7391, ['A', 'B'], [a.id, b.id]);
    expect(state.players.map(p => p.deckId)).toEqual([a.id, b.id]);
    expect(checkInvariants(state)).toEqual([]);
  }
});
