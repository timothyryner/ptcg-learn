# The question helper's server

The game is a static page, so it cannot hold the Claude key. This small Supabase Edge Function does.

## Set up, once

1. Run `usage.sql` in the Supabase project's SQL editor.
2. Deploy `index.ts` and `handler.ts` as a function named `ptcg-ask`, with **Verify JWT off** (the family code is the lock).
3. In **Edge Functions → Secrets**, add:
   - `ANTHROPIC_API_KEY`: a key from the Claude Console. Set a monthly spend limit there too.
   - `PTCG_FAMILY_CODE`: a few words only your family knows, such as three unrelated words.
   - Optional: `PTCG_MODEL` (default `claude-haiku-5-5`) and `PTCG_DAILY_LIMIT` (default `100`).
4. Put the function's address in `src/learn/askUrl.ts` and rebuild. While it is empty the game shows no Ask button.

## What leaves the iPad

The question, and a description of the table as the asking player can see it, with the players' seats called "you" and "the other player" instead of their names. Nothing is stored except a count of questions per day.
