import { describe, expect, it } from 'vitest';
import { STARTER_EMBER, STARTER_GROVE, generateBalancedDeck } from '../src/data/decks';
import { createGame } from '../src/rules/engine';
import { playMatch } from '../src/ai/bot';
import { MOVE_BUDGET } from '../src/rules/types';

describe('full-match simulations', () => {
  it('plays 300 seeded starter-deck matches with invariants and a move budget', () => {
    let groveWins = 0;
    let emberWins = 0;
    const failures: string[] = [];

    for (let i = 0; i < 300; i++) {
      const seed = 1000 + i;
      const swap = i % 2 === 1;
      const decks: [string[], string[]] = swap ? [STARTER_EMBER, STARTER_GROVE] : [STARTER_GROVE, STARTER_EMBER];
      try {
        const start = createGame({ seed, decks });
        const result = playMatch({ state: start, budget: MOVE_BUDGET });
        if (result.hung || result.state.winner === null) {
          failures.push(`seed=${seed} hung after ${result.moves} moves. Reproduce: npm run replay -- ${seed}`);
          continue;
        }
        const winnerDeck = swap
          ? result.state.winner === 0
            ? 'ember'
            : 'grove'
          : result.state.winner === 0
            ? 'grove'
            : 'ember';
        if (winnerDeck === 'grove') groveWins += 1;
        else emberWins += 1;
      } catch (err) {
        failures.push(`seed=${seed} ${(err as Error).message}. Reproduce: npm run replay -- ${seed}`);
      }
    }

    expect(failures, failures.slice(0, 8).join('\n')).toEqual([]);
    const total = groveWins + emberWins;
    expect(total).toBe(300);
    const groveRate = groveWins / total;
    expect(groveRate).toBeGreaterThan(0.28);
    expect(groveRate).toBeLessThan(0.72);
    console.log(`Starter balance: Grove ${groveWins} / Ember ${emberWins} (${(groveRate * 100).toFixed(1)}% Grove)`);
  });

  it('plays 250 seeded matches with procedurally generated balanced decks', () => {
    const failures: string[] = [];
    for (let i = 0; i < 250; i++) {
      const seed = 5000 + i;
      try {
        const decks: [string[], string[]] = [generateBalancedDeck(seed), generateBalancedDeck(seed + 17)];
        const start = createGame({ seed, decks });
        const result = playMatch({ state: start, budget: MOVE_BUDGET });
        if (result.hung || result.state.winner === null) {
          failures.push(`seed=${seed} generated hung. Reproduce: npm run replay -- ${seed} generated`);
        }
      } catch (err) {
        failures.push(`seed=${seed} ${(err as Error).message}. Reproduce: npm run replay -- ${seed} generated`);
      }
    }
    expect(failures, failures.slice(0, 8).join('\n')).toEqual([]);
  });
});
