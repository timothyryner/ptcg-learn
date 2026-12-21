// "Play now": a normal, fairly shuffled match with the setup already done.
import { cardOf, deckById, expandDeck, OURS, pokemonOf, STARTERS } from '../data';
import { actorOf, apply, createGame } from '../rules/engine';
import type { CardInstance, GameState, PlayerId } from '../rules/types';

const isBasic = (c: CardInstance) => { const k = cardOf(c); return k.category === 'Pokemon' && k.stage === 'Basic'; };

/** An Active that can grow and be powered up from this hand, and a different friend for the Bench. */
function opening(hand: CardInstance[], star: boolean) {
  const basics = hand.filter(isBasic);
  // A family deck opens with its own card out front.
  for (const lead of star ? basics.filter((c) => c.cardId.startsWith(OURS)) : basics) {
    const { name, types } = pokemonOf(lead);
    const grows = star || hand.some((c) => { const k = cardOf(c); return k.category === 'Pokemon' && k.evolveFrom === name; });
    const energy = hand.filter((c) => { const k = cardOf(c); return k.category === 'Energy' && (types[0] === 'Colorless' || k.types[0] === types[0]); });
    const friend = basics.find((c) => c.cardId !== lead.cardId);
    if (grows && energy.length && friend) return { lead, friend };
  }
  return null;
}

/** Tries seeds in order until both hands are good first hands. No deck is stacked: the match is exactly what that seed deals. */
export function quickMatch(from: number, names: [string, string], decks: [string, string] = STARTERS): { state: GameState; first: PlayerId } {
  const lists = decks.map((id) => expandDeck(deckById(id))) as [string[], string[]];
  const star = lists.map((l) => l.some((id) => id.startsWith(OURS)));
  for (let i = 0; i < 20_000; i++) {
    let { state } = createGame({ seed: (from + i) >>> 0, decks: lists, deckIds: decks, names, prizes: 3 });
    if (state.players.some((p, i) => !opening(p.hand, star[i]))) continue;
    while (state.phase === 'setup') {
      const p = actorOf(state);
      const { lead, friend } = opening(state.players[p].hand, star[p])!;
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
