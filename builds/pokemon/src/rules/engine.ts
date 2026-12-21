import { getCard } from '../data/cards';
import { coinFlip, seedToState, shuffleInPlace } from './prng';
import {
  actingPlayer,
  addCondition,
  canPayCost,
  cloneState,
  emptyPlayer,
  energyTypesOf,
  findInHand,
  getTarget,
  hasCondition,
  isKnockedOut,
  matchesFilter,
  monDef,
  opponentOf,
  pokemonInPlay,
  remainingHp,
  removeFromHand,
  topCard,
} from './helpers';
import type {
  Action,
  ApplyResult,
  BenchTarget,
  CardInstance,
  GameState,
  PlayerId,
  PlayerState,
  PokemonInPlay,
  RuleCategory,
  RuleTip,
  Validation,
} from './types';
import { BENCH_LIMIT, DECK_SIZE, OPENING_HAND, PRIZE_COUNT } from './types';

let tipSeq = 0;

function tip(
  state: GameState,
  player: PlayerId,
  action: Action,
  outcome: 'allowed' | 'rejected',
  category: RuleCategory,
  text: string,
): void {
  const entry: RuleTip = {
    id: `tip-${state.seed}-${++tipSeq}-${state.actionCount}`,
    text,
    category,
    outcome,
    actionType: action.type,
    turn: state.turn,
    player,
  };
  state.tips.push(entry);
  state.lastTip = entry;
}

function fail(reason: string): Validation {
  return { ok: false, reason };
}

function ok(): Validation {
  return { ok: true };
}

function makeInstances(owner: PlayerId, deck: string[]): CardInstance[] {
  return deck.map((defId, i) => ({
    instanceId: `p${owner}-c${i}`,
    defId,
    owner,
  }));
}

function drawCards(player: PlayerState, n: number): CardInstance[] {
  const drawn: CardInstance[] = [];
  for (let i = 0; i < n; i++) {
    const card = player.deck.shift();
    if (!card) break;
    player.hand.push(card);
    drawn.push(card);
  }
  return drawn;
}

function hasBasicInHand(player: PlayerState): boolean {
  return player.hand.some((c) => getCard(c.defId).stage === 'Basic');
}

function mulliganUntilBasic(player: PlayerState, rngState: number): number {
  let state = rngState;
  let guard = 0;
  while (!hasBasicInHand(player) && guard < 40) {
    player.deck.push(...player.hand);
    player.hand = [];
    const shuffled = shuffleInPlace(player.deck, state);
    player.deck = shuffled.items;
    state = shuffled.rngState;
    drawCards(player, OPENING_HAND);
    player.mulligans += 1;
    guard += 1;
  }
  return state;
}

function placePrizes(player: PlayerState): void {
  player.prizes = player.deck.splice(0, PRIZE_COUNT);
}

function newPokemon(card: CardInstance, turn: number): PokemonInPlay {
  return { stack: [card], energy: [], damage: 0, conditions: [], enteredOnTurn: turn };
}

function discardPokemon(player: PlayerState, mon: PokemonInPlay): void {
  player.discard.push(...mon.stack, ...mon.energy);
}

function takePrize(player: PlayerState): CardInstance | null {
  const prize = player.prizes.shift() ?? null;
  if (prize) {
    player.hand.push(prize);
    player.prizesTaken += 1;
  }
  return prize;
}

function resetTurnFlags(player: PlayerState): void {
  player.energyAttachedThisTurn = 0;
  player.supporterPlayedThisTurn = 0;
  player.retreatedThisTurn = false;
}

function checkWin(state: GameState): void {
  if (state.winner !== null) return;
  for (const pid of [0, 1] as PlayerId[]) {
    const me = state.players[pid];
    const foe = state.players[opponentOf(pid)];
    if (me.prizesTaken >= PRIZE_COUNT || me.prizes.length === 0 && state.prizesPlaced) {
      state.winner = pid;
      state.winReason = 'Took all prize cards';
      state.phase = 'game-over';
      return;
    }
    if (state.gameStarted && pokemonInPlay(foe).length === 0 && foe.active === null) {
      state.winner = pid;
      state.winReason = 'Opponent has no Pokemon left';
      state.phase = 'game-over';
      return;
    }
  }
}

