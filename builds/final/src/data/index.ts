import type { Card, CardInstance, EnergyType, PokemonCard } from '../rules/types';
import cardsJson from './cards.json' with { type: 'json' };
import decksJson from './decks.json' with { type: 'json' };

export interface DeckList {
  id: string; name: string; blurb: string; types: EnergyType[]; cover: string;
  cards: { id: string; name: string; count: number }[];
}

export const CARDS = cardsJson as unknown as Card[];
export const DECKS = decksJson as DeckList[];
/** The painted pair: what "Play now" deals, and the first choice everywhere. */
export const STARTERS: [string, string] = ['team-sun', 'team-sea'];
const byId = new Map(CARDS.map((c) => [c.id, c]));

export function getCard(id: string): Card {
  const card = byId.get(id);
  if (!card) throw new Error(`Unknown card ${id}`);
  return card;
}
export const cardOf = (c: CardInstance) => getCard(c.cardId);
export function pokemonOf(c: CardInstance): PokemonCard {
  const card = cardOf(c);
  if (card.category !== 'Pokemon') throw new Error(`${card.name} is not a Pokemon`);
  return card;
}
export const cardByName = (name: string): Card => {
  const card = CARDS.find((c) => c.name === name);
  if (!card) throw new Error(`Unknown card ${name}`);
  return card;
};
export const deckById = (id: string): DeckList => DECKS.find((d) => d.id === id) ?? DECKS[0];
export const expandDeck = (d: DeckList): string[] =>
  d.cards.flatMap((c) => Array.from({ length: c.count }, () => c.id));

/** The 60-card deck rules. Returns problems in words; an empty list means the deck is legal. */
export function deckProblems(ids: string[]): string[] {
  const out: string[] = [];
  if (ids.length !== 60) out.push(`A deck needs 60 cards, this has ${ids.length}`);
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, n] of counts) {
    const c = byId.get(id);
    if (!c) out.push(`Unknown card ${id}`);
    else if (n > 4 && c.category !== 'Energy') out.push(`Only 4 copies of ${c.name} allowed, this has ${n}`);
  }
  if (!ids.some((id) => { const c = byId.get(id); return c?.category === 'Pokemon' && c.stage === 'Basic'; }))
    out.push('A deck needs at least one Basic Pokémon');
  return out;
}
