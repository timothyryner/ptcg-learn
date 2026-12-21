import { getCard } from '../data/cards';
import { applyAction, getLegalActions } from '../rules/engine';
import { monDef } from '../rules/helpers';
import type { Action, GameState } from '../rules/types';
import { MOVE_BUDGET } from '../rules/types';
import { assertInvariants } from './invariants';

export interface PlayResult {
  state: GameState;
  actions: Action[];
  moves: number;
  hung: boolean;
}

function scoreAction(state: GameState, action: Action): number {
  switch (action.type) {
    case 'SETUP_ACTIVE': {
      const p = state.players[action.player];
      return p.active ? 5 : 100;
    }
    case 'SETUP_BENCH':
      return 40;
    case 'SETUP_CONFIRM': {
      const p = state.players[action.player];
      return p.active ? 120 : 0;
    }
    case 'SEARCH_SELECT':
      return 80;
    case 'SEARCH_SKIP':
      return 1;
    case 'PROMOTE':
      return 100;
    case 'ATTACK': {
      const mon = state.players[state.currentPlayer].active;
      if (!mon) return 0;
      const atk = (monDef(mon).attacks ?? [])[action.attackIndex];
      return 70 + (atk?.damage ?? 0);
    }
    case 'EVOLVE':
      return 65;
    case 'ATTACH_ENERGY':
      return action.target.zone === 'active' ? 60 : 45;
    case 'PLAY_BASIC':
      return 50;
    case 'PLAY_TRAINER': {
      const card = state.players[state.currentPlayer].hand.find((c) => c.instanceId === action.instanceId);
      const kind = card ? getCard(card.defId).effect?.kind : undefined;
      if (kind === 'search') return 55;
      if (kind === 'heal') return 35;
      if (kind === 'draw') return 48;
      if (kind === 'switch') return 20;
      return 15;
    }
    case 'RETREAT':
      return 8;
    case 'END_TURN':
      return 2;
    default:
      return 0;
  }
}

export function chooseHeuristicAction(state: GameState, rng: () => number): Action | null {
  const legal = getLegalActions(state);
  if (!legal.length) return null;
  let best = legal[0];
  let bestScore = -Infinity;
  for (const action of legal) {
    const score = scoreAction(state, action) + rng() * 3;
    if (score > bestScore) {
      bestScore = score;
      best = action;
    }
  }
  return best;
}

export function chooseRandomAction(state: GameState, rng: () => number): Action | null {
  const legal = getLegalActions(state);
  if (!legal.length) return null;
  return legal[Math.floor(rng() * legal.length)];
}

export function playMatch(options: {
  state: GameState;
  budget?: number;
  pick?: (state: GameState, rng: () => number) => Action | null;
  checkInvariants?: boolean;
}): PlayResult {
  const budget = options.budget ?? MOVE_BUDGET;
  const pick = options.pick ?? chooseHeuristicAction;
  let state = options.state;
  const actions: Action[] = [];
  let moves = 0;
  let rngState = state.rngState ^ 0x9e3779b9;
  const rng = () => {
    rngState = (Math.imul(rngState ^ (rngState >>> 15), 1 | rngState) + 0x6d2b79f5) >>> 0;
    return rngState / 4294967296;
  };

  if (options.checkInvariants !== false) assertInvariants(state);

  while (state.phase !== 'game-over' && moves < budget) {
    const action = pick(state, rng);
    if (!action) {
      return { state, actions, moves, hung: true };
    }
    const beforeDeck = [state.players[0].deck.length, state.players[1].deck.length];
    const result = applyAction(state, action);
    if (!result.ok) {
      return { state, actions, moves, hung: true };
    }
    state = result.state;
    actions.push(action);
    moves += 1;
    if (options.checkInvariants !== false) {
      assertInvariants(state);
      for (const pid of [0, 1] as const) {
        const delta = beforeDeck[pid] - state.players[pid].deck.length;
        if (delta < 0 && action.type !== 'SEARCH_SELECT' && action.type !== 'SEARCH_SKIP') {
          // shuffle can reorder but not grow except failed search puts nothing back from hand
        }
        if (state.players[pid].deck.length > beforeDeck[pid] + 0 && action.type !== 'SEARCH_SKIP' && action.type !== 'SEARCH_SELECT') {
          throw new Error(`Deck grew unexpectedly for player ${pid}`);
        }
      }
    }
  }

  return { state, actions, moves, hung: state.phase !== 'game-over' };
}
