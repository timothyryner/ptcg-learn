// What the computer says while it plays, so a new player can follow every move.
import { cardOf, getCard } from '../data';
import { actorOf, attackDamage, findSlot, other, topOf } from '../rules/engine';
import type { Action, GameState } from '../rules/types';

const cardName = (s: GameState, uid: string) => {
  const me = s.players[actorOf(s)];
  const hit = [...me.hand, ...me.deck, ...me.discard].find((c) => c.uid === uid);
  return hit ? getCard(hit.cardId).name : 'a card';
};
const mon = (s: GameState, uid: string) => {
  const slot = findSlot(s.players[actorOf(s)], uid);
  return slot ? topOf(slot).name : 'my Pokémon';
};

export function narrate(s: GameState, a: Action): string {
  const me = s.players[actorOf(s)];
  const foe = s.players[other(actorOf(s))];
  switch (a.type) {
    case 'draw': return 'Starting my turn by drawing a card.';
    case 'playBasic': return me.active
      ? `I'm putting ${cardName(s, a.uid)} on my Bench as backup.`
      : `I'm putting ${cardName(s, a.uid)} as my Active Pokémon.`;
    case 'setupDone': return 'My team is ready.';
    case 'attach': return `Attaching ${cardName(s, a.uid)} to ${mon(s, a.to)} so it has enough Energy to attack.`;
    case 'evolve': return `Evolving ${mon(s, a.to)} into ${cardName(s, a.uid)} to make it stronger.`;
    case 'trainer': {
      const card = cardOf(me.hand.find((c) => c.uid === a.uid)!);
      return `Playing ${card.name}${a.to ? ` on ${mon(s, a.to)}` : ''} to help my side.`;
    }
    case 'retreat': return `Retreating ${topOf(me.active!).name} and sending in ${mon(s, a.to)}.`;
    case 'attack': {
      const attack = topOf(me.active!).attacks[a.index];
      const dmg = foe.active ? attackDamage(me.active!, attack, foe.active).amount : attack.damage ?? 0;
      return dmg ? `Using ${attack.name} for ${dmg} damage!` : `Using ${attack.name}!`;
    }
    case 'endTurn': return "I can't do more this turn, so I'm ending it.";
    case 'takePrize': return 'I knocked out a Pokémon, so I take a Prize card.';
    case 'promote': return `Sending in ${mon(s, a.to)} as my new Active.`;
    case 'choose': return a.uid ? `I'll take ${cardName(s, a.uid)} from my deck.` : "I'll skip that search.";
  }
}
