import { getCard } from '../data/cards';
import { cardArtSvg, typeColor } from '../data/art';
import { STARTER_EMBER, STARTER_GROVE } from '../data/decks';
import { applyAction, createGame, getLegalActions, validateAction } from '../rules/engine';
import { monDef, remainingHp } from '../rules/helpers';
import type { Action, BenchTarget, CardInstance, GameState, PlayerId, PokemonInPlay } from '../rules/types';
import { setMuted, sfx, unlockAudio } from '../audio/sfx';
import { clearMatch, loadMatch, saveMatch } from '../save/storage';

type Pacing = 'young' | 'standard';

interface UiState {
  game: GameState;
  seed: number;
  selected: string | null;
  pacing: Pacing;
  muted: boolean;
  confirmReset: boolean;
  lastSpokenTipId: string | null;
}

let ui: UiState;
let tipTimer: number | null = null;

function newSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
}

function freshGame(seed = newSeed()): GameState {
  return createGame({ seed, decks: [STARTER_GROVE, STARTER_EMBER] });
}

function persist(): void {
  saveMatch({ state: ui.game, pacing: ui.pacing, muted: ui.muted });
}

function legalSet(state: GameState): Action[] {
  return getLegalActions(state);
}

function isInteractivePlayer(pid: PlayerId): boolean {
  const g = ui.game;
  if (g.phase === 'game-over') return false;
  if (g.phase === 'setup') return !g.setupReady[pid];
  if (g.phase === 'promote') return g.pendingPromote === pid;
  if (g.phase === 'search') return g.pendingSearch?.player === pid;
  return g.currentPlayer === pid;
}

function dispatch(action: Action): void {
  unlockAudio();
  const beforeWinner = ui.game.winner;
  const result = applyAction(ui.game, action);
  ui.game = result.state;
  ui.selected = null;
  if (!result.ok) sfx.illegal();
  else if (action.type === 'ATTACH_ENERGY') sfx.attach();
  else if (action.type === 'EVOLVE') sfx.evolve();
  else if (action.type === 'ATTACK') sfx.attack();
  else if (action.type === 'PLAY_BASIC' || action.type === 'PLAY_TRAINER') sfx.play();
  if (ui.game.players[0].prizesTaken + ui.game.players[1].prizesTaken > 0 && result.ok && action.type === 'ATTACK') {
    sfx.prize();
  }
  if (ui.game.winner !== null && beforeWinner === null) sfx.win();
  persist();
  render();
  showTip();
}

function showTip(): void {
  const tip = ui.game.lastTip;
  const el = document.getElementById('rule-tip');
  if (!el || !tip) return;
  el.textContent = tip.text;
  el.dataset.outcome = tip.outcome;
  el.classList.remove('hidden', 'tip-fade');
  void el.offsetWidth;
  el.classList.add('tip-fade');
  if (tipTimer) window.clearTimeout(tipTimer);
  const ms = ui.pacing === 'young' ? 6000 : 3200;
  tipTimer = window.setTimeout(() => el.classList.add('hidden'), ms);
}

function cardHtml(card: CardInstance, opts: { interactive: boolean; selected: boolean; small?: boolean }): string {
  const def = getCard(card.defId);
  const color = typeColor(def.types?.[0] ?? def.energyType);
  return `<button class="card touch-target relative shrink-0 rounded-lg border-2 bg-slate-800 p-1 text-left shadow ${
    opts.selected ? 'border-amber-300 card-lift' : 'border-slate-600'
  } ${opts.interactive ? 'cursor-pointer' : 'opacity-80'}"
    style="width:${opts.small ? 64 : 78}px;min-height:44px;border-color:${opts.selected ? '#fcd34d' : color}"
    data-instance="${card.instanceId}"
    data-interactive="${opts.interactive ? '1' : '0'}"
    draggable="${opts.interactive ? 'true' : 'false'}"
    ${opts.interactive ? '' : 'tabindex="-1"'}>
    <div class="h-10 w-full overflow-hidden">${cardArtSvg(def)}</div>
    <div class="truncate text-[11px] font-bold leading-tight">${def.name}</div>
    <div class="text-[10px] text-slate-300">${def.hp ? `${def.hp} HP` : def.category}</div>
  </button>`;
}

