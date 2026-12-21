import { describe, expect, it } from 'vitest';
import { cardOf, DECKS, expandDeck } from '../../src/data';
import { actorOf, apply, createGame, hpLeft, legalActions, topOf } from '../../src/rules/engine';
import { flipCoin } from '../../src/rules/rng';
import type { GameEvent, GameState } from '../../src/rules/types';
import { hand, mon, nope, table, withCoins, yes } from '../table';

const kinds = (ev: GameEvent[]) => ev.map((e) => e.type);
const names = (s: GameState, p: 0 | 1) => s.players[p].hand.map((c) => cardOf(c).name);

describe('setting up', () => {
  const fresh = (seed = 3) => createGame({ seed, decks: [expandDeck(DECKS[0]), expandDeck(DECKS[1])], first: 0 });
  it('deals 7 cards with a Basic in them, for every seed', () => {
    let redeals = 0;
    for (let seed = 0; seed < 400; seed++) {
      const { state, events } = createGame({ seed, decks: [expandDeck(DECKS[0]), expandDeck(DECKS[1])] });
      redeals += events.filter((e) => e.type === 'mulligan').length;
      for (const p of [0, 1] as const) {
        const extra = events.find((e) => e.type === 'mulliganDraw' && e.player === p);
        expect(state.players[p].hand.length).toBe(7 + (extra?.type === 'mulliganDraw' ? extra.count : 0));
        expect(state.players[p].hand.some((c) => { const k = cardOf(c); return k.category === 'Pokemon' && k.stage === 'Basic'; })).toBe(true);
      }
    }
    expect(redeals).toBeGreaterThan(0);
  });
  it('the same seed always deals the same match', () => expect(fresh(9)).toEqual(fresh(9)));
  it('needs an Active before Ready, takes only Basics, then sets Prizes and starts turn 1', () => {
    let { state: s } = fresh();
    expect(nope(s, 0, { type: 'setupDone' })).toBe('setup-need-active');
    expect(nope(s, 1, { type: 'setupDone' })).toBe('not-your-turn');
    for (const c of s.players[0].hand) { const k = cardOf(c); if (k.category !== 'Pokemon' || k.stage !== 'Basic') expect(nope(s, 0, { type: 'playBasic', uid: c.uid })).toBe('setup-only-basic'); }
    for (const p of [0, 1] as const) {
      s = yes(s, p, legalActions(s)[0]).s;
      expect(s.players[p].active).not.toBeNull();
      s = yes(s, p, { type: 'setupDone' }).s;
    }
    expect([s.phase, s.turn, s.current]).toEqual(['draw', 1, 0]);
    expect(s.players.map((p) => p.prizes.length)).toEqual([6, 6]);
  });
  it('refuses decks that are not legal', () => {
    const d = expandDeck(DECKS[0]);
    expect(() => createGame({ seed: 1, decks: [d.slice(1), d] })).toThrow(/60 cards/);
    expect(() => createGame({ seed: 1, decks: [Array(60).fill(DECKS[0].cards[0].id), d] })).toThrow(/4 copies/);
    expect(() => createGame({ seed: 1, decks: [d, d], prizes: 0 })).toThrow(/Prizes/);
  });
});

describe('draw', () => {
  it('takes exactly 1 card, once', () => {
    const s = table({}, {}, { phase: 'draw' });
    const top = s.players[0].deck[0].uid;
    const r = yes(s, 0, { type: 'draw' });
    expect(r.s.players[0].hand.map((c) => c.uid)).toEqual([top]);
    expect(nope(r.s, 0, { type: 'draw' })).toBe('already-drew');
  });
  it('comes before everything else', () => {
    const s = table({ hand: ['Budbun'] }, {}, { phase: 'draw' });
    expect(nope(s, 0, { type: 'playBasic', uid: hand(s, 0, 'Budbun') })).toBe('draw-first');
    expect(nope(s, 0, { type: 'endTurn' })).toBe('draw-first');
  });
  it('an empty deck at the start of a turn loses the game', () => {
    const { s, ev } = yes(table({}, { deckSize: 0 }), 0, { type: 'endTurn' });
    expect([s.phase, s.winner, s.winReason]).toEqual(['over', 0, 'deck-out']);
    expect(kinds(ev)).toContain('win');
    expect(legalActions(s)).toEqual([]);
    expect(nope(s, 0, { type: 'endTurn' })).toBe('game-over');
  });
  it('the last card can still be drawn', () => {
    const { s } = yes(table({}, { deckSize: 1 }), 0, { type: 'endTurn' });
    expect(yes(s, 1, { type: 'draw' }).s.phase).toBe('main');
  });
});

