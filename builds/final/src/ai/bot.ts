// Players that only ever see `legalActions` and only ever move through `apply`.
// Used for solo play, for the Hint button and for the test simulations.

import { cardOf, getCard } from '../data';
import { actorOf, attackDamage, hpLeft, legalActions, missingEnergy, other, topOf } from '../rules/engine';
import { randomInt } from '../rules/rng';
import type { Action, GameState, PokemonCard, Slot } from '../rules/types';

export type Bot = (s: GameState, rng: { rng: number }) => Action;

/** Any legal move, but with less love for ending the turn so games go somewhere. */
export const randomBot: Bot = (s, rng) => {
  const all = legalActions(s);
  const busy = all.filter((a) => a.type !== 'endTurn' && a.type !== 'setupDone');
  const pool = busy.length && randomInt(rng, 5) > 0 ? busy : all;
  return pool[randomInt(rng, pool.length)];
};

const bestCost = (p: PokemonCard) => p.attacks.reduce((a, b) => ((b.damage ?? 0) >= (a.damage ?? 0) ? b : a)).cost;
/** How good a Pokemon would be as the Active right now. */
function fitness(slot: Slot, foe: Slot | null): number {
  const card = topOf(slot);
  const hits = card.attacks.filter((a) => !missingEnergy(slot, a.cost).length).map((a) => (foe ? attackDamage(slot, a, foe).amount : a.damage ?? 0));
  return Math.max(0, ...hits) * 2 + hpLeft(slot) / 2 + slot.energy.length * 8;
}

/** Every legal move with a score. Above 0 means it helps right now; ending the turn is always 0. */
export function rateMoves(s: GameState): { action: Action; score: number }[] {
  const p = actorOf(s);
  const me = s.players[p];
  const foe = s.players[other(p)].active;
  const slot = (uid: string) => [me.active, ...me.bench].find((x) => x?.uid === uid) as Slot;
  const cardIn = (uid: string) => getCard((me.hand.find((c) => c.uid === uid) ?? me.deck.find((c) => c.uid === uid))!.cardId);

  const canHit = (x: Slot | null) => x ? Math.max(0, ...topOf(x).attacks.filter((a) => !missingEnergy(x, a.cost).length).map((a) => (foe ? attackDamage(x, a, foe).amount : 0))) : 0;

  const score = (a: Action): number => {
    switch (a.type) {
      case 'draw': return 1000;
      case 'takePrize': return 100 - a.slot;
      case 'promote': return 100 + fitness(slot(a.to), foe);
      case 'setupDone': return 1;
      case 'ability': return 650 + (a.uid === me.active?.uid ? 30 : 0);
      case 'snipe': {
        const x = s.players[other(p)].bench.find((b) => b.uid === a.to)!;
        return 100 - hpLeft(x) / 10;
      }
      case 'playBasic': {
        const card = cardIn(a.uid) as PokemonCard;
        const full = me.bench.length >= 4 ? -200 : 0;
        const evolves = card.attacks.length === 1 ? 20 : 0;
        return 700 + full + (me.active ? evolves : card.hp);
      }
      case 'evolve': return 800 + slot(a.to).energy.length * 10 + (a.to === me.active?.uid ? 5 : 0);
      case 'attach': {
        const x = slot(a.to);
        const energy = cardIn(a.uid);
        const type = energy.category === 'Energy' ? energy.types[0] : 'Colorless';
        // Think ahead: count what the evolved form in hand would like, too.
        const later = me.hand.map(cardOf).find((c): c is PokemonCard => c.category === 'Pokemon' && c.evolveFrom === topOf(x).name);
        const need = missingEnergy(x, bestCost(later ?? topOf(x)));
        const useful = need.includes(type) ? 60 : need.includes('Colorless') ? 40 : -60;
        return 600 + useful + (x === me.active ? 25 : 0) + x.energy.length * 6 + topOf(x).hp / 20;
      }
      case 'trainer': {
        const card = cardIn(a.uid);
        if (card.category !== 'Trainer') return 0;
        const fx = card.script;
        if (fx.kind === 'heal') return slot(a.to!).damage >= fx.amount ? 500 + slot(a.to!).damage / 10 + (a.to === me.active?.uid ? 20 : 0) : -1;
        if (fx.kind === 'search') {
          if (fx.find === 'basic') return me.bench.length < 3 ? 750 : -1;
          if (fx.find === 'energy') return me.hand.some((c) => cardOf(c).category === 'Energy') ? -1 : 740;
          return wantedEvolution(s) ? 745 : -1;
        }
        if (me.deck.length < 10) return -1;
        if (fx.kind === 'draw') return me.hand.length <= 6 ? 730 : 300;
        if (fx.kind === 'refresh') return me.hand.length <= 3 ? 400 : -1;
        return canHit(slot(a.to!)) > canHit(me.active) + 20 ? 450 + fitness(slot(a.to!), foe) / 10 : -1;
      }
      case 'retreat': {
        const x = slot(a.to);
        const doomed = hpLeft(me.active!) <= 30 && hpLeft(x) > 60;
        return canHit(x) > canHit(me.active) + 20 || (doomed && canHit(x) >= canHit(me.active) && canHit(x) > 0) ? 350 + fitness(x, foe) / 10 : -1;
      }
      case 'attack': {
        const attack = topOf(me.active!).attacks[a.index];
        const dmg = foe ? attackDamage(me.active!, attack, foe).amount : 0;
        const kills = foe && dmg >= hpLeft(foe);
        const perk = (attack.script ?? []).reduce((n, fx) => n + (fx.kind === 'condition' ? (kills ? 0 : fx.coin ? 12 : 22) : fx.kind === 'draw' ? (me.deck.length > 12 ? 8 * fx.count : -30)
          : fx.kind === 'healSelf' ? Math.min(me.active!.damage, fx.amount) : -10), 0);
        return 100 + Math.min(dmg, foe ? hpLeft(foe) : dmg) + perk + (kills ? 60 : 0);
      }
      case 'endTurn': return 0;
      case 'choose': {
        if (a.uid === null) return 0;
        const card = cardIn(a.uid);
        if (card.category === 'Pokemon') return card.name === wantedEvolution(s) ? 200 : 100 + (card.attacks.length === 1 ? 20 : 0) - me.hand.filter((c) => c.cardId === card.id).length * 30;
        if (card.category === 'Energy') return 100 + (me.active && missingEnergy(me.active, bestCost(topOf(me.active))).includes(card.types[0]) ? 50 : 0);
        return 1;
      }
    }
  };
  return legalActions(s).map((action) => ({ action, score: score(action) }));
}
/** A sensible beginner: build up, heal, evolve, then hit as hard as possible. */
export const smartBot: Bot = (s) => rateMoves(s).reduce((best, m) => (m.score > best.score ? m : best)).action;

