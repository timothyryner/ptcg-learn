import assert from "node:assert/strict";
import {
  start,
  apply,
  legal,
  top,
  card,
  type Game,
  type Move,
} from "../src/rules";
let g = start(42);
function move(kind: Move["kind"], target?: number, id?: number, error = "") {
  const old = JSON.stringify(g),
    r = apply(g, { kind, target, id, seat: g.seat });
  assert.equal(r.error, error);
  assert.equal(JSON.stringify(g), old);
  g = r.game;
}
move("end", undefined, undefined, "Draw a card first.");
move("draw");
assert.equal(g.players[0].hand.length, 6);
move("draw", undefined, undefined, "You already drew a card.");
const [energy, basic, evo, extra] = g.players[0].hand;
move("play", undefined, energy, "Only a Basic can join the bench.");
move("play", undefined, basic);
assert.equal(g.players[0].field.length, 3);
move("attach", 0, energy);
assert.equal(g.players[0].field[0].energy.length, 1);
move("attach", 1, extra, "Only one Energy each turn.");
move("evolve", 0, evo, "Wait until your next turn to evolve.");
move("attack", 0, undefined, "No attack on the opening turn.");
move("end");
assert.equal(g.seat, 1);
move("draw");
move("attack", 0, undefined, "Needs 1 Energy.");
move("retreat", 1, undefined, "Retreat costs one Energy.");
move("attach", 0, g.players[1].hand[0]);
move("attack", 0);
assert.equal(g.players[0].field[0].damage, 20);
move("draw");
move("evolve", 0, evo);
assert.equal(g.players[0].field[0].damage, 20);
assert.equal(g.players[0].field[0].energy.length, 1);
move("retreat", 1);
assert.deepEqual(g.players[0].discard, [energy]);
move("retreat", 1, undefined, "Only one retreat each turn.");
// Public-action replay of poison, then evolution.
for (let n = 1; n < 1000; n++) {
  g = start(n);
  if (!top(g, g.players[1].field[0]).attacks[1].poison) continue;
  for (let i = 0; i < 4; i++) {
    move("draw");
    if (g.seat === 1)
      move(
        "attach",
        0,
        g.players[1].hand.find((id) => card(g, id).category === "Energy"),
      );
    if (i === 3) move("attack", 1);
    else move("end");
  }
  assert.equal(g.players[0].field[0].damage, 30);
  assert(g.players[0].field[0].poison);
  move("draw");
  move("evolve", 0, g.players[0].hand[2]);
  assert(!g.players[0].field[0].poison);
  assert.equal(g.players[0].field[0].damage, 30);
  break;
}
function check(old: Game, g: Game, m: Move) {
  const seen = new Set<number>();
  g.players.forEach((p, i) => {
    const before = old.players[i],
      ko = before.field.length - p.field.length === 1;
    const other = 1 - i;
    const scored =
      old.players[other].field.length - g.players[other].field.length === 1;
    assert.equal(p.stars, before.stars + Number(scored));
    assert.equal(p.prizes.length, 3 - p.stars);
    assert.equal(
      p.deck.length,
      before.deck.length -
        Number(m.kind === "draw" && m.seat === i && before.deck.length > 0),
    );
    assert(p.field.length || g.winner !== null);
    assert(p.field.length <= 4);
    const all = [...p.deck, ...p.discard, ...p.hand, ...p.prizes];
    p.field.forEach((u, j) => {
      assert(!j || !u.poison);
      assert(u.damage >= 0 && u.damage < top(g, u).hp);
      all.push(...u.stack, ...u.energy);
    });
    assert.equal(all.length, 60);
    for (const id of all) {
      assert.equal(Math.floor(id / 60), i);
      assert(!seen.has(id));
      seen.add(id);
    }
    if (ko) assert(p.discard.length > before.discard.length);
  });
  if (m.kind === "attach") {
    assert(!old.attached);
    assert(g.attached);
  }
  if (m.kind === "draw") assert(!g.draw);
}
const opener = [0, 0],
  wins = [0, 0],
  reasons: Record<string, number> = {};
function run(seed: number) {
  let game = start(seed, seed % 2 === 0, (seed >> 1) % 2),
    count = 0;
  while (game.winner === null) {
    assert(++count <= 500);
    const moves = legal(game);
    assert(moves.length);
    const s = game.seat;
    for (const [bad, msg] of [
      [{ kind: "end", seat: 1 - s }, "Wait for your turn."],
      game.draw
        ? [{ kind: "attack", seat: s, target: 0 }, "Draw a card first."]
        : [{ kind: "attach", seat: s, id: -1 }, "Pick a card in your hand."],
    ] as [Move, string][]) {
      const r = apply(game, bad);
      assert.equal(r.error, msg);
      assert.equal(r.game, game);
    }
    const find = (kind: string, t?: number) =>
      moves.find((m) => m.kind === kind && (t === undefined || t === m.target));
    const m =
      find("draw") ||
      find("play") ||
      find("evolve") ||
      (seed % 7 === 0 && count % 5 === 0 && find("retreat")) ||
      find("attach", game.players[s].field[0].energy.length < 2 ? 0 : 1) ||
      find("attach") ||
      find("attack", 1) ||
      find("attack") ||
      find("end")!;
    const r = apply(game, m);
    assert(!r.error);
    check(game, r.game, m);
    game = r.game;
  }
  assert(
    game.players[game.winner].stars === 3 ||
      !game.players[1 - game.winner].field.length,
  );
  opener[Number(game.winner === (seed >> 1) % 2)]++;
  wins[game.winner]++;
  reasons[game.reason] = (reasons[game.reason] || 0) + 1;
}
for (let i = 1; i <= (process.argv[2] ? 1 : 1000); i++) {
  const seed = Number(process.argv[2] || i);
  try {
    run(seed);
  } catch (e) {
    console.error("Replay: npx tsx tests/rules.ts", seed);
    throw e;
  }
}
console.log({ wins, reasons, opener });
// No reserves played. The second knockout must finish before star three.
g = start(112);
while (g.winner === null && g.turn < 50) {
  move("draw");
  const energy = legal(g).find((m) => m.kind === "attach" && m.target === 0);
  if (energy) move("attach", 0, energy.id);
  const hit = legal(g)
    .filter((m) => m.kind === "attack")
    .pop();
  if (hit) move("attack", hit.target);
  else move("end");
}
assert.equal(g.reason, "No rivals left in play!");
assert.equal(g.players[g.winner!].stars, 2);
assert.equal(g.players[1 - g.winner!].field.length, 0);
move("draw", undefined, undefined, "The match is over.");
// A stalled game ends on the first unsuccessful draw.
g = start(900);
for (let i = 0; i < 100; i++) {
  move("draw");
  move("end");
}
move("draw");
assert.equal(g.winner, 1);
assert.equal(g.players[0].hand.length, 55);

// Sea poisons both Sun creatures. The last one falls on Sun's own pass.
g = start(10);
while (g.winner === null && g.turn < 24) {
  move("draw");
  if (g.seat === 1) {
    if (g.players[1].field[0].energy.length < 2) {
      move(
        "attach",
        0,
        g.players[1].hand.find((id) => card(g, id).category === "Energy"),
      );
    }
    move("attack", g.turn === 2 ? 0 : 1);
  } else move("end");
}
assert.equal(g.winner, 1);
assert.equal(g.seat, 0);
assert.equal(g.players[0].field.length, 0);
assert.deepEqual(legal(g), []);