describe('attach', () => {
  it('1 Energy each turn, to Active or Bench', () => {
    const s = table({ bench: [{ name: 'Budbun' }], hand: ['Grass Energy', 'Grass Energy'] }, {});
    const r = yes(s, 0, { type: 'attach', uid: hand(s, 0, 'Grass Energy'), to: mon(s, 0, 0) });
    expect(r.s.players[0].bench[0].energy).toHaveLength(1);
    expect(nope(r.s, 0, { type: 'attach', uid: hand(r.s, 0, 'Grass Energy'), to: mon(s, 0, -1) })).toBe('one-energy');
  });
  it('only your own Pokemon, only Energy, only from your hand', () => {
    const s = table({ hand: ['Grass Energy', 'Snack Berry'] }, { hand: ['Fire Energy'] });
    expect(nope(s, 0, { type: 'attach', uid: hand(s, 0, 'Grass Energy'), to: mon(s, 1, -1) })).toBe('not-your-pokemon');
    expect(nope(s, 0, { type: 'attach', uid: hand(s, 0, 'Grass Energy'), to: 'none' })).toBe('energy-needs-pokemon');
    expect(nope(s, 0, { type: 'attach', uid: hand(s, 0, 'Snack Berry'), to: mon(s, 0, -1) })).toBe('wrong-card');
    expect(nope(s, 0, { type: 'attach', uid: hand(s, 1, 'Fire Energy'), to: mon(s, 0, -1) })).toBe('not-in-hand');
  });
  it('is allowed again next turn', () => {
    let s = table({ hand: ['Grass Energy', 'Grass Energy'] }, {});
    s = yes(s, 0, { type: 'attach', uid: hand(s, 0, 'Grass Energy'), to: mon(s, 0, -1) }).s;
    s = yes(s, 0, { type: 'endTurn' }).s; s = yes(s, 1, { type: 'draw' }).s; s = yes(s, 1, { type: 'endTurn' }).s; s = yes(s, 0, { type: 'draw' }).s;
    expect(yes(s, 0, { type: 'attach', uid: hand(s, 0, 'Grass Energy'), to: mon(s, 0, -1) }).s.players[0].active!.energy).toHaveLength(2);
  });
});

describe('playing Pokemon', () => {
  it('Basics go to the Bench, up to 5', () => {
    const s = table({ bench: [{ name: 'Budbun' }, { name: 'Budbun' }, { name: 'Fizzfinch' }, { name: 'Fizzfinch' }], hand: ['Cloudlamb', 'Dizzymoth'] }, {});
    const r = yes(s, 0, { type: 'playBasic', uid: hand(s, 0, 'Cloudlamb') });
    expect(r.s.players[0].bench).toHaveLength(5);
    expect(nope(r.s, 0, { type: 'playBasic', uid: hand(r.s, 0, 'Dizzymoth') })).toBe('bench-full');
  });
  it('Evolution cards cannot be played on their own', () => {
    const s = table({ hand: ['Hedgehare'] }, {});
    expect(nope(s, 0, { type: 'playBasic', uid: hand(s, 0, 'Hedgehare') })).toBe('evolution-needs-base');
  });
});

