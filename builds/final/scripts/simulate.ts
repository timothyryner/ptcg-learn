// npm run simulate                          1000 matches, half starter decks, half random decks
// npm run simulate -- --seed 42 --verbose   replay one match, move by move
import { mkdirSync, writeFileSync } from 'node:fs';
import { describeFailure, simulate, type DeckMode } from '../src/ai/simulate';

const args = process.argv.slice(2);
const get = (k: string) => { const i = args.indexOf(`--${k}`); return i < 0 ? undefined : args[i + 1]; };
const has = (k: string) => args.includes(`--${k}`);
const one = get('seed');
const hostile = has('hostile');
const seeds = one ? [Number(one)] : Array.from({ length: Number(get('games') ?? 1000) }, (_, i) => i + 1);
let failed = 0, turns = 0, moves = 0, longest = 0, attempts = 0;
const reasons: Record<string, number> = {};
for (const seed of seeds) {
  const decks = (get('decks') as DeckMode) ?? (seed % 2 ? 'starter' : 'random');
  const o = { seed, decks, hostile };
  const r = simulate(o);
  if (has('verbose')) r.moves.forEach((m, i) => console.log(`${i + 1}. player ${m.player + 1} ${JSON.stringify(m.action)}`));
  if (r.problems.length) {
    failed++;
    console.error(describeFailure(r, o));
    mkdirSync('failures', { recursive: true });
    writeFileSync(`failures/seed-${seed}-${decks}.json`, JSON.stringify(r, null, 1));
  }
  reasons[r.final.winReason ?? 'none'] = (reasons[r.final.winReason ?? 'none'] ?? 0) + 1;
  turns += r.turns; moves += r.moves.length; longest = Math.max(longest, r.moves.length); attempts += r.attempts;
}
console.log({ games: seeds.length, failed, averageTurns: +(turns / seeds.length).toFixed(1), averageMoves: +(moves / seeds.length).toFixed(1), longestMoves: longest, illegalMovesTried: attempts, endings: reasons });
process.exit(failed ? 1 : 0);