function applyWeaknessResistance(damage: number, attacker: PokemonInPlay, defender: PokemonInPlay): number {
  if (damage <= 0) return 0;
  const atkType = monDef(attacker).types?.[0];
  const def = monDef(defender);
  let result = damage;
  if (atkType && def.weaknesses?.some((w) => w.type === atkType)) result *= 2;
  if (atkType && def.resistances?.some((r) => r.type === atkType)) result = Math.max(0, result - 20);
  return result;
}

function resolveKnockouts(state: GameState, action: Action): void {
  const koOrder: PlayerId[] = [state.currentPlayer, opponentOf(state.currentPlayer)];
  for (const pid of koOrder) {
    const player = state.players[pid];
    const foeId = opponentOf(pid);
    const foe = state.players[foeId];

    const koBench: number[] = [];
    player.bench.forEach((mon, i) => {
      if (isKnockedOut(mon)) koBench.push(i);
    });
    for (let i = koBench.length - 1; i >= 0; i--) {
      const idx = koBench[i];
      const mon = player.bench[idx];
      discardPokemon(player, mon);
      player.bench.splice(idx, 1);
      takePrize(foe);
      tip(state, foeId, action, 'allowed', 'prize', 'Knock out! Take 1 prize card.');
    }

    if (player.active && isKnockedOut(player.active)) {
      discardPokemon(player, player.active);
      player.active = null;
      takePrize(foe);
      tip(state, foeId, action, 'allowed', 'knockout', 'The Active Pokemon was Knocked Out. Take 1 prize card.');
    }
  }

  checkWin(state);
  if (state.winner !== null) return;

  const needPromote: PlayerId[] = [];
  for (const pid of [0, 1] as PlayerId[]) {
    const p = state.players[pid];
    if (!p.active && p.bench.length > 0) needPromote.push(pid);
  }
  if (needPromote.length === 1) {
    state.phase = 'promote';
    state.pendingPromote = needPromote[0];
  } else if (needPromote.length === 2) {
    state.phase = 'promote';
    state.pendingPromote = state.currentPlayer;
  }
}

function checkupOne(state: GameState, pid: PlayerId, action: Action): void {
  const mon = state.players[pid].active;
  if (!mon) return;
  const name = monDef(mon).name;

  if (hasCondition(mon, 'Poisoned')) {
    mon.damage += 10;
    tip(state, pid, action, 'allowed', 'checkup', `${name} is Poisoned and takes 10 damage.`);
  }
  if (hasCondition(mon, 'Burned')) {
    mon.damage += 20;
    const flip = coinFlip(state.rngState);
    state.rngState = flip.rngState;
    if (flip.heads) {
      mon.conditions = mon.conditions.filter((c) => c !== 'Burned');
      tip(state, pid, action, 'allowed', 'checkup', `${name} is Burned, takes 20 damage, and the burn fades.`);
    } else {
      tip(state, pid, action, 'allowed', 'checkup', `${name} is Burned and takes 20 damage.`);
    }
  }
  if (hasCondition(mon, 'Asleep')) {
    const flip = coinFlip(state.rngState);
    state.rngState = flip.rngState;
    if (flip.heads) {
      mon.conditions = mon.conditions.filter((c) => c !== 'Asleep');
      tip(state, pid, action, 'allowed', 'checkup', `${name} woke up!`);
    } else {
      tip(state, pid, action, 'allowed', 'checkup', `${name} is still Asleep.`);
    }
  }
  if (hasCondition(mon, 'Paralyzed') && pid === state.currentPlayer) {
    mon.conditions = mon.conditions.filter((c) => c !== 'Paralyzed');
    tip(state, pid, action, 'allowed', 'checkup', `${name} recovered from Paralysis.`);
  }
}

function runCheckup(state: GameState, action: Action): void {
  checkupOne(state, 0, action);
  checkupOne(state, 1, action);
  resolveKnockouts(state, action);
}

function startTurn(state: GameState, action: Action): void {
  const player = state.players[state.currentPlayer];
  resetTurnFlags(player);
  if (player.deck.length === 0) {
    state.winner = opponentOf(state.currentPlayer);
    state.winReason = 'Could not draw a card';
    state.phase = 'game-over';
    tip(state, state.currentPlayer, action, 'allowed', 'win', 'No cards left to draw. The other player wins!');
    return;
  }
  drawCards(player, 1);
  state.phase = 'main';
  tip(state, state.currentPlayer, action, 'allowed', 'draw', 'Draw a card to start your turn.');
}

