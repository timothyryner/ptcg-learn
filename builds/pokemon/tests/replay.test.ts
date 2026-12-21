import { describe, expect, it } from 'vitest';
import { STARTER_EMBER, STARTER_GROVE } from '../src/data/decks';
import { createGame } from '../src/rules/engine';
import { playMatch } from '../src/ai/bot';

describe('seed replay', () => {
  it('replays the same seed to the same winner and move count', () => {
    const seed = 4242;
    const a = playMatch({ state: createGame({ seed, decks: [STARTER_GROVE, STARTER_EMBER] }) });
    const b = playMatch({ state: createGame({ seed, decks: [STARTER_GROVE, STARTER_EMBER] }) });
    expect(a.hung).toBe(false);
    expect(b.hung).toBe(false);
    expect(a.state.winner).toBe(b.state.winner);
    expect(a.moves).toBe(b.moves);
    expect(a.state.winReason).toBe(b.state.winReason);
  });
});