describe('evolve', () => {
  it('keeps Energy and damage, and cures every Special Condition', () => {
    const s = table({ active: { name: 'Budbun', energy: ['Grass'], damage: 40, cond: { poisoned: true, burned: true, rotated: 'asleep' } }, hand: ['Hedgehare'] }, {});
    const me = yes(s, 0, { type: 'evolve', uid: hand(s, 0, 'Hedgehare'), to: mon(s, 0, -1) }).s.players[0].active!;
    expect(topOf(me).name).toBe('Hedgehare');
    expect([me.damage, hpLeft(me), me.energy.length]).toEqual([40, 60, 1]);
    expect([me.poisoned, me.burned, me.rotated]).toEqual([false, false, null]);
  });
  it('not on a first turn, not the turn it came out, not twice in a turn, and only onto the right Pokemon', () => {
    const early = table({ active: { name: 'Budbun' }, hand: ['Hedgehare'] }, {}, { turn: 1 });
    expect(nope(early, 0, { type: 'evolve', uid: hand(early, 0, 'Hedgehare'), to: mon(early, 0, -1) })).toBe('evolve-first-turn');
    let s = table({ active: { name: 'Budbun' }, bench: [{ name: 'Budbun', entered: 5 }, { name: 'Mosshell' }], hand: ['Hedgehare', 'Briarhart'] }, {});
    const card = hand(s, 0, 'Hedgehare');
    expect(nope(s, 0, { type: 'evolve', uid: card, to: mon(s, 0, 0) })).toBe('evolve-too-new');
    expect(nope(s, 0, { type: 'evolve', uid: card, to: mon(s, 0, 1) })).toBe('evolve-mismatch');
    expect(nope(s, 0, { type: 'evolve', uid: card, to: mon(s, 1, -1) })).toBe('not-your-pokemon');
    expect(nope(s, 0, { type: 'evolve', uid: hand(s, 0, 'Briarhart'), to: mon(s, 0, -1) })).toBe('evolve-mismatch');
    s = yes(s, 0, { type: 'evolve', uid: card, to: mon(s, 0, -1) }).s;
    expect(nope(s, 0, { type: 'evolve', uid: hand(s, 0, 'Briarhart'), to: mon(s, 0, -1) })).toBe('evolve-too-new');
  });
});

describe('attack', () => {
  it('needs the right Energy; Colorless takes anything; Energy stays attached', () => {
    const s = table({ active: { name: 'Mosshell', energy: ['Lightning', 'Lightning'] } }, {});
    expect(nope(s, 0, { type: 'attack', index: 1 })).toBe('attack-cost');
    const t = table({ active: { name: 'Mosshell', energy: ['Grass', 'Lightning'] } }, { active: { name: 'Kettlecrab' } });
    const r = yes(t, 0, { type: 'attack', index: 1 });
    expect(r.s.players[1].active!.damage).toBe(40);
    expect(r.s.players[0].active!.energy).toHaveLength(2);
    expect([r.s.current, r.s.phase]).toEqual([1, 'draw']);
  });
  it('the refusal says what is missing', () => {
    const s = table({ active: { name: 'Briarhart' } }, {});
    const r = apply(s, 0, { type: 'attack', index: 1 });
    expect(!r.ok && r.rejection.message).toBe('That attack needs 2 more Grass Energy and 1 more Energy of any kind.');
  });
  it('not on turn 1, and not with an attack it does not know', () => {
    expect(nope(table({ active: { name: 'Joltoad', energy: ['Lightning'] } }, {}, { turn: 1 }), 0, { type: 'attack', index: 0 })).toBe('attack-first-turn');
    expect(nope(table({}, {}), 0, { type: 'attack', index: 7 })).toBe('bad-attack');
  });
  it('Weakness doubles damage', () => {
    const r = yes(table({ active: { name: 'Fizzfinch', energy: ['Lightning'] } }, { active: { name: 'Snoozeal' } }), 0, { type: 'attack', index: 0 });
    expect(r.s.players[1].active!.damage).toBe(40);
    expect(r.ev.find((e) => e.type === 'damage')).toMatchObject({ amount: 40, weakness: true });
  });
  it('Resistance takes 30 off and never goes below zero', async () => {
    const { attackDamage } = await import('../../src/rules/engine');
    const s = table({ active: { name: 'Fizzfinch' } }, { active: { name: 'Kettlecrab' } });
    const card = topOf(s.players[1].active!);
    card.resistances = [{ type: 'Lightning', value: '−30' }];
    const hit = attackDamage(s.players[0].active!, { name: 'x', cost: [], damage: 20 }, s.players[1].active!);
    const big = attackDamage(s.players[0].active!, { name: 'x', cost: [], damage: 50 }, s.players[1].active!);
    delete card.resistances;
    expect([hit.amount, big.amount]).toEqual([0, 20]);
  });
  it('extra effects: heal itself, draw, discard Energy', () => {
    const a = yes(table({ active: { name: 'Briarhart', energy: ['Grass'], damage: 10 } }, {}), 0, { type: 'attack', index: 0 });
    expect(a.s.players[0].active!.damage).toBe(0);
    const b = yes(table({ active: { name: 'Cloudlamb', energy: ['Grass'] } }, {}), 0, { type: 'attack', index: 0 });
    expect(b.s.players[0].hand).toHaveLength(2);
    const c = yes(table({}, { active: { name: 'Volcagrizz', energy: ['Fire', 'Fire', 'Water'] } }, { current: 1 }), 1, { type: 'attack', index: 1 });
    expect(c.s.players[1].active!.energy).toHaveLength(2);
    expect(c.s.players[1].discard).toHaveLength(1);
  });
});

