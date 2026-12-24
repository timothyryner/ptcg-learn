import pool from "../data/cards.json";
export const cards = pool;
export type Unit = {
  stack: number[];
  energy: number[];
  damage: number;
  born: number;
  poison: boolean;
};
export type Player = {
  deck: number[];
  hand: number[];
  discard: number[];
  prizes: number[];
  field: Unit[];
  stars: number;
};
export type Game = {
  seed: number;
  ids: number[];
  players: Player[];
  turn: number;
  seat: number;
  draw: boolean;
  attached: boolean;
  retreated: boolean;
  winner: number | null;
  reason: string;
};
export type Move = {
  kind: "draw" | "play" | "attach" | "evolve" | "attack" | "retreat" | "end";
  seat: number;
  id?: number;
  target?: number;
};
export const card = (g: Game, id: number) => cards[g.ids[id]];
export const top = (g: Game, u: Unit) => card(g, u.stack[u.stack.length - 1]);
const unit = (id: number, born: number): Unit => ({
  stack: [id],
  damage: 0,
  energy: [],
  born,
  poison: false,
});
export function start(seed: number, generated = false, seat = 0): Game {
  let state = seed >>> 0;
  function pick(n: number) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * n);
  }
  const ids: number[] = [];
  const players = [0, 1].map((side) => {
    const base = side * 8,
      spark = 16 + side;
    const list = Array(24).fill(spark);
    for (let i = 0; i < 4; i++)
      list.push(...Array(6).fill(base + i), ...Array(3).fill(base + i + 4));
    if (generated)
      for (let i = 0; i < 2; i++) {
        const from = base + pick(4),
          to = base + pick(4);
        list[list.indexOf(from)] = to;
        list[list.indexOf(from + 4)] = to + 4;
      }
    const deck = list.map((n) => ids.push(n) - 1);
    for (let i = 59; i > 0; i--) {
      const j = pick(i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const take = (fn: (n: number) => boolean) =>
      deck.splice(
        deck.findIndex((id) => fn(ids[id])),
        1,
      )[0];
    const basic = (n: number) => n < base + 4;
    const lead = take(basic);
    const reserve = take((n) => basic(n) && n !== ids[lead]);
    const hand = [
      take((n) => n === spark),
      take((n) => basic(n) && n !== ids[lead] && n !== ids[reserve]),
      take((n) => n === ids[lead] + 4),
      take((n) => n === spark),
      take((n) => n === ids[reserve] + 4),
    ];
    return {
      deck,
      field: [unit(lead, 0), unit(reserve, 0)],
      discard: [],
      hand,
      prizes: deck.splice(0, 3),
      stars: 0,
    };
  });
  return {
    seed,
    ids,
    players,
    turn: 1,
    seat,
    draw: true,
    attached: false,
    retreated: false,
    winner: null,
    reason: "",
  };
}
export function why(g: Game, m: Move): string {
  if (g.winner !== null) return "The match is over.";
  if (m.seat !== g.seat) return "Wait for your turn.";
  if (g.draw) return m.kind === "draw" ? "" : "Draw a card first.";
  const p = g.players[g.seat],
    a = p.field[0],
    t = p.field[m.target!],
    id = m.id!,
    c = card(g, id);
  if (["play", "attach", "evolve"].includes(m.kind) && !p.hand.includes(id))
    return "Pick a card in your hand.";
  switch (m.kind) {
    case "draw":
      return "You already drew a card.";
    case "play":
      return c.stage !== "Basic"
        ? "Only a Basic can join the bench."
        : p.field.length >= 4
          ? "Your bench is full."
          : "";
    case "attach":
      return c.category !== "Energy"
        ? "Pick an Energy card."
        : g.attached
          ? "Only one Energy each turn."
          : !t
            ? "Choose one of your creatures."
            : "";
    case "evolve":
      return !c.evolveFrom
        ? "Choose an evolution."
        : !t || top(g, t).name !== c.evolveFrom
          ? "Play this on " + c.evolveFrom + "."
          : g.turn <= 2 || t.born === g.turn
            ? "Wait until your next turn to evolve."
            : "";
    case "attack": {
      const hit = top(g, a).attacks[m.target!];
      return !Number.isInteger(m.target) || !hit
        ? "Pick an attack."
        : g.turn === 1
          ? "No attack on the opening turn."
          : a.energy.length < hit.cost.length
            ? "Needs " + hit.cost.length + " Energy."
            : "";
    }
    case "retreat":
      return !t || t === a
        ? "Pick a bench friend."
        : g.retreated
          ? "Only one retreat each turn."
          : !a.energy.length
            ? "Retreat costs one Energy."
            : "";
    case "end":
      return "";
    default:
      return "Unknown move.";
  }
}
export function legal(g: Game) {
  if (g.winner !== null) return [];
  const p = g.players[g.seat],
    moves: Move[] = [];
  function add(kind: Move["kind"], target?: number, id?: number) {
    const m = { kind, seat: g.seat, target, id };
    if (!why(g, m)) moves.push(m);
  }
  add("draw");
  add("end");
  p.field.forEach((_, i) => add("retreat", i));
  p.hand.forEach((id) => {
    const c = card(g, id);
    if (c.stage === "Basic") add("play", undefined, id);
    else
      p.field.forEach((_, i) =>
        add(c.category === "Energy" ? "attach" : "evolve", i, id),
      );
  });
  top(g, p.field[0])?.attacks.forEach((_, i) => add("attack", i));
  return moves;
}
export function apply(prev: Game, m: Move) {
  const error = why(prev, m);
  if (error) return { game: prev, error, tip: error };
  const game = structuredClone(prev),
    s = game.seat,
    p = game.players[s],
    q = game.players[1 - s],
    a = p.field[0],
    t = p.field[m.target!],
    id = m.id!;
  const use = () => p.hand.splice(p.hand.indexOf(id), 1)[0];
  let tip = "";
  switch (m.kind) {
    case "draw":
      if (p.deck.length) {
        p.hand.push(p.deck.shift()!);
        tip = "Draw one card each turn.";
      } else {
        game.winner = 1 - s;
        game.reason = "The other deck ran out.";
      }
      game.draw = false;
      break;
    case "attach":
      t.energy.push(use());
      game.attached = true;
      tip = "Energy stays after attacks.";
      break;
    case "play":
      p.field.push(unit(use(), game.turn));
      tip = "Bench friends can take over.";
      break;
    case "evolve":
      t.stack.push(use());
      t.poison = false;
      tip = "Evolution clears poison and keeps damage.";
      break;
    case "retreat":
      p.discard.push(a.energy.pop()!);
      a.poison = false;
      p.field[0] = t;
      p.field[m.target!] = a;
      game.retreated = true;
      tip = "Swapped for one Energy.";
      break;
    case "end":
    case "attack": {
      if (m.kind === "attack") {
        const hit = top(game, a).attacks[m.target!];
        q.field[0].damage += hit.damage;
        if (hit.poison) q.field[0].poison = true;
        tip = hit.name + " hit for " + hit.damage + "!";
      } else tip = "Turn passed.";
      // Check both leads before promoting either reserve.
      for (const side of game.players) {
        const u = side.field[0];
        if (u.poison && u.damage < top(game, u).hp) {
          u.damage += 10;
          tip += " Poison +10.";
        }
      }
      for (const [i, side] of game.players.entries()) {
        const u = side.field[0],
          other = game.players[1 - i];
        if (u.damage < top(game, u).hp) continue;
        side.field.shift();
        side.discard.push(...u.stack, ...u.energy);
        other.hand.push(other.prizes.shift()!);
        other.stars++;
        tip += " " + top(game, u).name + " out! +1 ★";
      }
      // A simultaneous finish favors the player who made the move.
      for (const i of [s, 1 - s]) {
        if (game.players[i].stars === 3 || !game.players[1 - i].field.length) {
          game.winner = i;
          game.reason =
            game.players[i].stars === 3
              ? "Collected all three stars!"
              : "No rivals left in play!";
          break;
        }
      }
      if (game.winner === null) {
        game.seat = 1 - s;
        game.turn++;
        game.attached = game.retreated = false;
        game.draw = true;
      }
      break;
    }
  }
  return { game, tip, error: "" };
}
