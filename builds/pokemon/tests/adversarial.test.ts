import { describe, expect, it } from 'vitest';
import { createGame, getLegalActions } from '../src/rules/engine';
import { STARTER_EMBER, STARTER_GROVE } from '../src/data/decks';
import { playMatch, chooseRandomAction } from '../src/ai/bot';
import { runAdversarialProbe } from '../src/ai/adversarial';
import { autoSetup, must } from './helpers';

describe('adversarial bot', () => {
  it('rejects illegal probes with explanations and no zone mutation', () => {
    const setup = createGame({ seed: 77, decks: [STARTER_GROVE, STARTER_EMBER] });
    const reportSetup = runAdversarialProbe(setup);
    expect(reportSetup.mutated).toBe(0);
    expect(reportSetup.wrongReason).toBe(0);
    expect(reportSetup.rejected).toBeGreaterThan(0);

    let state = autoSetup(77);
    for (let i = 0; i < 25 && state.phase !== 'game-over'; i++) {
      const report = runAdversarialProbe(state);
      expect(report.mutated).toBe(0);
      expect(report.wrongReason).toBe(0);
      const legal = getLegalActions(state);
      expect(legal.length).toBeGreaterThan(0);
      state = must(state, legal[Math.min(i, legal.length - 1)]);
    }
  });

  it('plays a full match using only the public legal-action API', () => {
    const start = createGame({ seed: 88, decks: [STARTER_GROVE, STARTER_EMBER] });
    const result = playMatch({ state: start, pick: chooseRandomAction, budget: 2500 });
    expect(result.hung).toBe(false);
    expect(result.state.winner === 0 || result.state.winner === 1).toBe(true);
  });
});