function monHtml(mon: PokemonInPlay | null, pid: PlayerId, target: BenchTarget, highlight: boolean): string {
  if (!mon) {
    return `<div class="flex h-16 w-16 items-center justify-center rounded-xl border border-dashed border-slate-500 text-xs text-slate-400" data-drop-player="${pid}" data-drop-zone="${target.zone}" data-drop-index="${target.zone === 'bench' ? target.index : ''}">Empty</div>`;
  }
  const def = monDef(mon);
  const top = mon.stack[mon.stack.length - 1];
  return `<div class="relative rounded-xl border-2 p-1 ${highlight ? 'border-lime-300 bg-lime-900/40' : 'border-slate-500 bg-slate-800'}"
      data-drop-player="${pid}" data-drop-zone="${target.zone}" data-drop-index="${target.zone === 'bench' ? target.index : ''}"
      data-testid="mon-${pid}-${target.zone}${target.zone === 'bench' ? '-' + target.index : ''}">
      ${cardHtml(top, { interactive: false, selected: false, small: true })}
      <div class="text-[11px] font-bold">${def.name}</div>
      <div class="text-[11px]">HP ${Math.max(0, remainingHp(mon))}/${def.hp}</div>
      <div class="text-[10px] text-rose-300">DMG ${mon.damage}</div>
      <div class="text-[10px] text-amber-200">${mon.energy.length} Energy</div>
      <div class="text-[10px] text-fuchsia-200">${mon.conditions.join(', ')}</div>
    </div>`;
}

function zoneRow(cards: CardInstance[], _pid: PlayerId, interactive: boolean, label: string): string {
  return `<div class="min-w-0">
    <div class="mb-1 text-xs font-bold uppercase tracking-wide text-slate-300">${label} (${cards.length})</div>
    <div class="flex gap-1 overflow-x-auto pb-1">${cards
      .map((c) => cardHtml(c, { interactive, selected: ui.selected === c.instanceId, small: true }))
      .join('')}</div>
  </div>`;
}

function playerPanel(pid: PlayerId): string {
  const p = ui.game.players[pid];
  const interactive = isInteractivePlayer(pid);
  const rotate = pid === 1 ? 'rotate-180' : '';
  const legal = legalSet(ui.game);
  const canConfirm = legal.some((a) => a.type === 'SETUP_CONFIRM' && a.player === pid);
  return `<section class="${rotate} flex h-[34%] min-h-0 flex-col gap-1 overflow-y-auto border-slate-700 bg-slate-900/90 px-2 py-1" data-testid="player-panel-${pid}" data-player="${pid}">
    <div class="flex items-center justify-between">
      <div class="text-lg font-black">Player ${pid + 1}</div>
      <div class="text-xs">Prizes ${p.prizes.length} · Deck ${p.deck.length} · Discard ${p.discard.length}</div>
    </div>
    ${zoneRow(p.hand, pid, interactive, 'Hand')}
    <div class="flex gap-2 overflow-x-auto">
      <div>
        <div class="text-[10px] uppercase text-slate-400">Active</div>
        ${monHtml(p.active, pid, { zone: 'active' }, Boolean(ui.selected))}
      </div>
      <div class="flex gap-1">
        ${p.bench.map((m, i) => monHtml(m, pid, { zone: 'bench', index: i }, Boolean(ui.selected))).join('')}
        ${p.bench.length < 5 ? monHtml(null, pid, { zone: 'bench', index: p.bench.length }, false) : ''}
      </div>
    </div>
    ${
      ui.game.phase === 'search' && interactive
        ? zoneRow(p.deck, pid, true, 'Deck search')
        : ''
    }
    ${
      ui.game.phase === 'setup' && canConfirm
        ? `<button class="touch-target rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold" data-action="setup-confirm" data-player="${pid}">Ready!</button>`
        : ''
    }
    ${
      ui.game.phase === 'main' && interactive
        ? `<div class="flex flex-wrap gap-2">
            ${(p.active ? monDef(p.active).attacks ?? [] : [])
              .map(
                (atk, i) =>
                  `<button class="touch-target rounded-lg bg-rose-600 px-3 py-2 text-sm font-bold" data-action="attack" data-index="${i}">${atk.name}</button>`,
              )
              .join('')}
            ${p.bench
              .map(
                (_, i) =>
                  `<button class="touch-target rounded-lg bg-sky-700 px-3 py-2 text-sm font-bold" data-action="retreat" data-index="${i}">Retreat ${i + 1}</button>`,
              )
              .join('')}
            <button class="touch-target rounded-lg bg-slate-600 px-3 py-2 text-sm font-bold" data-action="end-turn">End turn</button>
          </div>`
        : ''
    }
    ${
      ui.game.phase === 'promote' && interactive
        ? `<div class="text-sm font-bold">Choose a Benched Pokemon to promote.</div>`
        : ''
    }
    ${
      ui.game.phase === 'search' && interactive
        ? `<button class="touch-target rounded-lg bg-slate-600 px-3 py-2 text-sm font-bold" data-action="search-skip">Skip search</button>`
        : ''
    }
  </section>`;
}

