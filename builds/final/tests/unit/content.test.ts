import { describe, expect, it } from 'vitest';
import { CARDS, DECKS, deckProblems, expandDeck, getCard } from '../../src/data';
import { coachLine, hint } from '../../src/learn/coach';
import { bestTips } from '../../src/learn/tips';
import { actorOf, apply, createGame, legalActions } from '../../src/rules/engine';
import { checkInvariants } from '../../src/rules/invariants';
import { REJECT } from '../../src/rules/messages';
import { smartBot } from '../../src/ai/bot';
import { hasArt } from '../../src/ui/art';
import { table } from '../table';

describe('cards', () => {
  it('have unique ids, names and a picture each', () => {
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(CARDS.length);
    expect(new Set(CARDS.map((c) => c.name)).size).toBe(CARDS.length);
    expect(CARDS.filter((c) => !hasArt(c.name))).toEqual([]);
  });
  it('evolutions point at real cards one stage lower', () => {
    for (const c of CARDS) if (c.category === 'Pokemon' && c.evolveFrom) {
      const from = CARDS.find((x) => x.name === c.evolveFrom);
      expect(from?.category === 'Pokemon' && from.stage).toBe(c.stage === 'Stage1' ? 'Basic' : 'Stage1');
    }
  });
  it('starter decks are legal, and the names written in them match the ids', () => {
    for (const d of DECKS) {
      expect(deckProblems(expandDeck(d))).toEqual([]);
      for (const c of d.cards) expect(getCard(c.id).name).toBe(c.name);
      const energy = new Set(d.cards.map((c) => getCard(c.id)).flatMap((c) => (c.category === 'Energy' ? c.types : [])));
      for (const c of d.cards) { const k = getCard(c.id); if (k.category === 'Pokemon') for (const a of k.attacks) for (const t of a.cost) if (t !== 'Colorless') expect(energy.has(t)).toBe(true); }
    }
  });
  it('no single card towers over the others of its stage', () => {
    for (const stage of ['Basic', 'Stage1', 'Stage2'] as const) {
      const power = CARDS.flatMap((c) => (c.category === 'Pokemon' && c.stage === stage ? [c.hp + Math.max(...c.attacks.map((a) => a.damage ?? 0))] : []));
      expect(Math.max(...power) / Math.min(...power)).toBeLessThan(1.7);
    }
  });
});

describe('words', () => {
  it('every refusal is short and plain', () => {
    for (const m of Object.values(REJECT)) {
      const text = typeof m === 'string' ? m : m('Budbun');
      expect(text.length).toBeLessThanOrEqual(80);
      expect(text).not.toMatch(/invalid|error|illegal|undefined/i);
    }
  });
  it('the coach and Hint always have something to say, all game long, and hints are legal', () => {
    for (let seed = 1; seed <= 48; seed++) {
      let { state: s } = createGame({ seed, decks: [expandDeck(DECKS[seed % 4]), expandDeck(DECKS[(seed >> 2) % 4])], prizes: 3 });
      while (s.phase !== 'over') {
        const p = actorOf(s);
        for (const q of [0, 1] as const) expect(coachLine(s, q, q === 1).length).toBeGreaterThan(5);
        expect(hint(s).text).toMatch(/^Try this: .+\.$/);
        expect(hint(s).glow.length).toBeGreaterThan(0);
        const r = apply(s, p, smartBot(s, { rng: 1 }));
        if (!r.ok) throw new Error(r.rejection.message);
        for (const t of bestTips(r.events, s)) { expect(t.text).not.toMatch(/undefined|NaN/); expect(t.text.length).toBeLessThan(110); }
        s = r.state;
      }
    }
  });
});

describe('the invariant checker itself catches damage', () => {
  const broken = (f: (s: ReturnType<typeof table>) => void) => { const s = table({ bench: [{ name: 'Budbun' }] }, {}); f(s); return checkInvariants(s).join(); };
  it.each<[string, (s: ReturnType<typeof table>) => void, RegExp]>([
    ['a lost card', (s) => { s.players[0].deck.pop(); }, /59 cards/],
    ['a copied card', (s) => { s.players[0].hand.push(s.players[0].deck[0]); }, /two places/],
    ['a swapped card', (s) => { const [a, b] = s.players; const c = a.deck.pop()!; a.deck.push(b.deck.pop()!); b.deck.push(c); }, /other player's/],
    ['a sick Bench', (s) => { s.players[0].bench[0].poisoned = true; }, /Special Condition/],
    ['too much damage', (s) => { s.players[0].active!.damage = 999; }, /damage/],
    ['a missing Active', (s) => { s.players[0].bench.push(s.players[0].active!); s.players[0].active = null; }, /no Active/],
  ])('%s', (_, f, want) => expect(broken(f)).toMatch(want));
});

it('a match survives being saved and loaded at any point', () => {
  let { state: s } = createGame({ seed: 77, decks: [expandDeck(DECKS[0]), expandDeck(DECKS[1])], prizes: 3 });
  let copy = s;
  while (s.phase !== 'over') {
    copy = JSON.parse(JSON.stringify(copy));
    expect(legalActions(copy)).toEqual(legalActions(s));
    const a = smartBot(s, { rng: 1 });
    const x = apply(s, actorOf(s), a), y = apply(copy, actorOf(copy), a);
    expect(y.state).toEqual(x.state);
    s = x.state; copy = y.state;
  }
});
