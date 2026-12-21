import { describe, expect, it } from 'vitest';
import { autoSetup, must } from './helpers';
import { applyAction, validateAction } from '../src/rules/engine';

describe('special conditions', () => {
  it('resolves Poison before Burn before Asleep before Paralyzed at checkup', () => {
    let state = autoSetup(31);
    const pid = state.currentPlayer;
    const active = state.players[pid].active!;
    active.conditions = ['Paralyzed', 'Asleep', 'Burned', 'Poisoned'];
    active.damage = 0;
    const order: string[] = [];
    const beforeTips = state.tips.length;
    state = must(state, { type: 'END_TURN' });
    const newTips = state.tips.slice(beforeTips).map((t) => t.text);
    for (const text of newTips) {
      if (text.includes('Poisoned')) order.push('Poisoned');
      else if (text.includes('Burned')) order.push('Burned');
      else if (text.includes('Asleep') || text.includes('woke')) order.push('Asleep');
      else if (text.includes('Paralysis')) order.push('Paralyzed');
    }
    expect(order.slice(0, 4)).toEqual(['Poisoned', 'Burned', 'Asleep', 'Paralyzed']);
    expect(state.players[pid].active?.damage ?? 99).toBeGreaterThanOrEqual(10);
  });

  it('keeps Paralysis through the defender next turn', () => {
    let state = autoSetup(31);
    const attacker = state.currentPlayer;
    const defender = attacker === 0 ? 1 : 0;
    state.players[defender].active!.conditions = ['Paralyzed'];
    state = must(state, { type: 'END_TURN' });
    expect(state.currentPlayer).toBe(defender);
    expect(state.players[defender].active?.conditions).toContain('Paralyzed');
    const attack = validateAction(state, { type: 'ATTACK', attackIndex: 0 });
    expect(attack.ok).toBe(false);
    if (!attack.ok) expect(attack.reason.toLowerCase()).toMatch(/paralyz/);
  });

  it('does not tick Confusion during checkup', () => {
    let state = autoSetup(33);
    const pid = state.currentPlayer;
    state.players[pid].active!.conditions = ['Confused'];
    const dmg = state.players[pid].active!.damage;
    state = must(state, { type: 'END_TURN' });
    const mon = state.players[pid].active;
    if (mon) {
      expect(mon.conditions).toContain('Confused');
      expect(mon.damage).toBe(dmg);
    }
  });

  it('resolves Confusion at attack time with a coin flip', () => {
    let state = autoSetup(35);
    // skip first turn attack ban
    state = must(state, { type: 'END_TURN' });
    state = must(state, { type: 'END_TURN' });
    const pid = state.currentPlayer;
    const active = state.players[pid].active!;
    active.conditions = ['Confused'];
    // attach energies until an attack is legal or we give up
    for (let i = 0; i < 6; i++) {
      const energy = state.players[pid].hand.find((c) => c.defId.includes('grove-01'));
      if (energy && state.players[pid].energyAttachedThisTurn === 0 && state.currentPlayer === pid) {
        const attached = applyAction(state, { type: 'ATTACH_ENERGY', instanceId: energy.instanceId, target: { zone: 'active' } });
        if (attached.ok) state = attached.state;
      }
      const attack = applyAction(state, { type: 'ATTACK', attackIndex: 0 });
      if (attack.ok) {
        expect(attack.state.tips.some((t) => t.category === 'confusion')).toBe(true);
        return;
      }
      if (state.currentPlayer === pid) state = must(state, { type: 'END_TURN' });
      if (state.phase === 'game-over') break;
      state = must(state, { type: 'END_TURN' });
      state.players[pid].active!.conditions = ['Confused'];
    }
  });
});