function arenaHtml(): string {
  const g = ui.game;
  const turnText =
    g.phase === 'setup'
      ? 'Setup: each player chooses an Active Pokemon'
      : g.phase === 'game-over'
        ? `Player ${(g.winner ?? 0) + 1} wins! ${g.winReason ?? ''}`
        : `Player ${g.currentPlayer + 1}'s turn · Turn ${g.turn}`;
  return `<section class="flex h-[32%] flex-col items-center justify-center gap-2 bg-gradient-to-b from-emerald-950 to-slate-900 px-2" data-testid="arena">
    <div class="text-center text-xl font-black" data-testid="turn-indicator">${turnText}</div>
    <div class="flex items-end gap-6">
      <div class="rotate-180">${monHtml(g.players[1].active, 1, { zone: 'active' }, false)}</div>
      <div class="text-2xl font-black text-amber-300">VS</div>
      <div>${monHtml(g.players[0].active, 0, { zone: 'active' }, false)}</div>
    </div>
    <div class="flex gap-4 text-sm">
      <div class="prize-pop">P1 prizes left: ${g.players[0].prizes.length}</div>
      <div class="prize-pop">P2 prizes left: ${g.players[1].prizes.length}</div>
    </div>
    <div id="rule-tip" data-testid="rule-tip" class="hidden max-w-xl rounded-xl bg-amber-200 px-4 py-2 text-center text-base font-bold text-slate-900"></div>
    <button class="touch-target rounded-lg bg-amber-500 px-3 py-2 text-sm font-bold text-slate-900" data-action="replay-tip" data-testid="replay-tip">Replay last tip</button>
    ${
      g.phase === 'setup'
        ? `<div class="flex gap-2">
            ${([0, 1] as PlayerId[])
              .filter((pid) => getLegalActions(g).some((a) => a.type === 'SETUP_CONFIRM' && a.player === pid))
              .map(
                (pid) =>
                  `<button class="touch-target rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold" data-action="setup-confirm" data-player="${pid}">Player ${pid + 1} Ready!</button>`,
              )
              .join('')}
          </div>`
        : ''
    }
  </section>`;
}

