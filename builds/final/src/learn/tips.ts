// Turns things that happened into one short rule, in plain English, for the player it helps.
import { getCard } from '../data';
import { topOf } from '../rules/engine';
import type { GameEvent, GameState, PlayerId } from '../rules/types';

/** `say` is what a voice should read, when it differs from `text`. Unused until v0.2 plugs in a speaker. */
export interface Tip { key: string; player: PlayerId; text: string; say?: string; weight: number }

const CONDITION_TIP = {
  poisoned: 'Poisoned! It takes 10 damage after every turn.',
  burned: 'Burned! It takes 20 damage after every turn. Then flip: heads puts the fire out.',
  asleep: 'Asleep! It cannot attack or retreat. After each turn, flip: heads wakes it up.',
  paralyzed: 'Paralyzed! It cannot attack or retreat on its next turn. Then it wears off.',
  confused: 'Confused! It must flip a coin to attack. Tails means it hurts itself.',
};

const owner = (uid: string) => Number(uid[0]) as PlayerId;

export function tipFor(e: GameEvent, before: GameState): Tip | null {
  const nameOf = (uid: string) => {
    const p = before.players[owner(uid)];
    const slot = [p.active, ...p.bench].find((x) => x?.uid === uid);
    return slot ? topOf(slot).name : 'It';
  };
  const tip = (key: string, player: PlayerId, weight: number, text: string, say?: string): Tip => ({ key, player, weight, text, say });
  switch (e.type) {
    case 'mulligan': return tip('mulligan', e.player, 5, 'Your first hand had no Basic Pokémon, so you got a new one.');
    case 'mulliganDraw': return tip('mulligan-draw', e.player, 4, `The other player needed a new hand, so you get ${e.count} extra card${e.count > 1 ? 's' : ''}.`);
    case 'draw':
      if (e.why === 'turn') return tip('draw', e.player, 1, 'Every turn starts with drawing 1 card.');
      return tip('draw-effect', e.player, 2, e.uids.length ? `You drew ${e.uids.length} card${e.uids.length > 1 ? 's' : ''}. More cards means more choices.` : 'Your deck was empty, so you drew nothing.');
    case 'played': return e.to === 'active'
      ? tip('active', e.player, 1, 'Your Active Pokémon does the fighting.')
      : tip('bench', e.player, 1, 'Bench Pokémon wait safely. You can have up to 5.');
    case 'attached': return tip('attach', e.player, 2, 'Energy pays for attacks. It stays on, so you can use it again next turn.');
    case 'evolved': return tip(e.cured ? 'evolve-cure' : 'evolve', e.player, 4, e.cured
      ? `${e.from} grew into ${e.into}! Evolving cures Special Conditions, but damage stays.`
      : `${e.from} grew into ${e.into}! It keeps its Energy, and its damage too.`);
    case 'trainer': {
      const c = getCard(e.cardId);
      return c.category === 'Trainer' && c.trainerType === 'Supporter'
        ? tip('supporter', e.player, 1, 'That was your 1 Supporter for this turn.')
        : tip('item', e.player, 1, 'Items are free. You can play as many as you like.');
    }
    case 'searched': return e.uid ? tip('search', e.player, 2, 'It is in your hand now. Your deck got shuffled.') : null;
    case 'retreated': return tip('retreat', e.player, 3, e.discarded
      ? `Retreating used up ${e.discarded} Energy. Resting on the Bench cures Special Conditions.`
      : 'That Pokémon retreats for free!');
    case 'switched': return tip('switch', e.player, 3, 'Swapped for free! Going to the Bench cures Special Conditions.');
    case 'heal': return tip('heal', owner(e.uid), 3, `${nameOf(e.uid)} healed ${e.amount} damage.`);
    case 'attackFailed': return tip('confused-hit', e.player, 6, `Tails! ${nameOf(e.uid)} was Confused and hurt itself for 30.`);
    case 'energyDiscarded': return e.stripped ? tip('stripped', owner(e.uid), 4, `${nameOf(e.uid)} lost 1 Energy to that attack.`) : tip('burn-energy', owner(e.uid), 3, `That big attack used up ${e.count} Energy.`);
    case 'ability': return tip('ability', e.player, 3, `${nameOf(e.uid)} used ${e.name}!`);
    case 'damage':
      if (e.why === 'poison') return tip('poison', owner(e.uid), 3, `Poison did 10 damage to ${nameOf(e.uid)}.`);
      if (e.why === 'burn') return tip('burn', owner(e.uid), 3, `The burn did 20 damage to ${nameOf(e.uid)}.`);
      if (e.weakness) return tip('weakness', owner(e.uid) === 0 ? 1 : 0, 6, `Weakness! Your attack did double damage to ${nameOf(e.uid)}.`);
      return null;
    case 'condition': return tip(e.condition, owner(e.uid) === 0 ? 1 : 0, 5, CONDITION_TIP[e.condition]);
    case 'recovered': return tip(`${e.condition}-over`, owner(e.uid), 4, `${nameOf(e.uid)} is not ${e.condition === 'asleep' ? 'Asleep' : e.condition === 'burned' ? 'Burned' : 'Paralyzed'} any more!`);
    case 'ko': return tip('ko', e.player === 0 ? 1 : 0, 8, `You knocked out ${e.name}! That earns you 1 Prize card.`);
    case 'prize': return e.left ? tip('prize', e.player, 7, `It goes in your hand. ${e.left} Prize card${e.left > 1 ? 's' : ''} to go!`) : null;
    default: return null;
  }
}

/** The single most useful tip for each player. One idea at a time. */
export function bestTips(events: GameEvent[], before: GameState): Tip[] {
  const best = new Map<PlayerId, Tip>();
  for (const e of events) {
    const t = tipFor(e, before);
    if (t && t.weight > (best.get(t.player)?.weight ?? 0)) best.set(t.player, t);
  }
  return [...best.values()];
}
