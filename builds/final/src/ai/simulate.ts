// Plays whole matches with nobody watching and checks every rule after every move.

import { CARDS, expandDeck, DECKS } from '../data';
import { actorOf, apply, check, createGame, legalActions } from '../rules/engine';
import { auditWinner, checkInvariants, checkTransition } from '../rules/invariants';
import { randomInt } from '../rules/rng';
import type { Action, GameState, PlayerId, PokemonCard } from '../rules/types';
import { illegalMoves } from './adversary';
import { randomBot, smartBot, type Bot } from './bot';

export const MOVE_BUDGET = 3000;
export type DeckMode = 'starter' | 'random';
export interface SimOptions { seed: number; decks?: DeckMode; bots?: [Bot, Bot]; prizes?: number; hostile?: boolean }
export interface SimResult {
  seed: number; problems: string[]; moves: { player: PlayerId; action: Action }[]; final: GameState;
  turns: number; deckIds: [string, string]; attempts: number;
}

/** A random but fair 60: two evolving families, two loners, the usual helpers, and energy that matches. */
export function randomDeck(rng: { rng: number }): string[] {
  const mons = CARDS.filter((c): c is PokemonCard => c.category === 'Pokemon');
  const pick = <T,>(list: T[]) => list[randomInt(rng, list.length)];
  const roots = mons.filter((c) => c.stage === 'Basic' && mons.some((m) => m.evolveFrom === c.name));
  const first = pick(roots);
  const second = pick(roots.filter((r) => r !== first));
  const ids: string[] = [];
  const add = (id: string, n: number) => { for (let i = 0; i < n; i++) ids.push(id); };
  for (const root of [first, second]) {
    add(root.id, 4);
    const one = mons.find((m) => m.evolveFrom === root.name)!;
    add(one.id, 2 + randomInt(rng, 2));
    const two = mons.find((m) => m.evolveFrom === one.name);
    if (two) add(two.id, 1 + randomInt(rng, 2));
  }
  const loners = mons.filter((c) => c.stage === 'Basic' && !roots.includes(c) && [first.types[0], second.types[0], 'Colorless'].includes(c.types[0]));
  for (const l of loners) add(l.id, randomInt(rng, 4));
  const helpers = CARDS.filter((c) => c.category === 'Trainer').flatMap((c) => [c.id, c.id, c.id, c.id]);
  const target = 40 + randomInt(rng, 5);
  while (ids.length < target && helpers.length) ids.push(...helpers.splice(randomInt(rng, helpers.length), 1));
  // A Colorless family runs on anything, so it borrows whatever the other family uses.
  const kinds = CARDS.filter((c) => c.category === 'Energy');
  const energy = [first, second].map((r) => (kinds.find((c) => c.types[0] === r.types[0]) ?? kinds.find((c) => c.types[0] === first.types[0] || c.types[0] === second.types[0]) ?? kinds[0]).id);
  while (ids.length < 60) ids.push(energy[ids.length % 2]);
  return ids;
}

export function simulate(o: SimOptions): SimResult {
  // The bots' dice are separate from the match's dice, so a saved list of moves replays on its own.
  const dice = { rng: (o.seed ^ 0x9e3779b9) >>> 0 };
  const starters = [DECKS[randomInt(dice, DECKS.length)], DECKS[randomInt(dice, DECKS.length)]];
  const random = o.decks === 'random';
  const decks: [string[], string[]] = random ? [randomDeck(dice), randomDeck(dice)] : [expandDeck(starters[0]), expandDeck(starters[1])];
  const bots = o.bots ?? ([0, 1].map(() => (randomInt(dice, 3) ? smartBot : randomBot)) as [Bot, Bot]);
  let { state } = createGame({ seed: o.seed, decks, prizes: o.prizes ?? [3, 6][randomInt(dice, 2)] });
  const deckIds: [string, string] = random ? ['random', 'random'] : [starters[0].id, starters[1].id];
  const moves: SimResult['moves'] = [];
  const problems = checkInvariants(state);
  let attempts = 0;

  while (state.phase !== 'over' && !problems.length) {
    if (moves.length >= MOVE_BUDGET) { problems.push(`no winner after ${MOVE_BUDGET} moves`); break; }
    const player = actorOf(state);
    const legal = legalActions(state);
    if (!legal.length) { problems.push(`player ${player} is stuck with no legal move`); break; }
    if (o.hostile) {
      const frozen = JSON.stringify(state);
      for (const m of illegalMoves(state, dice)) {
        attempts++;
        const r = apply(state, m.player, m.action);
        if (r.ok) problems.push(`allowed an illegal move (${m.why}): ${JSON.stringify(m.action)}`);
        else if (!m.expect.includes(r.rejection.code)) problems.push(`${m.why}: said "${r.rejection.code}", expected ${m.expect.join(' or ')}`);
        else if (!r.rejection.message || r.rejection.message.length > 90 || /undefined/.test(r.rejection.message)) problems.push(`bad message for ${m.why}: ${r.rejection.message}`);
      }
      if (JSON.stringify(state) !== frozen) problems.push('a rejected move changed the game');
      if (problems.length) break;
    }
    const action = bots[player](state, dice);
    if (check(state, player, action)) { problems.push(`bot chose an illegal move: ${JSON.stringify(action)}`); break; }
    const r = apply(state, player, action);
    if (!r.ok) { problems.push('gate and engine disagree'); break; }
    moves.push({ player, action });
    problems.push(...checkInvariants(r.state), ...checkTransition(state, action, r.state, r.events));
    state = r.state;
  }
  if (!problems.length) problems.push(...auditWinner(state));
  return { seed: o.seed, problems, moves, final: state, turns: state.turn, deckIds, attempts };
}

/** How to see a failure again. Printed with every failing match. */
export const describeFailure = (r: SimResult, o: SimOptions) =>
  `seed ${r.seed} (${o.decks ?? 'starter'} decks) failed at move ${r.moves.length}: ${r.problems.join('; ')}\n` +
  `  replay: npm run simulate -- --seed ${r.seed} --decks ${o.decks ?? 'starter'}${o.hostile ? ' --hostile' : ''} --verbose`;
