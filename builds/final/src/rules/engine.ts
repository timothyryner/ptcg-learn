// The rules. Pure functions over plain data: no DOM, no clock, no Math.random.
// `apply` is the only way to change a match. It never touches the state you give it.

import { cardOf, deckProblems, pokemonOf } from '../data';
import { REJECT } from './messages';
import { flipCoin, randomInt, shuffle } from './rng';
import type {
  Action, Attack, CardInstance, Condition, EnergyType, GameEvent, GameState, PlayerId, PlayerState,
  RejectCode, Rejection, Result, SearchFilter, Slot,
} from './types';

export const BENCH_SIZE = 5;
export const HAND_SIZE = 7;
export const other = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0);

// ---------------------------------------------------------------- reading a match

/** Whose decision the game is waiting for. */
export const actorOf = (s: GameState): PlayerId => s.pending[0]?.player ?? s.current;
export const slotsOf = (p: PlayerState): Slot[] => (p.active ? [p.active, ...p.bench] : [...p.bench]);
export const topOf = (slot: Slot) => pokemonOf(slot.stack[slot.stack.length - 1]);
export const hpLeft = (slot: Slot) => topOf(slot).hp - slot.damage;
export const prizesLeft = (p: PlayerState) => p.prizes.filter(Boolean).length;
export const findSlot = (p: PlayerState, uid: string) => slotsOf(p).find((x) => x.uid === uid);
export const isBasic = (c: CardInstance) => {
  const card = cardOf(c);
  return card.category === 'Pokemon' && card.stage === 'Basic';
};
/** Each player's own first turn is turn 1 or turn 2. */
const isFirstTurn = (s: GameState) => s.turn <= 2;

export function energyCounts(slot: Slot): Partial<Record<EnergyType, number>> {
  const out: Partial<Record<EnergyType, number>> = {};
  for (const e of slot.energy) {
    const card = cardOf(e);
    if (card.category === 'Energy') out[card.types[0]] = (out[card.types[0]] ?? 0) + 1;
  }
  return out;
}

/** True when the Active's Ability still allows 1 more Energy this turn. */
export const canFocus = (p: PlayerState) => !!p.active && !p.active.abilityUsed && topOf(p.active).ability?.kind === 'extraAttach';

/** What is still missing to pay for an attack. Colorless can be paid with anything left over. */
export function missingEnergy(slot: Slot, cost: EnergyType[]): EnergyType[] {
  const have = energyCounts(slot);
  const missing: EnergyType[] = [];
  let spare = slot.energy.length;
  for (const t of cost.filter((c) => c !== 'Colorless')) {
    if ((have[t] ?? 0) > 0) { have[t]!--; spare--; } else missing.push(t);
  }
  for (let i = cost.filter((c) => c === 'Colorless').length; i > 0; i--) {
    if (spare > 0) spare--; else missing.push('Colorless');
  }
  return missing;
}

export function energyWords(list: EnergyType[]): string {
  const counts = new Map<string, number>();
  for (const t of list) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].map(([t, n]) => (t === 'Colorless' ? `${n} more Energy of any kind` : `${n} more ${t} Energy`)).join(' and ');
}

export const matches = (c: CardInstance, find: SearchFilter): boolean => {
  const card = cardOf(c);
  if (find === 'energy') return card.category === 'Energy';
  return card.category === 'Pokemon' && (find === 'basic') === (card.stage === 'Basic');
};
const FIND_WORDS: Record<SearchFilter, string> = { basic: 'Basic Pokémon', evolution: 'Evolution card', energy: 'Energy card' };

/** Energy to give up when paying: spare types first, so a Pokemon keeps what its attacks need. */
export function cheapestEnergy(slot: Slot, count: number): string[] {
  const wanted = topOf(slot).attacks.flatMap((a) => a.cost);
  const value = (c: CardInstance) => {
    const card = cardOf(c);
    return card.category === 'Energy' && wanted.includes(card.types[0]) ? 1 : 0;
  };
  return [...slot.energy].sort((a, b) => value(a) - value(b)).slice(0, count).map((c) => c.uid);
}

