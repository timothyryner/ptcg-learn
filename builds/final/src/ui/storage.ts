import { STARTERS } from '../data';
import { checkInvariants } from '../rules/invariants';
import type { GameState } from '../rules/types';

export interface Settings {
  names: [string, string];
  decks: [string, string];
  /** Extra help: bigger words, slower tips, every tip every time. */
  helper: [boolean, boolean];
  prizes: 3 | 6;
  solo: boolean;
  sound: boolean;
  /** Guided Help: highlight moves, explain options, and ask before a skipped or shaky play. */
  walkthrough: boolean;
}
export const DEFAULTS: Settings = {
  names: ['Player 1', 'Player 2'], decks: STARTERS, helper: [true, true], prizes: 3, solo: false, sound: true, walkthrough: true,
};
export interface Saved { match: GameState; solo: boolean; quick?: boolean }
const MATCH = 'ptcg-learn/final/match/v1';
const SETTINGS = 'ptcg-learn/final/settings/v1';

const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode or full: play on without saving */ } };

export function loadSettings(): Settings {
  const s = (read(SETTINGS) ?? {}) as Partial<Settings>;
  return { ...DEFAULTS, ...s };
}
export const saveSettings = (s: Settings) => write(SETTINGS, s);
export const saveMatch = (m: Saved | null) => { if (m) write(MATCH, m); else try { localStorage.removeItem(MATCH); } catch { /* same */ } };

/** A save is only offered if it is a complete, legal table. A damaged one is ignored, never half-loaded. */
export function loadMatch(): Saved | null {
  const s = read(MATCH) as Saved | null;
  try {
    if (!s || s.match.version !== 1 || s.match.phase === 'over' || checkInvariants(s.match).length) return null;
    return s;
  } catch { return null; }
}