describe('knockouts, Prizes and winning', () => {
  const nearly = (o: { prizes?: number; bench?: boolean } = {}) => table({ active: { name: 'Mosshell', energy: ['Grass', 'Grass'] }, prizes: o.prizes }, { active: { name: 'Kettlecrab', damage: 50, energy: ['Fire'] }, bench: o.bench === false ? [] : [{ name: 'Snoozeal' }, { name: 'Puddlepup' }] });
  it('a knockout gives exactly 1 Prize, then the other player picks a new Active', () => {
    let { s, ev } = yes(nearly(), 0, { type: 'attack', index: 1 });
    expect(ev.filter((e) => e.type === 'ko')).toHaveLength(1);
    expect(s.players[1].discard.map((c) => cardOf(c).name).sort()).toEqual(['Fire Energy', 'Kettlecrab']);
    expect(s.pending).toEqual([{ kind: 'prize', player: 0 }, { kind: 'promote', player: 1 }]);
    expect(nope(s, 1, { type: 'promote', to: mon(s, 1, 0) })).toBe('not-your-turn');
    expect(nope(s, 0, { type: 'endTurn' })).toBe('finish-choice');
    s = yes(s, 0, { type: 'takePrize', slot: 2 }).s;
    expect([s.players[0].hand.length, s.players[0].prizes.filter(Boolean).length, s.players[0].prizes[2]]).toEqual([1, 5, null]);
    expect(actorOf(s)).toBe(1);
    expect(nope(s, 1, { type: 'draw' })).toBe('finish-choice');
    s = yes(s, 1, { type: 'promote', to: mon(s, 1, 1) }).s;
    expect([topOf(s.players[1].active!).name, s.current, s.phase, s.turn]).toEqual(['Puddlepup', 1, 'draw', 6]);
    expect(nope(s, 1, { type: 'takePrize', slot: 0 })).toBe('nothing-to-choose');
  });
  it('damage is capped at HP', () => {
    const { ev } = yes(nearly(), 0, { type: 'attack', index: 1 });
    expect(ev.find((e) => e.type === 'damage')).toMatchObject({ amount: 40 });
  });
  it('taking the last Prize wins', () => {
    let s = yes(nearly({ prizes: 1 }), 0, { type: 'attack', index: 1 }).s;
    s = yes(s, 0, { type: 'takePrize', slot: 0 }).s;
    expect([s.phase, s.winner, s.winReason]).toEqual(['over', 0, 'prizes']);
  });
  it('no Pokemon left loses', () => {
    let s = yes(nearly({ bench: false }), 0, { type: 'attack', index: 1 }).s;
    s = yes(s, 0, { type: 'takePrize', slot: 0 }).s;
    expect([s.phase, s.winner, s.winReason]).toEqual(['over', 0, 'no-pokemon']);
  });
  it('both Actives fainting at once: both take a Prize, next player promotes first', () => {
    const start = table({ active: { name: 'Mosshell', damage: 70, cond: { poisoned: true } }, bench: [{ name: 'Budbun' }] }, { active: { name: 'Kettlecrab', damage: 70, cond: { poisoned: true } }, bench: [{ name: 'Puddlepup' }] });
    let s = yes(start, 0, { type: 'endTurn' }).s;
    expect(s.pending).toEqual([{ kind: 'prize', player: 0 }, { kind: 'prize', player: 1 }, { kind: 'promote', player: 1 }, { kind: 'promote', player: 0 }]);
    s = yes(s, 0, { type: 'takePrize', slot: 0 }).s; s = yes(s, 1, { type: 'takePrize', slot: 0 }).s;
    s = yes(s, 1, { type: 'promote', to: mon(s, 1, 0) }).s; s = yes(s, 0, { type: 'promote', to: mon(s, 0, 0) }).s;
    expect([s.phase, s.current, s.turn]).toEqual(['draw', 1, 6]);
  });
  it('both winning at the same moment is a tie', () => {
    let s = yes(table({ prizes: 1, active: { name: 'Mosshell', damage: 70, cond: { poisoned: true } }, bench: [{ name: 'Budbun' }] }, { prizes: 1, active: { name: 'Kettlecrab', damage: 70, cond: { poisoned: true } }, bench: [{ name: 'Puddlepup' }] }), 0, { type: 'endTurn' }).s;
    s = yes(s, 0, { type: 'takePrize', slot: 0 }).s;
    s = yes(s, 1, { type: 'takePrize', slot: 0 }).s;
    expect([s.phase, s.winner, s.winReason]).toEqual(['over', null, 'tie']);
  });
  it('winning in two ways beats winning in one', () => {
    let s = yes(table({ prizes: 1, active: { name: 'Mosshell', damage: 70, cond: { poisoned: true } }, bench: [{ name: 'Budbun' }] }, { prizes: 1, active: { name: 'Kettlecrab', damage: 70, cond: { poisoned: true } } }), 0, { type: 'endTurn' }).s;
    s = yes(s, 0, { type: 'takePrize', slot: 0 }).s; s = yes(s, 1, { type: 'takePrize', slot: 0 }).s;
    expect(s.winner).toBe(0);
  });
});

