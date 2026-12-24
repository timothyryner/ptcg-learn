import "./style.css";
import {
  apply,
  card,
  top,
  legal,
  why,
  start,
  type Game,
  type Move,
  type Unit,
} from "../rules";
const root = document.querySelector("main")!,
  modal = document.querySelector("dialog")!;
const names = ["Sun", "Sea"],
  symbol = ["☀", "≋"];
const key = "wildspark-1";
let saved = true,
  muted = false,
  audio: AudioContext | undefined;
function fresh(first = false) {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  return apply(start(seed, false, first ? 0 : seed % 2), {
    kind: "draw",
    seat: first ? 0 : seed % 2,
  }).game;
}
function load() {
  try {
    muted = localStorage.getItem("quiet") === "1";
    const raw = localStorage.getItem(key);
    if (raw) {
      const data = JSON.parse(raw);
      legal(data);
      return data as Game;
    }
  } catch {}
  return fresh(true);
}
let g = load(),
  moves = legal(g);
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(g));
    saved = true;
  } catch {
    saved = false;
  }
}
function sound(kind: string) {
  if (muted || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    void ctx.resume();
    const notes: Record<string, number[]> = {
      attack: [250, 115],
      attach: [540, 810],
      evolve: [392, 494, 587],
      win: [440, 554, 659, 880],
    };
    (notes[kind] || [420]).forEach((f, i) => {
      const o = ctx.createOscillator(),
        v = ctx.createGain(),
        t = ctx.currentTime + i * 0.085;
      o.frequency.value = f;
      o.type = "triangle";
      v.gain.setValueAtTime(0.09, t);
      v.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      o.connect(v).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.23);
    });
  } catch {}
}
const bolt =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M14 1 3 14h8l-1 9 11-14h-8z"/></svg>';
const icons: Record<string, string> = {
  mute: "M3 9h4l6-5v16l-6-5H3z M17 10l5 5m0-5-5 5",
  sound: "M3 9h4l6-5v16l-6-5H3z M16 8q4 4 0 8m3-11q7 7 0 14",
  reset: "M4 4v6h6M4 10a8 8 0 1 1 1 7",
  deck: "M3 7l9-5 9 5-9 5z M3 12l9 5 9-5M3 17l9 5 9-5",
  discard: "M5 6h14l-1 15H6zM3 6h18M9 3h6M10 10v7m4-7v7",
  swap: "M3 7h17l-4-4M21 17H4l4 4",
};
function icon(k: string) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="' +
    icons[k] +
    '"/></svg>'
  );
}
const art = (id: number) =>
  g.ids[id] >= 16
    ? '<div class="art power">' + bolt + "</div>"
    : '<div class="art" style="background-position:' +
      ((g.ids[id] % 4) * 100) / 3 +
      "% " +
      (Math.floor(g.ids[id] / 4) * 100) / 3 +
      '%"></div>';
const has = (kind: string, t?: number) =>
  moves.some((m) => m.kind === kind && (t === undefined || m.target === t));