export function attackDamage(attacker: Slot, attack: Attack, target: Slot): { amount: number; weakness: boolean } {
  const bonus = attack.script?.find((fx) => fx.kind === 'perFlex');
  const base = (attack.damage ?? 0) + (bonus?.kind === 'perFlex' ? bonus.amount * (attacker.flexes ?? 0) : 0);
  if (!base) return { amount: 0, weakness: false };
  const type = topOf(attacker).types[0];
  const card = topOf(target);
  const weakness = !!card.weaknesses?.some((w) => w.type === type);
  const resist = card.resistances?.find((r) => r.type === type);
  const amount = Math.max(0, base * (weakness ? 2 : 1) - (resist ? Math.abs(parseInt(resist.value.replace('−', '-'), 10)) : 0) - (target.shield ?? 0));
  return { amount, weakness };
}

// ---------------------------------------------------------------- the gate

const no = (code: RejectCode, detail = ''): Rejection => {
  const m = REJECT[code];
  return { code, message: typeof m === 'string' ? m : m(detail) };
};
const CHOICE_WORDS = { prize: 'take a Prize card', promote: 'pick a new Active Pokémon', search: 'pick a card from your deck', snipe: 'pick a Benched Pokémon to hit' };

/** Is this move allowed? Returns null for yes, or the reason for no. The UI and the bots use this same gate. */
export function check(s: GameState, player: PlayerId, a: Action): Rejection | null {
  if (s.phase === 'over') return no('game-over');
  const actor = actorOf(s);
  if (player !== actor) return no('not-your-turn', s.players[actor].name);
  const me = s.players[player];
  const foe = s.players[other(player)];

  const wait = s.pending[0];
  if (wait) {
    if (wait.kind === 'prize') {
      if (a.type !== 'takePrize') return no('finish-choice', CHOICE_WORDS.prize);
      return me.prizes[a.slot] ? null : no('no-prize-there');
    }
    if (wait.kind === 'promote') {
      if (a.type !== 'promote') return no('finish-choice', CHOICE_WORDS.promote);
      return me.bench.some((b) => b.uid === a.to) ? null : no('pick-bench');
    }
    if (wait.kind === 'snipe') {
      if (a.type !== 'snipe') return no('finish-choice', CHOICE_WORDS.snipe);
      return foe.bench.some((b) => b.uid === a.to) ? null : no('pick-bench');
    }
    if (a.type !== 'choose') return no('finish-choice', CHOICE_WORDS.search);
    if (a.uid === null) return null;
    const pick = me.deck.find((c) => c.uid === a.uid);
    return pick && matches(pick, wait.find) ? null : no('not-a-choice');
  }
  if (a.type === 'takePrize' || a.type === 'promote' || a.type === 'choose' || a.type === 'snipe') return no('nothing-to-choose');

  const inHand = (uid: string) => me.hand.find((c) => c.uid === uid);

  if (s.phase === 'setup') {
    if (a.type === 'setupDone') return me.active ? null : no('setup-need-active');
    if (a.type !== 'playBasic') return no('setup-only-basic');
    const c = inHand(a.uid);
    if (!c) return no('not-in-hand');
    if (!isBasic(c)) return no('setup-only-basic');
    return me.active && me.bench.length >= BENCH_SIZE ? no('bench-full') : null;
  }
  if (a.type === 'setupDone') return no('bad-action');
  if (a.type === 'draw') return s.phase === 'draw' ? null : no('already-drew');
  if (s.phase === 'draw') return no('draw-first');

  const active = me.active!;
  const stuck = active.rotated === 'asleep' || active.rotated === 'paralyzed' ? no(active.rotated) : null;

  switch (a.type) {
    case 'playBasic': {
      const c = inHand(a.uid);
      if (!c) return no('not-in-hand');
      const card = cardOf(c);
      if (card.category !== 'Pokemon') return no('wrong-card');
      if (card.stage !== 'Basic') return no('evolution-needs-base', card.evolveFrom);
      return me.bench.length >= BENCH_SIZE ? no('bench-full') : null;
    }
    case 'attach': {
      const c = inHand(a.uid);
      if (!c) return no('not-in-hand');
      if (cardOf(c).category !== 'Energy') return no('wrong-card');
      if (s.used.energy && !canFocus(me)) return no('one-energy');
      if (findSlot(foe, a.to)) return no('not-your-pokemon');
      return findSlot(me, a.to) ? null : no('energy-needs-pokemon');
    }
    case 'evolve': {
      const c = inHand(a.uid);
      if (!c) return no('not-in-hand');
      const card = cardOf(c);
      if (card.category !== 'Pokemon' || card.stage === 'Basic') return no('wrong-card');
      if (findSlot(foe, a.to)) return no('not-your-pokemon');
      const slot = findSlot(me, a.to);
      if (!slot) return no('evolution-needs-base', card.evolveFrom);
      if (topOf(slot).name !== card.evolveFrom) return no('evolve-mismatch', card.evolveFrom);
      if (isFirstTurn(s)) return no('evolve-first-turn');
      return slot.enteredTurn === s.turn || slot.evolvedTurn === s.turn ? no('evolve-too-new', topOf(slot).name) : null;
    }
    case 'trainer': {
      const c = inHand(a.uid);
      if (!c) return no('not-in-hand');
      const card = cardOf(c);
      if (card.category !== 'Trainer') return no('wrong-card');
      if (card.trainerType === 'Supporter') {
        if (s.turn === 1) return no('supporter-first-turn');
        if (s.used.supporter) return no('one-supporter');
      }
      const fx = card.script;
      if (fx.kind === 'heal') {
        if (a.to && findSlot(foe, a.to)) return no('not-your-pokemon');
        const slot = a.to ? findSlot(me, a.to) : undefined;
        if (!slot) return no('trainer-needs-target', 'one of your hurt Pokémon');
        return slot.damage > 0 ? null : no('not-hurt');
      }
      if (fx.kind === 'switch') {
        if (!me.bench.length) return no('no-bench');
        return me.bench.some((b) => b.uid === a.to) ? null : no('trainer-needs-target', 'a Pokémon on your Bench');
      }
      if (fx.kind === 'search') return me.deck.some((d) => matches(d, fx.find)) ? null : no('nothing-to-find', FIND_WORDS[fx.find]);
      if (fx.kind === 'draw') return me.deck.length ? null : no('deck-empty');
      return null;
    }
    case 'retreat': {
      if (stuck) return stuck;
      if (s.used.retreat) return no('one-retreat');
      if (!me.bench.length) return no('no-bench');
      if (!me.bench.some((b) => b.uid === a.to)) return no('pick-bench');
      const cost = topOf(active).retreat;
      if (active.energy.length < cost) return no('retreat-cost', `${cost} Energy, and ${topOf(active).name} has ${active.energy.length}`);
      if (a.energy) {
        const unique = new Set(a.energy);
        if (unique.size !== a.energy.length || unique.size !== cost || a.energy.some((u) => !active.energy.some((e) => e.uid === u)))
          return no('retreat-pay');
      }
      return null;
    }
    case 'attack': {
      const attack = topOf(active).attacks[a.index];
      if (!attack) return no('bad-attack');
      if (s.turn === 1) return no('attack-first-turn');
      if (stuck) return stuck;
      const missing = missingEnergy(active, attack.cost);
      return missing.length ? no('attack-cost', energyWords(missing)) : null;
    }
    case 'ability': {
      const slot = findSlot(me, a.uid);
      if (!slot || topOf(slot).ability?.kind !== 'shield') return no('no-ability');
      return slot.abilityUsed ? no('ability-used') : null;
    }
    case 'endTurn': return null;
    default: return no('bad-action');
  }
}