function finishTurn(state: GameState, action: Action): void {
  state.turnEnding = true;
  if (!state.checkupDone) {
    runCheckup(state, action);
    state.checkupDone = true;
  }
  if (state.winner !== null) return;
  if (state.phase === 'promote' && state.pendingPromote !== null) return;
  completeTurnAdvance(state, action);
}

function completeTurnAdvance(state: GameState, action: Action): void {
  state.turnEnding = false;
  state.checkupDone = false;
  state.pendingPromote = null;
  state.phase = 'main';
  state.currentPlayer = opponentOf(state.currentPlayer);
  state.turn += 1;
  startTurn(state, action);
}

function maybeBeginMatch(state: GameState, action: Action): void {
  if (!state.setupReady[0] || !state.setupReady[1]) return;
  if (!state.players[0].active || !state.players[1].active) return;
  placePrizes(state.players[0]);
  placePrizes(state.players[1]);
  state.prizesPlaced = true;
  const flip = coinFlip(state.rngState);
  state.rngState = flip.rngState;
  state.firstPlayer = flip.heads ? 0 : 1;
  state.currentPlayer = state.firstPlayer;
  state.gameStarted = true;
  state.turn = 1;
  tip(state, state.firstPlayer, action, 'allowed', 'setup', `Player ${state.firstPlayer + 1} goes first!`);
  startTurn(state, action);
}

function isFirstTurnOfGame(state: GameState): boolean {
  return state.turn === 1;
}

function isPlayersFirstTurn(state: GameState): boolean {
  return state.turn <= 2;
}

export function createGame(options: { seed: number; decks: [string[], string[]] }): GameState {
  const seed = options.seed >>> 0;
  let rngState = seedToState(seed);
  const players: [PlayerState, PlayerState] = [emptyPlayer(), emptyPlayer()];

  for (const pid of [0, 1] as PlayerId[]) {
    const deck = options.decks[pid];
    if (deck.length !== DECK_SIZE) throw new Error(`Deck ${pid} must have ${DECK_SIZE} cards`);
    players[pid].deck = makeInstances(pid, deck);
    const shuffled = shuffleInPlace(players[pid].deck, rngState);
    players[pid].deck = shuffled.items;
    rngState = shuffled.rngState;
    drawCards(players[pid], OPENING_HAND);
    rngState = mulliganUntilBasic(players[pid], rngState);
  }

  const extra0 = players[1].mulligans;
  const extra1 = players[0].mulligans;
  if (extra0) drawCards(players[0], extra0);
  if (extra1) drawCards(players[1], extra1);

  return {
    seed,
    rngState,
    turn: 0,
    currentPlayer: 0,
    firstPlayer: 0,
    phase: 'setup',
    players,
    winner: null,
    winReason: null,
    pendingSearch: null,
    pendingPromote: null,
    tips: [],
    lastTip: null,
    actionCount: 0,
    setupReady: [false, false],
    prizesPlaced: false,
    gameStarted: false,
    turnEnding: false,
    checkupDone: false,
  };
}

function validateSetup(state: GameState, action: Action): Validation {
  if (state.phase !== 'setup') return fail('Setup is already finished.');
  if (action.type === 'SETUP_ACTIVE') {
    if (state.setupReady[action.player]) return fail('You already finished setup.');
    const card = findInHand(state.players[action.player], action.instanceId);
    if (!card) return fail('That card is not in your hand.');
    if (getCard(card.defId).stage !== 'Basic') return fail('Only a Basic Pokemon can be Active.');
    return ok();
  }
  if (action.type === 'SETUP_BENCH') {
    if (state.setupReady[action.player]) return fail('You already finished setup.');
    const player = state.players[action.player];
    if (!player.active) return fail('Choose your Active Pokemon first.');
    if (player.bench.length >= BENCH_LIMIT) return fail('Your Bench is full.');
    const card = findInHand(player, action.instanceId);
    if (!card) return fail('That card is not in your hand.');
    if (getCard(card.defId).stage !== 'Basic') return fail('Only a Basic Pokemon can go on the Bench.');
    return ok();
  }
  if (action.type === 'SETUP_CONFIRM') {
    if (state.setupReady[action.player]) return fail('You already finished setup.');
    if (!state.players[action.player].active) return fail('Choose an Active Pokemon first.');
    return ok();
  }
  return fail('Finish setup first.');
}

