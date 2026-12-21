// Things that must be true after every single move, whatever the players did.
// Written against the state itself, not the engine's helpers, so a bug in the engine cannot hide itself.

import { getCard } from '../data';
import type { Action, CardInstance, GameEvent, GameState, PlayerId, PlayerState, Slot } from './types';

const inPlay = (p: PlayerState): Slot[] => [...(p.active ? [p.active] : []), ...p.bench];

export function allCards(p: PlayerState): CardInstance[] {
  return [...p.deck, ...p.hand, ...p.discard, ...p.prizes.filter((c): c is CardInstance => !!c),
    ...inPlay(p).flatMap((x) => [...x.stack, ...x.energy])];
}

export function checkInvariants(s: GameState): string[] {
  const bad: string[] = [];
  const seen = new Set<string>();
  s.players.forEach((p, i) => {
    const who = `player ${i}`;
    const cards = allCards(p);
    if (cards.length !== 60) bad.push(`${who} has ${cards.length} cards, not 60`);
    for (const c of cards) {
      if (seen.has(c.uid)) bad.push(`card ${c.uid} is in two places`);
      seen.add(c.uid);
      if (!c.uid.startsWith(`${i}-`)) bad.push(`${who} is holding the other player's card ${c.uid}`);
    }
    if (p.bench.length > 5) bad.push(`${who} has ${p.bench.length} on the bench`);
    const promoting = s.pending.some((x) => x.kind === 'promote' && x.player === i);
    if (!p.active && s.phase !== 'setup' && s.phase !== 'over' && !promoting) bad.push(`${who} has no Active Pokemon`);
    if (!p.active && p.bench.length && s.phase === 'setup') bad.push(`${who} has a bench but no Active during setup`);
    if (s.phase === 'draw' || s.phase === 'main') if (p.prizes.length !== s.prizeCount) bad.push(`${who} has ${p.prizes.length} prize places`);
    for (const x of inPlay(p)) {
      const top = getCard(x.stack[x.stack.length - 1].cardId);
      if (top.category !== 'Pokemon') { bad.push(`${x.uid} is not a Pokemon`); continue; }
      if (x.stack[0].uid !== x.uid) bad.push(`${x.uid} lost its bottom card`);
      if (x.damage < 0 || x.damage > top.hp || x.damage % 10) bad.push(`${x.uid} has ${x.damage} damage on ${top.hp} HP`);
      if (x.damage >= top.hp && s.phase !== 'over' && !s.pending.some((q) => q.kind === 'snipe')) bad.push(`${x.uid} should be knocked out`);
      x.stack.forEach((c, n) => {
        const card = getCard(c.cardId);
        const below = n ? getCard(x.stack[n - 1].cardId).name : undefined;
        if (card.category !== 'Pokemon' || card.evolveFrom !== below) bad.push(`${x.uid} has a wrong evolution stack`);
      });
      if (x.energy.some((c) => getCard(c.cardId).category !== 'Energy')) bad.push(`${x.uid} has a non-energy attached`);
      if (x !== p.active && (x.poisoned || x.burned || x.rotated)) bad.push(`${x.uid} has a Special Condition on the bench`);
    }
  });
  if ((s.phase === 'over') !== (s.winReason !== null)) bad.push('the game is over without a reason, or the reverse');
  return bad;
}

const uids = (list: (CardInstance | null)[]) => list.flatMap((c) => (c ? [c.uid] : []));
const count = (ev: GameEvent[], type: GameEvent['type'], player: number) => ev.filter((e) => e.type === type && 'player' in e && e.player === player).length;

