import { getCard } from '../data/cards';
import type {
  Action,
  BenchTarget,
  CardDef,
  CardInstance,
  EnergyType,
  GameState,
  PlayerId,
  PlayerState,
  PokemonInPlay,
  SearchFilter,
} from './types';

export function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

export function opponentOf(player: PlayerId): PlayerId {
  return player === 0 ? 1 : 0;
}

export function topCard(mon: PokemonInPlay): CardInstance {
  return mon.stack[mon.stack.length - 1];
}

export function monDef(mon: PokemonInPlay): CardDef {
  return getCard(topCard(mon).defId);
}

export function remainingHp(mon: PokemonInPlay): number {
  return (monDef(mon).hp ?? 0) - mon.damage;
}

export function isKnockedOut(mon: PokemonInPlay): boolean {
  return remainingHp(mon) <= 0;
}

export function pokemonInPlay(player: PlayerState): PokemonInPlay[] {
  const list: PokemonInPlay[] = [];
  if (player.active) list.push(player.active);
  list.push(...player.bench);
  return list;
}

export function getTarget(player: PlayerState, target: BenchTarget): PokemonInPlay | null {
  if (target.zone === 'active') return player.active;
  return player.bench[target.index] ?? null;
}

export function energyTypesOf(mon: PokemonInPlay): EnergyType[] {
  return mon.energy.map((c) => getCard(c.defId).energyType ?? 'Colorless');
}

export function canPayCost(attached: EnergyType[], cost: EnergyType[]): boolean {
  const pool = [...attached];
  const typed = cost.filter((c) => c !== 'Colorless');
  const colorless = cost.filter((c) => c === 'Colorless').length;
  for (const need of typed) {
    const idx = pool.indexOf(need);
    if (idx === -1) return false;
    pool.splice(idx, 1);
  }
  return pool.length >= colorless;
}

export function matchesFilter(def: CardDef, filter: SearchFilter): boolean {
  if (filter.category && def.category !== filter.category) return false;
  if (filter.stage && def.stage !== filter.stage) return false;
  if (filter.type && !(def.types ?? []).includes(filter.type)) return false;
  return true;
}

export function findInHand(player: PlayerState, instanceId: string): CardInstance | undefined {
  return player.hand.find((c) => c.instanceId === instanceId);
}

export function removeFromHand(player: PlayerState, instanceId: string): CardInstance | undefined {
  const idx = player.hand.findIndex((c) => c.instanceId === instanceId);
  if (idx === -1) return undefined;
  return player.hand.splice(idx, 1)[0];
}

export function allInstances(player: PlayerState): CardInstance[] {
  const cards: CardInstance[] = [
    ...player.deck,
    ...player.hand,
    ...player.discard,
    ...player.prizes,
  ];
  const takeMon = (mon: PokemonInPlay | null) => {
    if (!mon) return;
    cards.push(...mon.stack, ...mon.energy);
  };
  takeMon(player.active);
  for (const b of player.bench) takeMon(b);
  return cards;
}

export function countCards(player: PlayerState): number {
  return allInstances(player).length;
}

export function emptyPlayer(): PlayerState {
  return {
    deck: [],
    hand: [],
    active: null,
    bench: [],
    discard: [],
    prizes: [],
    energyAttachedThisTurn: 0,
    supporterPlayedThisTurn: 0,
    retreatedThisTurn: false,
    mulligans: 0,
    prizesTaken: 0,
  };
}

export function actionType(action: Action): string {
  return action.type;
}

export function hasCondition(mon: PokemonInPlay, condition: PokemonInPlay['conditions'][number]): boolean {
  return mon.conditions.includes(condition);
}

export function addCondition(mon: PokemonInPlay, condition: PokemonInPlay['conditions'][number]): void {
  const exclusive = condition === 'Asleep' || condition === 'Paralyzed' || condition === 'Confused';
  if (exclusive) {
    mon.conditions = mon.conditions.filter((c) => c !== 'Asleep' && c !== 'Paralyzed' && c !== 'Confused');
  }
  if (!mon.conditions.includes(condition)) mon.conditions.push(condition);
}

export function actingPlayer(state: GameState, action: Action): PlayerId {
  if (action.type === 'SETUP_ACTIVE' || action.type === 'SETUP_BENCH' || action.type === 'SETUP_CONFIRM') {
    return action.player;
  }
  if (state.phase === 'promote' && state.pendingPromote !== null) return state.pendingPromote;
  if (state.phase === 'search' && state.pendingSearch) return state.pendingSearch.player;
  return state.currentPlayer;
}
