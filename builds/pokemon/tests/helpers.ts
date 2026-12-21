import { STARTER_EMBER, STARTER_GROVE } from '../src/data/decks';
import { getCard } from '../src/data/cards';
import { applyAction, createGame, getLegalActions } from '../src/rules/engine';
import type { Action, GameState } from '../src/rules/types';

export function must(state: GameState, action: Action): GameState {
  const result = applyAction(state, action);
  if (!result.ok) throw new Error(`${action.type} rejected: ${result.reason}`);
  return result.state;
}

export function autoSetup(seed = 1, decks: [string[], string[]] = [STARTER_GROVE, STARTER_EMBER]): GameState {
  let state = createGame({ seed, decks });
  for (const pid of [0, 1] as const) {
    const basic = state.players[pid].hand.find((c) => getCard(c.defId).stage === 'Basic');
    if (!basic) throw new Error('No basic in opening hand');
    state = must(state, { type: 'SETUP_ACTIVE', player: pid, instanceId: basic.instanceId });
    const extra = state.players[pid].hand.find((c) => getCard(c.defId).stage === 'Basic');
    if (extra) state = must(state, { type: 'SETUP_BENCH', player: pid, instanceId: extra.instanceId });
    state = must(state, { type: 'SETUP_CONFIRM', player: pid });
  }
  return state;
}

export function playUntilMain(state: GameState): GameState {
  let next = state;
  let guard = 0;
  while (next.phase !== 'main' && next.phase !== 'game-over' && guard < 20) {
    const legal = getLegalActions(next);
    const pick =
      legal.find((a) => a.type === 'PROMOTE') ??
      legal.find((a) => a.type === 'SEARCH_SELECT') ??
      legal.find((a) => a.type === 'SEARCH_SKIP') ??
      legal[0];
    next = must(next, pick);
    guard += 1;
  }
  return next;
}
