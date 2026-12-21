import { DECK_SIZE } from '../rules/types';
import { CARD_BY_ID, CARD_POOL, getCard } from './cards';

export type DeckList = string[];

function copies(id: string, n: number): string[] {
  return Array.from({ length: n }, () => id);
}

/** Leaf / Wave / Mind starter. */
export const STARTER_GROVE: DeckList = [
  ...copies('grove-001', 4),
  ...copies('grove-002', 3),
  ...copies('grove-005', 4),
  ...copies('grove-006', 3),
  ...copies('grove-011', 3),
  ...copies('grove-012', 2),
  ...copies('grove-013', 12),
  ...copies('grove-015', 10),
  ...copies('grove-018', 4),
  ...copies('grove-019', 3),
  ...copies('grove-020', 3),
  ...copies('grove-021', 3),
  ...copies('grove-022', 3),
  ...copies('grove-023', 3),
];

/** Flame / Rock / Volt starter. */
export const STARTER_EMBER: DeckList = [
  ...copies('grove-003', 4),
  ...copies('grove-004', 3),
  ...copies('grove-009', 4),
  ...copies('grove-010', 3),
  ...copies('grove-007', 3),
  ...copies('grove-008', 2),
  ...copies('grove-014', 12),
  ...copies('grove-017', 10),
  ...copies('grove-016', 4),
  ...copies('grove-019', 4),
  ...copies('grove-021', 3),
  ...copies('grove-022', 4),
  ...copies('grove-023', 4),
];

export function assertDeck(list: DeckList, label: string): void {
  if (list.length !== DECK_SIZE) {
    throw new Error(`${label} must have ${DECK_SIZE} cards, got ${list.length}`);
  }
  for (const id of list) {
    if (!CARD_BY_ID[id]) throw new Error(`${label} has unknown card ${id}`);
  }
  const basics = list.filter((id) => getCard(id).stage === 'Basic').length;
  if (basics < 8) throw new Error(`${label} needs at least 8 Basic Pokemon`);
}

assertDeck(STARTER_GROVE, 'STARTER_GROVE');
assertDeck(STARTER_EMBER, 'STARTER_EMBER');

const BASIC_IDS = CARD_POOL.filter((c) => c.stage === 'Basic').map((c) => c.id);
const STAGE1 = CARD_POOL.filter((c) => c.stage === 'Stage1');
const ENERGY_IDS = CARD_POOL.filter((c) => c.category === 'Energy').map((c) => c.id);
const TRAINER_IDS = CARD_POOL.filter((c) => c.category === 'Trainer').map((c) => c.id);

function mulberry(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Procedural balanced 60-card deck for simulations. */
export function generateBalancedDeck(seed: number): DeckList {
  const rand = mulberry(seed);
  const pick = <T>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];
  const list: string[] = [];

  const basicsNeeded = 16;
  for (let i = 0; i < basicsNeeded; i++) list.push(pick(BASIC_IDS));

  for (const evo of STAGE1) {
    const pre = CARD_POOL.find((c) => c.name === evo.evolveFrom);
    if (!pre) continue;
    const have = list.filter((id) => id === pre.id).length;
    if (have > 0) {
      const n = 1 + Math.floor(rand() * Math.min(3, have));
      for (let i = 0; i < n; i++) list.push(evo.id);
    }
  }

  while (list.filter((id) => getCard(id).category === 'Pokemon').length < 22) {
    list.push(pick(BASIC_IDS));
  }

  const energyTarget = 26;
  while (list.filter((id) => getCard(id).category === 'Energy').length < energyTarget) {
    const pokemonTypes = new Set(
      list.map((id) => getCard(id)).filter((c) => c.category === 'Pokemon').flatMap((c) => c.types ?? []),
    );
    const matching = ENERGY_IDS.filter((id) => pokemonTypes.has(getCard(id).energyType!));
    list.push(pick(matching.length ? matching : ENERGY_IDS));
  }

  while (list.length < DECK_SIZE) list.push(pick(TRAINER_IDS));
  while (list.length > DECK_SIZE) list.pop();

  assertDeck(list, `generated-${seed}`);
  return list;
}
