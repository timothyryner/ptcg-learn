import { deserializeState, serializeState } from '../rules/engine';
import type { GameState } from '../rules/types';

const KEY = 'pokemonbot-ptcg-learn-save-v1';

export interface SaveBlob {
  state: GameState;
  pacing: 'young' | 'standard';
  muted: boolean;
}

export function saveMatch(blob: SaveBlob): void {
  localStorage.setItem(
    KEY,
    JSON.stringify({
      state: JSON.parse(serializeState(blob.state)),
      pacing: blob.pacing,
      muted: blob.muted,
    }),
  );
}

export function loadMatch(): SaveBlob | null {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { state: GameState; pacing: 'young' | 'standard'; muted: boolean };
    return {
      state: deserializeState(JSON.stringify(parsed.state)),
      pacing: parsed.pacing ?? 'standard',
      muted: Boolean(parsed.muted),
    };
  } catch {
    return null;
  }
}

export function clearMatch(): void {
  localStorage.removeItem(KEY);
}
