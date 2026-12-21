// The shape of a match. Plain JSON all the way down, so a match can be saved, cloned and replayed.

export type EnergyType = 'Grass' | 'Fire' | 'Water' | 'Lightning' | 'Metal' | 'Fighting' | 'Colorless';
export type PlayerId = 0 | 1;
export type Condition = 'poisoned' | 'burned' | 'asleep' | 'paralyzed' | 'confused';

/** What an attack does besides damage. `coin` means "flip a coin, only on heads". */
export type AttackEffect =
  | { kind: 'condition'; condition: Condition; coin?: boolean }
  | { kind: 'draw'; count: number }
  | { kind: 'healSelf'; amount: number }
  | { kind: 'discardEnergy'; count: number }
  /** Discard 1 Energy from the other Active. */
  | { kind: 'stripEnergy'; coin?: boolean }
  /** Also hit 1 Benched Pokemon on the other side. No Weakness or Resistance. */
  | { kind: 'benchDamage'; amount: number }
  /** More damage for each flex used this turn. */
  | { kind: 'perFlex'; amount: number };

/** `extraAttach`: while Active, 1 more Energy from hand each turn. `shield`: flex to take less damage on the next turn. */
export interface Ability { name: string; text: string; kind: 'extraAttach' | 'shield'; amount?: number }

export type TrainerEffect =
  | { kind: 'heal'; amount: number }
  | { kind: 'draw'; count: number }
  | { kind: 'refresh'; count: number }
  | { kind: 'switch' }
  | { kind: 'search'; find: SearchFilter };

export type SearchFilter = 'basic' | 'evolution' | 'energy';

/** Field names follow TCGdex (https://tcgdex.dev); only `script` is ours. */
export interface Attack {
  name: string;
  cost: EnergyType[];
  damage?: number;
  effect?: string;
  script?: AttackEffect[];
}
interface CardBase { id: string; localId: string; name: string; description?: string }
export interface PokemonCard extends CardBase {
  category: 'Pokemon';
  hp: number;
  types: EnergyType[];
  stage: 'Basic' | 'Stage1' | 'Stage2';
  evolveFrom?: string;
  attacks: Attack[];
  weaknesses?: { type: EnergyType; value: string }[];
  resistances?: { type: EnergyType; value: string }[];
  retreat: number;
  ability?: Ability;
  /** Family cards only, kept on this device: the whole printed card and its artwork, as data: URLs. */
  picture?: string;
  art?: string;
}
export interface TrainerCard extends CardBase {
  category: 'Trainer';
  trainerType: 'Item' | 'Supporter';
  effect: string;
  script: TrainerEffect;
}
export interface EnergyCard extends CardBase {
  category: 'Energy';
  energyType: 'Normal';
  types: EnergyType[];
}
export type Card = PokemonCard | TrainerCard | EnergyCard;

/** One physical card. `uid` never changes; the owner is its first character. */
export interface CardInstance { uid: string; cardId: string }

/** A Pokemon in play: the cards stacked up through evolution plus attached energy. */
export interface Slot {
  /** uid of the bottom card, so the id survives evolution. */
  uid: string;
  stack: CardInstance[];
  energy: CardInstance[];
  damage: number;
  poisoned: boolean;
  burned: boolean;
  /** Asleep, Paralyzed and Confused replace one another. */
  rotated: 'asleep' | 'paralyzed' | 'confused' | null;
  enteredTurn: number;
  evolvedTurn: number;
  /** Ability used this turn. */
  abilityUsed?: boolean;
  /** Damage prevented until this player's next turn. */
  shield?: number;
  /** Flexes this player has used this turn. */
  flexes?: number;
}

export interface PlayerState {
  name: string;
  deckId: string;
  deck: CardInstance[]; // index 0 is the top
  hand: CardInstance[];
  discard: CardInstance[];
  prizes: (CardInstance | null)[]; // null once taken, so the others keep their place
  active: Slot | null;
  bench: Slot[];
}

export type Pending =
  | { kind: 'prize'; player: PlayerId }
  | { kind: 'promote'; player: PlayerId }
  | { kind: 'search'; player: PlayerId; find: SearchFilter }
  | { kind: 'snipe'; player: PlayerId; amount: number };

export type WinReason = 'prizes' | 'no-pokemon' | 'deck-out' | 'tie';