export function validateAction(state: GameState, action: Action): Validation {
  if (state.phase === 'game-over') return fail('The match is over.');

  if (action.type === 'SETUP_ACTIVE' || action.type === 'SETUP_BENCH' || action.type === 'SETUP_CONFIRM') {
    return validateSetup(state, action);
  }
  if (state.phase === 'setup') return fail('Finish setup first.');

  if (state.phase === 'promote') {
    if (action.type !== 'PROMOTE') return fail('Choose a Benched Pokemon to become Active.');
    const pid = state.pendingPromote;
    if (pid === null) return fail('Nobody needs to promote.');
    if (!state.players[pid].bench[action.benchIndex]) return fail('That Bench spot is empty.');
    return ok();
  }

  if (state.phase === 'search') {
    const pending = state.pendingSearch;
    if (!pending) return fail('No search is waiting.');
    if (action.type === 'SEARCH_SKIP') return ok();
    if (action.type !== 'SEARCH_SELECT') return fail('Pick a card from the search.');
    const card = state.players[pending.player].deck.find((c) => c.instanceId === action.instanceId);
    if (!card) return fail('That card is not in your deck.');
    if (!matchesFilter(getCard(card.defId), pending.filter)) {
      return fail(`That card is not a ${pending.filter.label}.`);
    }
    return ok();
  }

  if (state.phase !== 'main') return fail('You cannot do that right now.');

  const player = state.players[state.currentPlayer];
  const foe = state.players[opponentOf(state.currentPlayer)];

  switch (action.type) {
    case 'PLAY_BASIC': {
      const card = findInHand(player, action.instanceId);
      if (!card) return fail('That card is not in your hand.');
      if (getCard(card.defId).stage !== 'Basic') return fail('Only Basic Pokemon can be played this way.');
      if (player.bench.length >= BENCH_LIMIT) return fail('Your Bench is full.');
      if (!player.active) return fail('You need an Active Pokemon.');
      return ok();
    }
    case 'EVOLVE': {
      if (isPlayersFirstTurn(state)) return fail('You cannot evolve on your first turn.');
      const card = findInHand(player, action.instanceId);
      if (!card) return fail('That card is not in your hand.');
      const evo = getCard(card.defId);
      if (evo.stage !== 'Stage1' || !evo.evolveFrom) return fail('That card is not an evolution.');
      const target = getTarget(player, action.target);
      if (!target) return fail('There is no Pokemon there to evolve.');
      if (monDef(target).name !== evo.evolveFrom) return fail(`This evolves from ${evo.evolveFrom}.`);
      if (target.enteredOnTurn >= state.turn) return fail('That Pokemon has not been in play for a full turn.');
      return ok();
    }
    case 'ATTACH_ENERGY': {
      if (player.energyAttachedThisTurn >= 1) return fail('You already attached 1 energy this turn.');
      const card = findInHand(player, action.instanceId);
      if (!card) return fail('That card is not in your hand.');
      if (getCard(card.defId).category !== 'Energy') return fail('That is not an Energy card.');
      if (!getTarget(player, action.target)) return fail('There is no Pokemon there.');
      return ok();
    }
    case 'PLAY_TRAINER': {
      const card = findInHand(player, action.instanceId);
      if (!card) return fail('That card is not in your hand.');
      const def = getCard(card.defId);
      if (def.category !== 'Trainer' || !def.effect) return fail('That is not a Trainer card.');
      if (def.trainerType === 'Supporter' && player.supporterPlayedThisTurn >= 1) {
        return fail('You already played a Supporter this turn.');
      }
      if (def.effect.kind === 'heal') {
        if (!player.active) return fail('You have no Active Pokemon.');
        if (player.active.damage <= 0) return fail('Your Active Pokemon has no damage to heal.');
      }
      if (def.effect.kind === 'switch') {
        if (player.bench.length === 0) return fail('You have no Benched Pokemon to switch with.');
      }
      if (def.effect.kind === 'draw' && player.deck.length === 0) return fail('Your deck is empty.');
      return ok();
    }
    case 'RETREAT': {
      if (!player.active) return fail('You have no Active Pokemon.');
      if (player.retreatedThisTurn) return fail('You already retreated this turn.');
      if (hasCondition(player.active, 'Asleep')) return fail('Asleep Pokemon cannot retreat.');
      if (hasCondition(player.active, 'Paralyzed')) return fail('Paralyzed Pokemon cannot retreat.');
      if (!player.bench[action.benchIndex]) return fail('That Bench spot is empty.');
      const cost = monDef(player.active).retreat ?? 0;
      if (player.active.energy.length < cost) return fail(`Needs ${cost} Energy to retreat.`);
      return ok();
    }
    case 'ATTACK': {
      if (!player.active) return fail('You have no Active Pokemon.');
      if (!foe.active) return fail('The opponent has no Active Pokemon.');
      if (isFirstTurnOfGame(state)) return fail('The first player cannot attack on turn 1.');
      if (hasCondition(player.active, 'Asleep')) return fail('Asleep Pokemon cannot attack.');
      if (hasCondition(player.active, 'Paralyzed')) return fail('Paralyzed Pokemon cannot attack.');
      const attacks = monDef(player.active).attacks ?? [];
      const attack = attacks[action.attackIndex];
      if (!attack) return fail('That attack does not exist.');
      if (!canPayCost(energyTypesOf(player.active), attack.cost)) {
        const typed = attack.cost.filter((c) => c !== 'Colorless');
        const need = typed[0] ?? 'any';
        const count = attack.cost.length;
        return fail(`Needs ${count} ${need} energy`);
      }
      return ok();
    }
    case 'END_TURN':
      return ok();
    default:
      return fail('You cannot do that right now.');
  }
}

