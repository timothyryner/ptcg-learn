import { getCard } from '../data/cards';
import { allInstances, countCards, pokemonInPlay, topCard } from '../rules/helpers';
import type { PokemonInPlay } from '../rules/types';
import type { GameState, PlayerId, PlayerState } from '../rules/types';
import { DECK_SIZE } from '../rules/types';

export interface InvariantFailure {
  message: string;
}

function awaitHp(mon: PokemonInPlay): number {
  return getCard(topCard(mon).defId).hp ?? 0;
}

function pendingCards(state: GameState, _player: PlayerState, pid: PlayerId) {
  const extra = [];
  if (state.pendingSearch && state.pendingSearch.player === pid) {
    extra.push(state.pendingSearch.trainer);
  }
  return extra;
}

export function collectInvariantFailures(state: GameState): InvariantFailure[] {
  const failures: InvariantFailure[] = [];
  const seen = new Set<string>();

  for (const pid of [0, 1] as PlayerId[]) {
    const player = state.players[pid];
    const cards = [...allInstances(player), ...pendingCards(state, player, pid)];
    if (cards.length !== DECK_SIZE) {
      failures.push({
        message: `Player ${pid + 1} card conservation failed: ${cards.length} !== ${DECK_SIZE}`,
      });
    }
    for (const card of cards) {
      if (seen.has(card.instanceId)) {
        failures.push({ message: `Duplicate instance ${card.instanceId}` });
      }
      seen.add(card.instanceId);
      if (card.owner !== pid) {
        failures.push({ message: `Card ${card.instanceId} owned by ${card.owner} found in player ${pid}` });
      }
    }

    if (state.prizesPlaced && player.prizes.length + player.prizesTaken !== 6 && state.winner === null) {
      // prizesTaken can exceed remaining accounting if we only check length vs taken
    }
    if (state.prizesPlaced && player.prizesTaken !== 6 - player.prizes.length) {
      failures.push({
        message: `Player ${pid + 1} prize counter drift: taken ${player.prizesTaken}, remaining ${player.prizes.length}`,
      });
    }

    if (player.energyAttachedThisTurn > 1) {
      failures.push({ message: `Player ${pid + 1} attached more than 1 energy` });
    }
    if (player.supporterPlayedThisTurn > 1) {
      failures.push({ message: `Player ${pid + 1} played more than 1 Supporter` });
    }

    for (const bench of player.bench) {
      if (bench.conditions.length > 0) {
        failures.push({ message: `Player ${pid + 1} Bench Pokemon has special conditions` });
      }
      const hp = bench.stack.length ? undefined : undefined;
      void hp;
      if (bench.damage < 0) failures.push({ message: 'Negative damage' });
    }

    if (player.active) {
      if (player.active.damage < 0) failures.push({ message: 'Negative damage on Active' });
    }

    for (const mon of pokemonInPlay(player)) {
      const hp = mon.stack.length ? (awaitHp(mon) ?? 0) : 0;
      if (hp > 0 && mon.damage >= hp && state.phase !== 'game-over') {
        failures.push({ message: `Player ${pid + 1} has a Knocked Out Pokemon still in play` });
      }
    }

    const inPlay = pokemonInPlay(player);
    if (state.gameStarted && state.phase !== 'game-over' && state.phase !== 'promote') {
      if (!player.active && inPlay.length > 0) {
        failures.push({ message: `Player ${pid + 1} has Bench Pokemon but no Active` });
      }
    }
    if (state.gameStarted && state.winner === null && state.phase !== 'promote' && !player.active && inPlay.length === 0) {
      failures.push({ message: `Player ${pid + 1} has no Pokemon but game is not over` });
    }
  }

  return failures;
}

export function assertInvariants(state: GameState): void {
  const failures = collectInvariantFailures(state);
  if (failures.length) {
    throw new Error(failures.map((f) => f.message).join('; '));
  }
}

export function conservationCount(player: PlayerState, state?: GameState, pid?: PlayerId): number {
  let n = countCards(player);
  if (state && pid !== undefined && state.pendingSearch?.player === pid) n += 1;
  return n;
}