export interface GameState {
  version: 1;
  seed: number;
  rng: number;
  phase: 'setup' | 'draw' | 'main' | 'over';
  /** 0 during setup, 1 for the first turn, and so on. */
  turn: number;
  first: PlayerId;
  current: PlayerId;
  prizeCount: number;
  players: [PlayerState, PlayerState];
  /** Decisions someone must make before play continues, in order. */
  pending: Pending[];
  /** What to do once `pending` is empty. */
  resume: 'main' | 'checkup' | 'next-turn';
  used: { energy: boolean; supporter: boolean; retreat: boolean };
  winner: PlayerId | null;
  winReason: WinReason | null;
}

export type Action =
  | { type: 'draw' }
  | { type: 'playBasic'; uid: string }
  | { type: 'setupDone' }
  | { type: 'attach'; uid: string; to: string }
  | { type: 'evolve'; uid: string; to: string }
  | { type: 'trainer'; uid: string; to?: string }
  | { type: 'retreat'; to: string; energy?: string[] }
  | { type: 'attack'; index: number }
  | { type: 'endTurn' }
  | { type: 'takePrize'; slot: number }
  | { type: 'promote'; to: string }
  | { type: 'choose'; uid: string | null }
  | { type: 'ability'; uid: string }
  | { type: 'snipe'; to: string };

/** Things that happened, in order. The UI animates and teaches from these; tests audit them. */
export type GameEvent =
  | { type: 'mulligan'; player: PlayerId }
  | { type: 'mulliganDraw'; player: PlayerId; count: number }
  | { type: 'goesFirst'; player: PlayerId }
  | { type: 'prizesSet'; count: number }
  | { type: 'turnStart'; player: PlayerId; turn: number }
  | { type: 'draw'; player: PlayerId; uids: string[]; why: 'turn' | 'effect' }
  | { type: 'played'; player: PlayerId; uid: string; to: 'active' | 'bench' }
  | { type: 'attached'; player: PlayerId; uid: string; to: string; energy: EnergyType }
  | { type: 'evolved'; player: PlayerId; uid: string; to: string; from: string; into: string; cured: boolean }
  | { type: 'trainer'; player: PlayerId; uid: string; cardId: string }
  | { type: 'searched'; player: PlayerId; uid: string | null }
  | { type: 'shuffled'; player: PlayerId }
  | { type: 'retreated'; player: PlayerId; from: string; to: string; discarded: number }
  | { type: 'switched'; player: PlayerId; from: string; to: string }
  | { type: 'attack'; player: PlayerId; uid: string; target: string; name: string }
  | { type: 'attackFailed'; player: PlayerId; uid: string }
  | { type: 'coin'; player: PlayerId; heads: boolean; why: string }
  | { type: 'damage'; uid: string; amount: number; why: 'attack' | 'poison' | 'burn' | 'confusion'; weakness?: boolean }
  | { type: 'heal'; uid: string; amount: number }
  | { type: 'energyDiscarded'; uid: string; count: number; stripped?: boolean }
  | { type: 'ability'; player: PlayerId; uid: string; name: string }
  | { type: 'condition'; uid: string; condition: Condition }
  | { type: 'recovered'; uid: string; condition: Condition }
  /** Between turns. `table` is the match just before it, so the UI can show the attack first. */
  | { type: 'checkup'; table: GameState }
  | { type: 'ko'; player: PlayerId; uid: string; name: string }
  | { type: 'prize'; player: PlayerId; uid: string; left: number }
  | { type: 'promoted'; player: PlayerId; uid: string }
  | { type: 'turnEnd'; player: PlayerId }
  | { type: 'win'; player: PlayerId | null; reason: WinReason };

export type RejectCode =
  | 'game-over' | 'not-your-turn' | 'finish-choice' | 'nothing-to-choose' | 'not-in-hand' | 'wrong-card'
  | 'setup-only-basic' | 'setup-need-active' | 'draw-first' | 'already-drew' | 'bench-full' | 'evolution-needs-base'
  | 'one-energy' | 'energy-needs-pokemon' | 'not-your-pokemon' | 'evolve-first-turn' | 'evolve-too-new'
  | 'evolve-mismatch' | 'one-supporter' | 'supporter-first-turn' | 'trainer-needs-target' | 'not-hurt'
  | 'no-bench' | 'nothing-to-find' | 'deck-empty' | 'one-retreat' | 'retreat-cost' | 'retreat-pay'
  | 'asleep' | 'paralyzed' | 'attack-first-turn' | 'attack-cost' | 'bad-attack' | 'no-prize-there'
  | 'not-a-choice' | 'pick-bench' | 'bad-action' | 'no-ability' | 'ability-used';

export interface Rejection { code: RejectCode; message: string }
export type Result =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; state: GameState; rejection: Rejection };
