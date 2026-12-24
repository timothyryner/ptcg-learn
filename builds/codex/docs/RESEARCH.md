# Design review before implementation

[Ryan's fork of RyuuPlay](https://github.com/travtrego/ryuu-play) and [upstream](https://github.com/keeshii/ryuu-play) share TypeScript between browser and server. Browser reuse of common types is plausible, but the packaged client expects a host. Extracting the game loop and replacing its card registry is a poor fit for a new three-star game. [PokTCG](https://github.com/alexrosrgz/PokTCG) optimizes historical decks with era-specific rules. [Deckgym](https://github.com/bcollazo/deckgym-core) targets Pocket and would need Rust/browser integration. [ptcg-engine](https://github.com/gemelom/ptcg-engine) needs Python 3.12 or a bundled interpreter. No drop-in offline browser match controller identified in these project descriptions. Build a pure deterministic reducer.

[TCGdex](https://github.com/tcgdex/cards-database/blob/master/README.md) lists MIT for the database. Keep the license and notices with any future licensed data subset. Do not infer redistribution rights for underlying illustrations or text from a code or database license. Ship only original data using similar fields and local art.

[Battle Academy](https://www.pokemon.com/us/pokemon-tcg/product-gallery/pokemon-trading-card-game-battle-academy) pairs a physical board with deck guides. Use fixed locations and a prepared opening. Borrow the guided tutorial idea from digital play by showing just the next useful action and revealing targets on selection. [WebKit](https://bugs.webkit.org/show_bug.cgi?id=223473) implements speech synthesis on iOS with gesture restrictions. For v0.2 detect support, start from a tap, keep text visible and replay the last tip on demand.

## Regression plan
- Filter selection and stale references → recompute targets by instance, repeat after reload and multiple matches. No search effects.
- Stuck draw → assert phase transition, reject duplicates and cap match length.
- Prize drift and KO → compare actual zone deltas and removed fighters after every move.
- Checkup → poison only, after attack before promotion. No burn, sleep, paralysis or confusion in this pool.
- Evolution → check retained damage, energy and cleared poison.
- Card leaks → enumerate every instance including stacks after every step.
- Illegal bot access → public moves and rejection checks, seeded replay across both deck modes.
- Repeat play → fresh games in same process and browser reset.

v0.1 uses src/rules, src/data, src/ui and tests with a single-file export. v0.2 adds voice at the tip boundary. v0.3 extends the catalog and generator after balance checks.