describe('retreat', () => {
  it('pays the cost, keeps damage, cures conditions, once a turn', () => {
    const s = table({ active: { name: 'Mosshell', energy: ['Lightning', 'Grass', 'Lightning'], damage: 30, cond: { poisoned: true, rotated: 'confused' } }, bench: [{ name: 'Joltoad', energy: ['Lightning'] }] }, {});
    const r = yes(s, 0, { type: 'retreat', to: mon(s, 0, 0) }).s;
    const old = r.players[0].bench[0];
    expect([topOf(r.players[0].active!).name, topOf(old).name, old.damage, old.poisoned, old.rotated]).toEqual(['Joltoad', 'Mosshell', 30, false, null]);
    expect(old.energy.map((c) => cardOf(c).name)).toEqual(['Grass Energy']); // gave up the kind it does not need
    expect(nope(r, 0, { type: 'retreat', to: mon(r, 0, 0) })).toBe('one-retreat');
  });
  it('a player may choose which Energy to give up, but must pay exactly', () => {
    const s = table({ active: { name: 'Joltoad', energy: ['Lightning', 'Grass'] }, bench: [{ name: 'Budbun' }] }, {});
    const [bolt, grass] = s.players[0].active!.energy.map((c) => c.uid);
    expect(nope(s, 0, { type: 'retreat', to: mon(s, 0, 0), energy: [bolt, grass] })).toBe('retreat-pay');
    expect(yes(s, 0, { type: 'retreat', to: mon(s, 0, 0), energy: [bolt] }).s.players[0].bench[0].energy[0].uid).toBe(grass);
  });
  it('refused without Energy, without a Bench, or while Asleep or Paralyzed', () => {
    const poor = table({ active: { name: 'Mosshell', energy: ['Grass'] }, bench: [{ name: 'Budbun' }] }, {});
    expect(nope(poor, 0, { type: 'retreat', to: mon(poor, 0, 0) })).toBe('retreat-cost');
    expect(nope(table({}, {}), 0, { type: 'retreat', to: 'x' })).toBe('no-bench');
    for (const rotated of ['asleep', 'paralyzed'] as const) {
      const s = table({ active: { name: 'Dizzymoth', energy: ['Grass'], cond: { rotated } }, bench: [{ name: 'Budbun' }] }, {});
      expect(nope(s, 0, { type: 'retreat', to: mon(s, 0, 0) })).toBe(rotated);
      expect(nope(s, 0, { type: 'attack', index: 0 })).toBe(rotated);
    }
  });
  it('is free for a Pokemon with no retreat cost', () => {
    const s = table({ active: { name: 'Dizzymoth' }, bench: [{ name: 'Budbun' }] }, {});
    expect(topOf(yes(s, 0, { type: 'retreat', to: mon(s, 0, 0) }).s.players[0].active!).name).toBe('Budbun');
  });
});

