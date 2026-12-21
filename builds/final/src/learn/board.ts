// The table in words, as one player sees it, for the question helper. No names, and nothing hidden.
import { cardOf, getCard } from '../data';
import { actorOf, hpLeft, other, topOf } from '../rules/engine';
import type { Card, GameState, PlayerId, Slot } from '../rules/types';
import { coachLine } from './coach';

const cost = (c: string[]) => c.map((x) => (x === 'Colorless' ? 'any' : x)).join('+') || 'none';
function words(c: Card) {
  if (c.category === 'Energy') return `${c.name} (Energy)`;
  if (c.category === 'Trainer') return `${c.name} (${c.trainerType}: ${c.effect})`;
  const attacks = c.attacks.map((a) => `${a.name} [needs ${cost(a.cost)}] ${a.damage ?? ''}${a.effect ? ` ${a.effect}` : ''}`.trim()).join('; ');
  return `${c.name} (${c.stage === 'Basic' ? 'Basic' : `${c.stage}, evolves from ${c.evolveFrom}`} ${c.types.join('/')} Pokémon, ${c.hp} HP, retreat ${c.retreat}, weak to ${c.weaknesses?.[0]?.type ?? 'nothing'}.${c.ability ? ` Ability ${c.ability.name}: ${c.ability.text}` : ''} Attacks: ${attacks})`;
}
function mon(s: Slot) {
  const energy = s.energy.map((e) => cardOf(e).name.replace(' Energy', '')).join(', ') || 'none';
  const conditions = [s.poisoned && 'poisoned', s.burned && 'burned', s.rotated].filter(Boolean).join(', ');
  return `${words(getCard(topOf(s).id))} — ${hpLeft(s)} HP left, Energy attached: ${energy}${conditions ? `, ${conditions}` : ''}`;
}

export function boardText(s: GameState, p: PlayerId): string {
  const me = s.players[p], them = s.players[other(p)];
  const count = (x: { prizes: unknown[] }) => x.prizes.filter(Boolean).length;
  const side = (x: typeof me) => [`Active: ${x.active ? mon(x.active) : 'none'}`, `Bench: ${x.bench.length ? x.bench.map(mon).join(' | ') : 'empty'}`];
  const lines = [
    s.phase === 'setup' ? 'The game is being set up.' : `It is ${actorOf(s) === p ? 'your' : "the other player's"} turn. Phase: ${s.phase}.`,
    'YOUR SIDE', ...side(me),
    `Hand: ${me.hand.length ? me.hand.map((c) => words(cardOf(c))).join(' | ') : 'empty'}`,
    `Cards left in deck: ${me.deck.length}. Prize cards left to take: ${count(me)}.`,
    "THE OTHER PLAYER'S SIDE", ...side(them),
    `Cards in hand (hidden): ${them.hand.length}. Cards left in deck: ${them.deck.length}. Prize cards left to take: ${count(them)}.`,
  ];
  if (actorOf(s) === p && s.phase !== 'over') lines.push(`The game's own suggestion for right now: ${coachLine(s, p, true)}`);
  return lines.join('\n');
}
