// The coach always knows one good thing to do next, so nobody has to ask a grown-up.
import { cardOf, getCard } from '../data';
import { smartBot } from '../ai/bot';
import { actorOf, findSlot, legalActions, topOf } from '../rules/engine';
import type { Action, GameState, PlayerId } from '../rules/types';
import { usefulLeft } from './walkthrough';

export type Step = 'draw' | 'play' | 'energy' | 'attack' | null;

export function coachLine(s: GameState, player: PlayerId): { text: string; step: Step } {
  const actor = actorOf(s);
  const me = s.players[player];
  if (s.phase === 'over') return { text: '', step: null };
  if (actor !== player) return { text: s.phase === 'setup' ? `${s.players[actor].name} is getting ready.` : `${s.players[actor].name} is playing. Your turn is next!`, step: null };
  const wait = s.pending[0];
  if (wait?.kind === 'prize') return { text: 'Take a Prize! Tap one of your glowing Prize cards.', step: 'attack' };
  if (wait?.kind === 'promote') return { text: 'Your Active was knocked out. Tap a Bench Pokémon to send it in.', step: null };
  if (wait) return { text: 'Pick a card from your deck.', step: 'play' };

  const moves = legalActions(s);
  const find = <T extends Action['type']>(type: T) => moves.find((m) => m.type === type) as Extract<Action, { type: T }> | undefined;
  const nameIn = (uid: string) => cardOf(me.hand.find((c) => c.uid === uid)!).name;

  if (s.phase === 'setup') {
    if (!me.active) return { text: 'Drag a Basic Pokémon up to your Active spot.', step: null };
    return { text: find('playBasic') ? 'Add more Basic Pokémon to your Bench. Then tap Ready.' : 'Looking good! Tap Ready.', step: null };
  }
  if (s.phase === 'draw') return { text: 'Your turn! Tap your deck to draw a card.', step: 'draw' };

  const evolve = find('evolve');
  if (evolve) return { text: `You can evolve! Drop ${nameIn(evolve.uid)} on ${topOf(findSlot(me, evolve.to)!).name}.`, step: 'play' };
  const basic = find('playBasic');
  if (basic) return { text: `You can put ${nameIn(basic.uid)} on your Bench.`, step: 'play' };
  const trainer = find('trainer');
  if (trainer) return { text: `You can play ${nameIn(trainer.uid)}. Trainer cards help you draw, heal, or find cards.`, step: 'play' };
  if (find('attach')) return { text: 'Drag 1 Energy onto a Pokémon.', step: 'energy' };
  if (find('attack')) return { text: 'Ready? Tap an attack! Attacking ends your turn.', step: 'attack' };
  if (s.turn === 1) return { text: 'You go first, so no attack this time. Tap End turn.', step: 'attack' };
  const stuck = me.active?.rotated;
  if (stuck === 'asleep' || stuck === 'paralyzed') return { text: `${topOf(me.active!).name} is ${stuck === 'asleep' ? 'Asleep' : 'Paralyzed'} and cannot attack. Tap End turn.`, step: 'attack' };
  const left = usefulLeft(s);
  if (left.length) return { text: `You can still ${left[0].title.toLowerCase()}. ${left[0].why}`, step: left[0].id === 'energy' ? 'energy' : left[0].id === 'attack' ? 'attack' : 'play' };
  return { text: 'Not enough Energy to attack yet. Tap End turn.', step: 'attack' };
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
  }
}

/** A good move, in words, plus the things to light up. */
export function hint(s: GameState): { text: string; glow: string[] } {
  const a = smartBot(s, { rng: 1 });
  const glow = a.type === 'attack' ? [`attack-${a.index}`] : a.type === 'endTurn' || a.type === 'setupDone' ? ['end']
    : a.type === 'draw' ? ['deck'] : a.type === 'takePrize' ? [`prize-${a.slot}`]
    : [...('uid' in a && a.uid ? [a.uid] : []), ...('to' in a && a.to ? [a.to] : [])];
  return { text: `Try this: ${describe(s, a)}.`, glow };
}
