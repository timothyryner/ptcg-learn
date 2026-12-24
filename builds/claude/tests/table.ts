// Sets up any situation by hand, while keeping every one of the 120 cards accounted for.
import { cardByName, cardOf, DECKS, expandDeck } from '../src/data';
import { apply, createGame } from '../src/rules/engine';
import { checkInvariants, checkTransition } from '../src/rules/invariants';
import type { Action, CardInstance, GameEvent, GameState, PlayerId, RejectCode, Slot } from '../src/rules/types';

export interface MonSpec { name: string; energy?: string[]; damage?: number; entered?: number; evolved?: number; cond?: Partial<Pick<Slot, 'poisoned' | 'burned' | 'rotated'>> }
export interface SeatSpec { active?: MonSpec; bench?: MonSpec[]; hand?: string[]; prizes?: number; deckSize?: number }
const LINES: Record<string, string[]> = { Hedgehare: ['Budbun'], Briarhart: ['Budbun', 'Hedgehare'], Stormcrest: ['Fizzfinch'], Blazebruin: ['Cindercub'], Volcagrizz: ['Cindercub', 'Blazebruin'], Tidehound: ['Puddlepup'] };

/** Player 0 always has Thunder Garden and player 1 Steam Springs. */
export function table(a: SeatSpec, b: SeatSpec, o: { turn?: number; current?: PlayerId; phase?: 'draw' | 'main'; prizeCount?: number; seed?: number } = {}): GameState {
  const { state: s } = createGame({ seed: o.seed ?? 1, decks: [expandDeck(DECKS[0]), expandDeck(DECKS[1])], first: 0, prizes: o.prizeCount ?? 6 });
  s.turn = o.turn ?? 5; s.current = o.current ?? 0; s.phase = o.phase ?? 'main';
  [a, b].forEach((spec, i) => {
    const p = s.players[i];
    const pool: CardInstance[] = [...p.deck, ...p.hand];
    p.hand = [];
    const take = (name: string) => {
      const at = pool.findIndex((c) => c.cardId === cardByName(name).id);
      if (at < 0) throw new Error(`no ${name} left in deck ${i}`);
      return pool.splice(at, 1)[0];
    };
    const mon = (m: MonSpec): Slot => {
      const stack = [...(LINES[m.name] ?? []), m.name].map(take);
      return { uid: stack[0].uid, stack, energy: (m.energy ?? []).map((e) => take(`${e} Energy`)), damage: m.damage ?? 0, poisoned: false, burned: false, rotated: null, enteredTurn: m.entered ?? 0, evolvedTurn: m.evolved ?? -1, ...m.cond };
    };
    p.active = mon(spec.active ?? { name: i ? 'Snoozeal' : 'Joltoad' });
    p.bench = (spec.bench ?? []).map(mon);
    p.hand = (spec.hand ?? []).map(take);
    const left = spec.prizes ?? s.prizeCount;
    p.prizes = Array.from({ length: s.prizeCount }, (_, n) => (n < left ? pool.shift()! : null));
    p.deck = spec.deckSize === undefined ? pool : pool.splice(0, spec.deckSize);
    p.discard = spec.deckSize === undefined ? [] : pool;
  });
  const bad = checkInvariants(s);
  if (bad.length) throw new Error(bad.join('; '));
  return s;
}
/** uid of a card in hand, or of a Pokemon in play, by name. */
export const hand = (s: GameState, p: PlayerId, name: string) => s.players[p].hand.find((c) => cardOf(c).name === name)!.uid;
export const mon = (s: GameState, p: PlayerId, i: number) => (i < 0 ? s.players[p].active! : s.players[p].bench[i]).uid;

/** Make a legal move and audit it. */
export function yes(s: GameState, p: PlayerId, a: Action): { s: GameState; ev: GameEvent[] } {
  const frozen = JSON.stringify(s);
  const r = apply(s, p, a);
  if (!r.ok) throw new Error(`refused: ${r.rejection.message}`);
  const bad = [...checkInvariants(r.state), ...checkTransition(s, a, r.state, r.events)];
  if (JSON.stringify(s) !== frozen) bad.push('the input state was changed');
  if (bad.length) throw new Error(bad.join('; '));
  return { s: r.state, ev: r.events };
}
/** Try an illegal move; returns the reason and proves nothing moved. */
export function nope(s: GameState, p: PlayerId, a: Action): RejectCode {
  const frozen = JSON.stringify(s);
  const r = apply(s, p, a);
  if (r.ok) throw new Error(`should have been refused: ${JSON.stringify(a)}`);
  if (r.state !== s || JSON.stringify(s) !== frozen) throw new Error('a refused move changed the match');
  return r.rejection.code;
}
/** Find a seed whose next coins fall the given way. */
export function withCoins(s: GameState, heads: boolean[], flip: (s: GameState) => boolean): GameState {
  for (let rng = 1; rng < 10000; rng++) {
    const probe = { ...s, rng };
    if (heads.every((h) => flip(probe) === h)) return { ...s, rng };
  }
  throw new Error('no such coins');
}
