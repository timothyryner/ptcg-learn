import { describe, expect, it } from 'vitest';
import { STARTER_EMBER, STARTER_GROVE } from '../src/data/decks';
import { getCard } from '../src/data/cards';
import { applyAction, createGame, getLegalActions, validateAction } from '../src/rules/engine';
import { autoSetup, must } from './helpers';
import { assertInvariants } from '../src/ai/invariants';

describe('rules engine', () => {
  it('creates a reproducible opening from a seed', () => {
    const a = createGame({ seed: 42, decks: [STARTER_GROVE, STARTER_EMBER] });
    const b = createGame({ seed: 42, decks: [STARTER_GROVE, STARTER_EMBER] });
    expect(a.players[0].hand.map((c) => c.defId)).toEqual(b.players[0].hand.map((c) => c.defId));
    expect(a.players[0].hand.some((c) => getCard(c.defId).stage === 'Basic')).toBe(true);
  });

  it('rejects setup confirm without an Active Pokemon', () => {
    const state = createGame({ seed: 3, decks: [STARTER_GROVE, STARTER_EMBER] });
    const verdict = validateAction(state, { type: 'SETUP_CONFIRM', player: 0 });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason.toLowerCase()).toContain('active');
  });

  it('draws at the start of the first turn and places 6 prizes', () => {
    const state = autoSetup(7);
    expect(state.prizesPlaced).toBe(true);
    expect(state.players[0].prizes).toHaveLength(6);
    expect(state.players[1].prizes).toHaveLength(6);
    expect(state.phase).toBe('main');
    expect(state.players[state.currentPlayer].hand.length).toBeGreaterThanOrEqual(5);
    assertInvariants(state);
  });

  it('allows only one energy attachment per turn', () => {
    let state = autoSetup(11);
    const pid = state.currentPlayer;
    const energy = state.players[pid].hand.find((c) => getCard(c.defId).category === 'Energy');
    if (!energy) return;
    state = must(state, { type: 'ATTACH_ENERGY', instanceId: energy.instanceId, target: { zone: 'active' } });
    const second = state.players[pid].hand.find((c) => getCard(c.defId).category === 'Energy');
    if (!second) return;
    const verdict = validateAction(state, {
      type: 'ATTACH_ENERGY',
      instanceId: second.instanceId,
      target: { zone: 'active' },
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe('You already attached 1 energy this turn.');
  });

  it('rejects attacks on the first turn of the game', () => {
    const state = autoSetup(5);
    const verdict = validateAction(state, { type: 'ATTACK', attackIndex: 0 });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason.toLowerCase()).toMatch(/energy|first|attack|asleep|paralyzed/);
  });

  it('rejects playing a second Supporter in one turn', () => {
    let state = autoSetup(19);
    const pid = state.currentPlayer;
    const supporters = () => state.players[pid].hand.filter((c) => getCard(c.defId).trainerType === 'Supporter');
    if (supporters().length === 0) {
      state = must(state, { type: 'END_TURN' });
    }
    const first = state.players[state.currentPlayer].hand.find((c) => getCard(c.defId).trainerType === 'Supporter');
    if (!first) return;
    state = must(state, { type: 'PLAY_TRAINER', instanceId: first.instanceId });
    const second = state.players[state.currentPlayer].hand.find((c) => getCard(c.defId).trainerType === 'Supporter');
    if (!second) return;
    const verdict = validateAction(state, { type: 'PLAY_TRAINER', instanceId: second.instanceId });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toContain('Supporter');
  });

  it('ends the turn and gives the other player a draw', () => {
    let state = autoSetup(21);
    const first = state.currentPlayer;
    const handBefore = state.players[first === 0 ? 1 : 0].hand.length;
    state = must(state, { type: 'END_TURN' });
    expect(state.currentPlayer).not.toBe(first);
    expect(state.players[state.currentPlayer].hand.length).toBe(handBefore + 1);
  });

  it('emits kid-friendly rejection tips without changing zones', () => {
    const state = autoSetup(8);
    const before = JSON.stringify(state.players);
    const result = applyAction(state, { type: 'PLAY_BASIC', instanceId: 'missing' });
    expect(result.ok).toBe(false);
    expect(result.reason).toBeTruthy();
    expect(result.state.lastTip?.outcome).toBe('rejected');
    expect(JSON.stringify(result.state.players)).toBe(before);
  });

  it('lists only legal actions through the public API', () => {
    const state = autoSetup(13);
    for (const action of getLegalActions(state)) {
      expect(validateAction(state, action).ok).toBe(true);
    }
  });
});
