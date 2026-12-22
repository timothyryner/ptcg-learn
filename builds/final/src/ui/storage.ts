import type { Difficulty } from '../ai/bot';
import { STARTERS } from '../data';
import { loadPack } from '../data/family';
import { checkInvariants } from '../rules/invariants';
import type { GameState } from '../rules/types';

export interface Settings {
  names: [string, string];
  decks: [string, string];
  /** Extra help: bigger words, slower tips, every tip every time. */
  helper: [boolean, boolean];
  prizes: 3 | 6;
  difficulty: Difficulty;
  solo: boolean;
  sound: boolean;
  /** Walkthrough: names the next move and why, and asks before a move a beginner may regret. */
  guide: boolean;
  /** Read tips and the computer's words out loud. */
  voice: boolean;
  /** Which voice reads, by its address on this device. Empty picks the most natural one. */
  voiceName: string;
}
export const DEFAULTS: Settings = {
  difficulty: 'easy', names: ['Player 1', 'Player 2'], decks: STARTERS, helper: [true, true], prizes: 3, solo: false, sound: true, guide: true, voice: true, voiceName: '',
};
export interface Saved { match: GameState; solo: boolean; quick?: boolean }
// Family cards have to be in the game before a saved match that uses them is checked.
loadPack();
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
