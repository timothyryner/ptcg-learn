// The coach always knows one good thing to do next, so nobody has to ask a grown-up.
import { cardOf, getCard } from '../data';
import { smartBot } from '../ai/bot';
import { actorOf, findSlot, other, topOf } from '../rules/engine';
import type { Action, GameState, PlayerId } from '../rules/types';
import { endReason, glowOf, how, nextMove, why } from './guide';

export function coachLine(s: GameState, player: PlayerId, guide = false): string {
  const actor = actorOf(s);
  const me = s.players[player];
  if (s.phase === 'over') return '';
  if (actor !== player) return s.phase === 'setup' ? `${s.players[actor].name} is getting ready.` : `${s.players[actor].name} is playing. Your turn is next!`;
  const wait = s.pending[0];
  if (wait?.kind === 'prize') return 'Take a Prize! Tap one of your glowing Prize cards.';
  if (wait?.kind === 'promote') return 'Your Active was knocked out. Tap a Bench Pokémon to send it in.';
  if (wait?.kind === 'snipe') return 'Your attack hits the Bench too! Tap one of their glowing Bench Pokémon.';
  if (wait) return 'Pick a card from your deck.';
  if (s.phase === 'draw') return 'Your turn! Tap your deck to draw a card.';
  const next = nextMove(s)!.action;
  if (guide) return `${how(s, next)} ${why(s, next)}`;

  if (s.phase === 'setup') {
    if (!me.active) return 'Drag a Basic Pokémon up to your Active spot.';
    return next.type === 'playBasic' ? 'Add more Basic Pokémon to your Bench. Then tap Ready.' : 'Looking good! Tap Ready.';
  }
  const nameIn = (uid: string) => cardOf(me.hand.find((c) => c.uid === uid)!).name;
  switch (next.type) {
    case 'evolve': return `You can evolve! Drop ${nameIn(next.uid)} on ${topOf(findSlot(me, next.to)!).name}.`;
    case 'attach': return 'Drag 1 Energy onto a Pokémon.';
    case 'playBasic': return `You can put ${nameIn(next.uid)} on your Bench.`;
    case 'trainer': return `You can play ${nameIn(next.uid)}.`;
    case 'retreat': return `You could swap in ${topOf(findSlot(me, next.to)!).name}.`;
    case 'attack': return 'Ready? Tap an attack! Attacking ends your turn.';
    case 'ability': return `You can use ${topOf(findSlot(me, next.uid)!).ability!.name}!`;
    default: return `${endReason(s)} Tap End turn.`;
  }
}

/** Say a move in words. */
export function describe(s: GameState, a: Action): string {
  const me = s.players[actorOf(s)];
  const card = (uid: string) => getCard([...me.hand, ...me.deck].find((c) => c.uid === uid)!.cardId).name;
  const mon = (uid: string) => topOf(findSlot(me, uid)!).name;
  switch (a.type) {
    case 'draw': return 'draw a card';
    case 'playBasic': return me.active ? `put ${card(a.uid)} on your Bench` : `make ${card(a.uid)} your Active Pokémon`;
    case 'setupDone': return 'tap Ready';
    case 'attach': return `attach ${card(a.uid)} to ${mon(a.to)}`;
    case 'evolve': return `evolve ${mon(a.to)} into ${card(a.uid)}`;
    case 'trainer': return `play ${card(a.uid)}${a.to ? ` on ${mon(a.to)}` : ''}`;
    case 'retreat': return `swap in ${mon(a.to)}`;
    case 'attack': return `attack with ${topOf(me.active!).attacks[a.index].name}`;
    case 'endTurn': return 'end your turn';
    case 'takePrize': return 'take a Prize card';
    case 'promote': return `send in ${mon(a.to)}`;
    case 'choose': return a.uid ? `pick ${card(a.uid)}` : 'skip it';
    case 'ability': return `use ${topOf(findSlot(me, a.uid)!).ability!.name}`;
    case 'snipe': return `hit ${topOf(findSlot(s.players[other(actorOf(s))], a.to)!).name} on the Bench`;
  }
}

/** A good move, in words, plus the things to light up. */
export function hint(s: GameState): { text: string; glow: string[] } {
  const a = smartBot(s, { rng: 1 });
  return { text: `Try this: ${describe(s, a)}.`, glow: glowOf(a) };
}