describe('Special Conditions', () => {
  it('Checkup runs in the fixed order: Poisoned, Burned, Asleep, Paralyzed', () => {
    const s = withCoins(table({ active: { name: 'Briarhart', cond: { poisoned: true, burned: true, rotated: 'paralyzed' } } }, { active: { name: 'Volcagrizz', cond: { poisoned: true, burned: true, rotated: 'asleep' } } }), [true, true, true], flipCoin);
    const { ev, s: after } = yes(s, 0, { type: 'endTurn' });
    const steps = ev.flatMap((e) => (e.type === 'damage' ? [e.why] : e.type === 'recovered' ? [`${e.condition} over`] : []));
    expect(steps).toEqual(['poison', 'poison', 'burn', 'burned over', 'burn', 'burned over', 'asleep over', 'paralyzed over']);
    expect(after.players.map((p) => p.active!.damage)).toEqual([30, 30]);
    expect(after.players.map((p) => p.active!.poisoned)).toEqual([true, true]); // poison does not wear off
  });
  it('tails: still Burned, still Asleep', () => {
    const s = withCoins(table({}, { active: { name: 'Volcagrizz', cond: { burned: true, rotated: 'asleep' } } }), [false, false], flipCoin);
    expect(yes(s, 0, { type: 'endTurn' }).s.players[1].active).toMatchObject({ burned: true, rotated: 'asleep', damage: 20 });
  });
  it('Paralyzed lasts through its owner\'s next turn, then ends', () => {
    let s = withCoins(table({ active: { name: 'Joltoad', energy: ['Lightning'] } }, { active: { name: 'Kettlecrab', energy: ['Fire'] } }), [true], flipCoin);
    s = yes(s, 0, { type: 'attack', index: 0 }).s;
    expect(s.players[1].active!.rotated).toBe('paralyzed');
    s = yes(s, 1, { type: 'draw' }).s;
    expect(nope(s, 1, { type: 'attack', index: 0 })).toBe('paralyzed');
    expect(yes(s, 1, { type: 'endTurn' }).s.players[1].active!.rotated).toBeNull();
  });
  it('Confusion is decided when attacking, not at Checkup', () => {
    const base = table({ active: { name: 'Mosshell', energy: ['Grass', 'Grass'], cond: { rotated: 'confused' } } }, { active: { name: 'Kettlecrab' } });
    expect(yes(base, 0, { type: 'endTurn' }).ev.some((e) => e.type === 'coin')).toBe(false);
    const good = yes(withCoins(base, [true], flipCoin), 0, { type: 'attack', index: 1 }).s;
    expect([good.players[0].active!.damage, good.players[1].active!.damage]).toEqual([0, 40]);
    const bad = yes(withCoins(base, [false], flipCoin), 0, { type: 'attack', index: 1 }).s;
    expect([bad.players[0].active!.damage, bad.players[1].active!.damage]).toEqual([30, 0]);
  });
  it('a Confused Pokemon can knock itself out, and the other player takes the Prize', () => {
    const s = withCoins(table({ active: { name: 'Mosshell', energy: ['Grass', 'Grass'], damage: 60, cond: { rotated: 'confused' } }, bench: [{ name: 'Budbun' }] }, {}), [false], flipCoin);
    expect(yes(s, 0, { type: 'attack', index: 1 }).s.pending).toEqual([{ kind: 'prize', player: 1 }, { kind: 'promote', player: 0 }]);
  });
  it('Asleep, Paralyzed and Confused replace each other; Poisoned and Burned stack', () => {
    const s = table({}, { active: { name: 'Snoozeal', energy: ['Water'] } }, { current: 1 });
    s.players[0].active!.rotated = 'confused'; s.players[0].active!.poisoned = true;
    const ev = yes(s, 1, { type: 'attack', index: 0 }).ev;
    expect(ev.find((e) => e.type === 'condition')).toMatchObject({ condition: 'asleep' });
    const mark = ev.find((e) => e.type === 'checkup');
    expect(mark?.type === 'checkup' && mark.table.players[0].active).toMatchObject({ rotated: 'asleep', poisoned: true });
  });
  it('a knocked-out Pokemon does not get a condition', () => {
    const { ev } = yes(table({ active: { name: 'Mosshell', energy: ['Grass'] } }, { active: { name: 'Kettlecrab', damage: 70 }, bench: [{ name: 'Puddlepup' }] }), 0, { type: 'attack', index: 0 });
    expect(kinds(ev)).not.toContain('condition');
  });
});