function parentBar(): string {
  return `<div class="absolute left-2 top-1/2 z-50 flex -translate-y-1/2 flex-col gap-2" data-testid="parent-controls">
    <button class="touch-target rounded-lg bg-white/90 px-3 py-2 text-xs font-bold text-slate-900" data-action="reset" data-testid="reset-match">New match</button>
    <button class="touch-target rounded-lg bg-white/90 px-3 py-2 text-xs font-bold text-slate-900" data-action="pacing" data-testid="pacing-toggle">${
      ui.pacing === 'young' ? 'Pacing: 7yo' : 'Pacing: 10yo'
    }</button>
    <button class="touch-target rounded-lg bg-white/90 px-3 py-2 text-xs font-bold text-slate-900" data-action="mute" data-testid="mute-toggle">${
      ui.muted ? 'Unmute' : 'Mute'
    }</button>
    ${
      ui.confirmReset
        ? `<button class="touch-target rounded-lg bg-rose-500 px-3 py-2 text-xs font-bold" data-action="reset-confirm" data-testid="reset-confirm">Confirm reset</button>`
        : ''
    }
  </div>`;
}

function render(): void {
  const root = document.getElementById('app');
  if (!root) return;
  document.body.classList.toggle('pacing-slow', ui.pacing === 'young');
  document.body.classList.toggle('text-lg', ui.pacing === 'young');
  root.innerHTML = `<div class="relative flex h-full w-full flex-col" data-testid="board">
    ${playerPanel(1)}
    ${arenaHtml()}
    ${playerPanel(0)}
    ${parentBar()}
  </div>`;
  bind();
}

function findCardOwner(instanceId: string): { pid: PlayerId; card: CardInstance } | null {
  for (const pid of [0, 1] as PlayerId[]) {
    const p = ui.game.players[pid];
    const all = [...p.hand, ...p.deck, ...p.discard, ...p.prizes];
    const card = all.find((c) => c.instanceId === instanceId);
    if (card) return { pid, card };
  }
  return null;
}

function tryPlaySelected(instanceId: string, drop?: { pid: PlayerId; target: BenchTarget }): void {
  const found = findCardOwner(instanceId);
  if (!found) return;
  const def = getCard(found.card.defId);
  const g = ui.game;

  if (g.phase === 'setup') {
    const active: Action = { type: 'SETUP_ACTIVE', player: found.pid, instanceId };
    if (validateAction(g, active).ok && (!drop || drop.target.zone === 'active')) {
      dispatch(active);
      return;
    }
    const bench: Action = { type: 'SETUP_BENCH', player: found.pid, instanceId };
    if (validateAction(g, bench).ok) {
      dispatch(bench);
      return;
    }
    dispatch(active);
    return;
  }

  if (g.phase === 'search') {
    dispatch({ type: 'SEARCH_SELECT', instanceId });
    return;
  }

  if (g.phase === 'promote' && drop?.target.zone === 'bench') {
    dispatch({ type: 'PROMOTE', benchIndex: drop.target.index });
    return;
  }

  if (drop && drop.pid !== found.pid) {
    dispatch({ type: 'PLAY_BASIC', instanceId: 'not-your-side' });
    return;
  }

  if (def.category === 'Energy' && drop) {
    dispatch({ type: 'ATTACH_ENERGY', instanceId, target: drop.target });
    return;
  }
  if (def.stage === 'Stage1' && drop) {
    dispatch({ type: 'EVOLVE', instanceId, target: drop.target });
    return;
  }
  if (def.stage === 'Basic') {
    dispatch({ type: 'PLAY_BASIC', instanceId });
    return;
  }
  if (def.category === 'Trainer') {
    dispatch({ type: 'PLAY_TRAINER', instanceId });
    return;
  }
  if (def.category === 'Energy') {
    dispatch({ type: 'ATTACH_ENERGY', instanceId, target: { zone: 'active' } });
    return;
  }
  dispatch({ type: 'PLAY_BASIC', instanceId });
}