/** Every move the deciding player may make right now. */
export function legalActions(s: GameState): Action[] {
  if (s.phase === 'over') return [];
  const player = actorOf(s);
  const me = s.players[player];
  const tries: Action[] = [];
  const wait = s.pending[0];
  if (wait?.kind === 'prize') me.prizes.forEach((_, slot) => tries.push({ type: 'takePrize', slot }));
  else if (wait?.kind === 'promote') me.bench.forEach((b) => tries.push({ type: 'promote', to: b.uid }));
  else if (wait?.kind === 'snipe') s.players[other(player)].bench.forEach((b) => tries.push({ type: 'snipe', to: b.uid }));
  else if (wait) {
    me.deck.forEach((c) => tries.push({ type: 'choose', uid: c.uid }));
    tries.push({ type: 'choose', uid: null });
  } else if (s.phase === 'draw') tries.push({ type: 'draw' });
  else {
    const slots = slotsOf(me);
    for (const c of me.hand) {
      const card = cardOf(c);
      if (card.category === 'Energy') slots.forEach((x) => tries.push({ type: 'attach', uid: c.uid, to: x.uid }));
      else if (card.category === 'Trainer') {
        if (card.script.kind === 'heal' || card.script.kind === 'switch') slots.forEach((x) => tries.push({ type: 'trainer', uid: c.uid, to: x.uid }));
        else tries.push({ type: 'trainer', uid: c.uid });
      } else if (card.stage === 'Basic') tries.push({ type: 'playBasic', uid: c.uid });
      else slots.forEach((x) => tries.push({ type: 'evolve', uid: c.uid, to: x.uid }));
    }
    if (s.phase === 'setup') tries.push({ type: 'setupDone' });
    else {
      me.bench.forEach((b) => tries.push({ type: 'retreat', to: b.uid }));
      slots.forEach((x) => { if (topOf(x).ability?.kind === 'shield') tries.push({ type: 'ability', uid: x.uid }); });
      topOf(me.active!).attacks.forEach((_, index) => tries.push({ type: 'attack', index }));
      tries.push({ type: 'endTurn' });
    }
  }
  return tries.filter((a) => !check(s, player, a));
}

