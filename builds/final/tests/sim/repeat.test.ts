import { expect, it } from 'vitest';
import { smartBot } from '../../src/ai/bot';
import { DECKS, expandDeck } from '../../src/data';
import { simulate } from '../../src/ai/simulate';
import { actorOf, apply, createGame } from '../../src/rules/engine';

it('match 1 is identical after 200 other matches: nothing leaks between games', () => {
  const first = simulate({ seed: 1 });
  for (let seed = 2; seed < 202; seed++) simulate({ seed });
  expect(simulate({ seed: 1 })).toEqual(first);
});
it('a match replays exactly from its seed and list of moves', () => {
  const r = simulate({ seed: 31, prizes: 6 });
  const deck = (id: string) => expandDeck(DECKS.find((d) => d.id === id)!);
  let { state } = createGame({ seed: 31, decks: [deck(r.deckIds[0]), deck(r.deckIds[1])], prizes: 6 });
  for (const m of r.moves) { const x = apply(state, m.player, m.action); if (!x.ok) throw new Error(x.rejection.message); state = x.state; }
  expect(state).toEqual(r.final);
});
it.each([[0, 1], [2, 3]])('matched decks %i and %i are roughly even', (a, b) => {
  let wins = 0; const N = 600;
  for (let i = 0; i < N; i++) {
    const seat = i % 2;
    let { state } = createGame({ seed: 50_000 + i, decks: [expandDeck(DECKS[seat ? b : a]), expandDeck(DECKS[seat ? a : b])], prizes: 3, first: ((i >> 1) % 2) as 0 | 1 });
    while (state.phase !== 'over') { const x = apply(state, actorOf(state), smartBot(state, { rng: 1 })); if (!x.ok) throw new Error('bot'); state = x.state; }
    if (state.winner === seat) wins++;
  }
  expect(wins / N).toBeGreaterThan(0.42);
  expect(wins / N).toBeLessThan(0.58);
});
