// A family's own cards. They come from a file picked on the device, stay in this browser and are never uploaded.
import type { Card, EnergyType } from '../rules/types';
import { deckProblems, expandDeck, OURS, setFamilyCards, type DeckList } from './index';

export interface Pack { kind: 'ptcg-learn-cards'; version: 1; cards: Card[]; decks: DeckList[] }
const KEY = 'ptcg-learn/final/our-cards/v1';
const TYPES: EnergyType[] = ['Grass', 'Fire', 'Water', 'Lightning', 'Metal', 'Fighting', 'Colorless'];
const picture = (x: unknown) => x === undefined || (typeof x === 'string' && x.startsWith('data:image/'));
const types = (x: unknown) => Array.isArray(x) && x.every((t) => TYPES.includes(t as EnergyType));

function fits(c: Card): boolean {
  if (typeof c?.id !== 'string' || !c.id.startsWith(OURS) || typeof c.name !== 'string') return false;
  if (c.category === 'Energy') return types(c.types) && c.types.length === 1;
  return c.category === 'Pokemon' && c.hp > 0 && types(c.types) && c.types.length === 1 && typeof c.retreat === 'number'
    && picture(c.picture) && picture(c.art) && Array.isArray(c.attacks) && c.attacks.length > 0
    && c.attacks.every((a) => typeof a.name === 'string' && types(a.cost));
}

/** Add the cards to the game. Returns what is wrong, in words, or null when they are in. */
export function usePack(data: unknown): string | null {
  const p = data as Pack;
  const bad = 'That file does not hold game cards.';
  try {
    if (p?.kind !== 'ptcg-learn-cards' || p.version !== 1 || !p.cards.every(fits)) return bad;
    if (!p.decks.every((d) => d.id.startsWith(OURS) && typeof d.name === 'string' && types(d.types))) return bad;
    setFamilyCards(p.cards, p.decks);
    const wrong = p.decks.flatMap((d) => deckProblems(expandDeck(d)));
    if (wrong.length) { setFamilyCards([], []); return wrong[0]; }
    return null;
  } catch { setFamilyCards([], []); return bad; }
}

/** Read a picked file, add its cards and keep them for next time. */
export async function addPack(file: Blob): Promise<string | null> {
  let data: unknown;
  try { data = JSON.parse(await file.text()); } catch { return 'That file does not hold game cards.'; }
  const problem = usePack(data);
  if (problem) return problem;
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { return 'There is no room to keep the cards on this device. They will be gone after a reload.'; }
  return null;
}
export function removePack() {
  setFamilyCards([], []);
  try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
}
export function loadPack() {
  const embedded = typeof document !== 'undefined' && document.getElementById('private-pack')?.textContent;
  if (embedded && !usePack(JSON.parse(embedded))) return;
  try { const kept = localStorage.getItem(KEY); if (kept) usePack(JSON.parse(kept)); } catch { /* private mode or damaged: play without them */ }
}