function applyLegal(state: GameState, action: Action): void {
  const playerId = actingPlayer(state, action);

  if (action.type === 'SETUP_ACTIVE') {
    const player = state.players[action.player];
    if (player.active) {
      player.hand.push(...player.active.stack);
      player.active = null;
    }
    const card = removeFromHand(player, action.instanceId)!;
    player.active = newPokemon(card, 0);
    tip(state, action.player, action, 'allowed', 'setup', `${getCard(card.defId).name} is your Active Pokemon.`);
    return;
  }
  if (action.type === 'SETUP_BENCH') {
    const player = state.players[action.player];
    const card = removeFromHand(player, action.instanceId)!;
    player.bench.push(newPokemon(card, 0));
    tip(state, action.player, action, 'allowed', 'setup', `${getCard(card.defId).name} joined the Bench.`);
    return;
  }
  if (action.type === 'SETUP_CONFIRM') {
    state.setupReady[action.player] = true;
    tip(state, action.player, action, 'allowed', 'setup', 'Setup is ready. Waiting for the other player.');
    maybeBeginMatch(state, action);
    return;
  }
  if (action.type === 'PROMOTE') {
    const pid = state.pendingPromote!;
    const player = state.players[pid];
    const mon = player.bench.splice(action.benchIndex, 1)[0];
    player.active = mon;
    mon.conditions = [];
    state.pendingPromote = null;
    state.phase = 'main';
    tip(state, pid, action, 'allowed', 'promote', `${monDef(mon).name} is the new Active Pokemon.`);
    const other = opponentOf(pid);
    if (!state.players[other].active && state.players[other].bench.length > 0) {
      state.phase = 'promote';
      state.pendingPromote = other;
      return;
    }
    if (state.winner !== null) return;
    checkWin(state);
    if (state.winner !== null) return;
    if (state.turnEnding) {
      if (!state.checkupDone) {
        runCheckup(state, action);
        state.checkupDone = true;
        if (state.winner !== null) return;
        if (state.pendingPromote !== null) return;
      }
      completeTurnAdvance(state, action);
    }
    return;
  }
  if (action.type === 'SEARCH_SELECT' || action.type === 'SEARCH_SKIP') {
    const pending = state.pendingSearch!;
    const player = state.players[pending.player];
    if (action.type === 'SEARCH_SELECT') {
      const idx = player.deck.findIndex((c) => c.instanceId === action.instanceId);
      const [card] = player.deck.splice(idx, 1);
      player.hand.push(card);
      tip(state, pending.player, action, 'allowed', 'search', `You found ${getCard(card.defId).name}!`);
    } else {
      tip(state, pending.player, action, 'allowed', 'search', 'You did not take a card.');
    }
    const shuffled = shuffleInPlace(player.deck, state.rngState);
    player.deck = shuffled.items;
    state.rngState = shuffled.rngState;
    player.discard.push(pending.trainer);
    state.pendingSearch = null;
    state.phase = 'main';
    return;
  }

  const player = state.players[state.currentPlayer];

  switch (action.type) {
    case 'PLAY_BASIC': {
      const card = removeFromHand(player, action.instanceId)!;
      player.bench.push(newPokemon(card, state.turn));
      tip(state, playerId, action, 'allowed', 'play', `${getCard(card.defId).name} is on the Bench.`);
      return;
    }
    case 'EVOLVE': {
      const card = removeFromHand(player, action.instanceId)!;
      const target = getTarget(player, action.target)!;
      target.stack.push(card);
      target.conditions = [];
      target.enteredOnTurn = state.turn;
      tip(
        state,
        playerId,
        action,
        'allowed',
        'evolve',
        `${getCard(card.defId).name} evolved! Special conditions cleared. Damage stays.`,
      );
      return;
    }
    case 'ATTACH_ENERGY': {
      const card = removeFromHand(player, action.instanceId)!;
      const target = getTarget(player, action.target)!;
      target.energy.push(card);
      player.energyAttachedThisTurn += 1;
      tip(state, playerId, action, 'allowed', 'energy', `Attached ${getCard(card.defId).name}. One Energy per turn.`);
      return;
    }
    case 'PLAY_TRAINER': {
      const card = removeFromHand(player, action.instanceId)!;
      const def = getCard(card.defId);
      if (def.trainerType === 'Supporter') player.supporterPlayedThisTurn += 1;
      if (def.effect?.kind === 'search') {
        state.pendingSearch = { player: state.currentPlayer, trainer: card, filter: def.effect.filter };
        state.phase = 'search';
        tip(state, playerId, action, 'allowed', 'search', `Search your deck for a ${def.effect.filter.label}.`);
        return;
      }
      if (def.effect?.kind === 'heal' && player.active) {
        player.active.damage = Math.max(0, player.active.damage - def.effect.amount);
        tip(state, playerId, action, 'allowed', 'trainer', `Healed ${def.effect.amount} damage.`);
      } else if (def.effect?.kind === 'draw') {
        drawCards(player, def.effect.count);
        tip(state, playerId, action, 'allowed', 'trainer', `Drew ${def.effect.count} cards.`);
      } else if (def.effect?.kind === 'switch' && player.active && player.bench[0]) {
        const old = player.active;
        old.conditions = [];
        player.bench[0].conditions = [];
        player.active = player.bench[0];
        player.bench[0] = old;
        tip(state, playerId, action, 'allowed', 'trainer', 'Switched your Active Pokemon.');
      }
      player.discard.push(card);
      return;
    }
    case 'RETREAT': {
      const active = player.active!;
      const cost = monDef(active).retreat ?? 0;
      for (let i = 0; i < cost; i++) {
        const energy = active.energy.pop();
        if (energy) player.discard.push(energy);
      }
      const incoming = player.bench[action.benchIndex];
      active.conditions = [];
      incoming.conditions = [];
      player.bench[action.benchIndex] = active;
      player.active = incoming;
      player.retreatedThisTurn = true;
      tip(state, playerId, action, 'allowed', 'retreat', `${monDef(incoming).name} is now Active.`);
      return;
    }
    case 'ATTACK': {
      const active = player.active!;
      const foe = state.players[opponentOf(state.currentPlayer)];
      const defender = foe.active!;
      const attack = (monDef(active).attacks ?? [])[action.attackIndex];

      if (hasCondition(active, 'Confused')) {
        const flip = coinFlip(state.rngState);
        state.rngState = flip.rngState;
        if (!flip.heads) {
          active.damage += 30;
          tip(state, playerId, action, 'allowed', 'confusion', 'Confused! Tails — the attack failed and you hurt yourself.');
          state.turnEnding = true;
          state.checkupDone = false;
          resolveKnockouts(state, action);
          if (state.winner !== null || state.phase === 'promote') return;
          finishTurn(state, action);
          return;
        }
        tip(state, playerId, action, 'allowed', 'confusion', 'Confused, but heads! The attack works.');
      }

      const raw = attack.damage;
      const dealt = applyWeaknessResistance(raw, active, defender);
      defender.damage += dealt;
      if (attack.applies) addCondition(defender, attack.applies);
      const weak = dealt > raw ? ' Weakness doubled the damage!' : '';
      tip(
        state,
        playerId,
        action,
        'allowed',
        'attack',
        `${monDef(active).name} used ${attack.name} for ${dealt} damage.${weak}`,
      );
      state.turnEnding = true;
      state.checkupDone = false;
      resolveKnockouts(state, action);
      if (state.winner !== null || state.phase === 'promote') return;
      finishTurn(state, action);
      return;
    }
    case 'END_TURN': {
      tip(state, playerId, action, 'allowed', 'turn', 'Turn over. Pokemon Checkup happens now.');
      finishTurn(state, action);
      return;
    }
    default:
      return;
  }
}

