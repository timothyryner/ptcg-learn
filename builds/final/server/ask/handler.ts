// The helper's server logic, kept free of any platform so it can be tested without a key or a network.
export interface Question { question: string; board: string }
export interface Deps {
  /** Families type this once on the iPad. Without it, anyone who found the address could spend money. */
  familyCode: string;
  /** Counts this question against today. False once the day is used up. */
  take(): Promise<boolean>;
  ask(system: string, message: string): Promise<{ text: string; refused: boolean }>;
}
export const ORIGINS = ['https://timothyryner.github.io', 'null']; // "null" is the game opened from a file
const LIMIT = { question: 300, board: 6000 };

export const SYSTEM = `You are the friendly helper inside a card game that teaches a young child to play a Pokémon-style trading card game. The child is about seven.

Answer in plain English, in at most three short sentences. No lists, no markdown, no emoji: your words are read aloud.

Use only the rules and the table you are given. The creatures and cards are this game's own, so never guess what a card does from anything else. If the table does not show the answer, say you are not sure and suggest tapping the card to read it. You cannot make moves; tell the child what to tap or drag.

The other player's hand, both decks and the Prize cards are hidden. Never claim to know what is in them.

Only talk about this game and how to play it. For anything else, say you can only help with the game, and suggest asking a grown-up.

Rules:
- Each turn: draw a card; play Basic Pokémon to the Bench (up to 5), evolve Pokémon, play any number of Item cards and one Supporter; attach one Energy; retreat once; then attack or end the turn. Attacking ends the turn.
- A Pokémon cannot evolve on the turn it was played, or on either player's first turn. The player who goes first cannot attack or play a Supporter on their first turn.
- An attack needs the Energy shown beside it. A star means any kind of Energy. Energy stays on the Pokémon.
- Retreating discards Energy equal to the retreat cost and clears conditions.
- Weakness doubles damage. When a Pokémon's HP is used up it is knocked out, and the other player takes a Prize card.
- You win by taking all your Prize cards, by knocking out the last Pokémon the other player has in play, or if they cannot draw at the start of their turn.
- Poisoned: 10 damage after every turn. Burned: 20 damage after every turn, then a coin flip to put it out. Asleep: cannot attack or retreat; flip to wake. Paralyzed: cannot attack or retreat next turn. Confused: flip to attack, tails hurts itself.`;

const headers = (origin: string | null): Record<string, string> => ({
  'content-type': 'application/json',
  vary: 'origin',
  ...(origin && ORIGINS.includes(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type, x-family-code', 'access-control-allow-methods': 'POST, OPTIONS' } : {}),
});

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const origin = req.headers.get('origin');
  const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: headers(origin) });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: headers(origin) });
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  if (origin && !ORIGINS.includes(origin)) return reply(403, { error: 'origin' });
  const code = decodeURIComponent(req.headers.get('x-family-code') ?? '').trim().toLowerCase();
  if (!deps.familyCode || code !== deps.familyCode.trim().toLowerCase()) return reply(401, { error: 'code' });
  let q: Question;
  try {
    q = (await req.json()) as Question;
    if (typeof q.question !== 'string' || typeof q.board !== 'string' || !q.question.trim()) throw new Error();
  } catch { return reply(400, { error: 'question' }); }
  if (q.question.length > LIMIT.question || q.board.length > LIMIT.board) return reply(413, { error: 'long' });
  try {
    if (!(await deps.take())) return reply(429, { error: 'limit' });
    const answer = await deps.ask(SYSTEM, `The table right now:\n<table>\n${q.board}\n</table>\n\nThe child asks: ${q.question.trim()}`);
    if (answer.refused || !answer.text.trim()) return reply(200, { answer: 'I can only help with the game. Try asking about your cards, or ask a grown-up.' });
    return reply(200, { answer: answer.text.trim() });
  } catch (e) {
    console.error(e);
    return reply(502, { error: 'helper' });
  }
}
