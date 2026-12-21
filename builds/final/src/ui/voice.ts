// Reads tips and the computer's words out loud, with the voice built into the iPad, so it works offline.
import { speaker } from '../learn/speech';

const synth = () => (typeof speechSynthesis === 'undefined' ? null : speechSynthesis);
let on = true, unlocked = false;
let voice: SpeechSynthesisVoice | null = null;

function pick() {
  const en = (synth()?.getVoices() ?? []).filter((v) => /^en[-_]/i.test(v.lang));
  const local = en.filter((v) => v.localService);
  voice = local.find((v) => /en[-_]US/i.test(v.lang) && /Samantha|Ava|Allison|Nicky|Zoe/i.test(v.name))
    ?? local.find((v) => /en[-_]US/i.test(v.lang)) ?? local[0] ?? en[0] ?? null;
}
/** Safari only speaks after a touch, so the first touch says nothing, quietly. */
export function unlockVoice() {
  const s = synth();
  if (!s || unlocked) return;
  unlocked = true;
  pick();
  s.addEventListener?.('voiceschanged', pick);
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  s.speak(u);
}
// Any finished tap counts: Safari treats that as the player asking for sound.
if (typeof window !== 'undefined') for (const t of ['touchend', 'click']) window.addEventListener(t, unlockVoice, { capture: true, passive: true });
export function setVoice(v: boolean) { on = v; if (!v) synth()?.cancel(); }
const spoken = (text: string) => text.replace(/\bHP\b/g, 'H P').replace(/›|→/g, '');

speaker.use({
  say(text) {
    const s = synth();
    if (!on || !s || !unlocked || !text.trim()) return;
    s.cancel();
    const u = new SpeechSynthesisUtterance(spoken(text));
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? 'en-US';
    u.rate = 0.95;
    s.speak(u);
  },
  stop() { synth()?.cancel(); },
});