// ---------------------------------------------------------------- making a match

export interface NewGame { seed: number; decks: [string[], string[]]; deckIds?: [string, string]; names?: [string, string]; prizes?: number; first?: PlayerId }

export function createGame(o: NewGame): { state: GameState; events: GameEvent[] } {
  o.decks.forEach((d) => { const p = deckProblems(d); if (p.length) throw new Error(p.join('; ')); });
  const prizeCount = o.prizes ?? 6;
  if (!Number.isInteger(prizeCount) || prizeCount < 1 || prizeCount > 6) throw new Error('Prizes must be 1 to 6');
  const events: GameEvent[] = [];
  const seat = (p: PlayerId): PlayerState => ({
    name: o.names?.[p] ?? `Player ${p + 1}`, deckId: o.deckIds?.[p] ?? 'custom',
    deck: o.decks[p].map((cardId, i) => ({ uid: `${p}-${i}`, cardId })),
    hand: [], discard: [], prizes: [], active: null, bench: [],
  });
  const s: GameState = {
    version: 1, seed: o.seed >>> 0, rng: o.seed >>> 0, phase: 'setup', turn: 0, first: 0, current: 0, prizeCount,
    players: [seat(0), seat(1)], pending: [], resume: 'main',
    used: { energy: false, supporter: false, retreat: false }, winner: null, winReason: null,
  };
  s.first = o.first ?? (flipCoin(s) ? 0 : 1);
  s.current = s.first;
  events.push({ type: 'goesFirst', player: s.first });
  // A hand with no Basic Pokemon is shown, shuffled back and dealt again. The other player gets a bonus card each time.
  const redeals: [number, number] = [0, 0];
  for (const p of [0, 1] as PlayerId[]) {
    const me = s.players[p];
    shuffle(s, me.deck);
    me.hand = me.deck.splice(0, HAND_SIZE);
    while (!me.hand.some(isBasic)) {
      redeals[p]++;
      events.push({ type: 'mulligan', player: p });
      me.deck.push(...me.hand);
      shuffle(s, me.deck);
      me.hand = me.deck.splice(0, HAND_SIZE);
    }
  }
  for (const p of [0, 1] as PlayerId[]) {
    // Cap it so the six Prizes and a first draw are always still in the deck.
    const bonus = Math.min(Math.max(0, redeals[other(p)] - redeals[p]), HAND_SIZE);
    if (bonus) {
      s.players[p].hand.push(...s.players[p].deck.splice(0, bonus));
      events.push({ type: 'mulliganDraw', player: p, count: bonus });
    }
  }
  return { state: s, events };
}

// ---------------------------------------------------------------- changing a match

