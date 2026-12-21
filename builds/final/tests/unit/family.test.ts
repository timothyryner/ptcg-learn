import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { smartBot, randomBot } from '../../src/ai/bot';
import { CARDS, DECKS, deckById, expandDeck } from '../../src/data';
import { removePack, usePack } from '../../src/data/family';
import { quickMatch } from '../../src/learn/quick';
import { actorOf, apply, createGame, hpLeft, legalActions, topOf } from '../../src/rules/engine';
import { auditWinner, checkInvariants, checkTransition } from '../../src/rules/invariants';
import type { Action, GameState, PlayerId } from '../../src/rules/types';
import { TEST_PACK } from '../pack';

beforeAll(() => expect(usePack(TEST_PACK)).toBeNull());
afterAll(removePack);

/** A match with both test cards Active, their owner holding two Energy, and `bench` Pokemon waiting on the far side. */
function ready(current: PlayerId, bench = 2) {
  let { state: s } = quickMatch(3, ['A', 'B'], ['our-knights', 'our-dinos']);
  s = structuredClone(s);
  s.turn = 5; s.current = current; s.phase = 'main';
  s.players.forEach((p, i) => {
    const pool = [...p.hand, ...p.deck, ...p.bench.flatMap((x) => [...x.stack, ...x.energy])];
    const take = (id: string) => pool.splice(pool.findIndex((c) => c.cardId === id), 1)[0];
    const fuel = i ? 'our-fighting' : 'our-metal';
    p.bench = Array.from({ length: i === current ? 0 : bench }, () => { const c = take('learn1-16'); return { uid: c.uid, stack: [c], energy: [], damage: 0, poisoned: false, burned: false, rotated: null, enteredTurn: 0, evolvedTurn: -1 }; });
    p.active!.energy = [take(fuel), take(fuel), take(fuel)];
    p.hand = [take(fuel), take(fuel)];
    p.deck = pool;
  });
  expect(checkInvariants(s)).toEqual([]);
  return s;
}
function play(s: GameState, a: Action) {
  const r = apply(s, actorOf(s), a);
  if (!r.ok) throw new Error(r.rejection.message);
  expect([...checkInvariants(r.state), ...checkTransition(s, a, r.state, r.events)]).toEqual([]);
  return r;
}
const attach = (s: GameState): Action => ({ type: 'attach', uid: s.players[actorOf(s)].hand[0].uid, to: s.players[actorOf(s)].active!.uid });

describe('family cards', () => {
  it('start out front for both players', () => {
    for (let seed = 1; seed < 20; seed++) expect(quickMatch(seed, ['A', 'B'], ['our-knights', 'our-dinos']).state.players.map((p) => topOf(p.active!).name)).toEqual(['Test Knight', 'Test Dino']);
  });
  it('the extra-Energy Ability allows exactly 2 attachments', () => {
    let s = ready(0);
    s = play(s, attach(s)).state;
    const second = play(s, attach(s));
    expect(second.events.some((e) => e.type === 'ability')).toBe(true);
    expect(second.state.players[0].active!.energy.length).toBe(5);
  });
  it('the splash attack asks which Benched Pokemon to hit', () => {
    const s = ready(0);
    const hit = play(s, { type: 'attack', index: 1 }).state;
    expect(hit.pending[0]).toMatchObject({ kind: 'snipe', player: 0 });
    const target = hit.players[1].bench[1].uid;
    const after = play(hit, { type: 'snipe', to: target }).state;
    expect(after.players[1].bench[1].damage).toBe(30);
    expect(after.players[1].active!.damage).toBe(120);
    expect(after.current).toBe(1);
  });
  it('with one Benched Pokemon it just hits it', () => {
    const after = play(ready(0, 1), { type: 'attack', index: 1 }).state;
    expect(after.players[1].bench[0].damage).toBe(30);
    expect(after.current).toBe(1);
  });
  it('a splash that knocks out two with 1 Prize left still ends the game', () => {
    let s = ready(0, 1);
    s.players[0].hand.push(...(s.players[0].prizes.slice(1) as NonNullable<GameState['players'][0]['prizes'][0]>[]));
    s.players[0].prizes = s.players[0].prizes.map((c, i) => (i ? null : c));
    s.players[1].active!.damage = 130;
    s.players[1].bench[0].damage = 50;
    s = structuredClone(s);
    const r = apply(s, 0, { type: 'attack', index: 1 });
    if (!r.ok) throw new Error(r.rejection.message);
    let after = r.state;
    while (after.phase !== 'over') after = (() => { const x = apply(after, actorOf(after), legalActions(after)[0]); if (!x.ok) throw new Error(x.rejection.message); return x.state; })();
    expect(after.winner).toBe(0);
  });
  it('flexing powers up the big attack and blocks 30 next turn only', () => {
    let s = ready(1);
    s = play(s, { type: 'ability', uid: s.players[1].active!.uid }).state;
    expect(legalActions(s).some((a) => a.type === 'ability')).toBe(false);
    s = play(s, { type: 'attack', index: 1 }).state;
    expect(hpLeft(s.players[0].active!)).toBe(160 - 120);
    s = play(s, { type: 'draw' }).state;
    s = play(s, { type: 'attack', index: 0 }).state;
    expect(s.players[1].active!.damage).toBe(60 - 30);
    expect(s.players[1].active!.shield).toBeUndefined();
  });
  it('whole games of family and ordinary decks stay legal and finish', () => {
    const others = DECKS.filter((d) => !d.id.startsWith('our-')).map((d) => d.id);
    for (let seed = 0; seed < 300; seed++) {
      const pair = [['our-knights', 'our-dinos'], ['our-dinos', others[seed % others.length]], [others[seed % others.length], 'our-knights']][seed % 3];
      const rng = { rng: seed + 1 };
      let { state: s } = createGame({ seed, decks: [expandDeck(deckById(pair[0])), expandDeck(deckById(pair[1]))], prizes: 3 });
      for (let n = 0; s.phase !== 'over'; n++) {
        expect(n).toBeLessThan(2000);
        s = play(s, (seed % 2 ? randomBot : smartBot)(s, rng)).state;
      }
      expect(auditWinner(s)).toEqual([]);
    }
  });
  it('turns away files that are not card packs, and leaves the game as it was', () => {
    const before = CARDS.length;
    for (const bad of [null, {}, { ...TEST_PACK, cards: [{ ...TEST_PACK.cards[0], id: 'learn1-1' }] }, { ...TEST_PACK, cards: [{ ...TEST_PACK.cards[0], picture: 'https://example.com/a.png' }] }])
      expect(usePack(bad)).toMatch(/does not hold/);
    expect(CARDS.length).toBe(before);
  });
});