function unit(u: Unit, i: number, live: boolean) {
  const c = top(g, u),
    hp = c.hp - u.damage,
    id = u.stack[u.stack.length - 1];
  const energy = '<span class="charge">' + bolt + u.energy.length + "</span>";
  const title =
    "<strong>" + c.name + '</strong><span class="hp">' + hp + " HP</span>";
  return i
    ? '<div class="reserve" data-unit="' +
        i +
        '">' +
        art(id) +
        "<div>" +
        c.name +
        "<small>" +
        hp +
        " HP</small></div>" +
        energy +
        "</div>"
    : '<div class="lead" data-unit="0"><div class="portrait">' +
        art(id) +
        energy +
        (u.poison ? '<b class="poison">Poison</b>' : "") +
        '</div><div class="stats"><div class="title">' +
        title +
        '</div><div class="life"><div style="width:' +
        (hp * 100) / c.hp +
        '%"></div></div>' +
        c.attacks
          .map(
            (a, j) =>
              '<button data-hit="' +
              j +
              '" class="hit ' +
              (live && has("attack", j) ? "ready" : "") +
              '" ' +
              (!live || !has("attack", j) ? "disabled" : "") +
              "><span>" +
              bolt.repeat(a.cost.length) +
              "</span>" +
              a.name +
              (a.poison ? " ☠" : "") +
              "<b>" +
              a.damage +
              "</b></button>",
          )
          .join("") +
        "</div></div>";
}
function handCard(id: number, live: boolean) {
  const c = card(g, id),
    ok = live && moves.some((m) => m.id === id);
  return (
    '<button class="card ' +
    (ok ? "ok" : "") +
    '" data-id="' +
    id +
    '" ' +
    (ok ? "" : "disabled") +
    ">" +
    art(id) +
    "<b>" +
    c.name +
    "</b><span>" +
    (c.evolveFrom
      ? "↑ " + c.evolveFrom
      : c.hp
        ? "Basic · " + c.hp
        : "Attach +1") +
    "</span></button>"
  );
}
function hint() {
  if (has("attach"))
    return g.players[g.seat].field[0].energy.length >= 2
      ? "Power up a bench friend."
      : "Tap Energy, then your lead.";
  if (has("evolve")) return "Tap ↑ to evolve a friend.";
  if (has("play")) return "Tap a Basic, then a + spot.";
  if (has("attack")) return "Tap an attack to strike!";
  return g.turn === 1
    ? "No attacks yet. End turn."
    : "End turn to let your rival play.";
}
function panel(s: number) {
  const p = g.players[s],
    live = s === g.seat && g.winner === null;
  return (
    '<section class="team t' +
    s +
    (live ? " live" : "") +
    '" data-seat="' +
    s +
    '"><div class="arena"><button class="stars" data-action="prizes"><label>Prizes</label><div>' +
    [0, 1, 2]
      .map((i) => '<span class="' + (i < p.stars ? "won" : "") + '">★</span>')
      .join("") +
    "</div>" +
    p.stars +
    " / 3</button>" +
    (p.field.length
      ? unit(p.field[0], 0, live)
      : "<div>No creatures left</div>") +
    '<div class="piles">' +
    (["deck", "discard"] as const)
      .map(
        (k) =>
          '<button data-action="' +
          k +
          '">' +
          icon(k) +
          k +
          " <b>" +
          p[k].length +
          "</b></button>",
      )
      .join("") +
    "</div></div>" +
    '<div class="bench"><label>Bench</label>' +
    [1, 2, 3]
      .map((i) =>
        p.field[i]
          ? unit(p.field[i], i, live)
          : '<div class="empty" data-slot>+</div>',
      )
      .join("") +
    "<button data-switch " +
    (live && has("retreat") ? "" : "disabled") +
    ">" +
    icon("swap") +
    " Retreat</button></div>" +
    '<div class="hand">' +
    p.hand.map((id) => handCard(id, live)).join("") +
    "</div>" +
    "<footer><strong>" +
    symbol[s] +
    " Team " +
    names[s] +
    '</strong><div class="hint">' +
    (live ? hint() : "Waiting for " + names[1 - s]) +
    "</div><button data-end " +
    (live ? "" : "disabled") +
    ">" +
    (live ? "End turn ›" : "Waiting") +
    '</button></footer><div class="toast" role="status"></div></section>'
  );
}
function render() {
  moves = legal(g);
  save();
  root.innerHTML =
    panel(1) +
    '<nav class="t' +
    g.seat +
    '"><div class="logo">' +
    bolt +
    "Wildspark</div><strong>Turn " +
    g.turn +
    " <i></i> " +
    names[g.seat] +
    '’s turn</strong><div><button aria-label="How to play" data-action="help">?</button><button aria-label="Sound" data-action="sound">' +
    icon(muted ? "mute" : "sound") +
    '</button><button aria-label="Restart" data-action="reset">' +
    icon("reset") +
    "</button></div></nav>" +
    panel(0);
  if (g.winner !== null) show("win", g.winner);
  else {
    const row = root.querySelector<HTMLElement>(".live .hand")!;
    const first = row.querySelector<HTMLElement>(".ok");
    if (first && first.offsetLeft + first.offsetWidth > row.clientWidth)
      row.scrollLeft = first.offsetLeft - row.clientWidth / 2;
  }
}
let timer = 0;
function toast(message: string) {
  clearTimeout(timer);
  root.querySelectorAll(".toast").forEach((el) => {
    el.textContent = message;
    el.classList.add("show");
  });
  timer = window.setTimeout(
    () =>
      root
        .querySelectorAll(".toast")
        .forEach((el) => el.classList.remove("show")),
    2900,
  );
}
function show(k: string, s: number) {
  const p = g.players[s],
    win = k === "win",
    restart = k === "reset";
  modal.className = "t" + s;
  let body = "";
  if (win || restart)
    body =
      "<h1>" +
      (win ? "Team " + names[s] + " wins!" : "Start over?") +
      "</h1><p>" +
      (win
        ? g.reason + " • " + g.turn + " turns"
        : "This replaces the saved match.") +
      '</p><button data-action="new">New match</button>';
  else if (k === "help")
    body =
      "<h1>Race to 3 stars</h1><p>Each knockout earns a star and a prize card. You also win if your rival runs out of creatures or can’t draw.</p><ol><li>Draw is automatic. Tap or drag one Energy onto your lead or a bench friend.</li><li>Play Basics on empty bench spaces. After your first turn, evolve a matching friend that started this turn in play.</li><li>Retreat once per turn for one Energy. Evolution and retreat cure poison. Evolution keeps damage.</li><li>Tap an attack or drag it to your rival. Bolts show Energy needed. Attacks keep Energy and end your turn. The opening player skips their first attack.</li><li>☠ Poison takes 10 HP after every turn. At zero HP, the first bench friend steps in. Simultaneous wins go to the mover.</li></ol><p>Tap a creature to inspect it. Swipe long hands sideways. " +
      (saved
        ? "Saved on this device."
        : "Storage unavailable. Keep this tab open.") +
      "</p>";
  else if (k === "inspect") {
    const id = inspectId,
      c = card(g, id);
    body =
      art(id) +
      "<h1>" +
      c.name +
      "</h1><p>" +
      (c.evolveFrom ? "Evolves from " + c.evolveFrom : "Basic") +
      " · " +
      c.hp +
      " HP</p>" +
      c.attacks
        .map(
          (a) =>
            "<p>" +
            bolt.repeat(a.cost.length) +
            " " +
            a.name +
            " · " +
            a.damage +
            (a.poison ? " + poison" : "") +
            "</p>",
        )
        .join("");
  } else {
    const list = p[k as "deck" | "prizes" | "discard"];
    body =
      "<h1>" +
      names[s] +
      " " +
      k +
      " · " +
      list.length +
      '</h1><div class="list">' +
      (list.map((id) => handCard(id, false)).join("") || "Empty") +
      "</div>";
  }
  modal.innerHTML =
    "<article>" +
    body +
    '<button data-action="close">' +
    (restart ? "Keep playing" : win ? "View board" : "Got it") +
    "</button></article>";
  modal.showModal();
  modal.scrollTop = 0;
}
let inspectId = 0;
function commit(m: Move) {
  const before = g;
  const result = apply(g, m);
  if (result.error) return toast(result.error);
  g = result.game;
  if (g.draw) g = apply(g, { kind: "draw", seat: g.seat }).game;
  sound(g.winner !== null ? "win" : m.kind);
  render();
  toast(result.tip);
  g.players.forEach((player, s) => {
    if (player.stars > before.players[s].stars) {
      root
        .querySelector(
          ".t" + s + " .stars span:nth-child(" + player.stars + ")",
        )
        ?.animate(
          [
            { transform: "scale(2.3) rotate(-30deg)" },
            { transform: "scale(1)" },
          ],
          { duration: 700 },
        );
    }
  });
  if (m.kind === "attack")
    root
      .querySelector(".live .lead")
      ?.animate(
        [
          { transform: "translateX(-6px)" },
          { transform: "translateX(6px)" },
          { transform: "none" },
        ],
        { duration: 130, iterations: 2 },
      );
}
type Selection = { kind: Move["kind"]; id?: number; target?: number };
let selected: Selection | undefined,
  drag:
    | {
        x: number;
        y: number;
        el: HTMLElement;
        pointer: number;
        ghost?: HTMLElement;
      }
    | undefined;