const cloneSlot = (x: Slot): Slot => ({ ...x, stack: [...x.stack], energy: [...x.energy] });
const clonePlayer = (p: PlayerState): PlayerState => ({
  ...p, deck: [...p.deck], hand: [...p.hand], discard: [...p.discard], prizes: [...p.prizes],
  active: p.active && cloneSlot(p.active), bench: p.bench.map(cloneSlot),
});
/** Card instances are never mutated, so they can be shared between copies. */
export const cloneState = (s: GameState): GameState => ({
  ...s, players: [clonePlayer(s.players[0]), clonePlayer(s.players[1])], pending: s.pending.map((p) => ({ ...p })), used: { ...s.used },
});

export function apply(prev: GameState, player: PlayerId, a: Action): Result {
  const rejection = check(prev, player, a);
  if (rejection) return { ok: false, state: prev, rejection };
  const s = cloneState(prev);
  const ev: GameEvent[] = [];
  const me = s.players[player];
  const takeFromHand = (uid: string) => me.hand.splice(me.hand.findIndex((c) => c.uid === uid), 1)[0];

  switch (a.type) {
    case 'draw':
      s.phase = 'main';
      drawCards(s, player, 1, 'turn', ev);
      break;

    case 'playBasic': {
      const c = takeFromHand(a.uid);
      const slot: Slot = { uid: c.uid, stack: [c], energy: [], damage: 0, poisoned: false, burned: false, rotated: null, enteredTurn: s.turn, evolvedTurn: -1, ...(me.active?.flexes ? { flexes: me.active.flexes } : {}) };
      const to = me.active ? 'bench' : 'active';
      if (to === 'active') me.active = slot; else me.bench.push(slot);
      ev.push({ type: 'played', player, uid: c.uid, to });
      break;
    }

    case 'setupDone':
      if (player === s.first) s.current = other(player);
      else {
        for (const p of s.players) p.prizes = p.deck.splice(0, s.prizeCount);
        ev.push({ type: 'prizesSet', count: s.prizeCount });
        s.current = other(s.first); // nextTurn hands over to the first player
        nextTurn(s, ev);
      }
      break;

    case 'attach': {
      const c = takeFromHand(a.uid);
      if (s.used.energy) {
        me.active!.abilityUsed = true;
        ev.push({ type: 'ability', player, uid: me.active!.uid, name: topOf(me.active!).ability!.name });
      }
      findSlot(me, a.to)!.energy.push(c);
      s.used.energy = true;
      const card = cardOf(c);
      ev.push({ type: 'attached', player, uid: c.uid, to: a.to, energy: card.category === 'Energy' ? card.types[0] : 'Colorless' });
      break;
    }

    case 'evolve': {
      const c = takeFromHand(a.uid);
      const slot = findSlot(me, a.to)!;
      const from = topOf(slot).name;
      const cured = hasCondition(slot);
      slot.stack.push(c);
      slot.evolvedTurn = s.turn;
      clearConditions(slot); // damage stays!
      ev.push({ type: 'evolved', player, uid: c.uid, to: slot.uid, from, into: topOf(slot).name, cured });
      break;
    }

    case 'trainer': {
      const c = takeFromHand(a.uid);
      const card = cardOf(c);
      if (card.category !== 'Trainer') throw new Error('gate let a non-trainer through');
      me.discard.push(c);
      if (card.trainerType === 'Supporter') s.used.supporter = true;
      ev.push({ type: 'trainer', player, uid: c.uid, cardId: c.cardId });
      const fx = card.script;
      if (fx.kind === 'heal') heal(findSlot(me, a.to!)!, fx.amount, ev);
      else if (fx.kind === 'draw') drawCards(s, player, fx.count, 'effect', ev);
      else if (fx.kind === 'refresh') {
        me.deck.push(...me.hand.splice(0));
        shuffle(s, me.deck);
        ev.push({ type: 'shuffled', player });
        drawCards(s, player, fx.count, 'effect', ev);
      } else if (fx.kind === 'switch') {
        const from = me.active!.uid;
        swapActive(me, a.to!);
        ev.push({ type: 'switched', player, from, to: a.to! });
      } else s.pending.push({ kind: 'search', player, find: fx.find });
      break;
    }

    case 'choose': {
      s.pending.shift();
      if (a.uid !== null) me.hand.push(me.deck.splice(me.deck.findIndex((c) => c.uid === a.uid), 1)[0]);
      ev.push({ type: 'searched', player, uid: a.uid });
      shuffle(s, me.deck);
      ev.push({ type: 'shuffled', player });
      break;
    }

    case 'retreat': {
      const from = me.active!;
      const pay = a.energy ?? cheapestEnergy(from, topOf(from).retreat);
      discardEnergy(me, from, pay);
      swapActive(me, a.to);
      s.used.retreat = true;
      ev.push({ type: 'retreated', player, from: from.uid, to: a.to, discarded: pay.length });
      break;
    }

    case 'attack':
      doAttack(s, player, topOf(me.active!).attacks[a.index], ev);
      ev.push({ type: 'turnEnd', player });
      s.resume = 'checkup';
      // A Bench hit still to be aimed: knockouts are counted together once it lands.
      if (s.pending.length) break;
      collectKnockouts(s, ev);
      settle(s, ev);
      break;

    case 'snipe': {
      const wait = s.pending.shift();
      if (wait?.kind !== 'snipe') break;
      benchHit(findSlot(s.players[other(player)], a.to)!, wait.amount, ev);
      collectKnockouts(s, ev);
      settle(s, ev);
      break;
    }

    case 'ability': {
      const slot = findSlot(me, a.uid)!;
      const ability = topOf(slot).ability!;
      slot.abilityUsed = true;
      slot.shield = ability.amount ?? 0;
      for (const x of slotsOf(me)) x.flexes = (x.flexes ?? 0) + 1;
      ev.push({ type: 'ability', player, uid: a.uid, name: ability.name });
      break;
    }

    case 'endTurn':
      ev.push({ type: 'turnEnd', player });
      s.resume = 'checkup';
      settle(s, ev);
      break;

    case 'takePrize': {
      s.pending.shift();
      const c = me.prizes[a.slot]!;
      me.prizes[a.slot] = null;
      me.hand.push(c);
      ev.push({ type: 'prize', player, uid: c.uid, left: prizesLeft(me) });
      settle(s, ev);
      break;
    }

    case 'promote': {
      s.pending.shift();
      const i = me.bench.findIndex((b) => b.uid === a.to);
      me.active = me.bench.splice(i, 1)[0];
      ev.push({ type: 'promoted', player, uid: a.to });
      settle(s, ev);
      break;
    }
  }
  return { ok: true, state: s, events: ev };
}

