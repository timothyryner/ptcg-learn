export type PlayerId = 0 | 1;

export type EnergyType = 'Leaf' | 'Flame' | 'Wave' | 'Volt' | 'Rock' | 'Mind' | 'Colorless';

export type CardCategory = 'Pokemon' | 'Energy' | 'Trainer';
export type TrainerKind = 'Item' | 'Supporter';
export type Stage = 'Basic' | 'Stage1';
export type SpecialCondition = 'Poisoned' | 'Burned' | 'Asleep' | 'Paralyzed' | 'Confused';

export type RuleCategory =
  | 'setup'
  | 'draw'
  | 'energy'
  | 'play'
  | 'evolve'
  | 'trainer'
  | 'search'
  | 'retreat'
  | 'attack'
  | 'confusion'
  | 'checkup'
  | 'knockout'
  | 'prize'
  | 'promote'
  | 'win'
  | 'turn'
  | 'reject';

export interface AttackDef {
  name: string;
  cost: EnergyType[];
  damage: number;
  effect?: string;
  applies?: SpecialCondition;
}

export interface TypeMod {
  type: EnergyType;
  value: string;
}

export type TrainerEffect =
  | { kind: 'search'; filter: SearchFilter }
  | { kind: 'heal'; amount: number }
  | { kind: 'draw'; count: number }
  | { kind: 'switch' };

export interface SearchFilter {
  category?: CardCategory;
  stage?: Stage;
  type?: EnergyType;
  label: string;
}

export interface CardDef {
  id: string;
  localId: string;
  name: string;
  category: CardCategory;
  hp?: number;
  types?: EnergyType[];
  stage?: Stage;
  evolveFrom?: string;
  attacks?: AttackDef[];
  weaknesses?: TypeMod[];
  resistances?: TypeMod[];
  retreat?: number;
  trainerType?: TrainerKind;
  energyType?: EnergyType;
  effect?: TrainerEffect;
  description?: string;
  flavor?: string;
}

export interface CardInstance {
  instanceId: string;
  defId: string;
  owner: PlayerId;
}

export interface PokemonInPlay {
  stack: CardInstance[];
  energy: CardInstance[];
  damage: number;
  conditions: SpecialCondition[];
  enteredOnTurn: number;
}

export interface PlayerState {
  deck: CardInstance[];
  hand: CardInstance[];
  active: PokemonInPlay | null;
  bench: PokemonInPlay[];
  discard: CardInstance[];
  prizes: CardInstance[];
  energyAttachedThisTurn: number;
  supporterPlayedThisTurn: number;
  retreatedThisTurn: boolean;
  mulligans: number;
  prizesTaken: number;
}

export type Phase = 'setup' | 'main' | 'search' | 'promote' | 'game-over';

export interface PendingSearch {
  player: PlayerId;
  trainer: CardInstance;
  filter: SearchFilter;
}

export interface RuleTip {
  id: string;
  text: string;
  category: RuleCategory;
  outcome: 'allowed' | 'rejected';
  actionType: string;
  turn: number;
  player: PlayerId;
}

export interface GameState {
  seed: number;
  rngState: number;
  turn: number;
  currentPlayer: PlayerId;
  firstPlayer: PlayerId;
  phase: Phase;
  players: [PlayerState, PlayerState];
  winner: PlayerId | null;
  winReason: string | null;
  pendingSearch: PendingSearch | null;
  pendingPromote: PlayerId | null;
  tips: RuleTip[];
  lastTip: RuleTip | null;
  actionCount: number;
  setupReady: [boolean, boolean];
  prizesPlaced: boolean;
  gameStarted: boolean;
  turnEnding: boolean;
  checkupDone: boolean;
}

export type BenchTarget = { zone: 'active' } | { zone: 'bench'; index: number };

export type Action =
  | { type: 'SETUP_ACTIVE'; player: PlayerId; instanceId: string }
  | { type: 'SETUP_BENCH'; player: PlayerId; instanceId: string }
  | { type: 'SETUP_CONFIRM'; player: PlayerId }
  | { type: 'PLAY_BASIC'; instanceId: string }
  | { type: 'EVOLVE'; instanceId: string; target: BenchTarget }
  | { type: 'ATTACH_ENERGY'; instanceId: string; target: BenchTarget }
  | { type: 'PLAY_TRAINER'; instanceId: string }
  | { type: 'SEARCH_SELECT'; instanceId: string }
  | { type: 'SEARCH_SKIP' }
  | { type: 'RETREAT'; benchIndex: number }
  | { type: 'ATTACK'; attackIndex: number }
  | { type: 'END_TURN' }
  | { type: 'PROMOTE'; benchIndex: number };

export interface ValidationOk {
  ok: true;
}

export interface ValidationFail {
  ok: false;
  reason: string;
}

export type Validation = ValidationOk | ValidationFail;

export interface ApplyResult {
  state: GameState;
  ok: boolean;
  reason?: string;
}

export const BENCH_LIMIT = 5;
export const PRIZE_COUNT = 6;
export const OPENING_HAND = 7;
export const DECK_SIZE = 60;
export const MOVE_BUDGET = 2500;
