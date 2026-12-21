import { describe, expect, it } from 'vitest';
import { rateMoves, smartBot } from '../../src/ai/bot';
import { DECKS, expandDeck } from '../../src/data';
import { coachLine } from '../../src/learn/coach';
import { cautionFor, choices, narrate, turnSteps } from '../../src/learn/guide';
import { actorOf, apply, createGame } from '../../src/rules/engine';
import type { GameState } from '../../src/rules/types';
import { hand, mon, table } from '../table';

/** Every position of some whole matches, across all four decks. */
function* positions(games: number): Generator<GameState> {
  for (let seed = 1; seed <= games; seed++) {
    const d = [DECKS[seed % 4], DECKS[(seed >> 2) % 4]];
    let { state } = createGame({ seed, decks: [expandDeck(d[0]), expandDeck(d[1])], prizes: seed % 2 ? 3 : 6 });
    while (state.phase !== 'over') {
      yield state;
      const r = apply(state, actorOf(state), smartBot(state, { rng: 1 }));
      if (!r.ok) throw new Error(r.rejection.message);
      state = r.state;
    }
  }
}

describe('the walkthrough, checked on every turn of whole matches', () => {
  it('never says End turn while something useful is left, never warns against its own advice, and always has words that fit', () => {
    let seen = 0;
    for (const s of positions(60)) {
      seen++;
      const p = actorOf(s);
      const useful = rateMoves(s).some((m) => m.score > 0 && m.action.type !== 'setupDone');
      const move = smartBot(s, { rng: 1 });
      for (const guide of [true, false]) {
        const line = coachLine(s, p, guide);
        if (useful) expect(line).not.toMatch(/End turn/);
        expect(line.length).toBeGreaterThan(5);
        expect(line.length, line).toBeLessThan(150);
        expect(line).not.toMatch(/undefined|null|NaN/);
      }
      expect(cautionFor(s, move), `${JSON.stringify(move)} seed ${s.seed} turn ${s.turn}`).toBeNull();
      const say = narrate(s, move);
      expect(say.length, say).toBeLessThan(125);
      expect(say).not.toMatch(/undefined|null|NaN/);
      const list = choices(s);
      expect(list.filter((c) => c.rating === 'best').length, JSON.stringify([s.phase, s.pending, rateMoves(s), list])).toBe(1);
      expect(list.every((c) => c.title && c.why.length > 5)).toBe(true);
      if (s.phase === 'main' && !s.pending.length) for (const k of ['bench', 'evolve', 'trainer', 'energy', 'attack', 'retreat', 'end']) expect(list.some((c) => c.kind === k)).toBe(true);
      if (s.phase !== 'setup' && move.type !== 'promote') expect(turnSteps(s).filter((x) => x.state === 'now')).toHaveLength(1);
    }
    expect(seen).toBeGreaterThan(3000);
  });
});

describe('are you sure?', () => {
  it('ending early lists what is left', () => {
    const c = cautionFor(table({ hand: ['Lightning Energy', 'Budbun', 'Helpful Teacher'] }, {}), { type: 'endTurn' })!;
    expect(c.missing.map((m) => m.title).join()).toMatch(/Budbun.*|Helpful Teacher/);
    expect(c.missing).toHaveLength(3);
  });
  it('says nothing when there is nothing left to do', () => {
    expect(cautionFor(table({}, {}), { type: 'endTurn' })).toBeNull();
  });
  it('Energy on the Bench when the Active could have attacked with it', () => {
    const s = table({ active: { name: 'Joltoad' }, bench: [{ name: 'Fizzfinch' }], hand: ['Lightning Energy'] }, {});
    const uid = hand(s, 0, 'Lightning Energy');
    expect(cautionFor(s, { type: 'attach', uid, to: mon(s, 0, 0) })!.missing[0].title).toBe('Attach Lightning Energy to Joltoad');
    expect(cautionFor(s, { type: 'attach', uid, to: mon(s, 0, -1) })).toBeNull();
  });
  it('leaving a good fight, wasting a small heal, and shuffling away a good hand', () => {
    const s = table({ active: { name: 'Mosshell', energy: ['Grass', 'Grass'], damage: 10 }, bench: [{ name: 'Budbun' }], hand: ['Snack Berry', 'Fresh Start', 'Hedgehare', 'Growth Album', 'Friend Finder'] }, {});
    expect(cautionFor(s, { type: 'retreat', to: mon(s, 0, 0) })!.missing[0].title).toContain('Attack with');
    expect(cautionFor(s, { type: 'trainer', uid: hand(s, 0, 'Snack Berry'), to: mon(s, 0, -1) })!.text).toContain('only lost 10');
    expect(cautionFor(s, { type: 'trainer', uid: hand(s, 0, 'Fresh Start') })!.text).toContain('shuffles away');
  });
  it('the weaker attack when the other one knocks out, but never the winning one', () => {
    const s = table({ active: { name: 'Mosshell', energy: ['Grass', 'Grass'] }, hand: ['Budbun'] }, { active: { name: 'Kettlecrab', damage: 50 }, bench: [{ name: 'Puddlepup' }] });
    expect(cautionFor(s, { type: 'attack', index: 0 })!.missing[0].title).toContain('Shell Bump');
    const last = table({ prizes: 1, active: { name: 'Mosshell', energy: ['Grass', 'Grass'] }, hand: ['Budbun'] }, { active: { name: 'Kettlecrab', damage: 50 } });
    expect(cautionFor(last, { type: 'attack', index: 1 })).toBeNull();
  });
});