function drawCards(s: GameState, player: PlayerId, count: number, why: 'turn' | 'effect', ev: GameEvent[]) {
  const p = s.players[player];
  const got = p.deck.splice(0, count);
  p.hand.push(...got);
  ev.push({ type: 'draw', player, uids: got.map((c) => c.uid), why });
}
function heal(slot: Slot, amount: number, ev: GameEvent[]) {
  const healed = Math.min(slot.damage, amount);
  slot.damage -= healed;
  if (healed) ev.push({ type: 'heal', uid: slot.uid, amount: healed });
}
function hurt(slot: Slot, amount: number, why: 'attack' | 'poison' | 'burn' | 'confusion', ev: GameEvent[], weakness = false) {
  slot.damage = Math.min(topOf(slot).hp, slot.damage + amount);
  ev.push({ type: 'damage', uid: slot.uid, amount, why, weakness });
}
function benchHit(slot: Slot, amount: number, ev: GameEvent[]) {
  const dealt = Math.max(0, amount - (slot.shield ?? 0));
  if (dealt) hurt(slot, dealt, 'attack', ev);
}
function discardEnergy(p: PlayerState, slot: Slot, uids: string[]) {
  p.discard.push(...slot.energy.filter((e) => uids.includes(e.uid)));
  slot.energy = slot.energy.filter((e) => !uids.includes(e.uid));
}
const hasCondition = (x: Slot) => x.poisoned || x.burned || x.rotated !== null;
function clearConditions(x: Slot) { x.poisoned = false; x.burned = false; x.rotated = null; }
function setCondition(x: Slot, c: Condition) {
  if (c === 'poisoned') x.poisoned = true;
  else if (c === 'burned') x.burned = true;
  else x.rotated = c;
}
function swapActive(p: PlayerState, benchUid: string) {
  const i = p.bench.findIndex((b) => b.uid === benchUid);
  const old = p.active!;
  delete p.active!.shield;
  clearConditions(old);
  p.active = p.bench[i];
  p.bench[i] = old;
}