function clear() {
  selected = undefined;
  drag?.ghost?.remove();
  drag = undefined;
  root
    .querySelectorAll(".chosen,.target")
    .forEach((e) => e.classList.remove("chosen", "target"));
  const h = root.querySelector(".live .hint");
  if (h) h.textContent = hint();
}
function choose(el: HTMLElement, m: Selection) {
  clear();
  const matches = moves.filter((a) => a.kind === m.kind && a.id === m.id);
  if (!matches.length) {
    const target =
      m.kind === "evolve"
        ? g.players[g.seat].field.findIndex(
            (u) => top(g, u).name === card(g, m.id!).evolveFrom,
          )
        : (m.target ?? 1);
    toast(why(g, { seat: g.seat, ...m, target }));
    return;
  }
  selected = m;
  el.classList.add("chosen");
  const query =
    m.kind === "play"
      ? ".live [data-slot]"
      : m.kind === "attack"
        ? "section:not(.live) .lead"
        : matches.map((a) => '.live [data-unit="' + a.target + '"]').join(",");
  root.querySelectorAll(query).forEach((e) => e.classList.add("target"));
  root.querySelector(".live .hint")!.textContent = "Tap a glowing spot.";
}
function drop(el: Element | null) {
  const m = selected,
    t = el?.closest<HTMLElement>(".target");
  clear();
  if (!m) return;
  if (t)
    return commit({
      ...m,
      seat: g.seat,
      target:
        m.target ??
        (t.dataset.unit === undefined ? undefined : Number(t.dataset.unit)),
    });
  toast(
    (
      {
        play: "Put a Basic on an empty bench spot.",
        attack: "Aim at the other lead.",
        retreat: "Choose a bench friend.",
        evolve:
          "Evolve " +
          (m.id === undefined ? "" : card(g, m.id).evolveFrom) +
          ".",
        attach: "Energy goes on your own creature.",
      } as Record<string, string>
    )[m.kind],
  );
}
root.onpointerdown = (e) => {
  if (!e.isPrimary || e.button !== 0 || drag) return;
  const el = (e.target as HTMLElement).closest<HTMLElement>(
    "[data-id],[data-hit],[data-switch]",
  );
  if (!el?.closest(".live") || (selected && el.closest(".target"))) return;
  if (el.classList.contains("chosen")) {
    clear();
    return;
  }
  if (el.dataset.id) {
    const id = Number(el.dataset.id),
      c = card(g, id);
    choose(el, {
      id,
      kind:
        c.category === "Energy" ? "attach" : c.evolveFrom ? "evolve" : "play",
    });
  } else if (el.dataset.hit)
    choose(el, { kind: "attack", target: Number(el.dataset.hit) });
  else choose(el, { kind: "retreat" });
  if (selected) {
    root.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, el, pointer: e.pointerId };
  }
};
root.onpointermove = (e) => {
  if (!drag || drag.pointer !== e.pointerId) return;
  if (!drag.ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 9) {
    const ghost = drag.el.cloneNode(true) as HTMLElement;
    ghost.classList.add("ghost", "t" + g.seat);
    ghost.style.width = drag.el.offsetWidth + "px";
    ghost.style.height = drag.el.offsetHeight + "px";
    document.body.append(ghost);
    drag.ghost = ghost;
  }
  if (drag.ghost) {
    drag.ghost.style.left = e.clientX + "px";
    drag.ghost.style.top = e.clientY + "px";
  }
};
root.onpointercancel = clear;
root.onpointerup = (e) => {
  if (!e.isPrimary || (drag && e.pointerId !== drag.pointer)) return;
  if (drag) {
    if (drag.ghost) drop(document.elementFromPoint(e.clientX, e.clientY));
    else {
      drag = undefined;
      if (selected?.kind === "attack") {
        const m = selected;
        clear();
        commit({ ...m, seat: g.seat });
      }
    }
    return;
  }
  const el = e.target as HTMLElement;
  if (el.closest("[data-action],[data-end],[data-id],[data-switch]")) return;
  if (!selected && el.closest("[data-hit]:disabled")) return;
  if (selected) return drop(el);
  const u = el.closest<HTMLElement>("[data-unit]");
  if (u) {
    const side = Number(u.closest<HTMLElement>("section")!.dataset.seat);
    inspectId = g.players[side].field[Number(u.dataset.unit)].stack.at(-1)!;
    show("inspect", side);
  }
};
document.onclick = (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
  if (!btn || btn.disabled) return;
  const k = btn.dataset.action;
  if (!k && !btn.hasAttribute("data-end")) return;
  clear();
  if (btn.hasAttribute("data-end"))
    return commit({ kind: "end", seat: g.seat });
  if (modal.open) modal.close();
  if (k === "close") return;
  if (k === "new") {
    g = fresh();
    render();
    return;
  }
  if (k === "sound") {
    muted = !muted;
    try {
      localStorage.setItem("quiet", String(+muted));
    } catch {}
    sound("play");
    render();
    return;
  }
  show(k!, Number(btn.closest<HTMLElement>("section")?.dataset.seat ?? g.seat));
};
render();
if (!saved) toast("Saving unavailable. Keep this tab open.");