/** The name of an evolution card in the deck that fits something in play and is not already in hand. */
function wantedEvolution(s: GameState): string | null {
  const me = s.players[actorOf(s)];
  const inHand = new Set(me.hand.map((c) => cardOf(c).name));
  const inPlay = [me.active, ...me.bench].flatMap((x) => (x ? [topOf(x)] : [])).sort((a, b) => b.hp - a.hp);
  for (const p of inPlay) {
    const next = me.deck.map(cardOf).find((c) => c.category === 'Pokemon' && c.evolveFrom === p.name);
    if (next && !inHand.has(next.name)) return next.name;
  }
  return null;
}

export type Difficulty = 'easy' | 'normal' | 'hard';

/** Limits only the computer's choices. Cards, coin flips and the coach stay the same. */
export function computerMove(s: GameState, level: Difficulty): Action {
  if (level === 'hard') return smartBot(s, { rng: 1 });
  const moves = rateMoves(s);
  // Only narrow optional plays. Keep setup, knockouts, searches and prizes intact.
  if (moves.some(m => m.action.type === 'endTurn')) {
    const round = Math.ceil(s.turn / 2);
    for (const move of moves) {
      const a = move.action;
      if (a.type === 'ability' || (a.type === 'trainer' && (level === 'easy' || round % 2 === 1)))
        move.score = -1;
      if (level === 'normal' && a.type === 'attach' && s.used.energy) move.score = -1;
      if (level === 'normal' && a.type === 'attack' && round % 3 === 0) move.score = -1;
      if (level === 'easy') {
        if (a.type === 'attach' && round % 2 === 0) move.score = -1;
        if (a.type === 'attack') move.score = round % 2 === 0 ? -1 : 100 - a.index;
      }
    }
  }
  return moves.reduce((best, m) => m.score > best.score ? m : best).action;
}
