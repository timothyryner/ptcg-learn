# Wildspark handoff

Separate original game for two players. The shared README is unchanged. Vanilla TypeScript, Vite and plain CSS allow a single offline document without extra styling dependencies. The sprite atlas is an original generated illustration. No external card assets, runtime network, speech, AI opponent or account services.

## Choices worth carrying forward

- Prepared opening guarantees a lead, reserve, different playable Basic, two matching evolutions and two Energy. Both 60-card decks mirror stats. Remaining cards are shuffled. See src/data/cards.json for the 18 definitions. Category and stage fields follow TCGdex conventions. The local poison flag and sprite index are game-specific.
- Auto draw and automatic leftmost promotion remove two places a young player can get stuck. Three star race, three reserve spaces, fixed one-Energy retreat and no attack on turn one. Poison is the only condition. It ticks after each turn before replacements. Tied finishes favor the mover. No Supporters or search effects.
- The same legal move enumeration drives highlights and bots. The reducer returns a tip suitable for future speech. Invalid moves leave state unchanged. A match saves after every rendered move. Storage is browser-local, with no cross-device sync.
- 1,000 seeded simulations split evenly between starter and generated decks. Sun 512, Sea 488. Opening seat won 554. This estimates one bot policy only. Rematches randomize the opener. All bot matches ended on prizes. Dedicated scenarios cover the other endings.
- Playwright runs offline against the built file in Chromium and WebKit. Checks include an illegal drag, tip expiry, reload, tap and drag from opposite seats, restart, evolution and an entire touch-driven match. Desktop WebKit is a proxy for Safari.

## Physical iPad checklist still to run

- Portrait Safari with browser bars open and closed. Verify both edges remain visible. Read the rotated labels from the opposite chair.
- Try the attack rows, sound, restart and help with small fingers. Check for accidental taps, particularly on smaller iPads. Drag vertically and swipe long hands horizontally.
- Disconnect Wi-Fi after loading. Finish the game and listen for sounds after a gesture. Reconnect to the same URL, reload and verify the saved match.