export function applyAction(state: GameState, action: Action): ApplyResult {
  const verdict = validateAction(state, action);
  const next = cloneState(state);
  const player = actingPlayer(state, action);
  if (!verdict.ok) {
    tip(next, player, action, 'rejected', 'reject', verdict.reason);
    return { state: next, ok: false, reason: verdict.reason };
  }
  next.actionCount += 1;
  applyLegal(next, action);
  checkWin(next);
  return { state: next, ok: true };
}

function pushTargetActions(
  actions: Action[],
  player: PlayerState,
  make: (target: BenchTarget) => Action,
): void {
  if (player.active) actions.push(make({ zone: 'active' }));
  player.bench.forEach((_, index) => actions.push(make({ zone: 'bench', index })));
}

export function getLegalActions(state: GameState): Action[] {
  const actions: Action[] = [];
  if (state.phase === 'game-over') return actions;

  if (state.phase === 'setup') {
    for (const pid of [0, 1] as PlayerId[]) {
      if (state.setupReady[pid]) continue;
      const player = state.players[pid];
      for (const card of player.hand) {
        if (getCard(card.defId).stage !== 'Basic') continue;
        if (!player.active || topCard(player.active).instanceId !== card.instanceId) {
          actions.push({ type: 'SETUP_ACTIVE', player: pid, instanceId: card.instanceId });
        }
        if (player.active && player.bench.length < BENCH_LIMIT) {
          actions.push({ type: 'SETUP_BENCH', player: pid, instanceId: card.instanceId });
        }
      }
      if (player.active) actions.push({ type: 'SETUP_CONFIRM', player: pid });
    }
    return actions.filter((a) => validateAction(state, a).ok);
  }

  if (state.phase === 'promote' && state.pendingPromote !== null) {
    state.players[state.pendingPromote].bench.forEach((_, benchIndex) => {
      actions.push({ type: 'PROMOTE', benchIndex });
    });
    return actions;
  }

  if (state.phase === 'search' && state.pendingSearch) {
    const pending = state.pendingSearch;
    for (const card of state.players[pending.player].deck) {
      if (matchesFilter(getCard(card.defId), pending.filter)) {
        actions.push({ type: 'SEARCH_SELECT', instanceId: card.instanceId });
      }
    }
    actions.push({ type: 'SEARCH_SKIP' });
    return actions;
  }

  const player = state.players[state.currentPlayer];
  for (const card of player.hand) {
    const def = getCard(card.defId);
    const playBasic: Action = { type: 'PLAY_BASIC', instanceId: card.instanceId };
    if (validateAction(state, playBasic).ok) actions.push(playBasic);
    if (def.category === 'Energy') {
      pushTargetActions(actions, player, (target) => ({ type: 'ATTACH_ENERGY', instanceId: card.instanceId, target }));
    }
    if (def.stage === 'Stage1') {
      pushTargetActions(actions, player, (target) => ({ type: 'EVOLVE', instanceId: card.instanceId, target }));
    }
    if (def.category === 'Trainer') {
      actions.push({ type: 'PLAY_TRAINER', instanceId: card.instanceId });
    }
  }
  player.bench.forEach((_, benchIndex) => actions.push({ type: 'RETREAT', benchIndex }));
  const attackCount = player.active ? (monDef(player.active).attacks ?? []).length : 0;
  for (let i = 0; i < attackCount; i++) actions.push({ type: 'ATTACK', attackIndex: i });
  actions.push({ type: 'END_TURN' });

  return actions.filter((a) => validateAction(state, a).ok);
}

export function serializeState(state: GameState): string {
  return JSON.stringify(state);
}

export function deserializeState(raw: string): GameState {
  return JSON.parse(raw) as GameState;
}

export { remainingHp, monDef, pokemonInPlay };
