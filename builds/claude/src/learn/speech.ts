// v0.2 plugs in here. Every tip already passes through `speaker.say`, and `replay` re-sends the last one.
// iPad Safari only speaks after a tap, so a real speaker must be unlocked from a touch handler
// (for example the Start button) and should prefer voices with `localService` so it works offline.
import type { PlayerId } from '../rules/types';

export interface Speaker { say(text: string, player: PlayerId): void; stop(): void }
const silent: Speaker = { say() {}, stop() {} };
let current: Speaker = silent;
export const speaker = {
  use(s: Speaker | null) { current = s ?? silent; },
  say: (text: string, player: PlayerId) => current.say(text, player),
  stop: () => current.stop(),
};
