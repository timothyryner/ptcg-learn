// Reads tips and the computer's words out loud, with the voice built into the iPad, so it works offline.
import { speaker } from '../learn/speech';

const synth = () => (typeof speechSynthesis === 'undefined' ? null : speechSynthesis);
let on = true, unlocked = false;
let chosen = ''; // the voice the family picked; empty means the best one
let voice: SpeechSynthesisVoice | null = null;

// Joke voices and the buzzy screen-reader ones that Apple also lists.
const ROBOTIC = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/;
function score(v: SpeechSynthesisVoice) {
  const id = `${v.name} ${v.voiceURI}`;
  return (/premium/i.test(id) ? 40 : /enhanced|natural|siri/i.test(id) ? 30 : /super-compact/i.test(id) ? 0 : 10)
    + (/Samantha|Ava|Allison|Nicky|Zoe/i.test(v.name) ? 5 : 0) + (/en[-_]US/i.test(v.lang) ? 3 : 0);
}
/** The English voices worth offering, most natural first. Only ones that work with no internet. */
export function voices(): SpeechSynthesisVoice[] {
  const en = (synth()?.getVoices() ?? []).filter((v) => /^en[-_]/i.test(v.lang) && v.localService);
  return en.filter((v) => !ROBOTIC.test(v.name)).sort((a, b) => score(b) - score(a));
}
function pick() {
  const good = voices();
  voice = good.find((v) => v.voiceURI === chosen) ?? good[0] ?? synth()?.getVoices().find((v) => /^en[-_]/i.test(v.lang)) ?? null;
}
export function chooseVoice(uri: string) { chosen = uri; pick(); }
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
    u.rate = 1;
    s.speak(u);
  },
  stop() { synth()?.cancel(); },
});
