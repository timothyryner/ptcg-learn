import { describe, expect, it } from 'vitest';
import { getCard } from '../src/data/cards';
import { validateAction } from '../src/rules/engine';
import { autoSetup, must } from './helpers';

describe('evolution', () => {
  it('cannot evolve on the first turn', () => {
    const state = autoSetup(4);
    const evo = state.players[state.currentPlayer].hand.find((c) => getCard(c.defId).stage === 'Stage1');
    if (!evo) return;
    const verdict = validateAction(state, { type: 'EVOLVE', instanceId: evo.instanceId, target: { zone: 'active' } });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason.toLowerCase()).toMatch(/evolve|turn/);
  });

  it('blocks the second player from evolving on their first turn', () => {
    let state = autoSetup(6);
    state = must(state, { type: 'END_TURN' });
    expect(state.turn).toBe(2);
    const pid = state.currentPlayer;
    const active = state.players[pid].active!;
    const evo = state.players[pid].hand.find((c) => {
      const def = getCard(c.defId);
      return def.stage === 'Stage1' && def.evolveFrom === getCard(active.stack[0].defId).name;
    });
    if (!evo) return;
    const verdict = validateAction(state, { type: 'EVOLVE', instanceId: evo.instanceId, target: { zone: 'active' } });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason.toLowerCase()).toMatch(/first turn/);
  });

  it('clears special conditions and keeps damage and energy', () => {
    let state = autoSetup(29);
    // Advance until someone can evolve or the game ends.
    let evolved = false;
    for (let i = 0; i < 40 && state.phase !== 'game-over'; i++) {
      if (state.phase !== 'main') {
        const legal = state.phase === 'search' ? { type: 'SEARCH_SKIP' as const } : { type: 'PROMOTE' as const, benchIndex: 0 };
        const result = mustSafe(state, legal);
        if (!result) break;
        state = result;
        continue;
      }
      const pid = state.currentPlayer;
      const active = state.players[pid].active;
      const evoCard = state.players[pid].hand.find((c) => {
        const def = getCard(c.defId);
        return def.stage === 'Stage1' && active && def.evolveFrom === getCard(active.stack[active.stack.length - 1].defId).name;
      });
      if (evoCard && active && state.turn > 1) {
        active.damage = 30;
        active.conditions = ['Poisoned', 'Confused'];
        active.energy.push({ instanceId: `test-energy-${i}`, defId: 'grove-013', owner: pid });
        // keep conservation by not using fake energy — instead attach from hand if possible
        active.energy.pop();
        const energy = state.players[pid].hand.find((c) => getCard(c.defId).category === 'Energy');
        if (energy && state.players[pid].energyAttachedThisTurn === 0) {
          state = must(state, { type: 'ATTACH_ENERGY', instanceId: energy.instanceId, target: { zone: 'active' } });
        }
        const beforeDamage = state.players[pid].active!.damage;
        const verdict = validateAction(state, { type: 'EVOLVE', instanceId: evoCard.instanceId, target: { zone: 'active' } });
        if (!verdict.ok) {
          state = must(state, { type: 'END_TURN' });
          continue;
        }
        state.players[pid].active!.conditions = ['Poisoned', 'Confused'];
        state.players[pid].active!.damage = beforeDamage || 20;
        const dmg = state.players[pid].active!.damage;
        const nrg = state.players[pid].active!.energy.length;
        state = must(state, { type: 'EVOLVE', instanceId: evoCard.instanceId, target: { zone: 'active' } });
        const after = state.players[pid].active!;
        expect(after.conditions).toEqual([]);
        expect(after.damage).toBe(dmg);
        expect(after.energy.length).toBe(nrg);
        expect(after.stack.length).toBe(2);
        evolved = true;
        break;
      }
      const energy = state.players[pid].hand.find((c) => getCard(c.defId).category === 'Energy');
      if (energy && state.players[pid].energyAttachedThisTurn === 0) {
        state = must(state, { type: 'ATTACH_ENERGY', instanceId: energy.instanceId, target: { zone: 'active' } });
      } else {
        state = must(state, { type: 'END_TURN' });
      }
    }
    expect(evolved || state.phase === 'game-over').toBe(true);
  });
});

function mustSafe(state: ReturnType<typeof autoSetup>, action: { type: 'SEARCH_SKIP' } | { type: 'PROMOTE'; benchIndex: number }) {
  try {
    return must(state, action);
  } catch {
    return null;
  }
}