/** Compare before and after one move. Every card that changed place needs an event that explains it. */
export function checkTransition(before: GameState, a: Action, after: GameState, ev: GameEvent[]): string[] {
  const bad: string[] = [];
  ([0, 1] as PlayerId[]).forEach((p) => {
    const b = before.players[p], n = after.players[p];
    const drawn = ev.reduce((sum, e) => sum + (e.type === 'draw' && e.player === p ? e.uids.length : 0), 0);
    const found = ev.filter((e) => e.type === 'searched' && e.player === p && e.uid).length;
    const set = ev.some((e) => e.type === 'prizesSet') ? after.prizeCount : 0;
    // Fresh Start is the one card that puts cards back; it returns the hand minus itself.
    const refreshed = a.type === 'trainer' && ev.some((e) => e.type === 'shuffled' && e.player === p) ? b.hand.length - 1 : 0;
    if (n.deck.length !== b.deck.length - drawn - found - set + refreshed) bad.push(`player ${p} deck went ${b.deck.length} -> ${n.deck.length} without a reason`);

    const taken = count(ev, 'prize', p);
    if (!set && uids(b.prizes).length - uids(n.prizes).length !== taken) bad.push(`player ${p} prizes drifted`);
    if (taken > 1) bad.push(`player ${p} took ${taken} prizes in one move`);

    const energy = (x: PlayerState) => inPlay(x).flatMap((y) => uids(y.energy));
    const had = new Set(energy(b));
    const added = energy(n).filter((u) => !had.has(u)).length;
    if (added > 1 || (added === 1 && (a.type !== 'attach' || (before.used.energy && !ev.some((e) => e.type === 'ability' && e.player === p))))) bad.push(`player ${p} attached extra energy`);

    // One knockout, exactly one Prize owed to the other player.
    const owed = (x: GameState) => x.pending.filter((q) => q.kind === 'prize' && q.player === p).length;
    const kos = count(ev, 'ko', p === 0 ? 1 : 0);
    if (after.phase !== 'over' && owed(after) !== Math.min(owed(before) - taken + kos, uids(n.prizes).length)) bad.push(`player ${p} is owed the wrong number of prizes`);

    // Cards never come back from the discard pile in this card pool.
    const pile = new Set(uids(n.discard));
    if (uids(b.discard).some((u) => !pile.has(u))) bad.push(`player ${p} lost a card from the discard pile`);
  });
  const supporters = a.type === 'trainer' && ev.some((e) => { if (e.type !== 'trainer') return false; const c = getCard(e.cardId); return c.category === 'Trainer' && c.trainerType === 'Supporter'; });
  if (supporters && before.used.supporter) bad.push('two Supporters in one turn');
  // Turns alternate; nobody is skipped.
  const starts = ev.filter((e) => e.type === 'turnStart');
  if (starts.length > 1) bad.push('two turns started in one move');
  if (starts.length === 1 && before.turn > 0 && after.current === before.current) bad.push('a player was skipped');
  if (after.turn !== before.turn + starts.length) bad.push('the turn counter drifted');
  return bad;
}

/** Work out who should have won from the final table alone, without trusting the engine's own answer. */
export function auditWinner(s: GameState): string[] {
  if (s.phase !== 'over') return ['the game is not over'];
  const left = s.players.map((p) => uids(p.prizes).length);
  const alive = s.players.map((p) => inPlay(p).length);
  const points = [0, 1].map((p) => Number(left[p] === 0) + Number(alive[1 - p] === 0));
  if (s.winReason === 'deck-out') {
    if (points[0] || points[1]) return ['deck-out was called but someone had already won'];
    return s.players[s.current].deck.length === 0 && s.winner === 1 - s.current ? [] : ['wrong deck-out result'];
  }
  if (!points[0] && !points[1]) return ['nobody met a win condition'];
  const want = points[0] === points[1] ? null : points[0] > points[1] ? 0 : 1;
  if (want !== s.winner) return [`winner should be ${want}, engine said ${s.winner}`];
  if (want !== null && s.winReason === 'prizes' && left[want] !== 0) return ['won by prizes with prizes left'];
  if (want !== null && s.winReason === 'no-pokemon' && alive[1 - want] !== 0) return ['won by no-pokemon against a living team'];
  return [];
}