function bind(): void {
  const root = document.getElementById('app');
  if (!root) return;

  root.querySelectorAll<HTMLElement>('[data-instance]').forEach((el) => {
    const id = el.dataset.instance!;
    const interactive = el.dataset.interactive === '1';
    el.addEventListener('click', (ev) => {
      if (!interactive) {
        if (ui.game.phase === 'search') {
          ev.stopPropagation();
          dispatch({ type: 'SEARCH_SELECT', instanceId: id });
        }
        return;
      }
      ev.stopPropagation();
      if (ui.selected === id) tryPlaySelected(id);
      else {
        ui.selected = id;
        render();
      }
    });
    el.addEventListener('dragstart', (ev) => {
      if (!interactive) {
        ev.preventDefault();
        return;
      }
      ui.selected = id;
      el.classList.add('card-lift');
      (ev as DragEvent).dataTransfer?.setData('text/plain', id);
    });
    el.addEventListener('pointerdown', () => {
      if (interactive) el.classList.add('card-lift');
    });
  });

  root.querySelectorAll<HTMLElement>('[data-drop-zone]').forEach((el) => {
    el.addEventListener('dragover', (ev) => ev.preventDefault());
    el.addEventListener('drop', (ev) => {
      ev.preventDefault();
      const id = (ev as DragEvent).dataTransfer?.getData('text/plain') || ui.selected;
      if (!id) return;
      const pid = Number(el.dataset.dropPlayer) as PlayerId;
      const zone = el.dataset.dropZone as 'active' | 'bench';
      const target: BenchTarget = zone === 'active' ? { zone: 'active' } : { zone: 'bench', index: Number(el.dataset.dropIndex || 0) };
      tryPlaySelected(id, { pid, target });
    });
    el.addEventListener('click', () => {
      if (ui.game.phase === 'promote') {
        const zone = el.dataset.dropZone;
        if (zone === 'bench') dispatch({ type: 'PROMOTE', benchIndex: Number(el.dataset.dropIndex || 0) });
        return;
      }
      if (!ui.selected) return;
      const pid = Number(el.dataset.dropPlayer) as PlayerId;
      const zone = el.dataset.dropZone as 'active' | 'bench';
      const target: BenchTarget = zone === 'active' ? { zone: 'active' } : { zone: 'bench', index: Number(el.dataset.dropIndex || 0) };
      tryPlaySelected(ui.selected, { pid, target });
    });
  });

  root.querySelectorAll<HTMLElement>('[data-action]').forEach((el) => {
    el.addEventListener('click', () => {
      const action = el.dataset.action;
      if (action === 'setup-confirm') dispatch({ type: 'SETUP_CONFIRM', player: Number(el.dataset.player) as PlayerId });
      if (action === 'attack') dispatch({ type: 'ATTACK', attackIndex: Number(el.dataset.index) });
      if (action === 'retreat') dispatch({ type: 'RETREAT', benchIndex: Number(el.dataset.index) });
      if (action === 'end-turn') dispatch({ type: 'END_TURN' });
      if (action === 'search-skip') dispatch({ type: 'SEARCH_SKIP' });
      if (action === 'replay-tip') showTip();
      if (action === 'pacing') {
        ui.pacing = ui.pacing === 'young' ? 'standard' : 'young';
        persist();
        render();
      }
      if (action === 'mute') {
        ui.muted = !ui.muted;
        setMuted(ui.muted);
        persist();
        render();
      }
      if (action === 'reset') {
        ui.confirmReset = true;
        render();
      }
      if (action === 'reset-confirm') {
        clearMatch();
        ui.seed = newSeed();
        ui.game = freshGame(ui.seed);
        ui.confirmReset = false;
        ui.selected = null;
        persist();
        render();
      }
    });
  });
}

export function startApp(): void {
  const saved = loadMatch();
  ui = {
    game: saved?.state ?? freshGame(2026),
    seed: saved?.state.seed ?? 2026,
    selected: null,
    pacing: saved?.pacing ?? 'standard',
    muted: saved?.muted ?? false,
    confirmReset: false,
    lastSpokenTipId: null,
  };
  setMuted(ui.muted);
  if (!saved) persist();
  render();
  window.addEventListener('pointerup', unlockAudio, { once: false });
}

export function getUiGame(): GameState {
  return ui.game;
}
