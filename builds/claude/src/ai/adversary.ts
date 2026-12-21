// Thinks up moves that must be refused, together with the reason that ought to be given.
// It reads the table itself instead of asking the engine what is legal, so it is a second opinion on the rules.

import { cardOf } from '../data';
import { randomInt } from '../rules/rng';
import type { Action, GameState, PlayerId, RejectCode, Slot } from '../rules/types';

export interface IllegalMove { player: PlayerId; action: Action; expect: RejectCode[]; why: string }

export function illegalMoves(s: GameState, rng: { rng: number }): IllegalMove[] {
  const out: IllegalMove[] = [];
  const p = (s.pending[0]?.player ?? s.current) as PlayerId;
  const q = (1 - p) as PlayerId;
  const me = s.players[p], foe = s.players[q];
  const add = (why: string, action: Action, ...expect: RejectCode[]) => out.push({ player: p, action, expect, why });
  const pick = <T,>(list: T[]): T | undefined => list[randomInt(rng, Math.max(1, list.length))];
  const mine = [me.active, ...me.bench].filter((x): x is Slot => !!x);
  const theirs = [foe.active, ...foe.bench].filter((x): x is Slot => !!x);
  const hand = (test: (c: ReturnType<typeof cardOf>) => boolean) => pick(me.hand.filter((c) => test(cardOf(c))));

  for (const action of [{ type: 'draw' }, { type: 'endTurn' }, { type: 'attack', index: 0 }, { type: 'setupDone' }] as Action[])
    out.push({ player: q, action, expect: ['not-your-turn'], why: 'moving on the other player\'s turn' });
  add('a made-up move', { type: 'teleport' } as unknown as Action, 'bad-action', 'finish-choice', 'draw-first', 'setup-only-basic');

  const wait = s.pending[0];
  if (wait) {
    add('ending the turn with a choice waiting', { type: 'endTurn' }, 'finish-choice');
    if (wait.kind === 'prize') {
      add('a Prize that does not exist', { type: 'takePrize', slot: 99 }, 'no-prize-there');
      const gone = me.prizes.findIndex((c) => !c);
      if (gone >= 0) add('a Prize already taken', { type: 'takePrize', slot: gone }, 'no-prize-there');
    }
    if (wait.kind === 'promote' && theirs[0]) add('promoting the other player\'s Pokemon', { type: 'promote', to: theirs[0].uid }, 'pick-bench');
    if (wait.kind === 'search') {
      const wrong = pick(me.deck.filter((c) => cardOf(c).category === 'Trainer'));
      if (wrong) add('searching out the wrong kind of card', { type: 'choose', uid: wrong.uid }, 'not-a-choice');
      if (me.hand[0]) add('choosing a card already in hand', { type: 'choose', uid: me.hand[0].uid }, 'not-a-choice');
      if (foe.deck[0]) add('choosing from the other deck', { type: 'choose', uid: foe.deck[0].uid }, 'not-a-choice');
    }
    return out;
  }
  add('taking a Prize for nothing', { type: 'takePrize', slot: 0 }, 'nothing-to-choose');
  if (s.phase === 'setup') {
    if (!me.active) add('starting with no Active', { type: 'setupDone' }, 'setup-need-active');
    const notBasic = hand((c) => c.category !== 'Pokemon' || c.stage !== 'Basic');
    if (notBasic) add('setting up with a non-Basic card', { type: 'playBasic', uid: notBasic.uid }, 'setup-only-basic');
    add('attacking during setup', { type: 'attack', index: 0 }, 'setup-only-basic');
    return out;
  }
  if (s.phase === 'draw') {
    add('attacking before drawing', { type: 'attack', index: 0 }, 'draw-first');
    add('skipping the draw', { type: 'endTurn' }, 'draw-first');
    return out;
  }

  add('drawing twice', { type: 'draw' }, 'already-drew');
  const energy = hand((c) => c.category === 'Energy');
  const stolen = foe.hand[0];
  if (stolen) add('playing a card from the other hand', { type: 'playBasic', uid: stolen.uid }, 'not-in-hand');
  if (energy) {
    if (s.used.energy) add('a second Energy', { type: 'attach', uid: energy.uid, to: mine[0].uid }, 'one-energy');
    else {
      add('Energy on the other player\'s Pokemon', { type: 'attach', uid: energy.uid, to: theirs[0].uid }, 'not-your-pokemon');
      add('Energy on nothing', { type: 'attach', uid: energy.uid, to: 'nowhere' }, 'energy-needs-pokemon');
    }
    add('playing Energy as a Pokemon', { type: 'playBasic', uid: energy.uid }, 'wrong-card');
  }
  const evo = hand((c) => c.category === 'Pokemon' && c.stage !== 'Basic');
  if (evo) {
    const card = cardOf(evo);
    const from = card.category === 'Pokemon' ? card.evolveFrom : '';
    add('benching an Evolution card', { type: 'playBasic', uid: evo.uid }, 'evolution-needs-base');
    for (const x of mine) {
      const top = cardOf(x.stack[x.stack.length - 1]).name;
      if (top !== from) add('evolving the wrong Pokemon', { type: 'evolve', uid: evo.uid, to: x.uid }, 'evolve-mismatch');
      else if (s.turn <= 2) add('evolving on a first turn', { type: 'evolve', uid: evo.uid, to: x.uid }, 'evolve-first-turn');
      else if (x.enteredTurn === s.turn || x.evolvedTurn === s.turn) add('evolving too soon', { type: 'evolve', uid: evo.uid, to: x.uid }, 'evolve-too-new');
    }
  }
  const basic = hand((c) => c.category === 'Pokemon' && c.stage === 'Basic');
  if (basic && me.bench.length === 5) add('a sixth Bench Pokemon', { type: 'playBasic', uid: basic.uid }, 'bench-full');
  const supporter = hand((c) => c.category === 'Trainer' && c.trainerType === 'Supporter');
  if (supporter && s.turn === 1) add('a Supporter on turn 1', { type: 'trainer', uid: supporter.uid }, 'supporter-first-turn');
  else if (supporter && s.used.supporter) add('a second Supporter', { type: 'trainer', uid: supporter.uid }, 'one-supporter');
  const berry = hand((c) => c.category === 'Trainer' && c.script.kind === 'heal');
  const healthy = mine.find((x) => x.damage === 0);
  if (berry) {
    if (healthy) add('healing a healthy Pokemon', { type: 'trainer', uid: berry.uid, to: healthy.uid }, 'not-hurt');
    add('healing nobody', { type: 'trainer', uid: berry.uid }, 'trainer-needs-target');
    add('healing the other player', { type: 'trainer', uid: berry.uid, to: theirs[0].uid }, 'not-your-pokemon');
  }

  const a = me.active!;
  const card = cardOf(a.stack[a.stack.length - 1]);
  if (card.category !== 'Pokemon') return out;
  add('an attack it does not know', { type: 'attack', index: 9 }, 'bad-attack');
  const have = (t: string) => a.energy.filter((e) => { const c = cardOf(e); return c.category === 'Energy' && c.types[0] === t; }).length;
  card.attacks.forEach((atk, index) => {
    const short = atk.cost.length > a.energy.length || (['Grass', 'Fire', 'Water', 'Lightning'] as const).some((t) => atk.cost.filter((c) => c === t).length > have(t));
    if (s.turn === 1) add('attacking on turn 1', { type: 'attack', index }, 'attack-first-turn');
    else if (a.rotated === 'asleep') add('attacking while Asleep', { type: 'attack', index }, 'asleep');
    else if (a.rotated === 'paralyzed') add('attacking while Paralyzed', { type: 'attack', index }, 'paralyzed');
    else if (short) add('attacking without enough Energy', { type: 'attack', index }, 'attack-cost');
  });
  const to = me.bench[0]?.uid ?? 'nobody';
  if (a.rotated === 'asleep' || a.rotated === 'paralyzed') add('retreating while stuck', { type: 'retreat', to }, a.rotated);
  else if (s.used.retreat) add('retreating twice', { type: 'retreat', to }, 'one-retreat');
  else if (!me.bench.length) add('retreating to an empty Bench', { type: 'retreat', to }, 'no-bench');
  else if (a.energy.length < card.retreat) add('retreating without paying', { type: 'retreat', to }, 'retreat-cost');
  else {
    add('retreating into itself', { type: 'retreat', to: a.uid }, 'pick-bench');
    add('paying the wrong Energy', { type: 'retreat', to, energy: ['fake', 'fake'] }, 'retreat-pay');
  }
  return out;
}
