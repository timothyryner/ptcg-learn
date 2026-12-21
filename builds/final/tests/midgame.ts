// Real mid-match saves for the browser tests, made by playing with the bots.
import { smartBot } from '../src/ai/bot';
import { DECKS, expandDeck } from '../src/data';
import { actorOf, apply, createGame } from '../src/rules/engine';
import type { GameState } from '../src/rules/types';

export function playUntil(seed: number, stop: (s: GameState) => boolean, prizes = 6): GameState {
  let { state } = createGame({ seed, decks: [expandDeck(DECKS[0]), expandDeck(DECKS[1])], deckIds: [DECKS[0].id, DECKS[1].id], names: ['Maya', 'Theo'], prizes });
  for (let n = 0; n < 2000 && state.phase !== 'over' && !stop(state); n++) {
    const p = actorOf(state);
    const r = apply(state, p, smartBot(state, { rng: 1 }));
    if (!r.ok) throw new Error(r.rejection.message);
    state = r.state;
  }
  if (!stop(state)) throw new Error('never got there');
  return state;
}
export const saveText = (match: GameState, solo = false) => JSON.stringify({ match, solo });
