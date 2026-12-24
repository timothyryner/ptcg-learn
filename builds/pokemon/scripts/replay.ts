import { STARTER_EMBER, STARTER_GROVE, generateBalancedDeck } from '../src/data/decks';
import { createGame } from '../src/rules/engine';
import { playMatch } from '../src/ai/bot';

const seedArg = process.argv[2];
if (!seedArg) {
  console.error('Usage: npm run replay -- <seed> [grove|ember|generated]');
  process.exit(1);
}

const seed = Number(seedArg);
if (!Number.isFinite(seed)) {
  console.error(`Invalid seed: ${seedArg}`);
  process.exit(1);
}

const mode = process.argv[3] ?? 'grove';
const decks: [string[], string[]] =
  mode === 'ember'
    ? [STARTER_EMBER, STARTER_GROVE]
    : mode === 'generated'
      ? [generateBalancedDeck(seed), generateBalancedDeck(seed + 99)]
      : [STARTER_GROVE, STARTER_EMBER];

const start = createGame({ seed, decks });
const result = playMatch({ state: start });

console.log(
  JSON.stringify(
    {
      seed,
      mode,
      moves: result.moves,
      hung: result.hung,
      winner: result.state.winner,
      winReason: result.state.winReason,
      prizes: result.state.players.map((p) => p.prizesTaken),
      reproduce: `npm run replay -- ${seed} ${mode}`,
    },
    null,
    2,
  ),
);

if (result.hung || result.state.winner === null) {
  console.error(`FAIL seed=${seed}. Reproduce with: npm run replay -- ${seed} ${mode}`);
  process.exit(1);
}
