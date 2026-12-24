import { describe, expect, it } from 'vitest';
import { getCard } from '../src/data/cards';
import { applyAction, getLegalActions, validateAction } from '../src/rules/engine';
import { autoSetup, must } from './helpers';
import { assertInvariants } from '../src/ai/invariants';

describe('deck search and filter selection', () => {
  it('lets the player select only filtered cards and rejects others', () => {
    let state = autoSetup(17);
    let scout = state.players[state.currentPlayer].hand.find((c) => c.defId === 'grove-020' || c.defId === 'grove-019');
    let guard = 0;
    while (!scout && guard < 12) {
      state = must(state, { type: 'END_TURN' });
      scout = state.players[state.currentPlayer].hand.find((c) => c.defId === 'grove-020' || c.defId === 'grove-019');
      guard += 1;
    }
    if (!scout) return;

    state = must(state, { type: 'PLAY_TRAINER', instanceId: scout.instanceId });
    expect(state.phase).toBe('search');
    const legal = getLegalActions(state);
    const selects = legal.filter((a) => a.type === 'SEARCH_SELECT');
    expect(legal.some((a) => a.type === 'SEARCH_SKIP')).toBe(true);

    const pending = state.pendingSearch!;
    for (const action of selects) {
      if (action.type !== 'SEARCH_SELECT') continue;
      const card = state.players[pending.player].deck.find((c) => c.instanceId === action.instanceId)!;
      const def = getCard(card.defId);
      if (pending.filter.type) expect(def.types).toContain(pending.filter.type);
      if (pending.filter.stage) expect(def.stage).toBe(pending.filter.stage);
    }

    const illegalCard = state.players[pending.player].deck.find((c) => {
      const def = getCard(c.defId);
      if (pending.filter.type && !(def.types ?? []).includes(pending.filter.type)) return true;
      if (pending.filter.stage && def.stage !== pending.filter.stage) return true;
      return def.category !== 'Pokemon';
    });
    if (illegalCard) {
      const verdict = validateAction(state, { type: 'SEARCH_SELECT', instanceId: illegalCard.instanceId });
      expect(verdict.ok).toBe(false);
      const rejected = applyAction(state, { type: 'SEARCH_SELECT', instanceId: illegalCard.instanceId });
      expect(rejected.ok).toBe(false);
      expect(rejected.state.phase).toBe('search');
    }

    if (selects[0] && selects[0].type === 'SEARCH_SELECT') {
      const chosen = selects[0].instanceId;
      state = must(state, { type: 'SEARCH_SELECT', instanceId: chosen });
      expect(state.players[pending.player].hand.some((c) => c.instanceId === chosen)).toBe(true);
      expect(state.phase).toBe('main');
      assertInvariants(state);
    }
  });
});