function doAttack(s: GameState, player: PlayerId, attack: Attack, ev: GameEvent[]) {
  const attacker = s.players[player].active!;
  const target = s.players[other(player)].active!;
  ev.push({ type: 'attack', player, uid: attacker.uid, target: target.uid, name: attack.name });
  // Confusion is checked here, when attacking, not between turns.
  if (attacker.rotated === 'confused') {
    const heads = flipCoin(s);
    ev.push({ type: 'coin', player, heads, why: `${topOf(attacker).name} is Confused. Heads: attack! Tails: it bonks itself.` });
    if (!heads) {
      ev.push({ type: 'attackFailed', player, uid: attacker.uid });
      hurt(attacker, 30, 'confusion', ev);
      return;
    }
  }
  const { amount, weakness } = attackDamage(attacker, attack, target);
  if (amount) hurt(target, amount, 'attack', ev, weakness);
  for (const fx of attack.script ?? []) {
    if (fx.kind === 'draw') drawCards(s, player, fx.count, 'effect', ev);
    else if (fx.kind === 'healSelf') heal(attacker, fx.amount, ev);
    else if (fx.kind === 'perFlex') continue; // counted in the damage
    else if (fx.kind === 'benchDamage') {
      const bench = s.players[other(player)].bench;
      if (bench.length === 1) benchHit(bench[0], fx.amount, ev);
      else if (bench.length) s.pending.push({ kind: 'snipe', player, amount: fx.amount });
    } else if (fx.kind === 'stripEnergy') {
      if (hpLeft(target) <= 0 || !target.energy.length) continue;
      if (fx.coin) {
        const heads = flipCoin(s);
        ev.push({ type: 'coin', player, heads, why: `Heads: ${topOf(target).name} loses 1 Energy!` });
        if (!heads) continue;
      }
      discardEnergy(s.players[other(player)], target, [target.energy[target.energy.length - 1].uid]);
      ev.push({ type: 'energyDiscarded', uid: target.uid, count: 1, stripped: true });
    }
    else if (fx.kind === 'discardEnergy') {
      const pay = cheapestEnergy(attacker, fx.count);
      discardEnergy(s.players[player], attacker, pay);
      ev.push({ type: 'energyDiscarded', uid: attacker.uid, count: pay.length });
    } else if (hpLeft(target) > 0) {
      if (fx.coin) {
        const heads = flipCoin(s);
        ev.push({ type: 'coin', player, heads, why: `Heads: ${topOf(target).name} is ${fx.condition === 'paralyzed' ? 'Paralyzed' : 'Confused'}!` });
        if (!heads) continue;
      }
      setCondition(target, fx.condition);
      ev.push({ type: 'condition', uid: target.uid, condition: fx.condition });
    }
  }
}

/** Pokemon Checkup. The order is fixed: Poisoned, Burned, Asleep, Paralyzed. */
function checkup(s: GameState, ev: GameEvent[]) {
  const seats: PlayerId[] = [s.current, other(s.current)];
  const actives = seats.map((p) => ({ p, slot: s.players[p].active })).filter((x): x is { p: PlayerId; slot: Slot } => !!x.slot);
  for (const { slot } of actives) if (slot.poisoned) hurt(slot, 10, 'poison', ev);
  for (const { p, slot } of actives) if (slot.burned) {
    hurt(slot, 20, 'burn', ev);
    const heads = flipCoin(s);
    ev.push({ type: 'coin', player: p, heads, why: `Heads: ${topOf(slot).name} is not Burned any more.` });
    if (heads) { slot.burned = false; ev.push({ type: 'recovered', uid: slot.uid, condition: 'burned' }); }
  }
  for (const { p, slot } of actives) if (slot.rotated === 'asleep') {
    const heads = flipCoin(s);
    ev.push({ type: 'coin', player: p, heads, why: `Heads: ${topOf(slot).name} wakes up!` });
    if (heads) { slot.rotated = null; ev.push({ type: 'recovered', uid: slot.uid, condition: 'asleep' }); }
  }
  for (const { p, slot } of actives) if (slot.rotated === 'paralyzed' && p === s.current) {
    slot.rotated = null;
    ev.push({ type: 'recovered', uid: slot.uid, condition: 'paralyzed' });
  }
}

