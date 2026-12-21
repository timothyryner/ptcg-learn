// "Play now": a normal, fairly shuffled match with the setup already done.
import { cardOf, deckById, expandDeck, pokemonOf, STARTERS } from '../data';
import { actorOf, apply, createGame } from '../rules/engine';
import type { CardInstance, GameState, PlayerId } from '../rules/types';

const isBasic = (c: CardInstance) => { const k = cardOf(c); return k.category === 'Pokemon' && k.stage === 'Basic'; };

/** An Active that can grow and be powered up from this hand, and a different friend for the Bench. */
function opening(hand: CardInstance[]) {
  const basics = hand.filter(isBasic);
  for (const lead of basics) {
    const { name, types } = pokemonOf(lead);
    const grows = hand.some((c) => { const k = cardOf(c); return k.category === 'Pokemon' && k.evolveFrom === name; });
    const energy = hand.filter((c) => { const k = cardOf(c); return k.category === 'Energy' && (types[0] === 'Colorless' || k.types[0] === types[0]); });
    const friend = basics.find((c) => c.cardId !== lead.cardId);
    if (grows && energy.length && friend) return { lead, friend };
  }
  return null;
}

/** Tries seeds in order until both hands are good first hands. No deck is stacked: the match is exactly what that seed deals. */
export function quickMatch(from: number, names: [string, string], prizes: 3 | 6 = 3): { state: GameState; first: PlayerId } {
  const lists = STARTERS.map((id) => expandDeck(deckById(id))) as [string[], string[]];
  for (let i = 0; i < 20_000; i++) {
    let { state } = createGame({ seed: (from + i) >>> 0, decks: lists, deckIds: STARTERS, names, prizes });
    if (state.players.some((p) => !opening(p.hand))) continue;
    while (state.phase === 'setup') {
      const p = actorOf(state);
      const { lead, friend } = opening(state.players[p].hand)!;
      for (const action of [{ type: 'playBasic', uid: lead.uid }, { type: 'playBasic', uid: friend.uid }, { type: 'setupDone' }] as const) {
        const r = apply(state, p, action);
        if (!r.ok) throw new Error(r.rejection.message);
        state = r.state;
      }
    }
    return { state, first: state.first };
  }
  throw new Error('no good opening found');
}