describe('Trainers', () => {
  it('Snack Berry heals 30 but never past full, only on a hurt Pokemon of yours', () => {
    const s = table({ active: { name: 'Mosshell', damage: 20 }, bench: [{ name: 'Budbun' }], hand: ['Snack Berry'] }, {});
    const uid = hand(s, 0, 'Snack Berry');
    expect(nope(s, 0, { type: 'trainer', uid, to: mon(s, 0, 0) })).toBe('not-hurt');
    expect(nope(s, 0, { type: 'trainer', uid, to: mon(s, 1, -1) })).toBe('not-your-pokemon');
    expect(nope(s, 0, { type: 'trainer', uid })).toBe('trainer-needs-target');
    const r = yes(s, 0, { type: 'trainer', uid, to: mon(s, 0, -1) }).s;
    expect([r.players[0].active!.damage, r.players[0].discard.length]).toEqual([0, 1]);
  });
  it('1 Supporter each turn, none on turn 1; Items are unlimited', () => {
    const s = table({ hand: ['Helpful Teacher', 'Helpful Teacher', 'Friend Finder', 'Energy Lantern'] }, {});
    let r = yes(s, 0, { type: 'trainer', uid: hand(s, 0, 'Helpful Teacher') }).s;
    expect(r.players[0].hand).toHaveLength(6);
    expect(nope(r, 0, { type: 'trainer', uid: hand(r, 0, 'Helpful Teacher') })).toBe('one-supporter');
    for (const item of ['Friend Finder', 'Energy Lantern']) { r = yes(r, 0, { type: 'trainer', uid: hand(r, 0, item) }).s; r = yes(r, 0, { type: 'choose', uid: null }).s; }
    expect(nope({ ...s, turn: 1 }, 0, { type: 'trainer', uid: hand(s, 0, 'Helpful Teacher') })).toBe('supporter-first-turn');
  });
  it('Fresh Start returns the rest of the hand and draws 6', () => {
    const s = table({ hand: ['Fresh Start', 'Budbun'] }, {});
    const r = yes(s, 0, { type: 'trainer', uid: hand(s, 0, 'Fresh Start') }).s;
    expect([r.players[0].hand.length, r.players[0].deck.length]).toEqual([6, s.players[0].deck.length + 1 - 6]);
  });
  it('Switcheroo swaps for free, does not use up the retreat, and works while Asleep', () => {
    const s = table({ active: { name: 'Mosshell', cond: { rotated: 'asleep' } }, bench: [{ name: 'Dizzymoth' }], hand: ['Switcheroo'] }, {});
    const r = yes(s, 0, { type: 'trainer', uid: hand(s, 0, 'Switcheroo'), to: mon(s, 0, 0) }).s;
    expect([topOf(r.players[0].active!).name, r.players[0].bench[0].rotated, r.used.retreat]).toEqual(['Dizzymoth', null, false]);
  });
});

describe('searching the deck (the bug that shipped for years)', () => {
  const start = () => table({ hand: ['Friend Finder', 'Growth Album', 'Energy Lantern'] }, {});
  it.each([['Friend Finder', 'basic'], ['Growth Album', 'evolution'], ['Energy Lantern', 'energy']])('%s: every matching card can be picked, and nothing else', (name) => {
    const s = start();
    const open = yes(s, 0, { type: 'trainer', uid: hand(s, 0, name) }).s;
    const legal = new Set(legalActions(open).flatMap((a) => (a.type === 'choose' && a.uid ? [a.uid] : [])));
    expect(legal.size).toBeGreaterThan(0);
    for (const c of open.players[0].deck) {
      if (legal.has(c.uid)) {
        const r = yes(open, 0, { type: 'choose', uid: c.uid }).s;
        expect(r.players[0].hand.some((h) => h.uid === c.uid)).toBe(true);
        expect(r.pending).toEqual([]);
      } else expect(nope(open, 0, { type: 'choose', uid: c.uid })).toBe('not-a-choice');
    }
  });
  it('can be skipped, and play goes on', () => {
    const s = start();
    const r = yes(yes(s, 0, { type: 'trainer', uid: hand(s, 0, 'Friend Finder') }).s, 0, { type: 'choose', uid: null }).s;
    expect(names(r, 0)).toEqual(['Growth Album', 'Energy Lantern']);
    expect(legalActions(r).length).toBeGreaterThan(1);
  });
  it('is refused up front when there is nothing to find', () => {
    const s = start();
    const p = s.players[0];
    p.discard.push(...p.deck.filter((c) => cardOf(c).category === 'Pokemon'));
    p.deck = p.deck.filter((c) => cardOf(c).category !== 'Pokemon');
    expect(nope(s, 0, { type: 'trainer', uid: hand(s, 0, 'Growth Album') })).toBe('nothing-to-find');
  });
});