/** Move knocked-out Pokemon to the discard pile and line up the Prize and new-Active choices they cause. */
function collectKnockouts(s: GameState, ev: GameEvent[]) {
  const order: PlayerId[] = [s.current, other(s.current)];
  const fallen: PlayerId[] = [];
  for (const p of order) {
    const me = s.players[p];
    for (const slot of slotsOf(me).filter((x) => hpLeft(x) <= 0)) {
      ev.push({ type: 'ko', player: p, uid: slot.uid, name: topOf(slot).name });
      me.discard.push(...slot.stack, ...slot.energy);
      if (me.active === slot) me.active = null;
      else me.bench = me.bench.filter((b) => b !== slot);
      fallen.push(p);
    }
  }
  // Two knockouts at once can be worth more Prizes than are left, so only those left are owed.
  for (const p of order) for (const f of fallen) {
    if (other(f) !== p) continue;
    if (s.pending.filter((q) => q.kind === 'prize' && q.player === p).length < prizesLeft(s.players[p])) s.pending.push({ kind: 'prize', player: p });
  }
  // The player about to take a turn picks a new Active first.
  for (const p of [other(s.current), s.current] as PlayerId[]) if (!s.players[p].active) s.pending.push({ kind: 'promote', player: p });
}

/** Carry on from wherever we are until someone has to decide something. */
function settle(s: GameState, ev: GameEvent[]) {
  while (s.phase !== 'over') {
    if (s.pending[0]?.kind === 'prize') return;
    if (checkWin(s, ev)) return;
    if (s.pending.length) return;
    if (s.resume === 'checkup') {
      s.resume = 'next-turn';
      ev.push({ type: 'checkup', table: cloneState(s) });
      checkup(s, ev);
      collectKnockouts(s, ev);
    } else if (s.resume === 'next-turn') {
      s.resume = 'main';
      nextTurn(s, ev);
    } else return;
  }
}

function finish(s: GameState, winner: PlayerId | null, reason: GameState['winReason'], ev: GameEvent[]) {
  s.phase = 'over';
  s.winner = winner;
  s.winReason = reason;
  s.pending = [];
  ev.push({ type: 'win', player: winner, reason: reason! });
}

/** Took every Prize, or the other side has no Pokemon left. Both at once: whoever did more of them wins. */
function checkWin(s: GameState, ev: GameEvent[]): boolean {
  const score = ([0, 1] as PlayerId[]).map((p) => {
    const prizes = prizesLeft(s.players[p]) === 0;
    const wiped = slotsOf(s.players[other(p)]).length === 0;
    return { prizes, total: Number(prizes) + Number(wiped) };
  });
  if (!score[0].total && !score[1].total) return false;
  if (score[0].total === score[1].total) finish(s, null, 'tie', ev);
  else {
    const w: PlayerId = score[0].total > score[1].total ? 0 : 1;
    finish(s, w, score[w].prizes ? 'prizes' : 'no-pokemon', ev);
  }
  return true;
}

function nextTurn(s: GameState, ev: GameEvent[]) {
  s.current = other(s.current);
  s.turn++;
  s.used = { energy: false, supporter: false, retreat: false };
  for (const p of s.players) for (const x of slotsOf(p)) { delete x.abilityUsed; delete x.flexes; }
  for (const x of slotsOf(s.players[s.current])) delete x.shield;
  ev.push({ type: 'turnStart', player: s.current, turn: s.turn });
  if (s.players[s.current].deck.length === 0) return finish(s, other(s.current), 'deck-out', ev);
  s.phase = 'draw';
}

export const newSeed = () => randomInt({ rng: (Date.now() ^ (Math.random() * 2 ** 32)) >>> 0 }, 2 ** 32);
