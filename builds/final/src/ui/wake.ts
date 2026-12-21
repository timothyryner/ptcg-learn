// Keeps the iPad awake during a match, and notes what happened when the screen went away anyway.
// Home Screen web apps can only do this from iPadOS 18.4; Safari itself can from 16.4.
const KEY = 'ptcg-learn/final/screen/v1';
export interface ScreenLog { away: number; sinceTap: number | null; held: boolean; closed: number; open: boolean }
const EMPTY: ScreenLog = { away: 0, sinceTap: null, held: false, closed: 0, open: false };
const read = (): ScreenLog => { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...EMPTY }; } };
const write = (l: ScreenLog) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* no storage: nothing to note */ } };

let wanted = false;
let lock: WakeLockSentinel | null = null;
let asking = false;
let lastTap = 0;

function ask() {
  if (!wanted || lock || asking || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
  asking = true;
  navigator.wakeLock.request('screen').then((l) => {
    if (!wanted) return void l.release().catch(() => {});
    lock = l;
    l.addEventListener('release', () => { if (lock === l) lock = null; });
  }).catch(() => { /* refused, for example in Low Power Mode: the next tap asks again */ }).finally(() => { asking = false; });
}
const drop = () => { const l = lock; lock = null; void l?.release().catch(() => {}); };

/** Call once. Every tap asks again if the lock was lost, because the iPad may take it back at any time. */
export function watchScreen() {
  const before = read();
  // Still marked open: last time the page vanished without saying goodbye.
  if (before.open) write({ ...before, open: false, closed: before.closed + 1 });
  let heldLately = false;
  document.addEventListener('pointerdown', () => { lastTap = Date.now(); ask(); }, { passive: true, capture: true });
  setInterval(() => { heldLately = !!lock; }, 5000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { if (wanted) write({ ...read(), open: true }); ask(); return; }
    if (wanted) { const l = read(); write({ ...l, open: false, away: l.away + 1, sinceTap: lastTap ? Math.round((Date.now() - lastTap) / 1000) : null, held: !!lock || heldLately }); }
  });
  window.addEventListener('pagehide', () => { const l = read(); if (l.open) write({ ...l, open: false }); });
}
export function keepAwake(on: boolean) {
  if (on !== wanted) { const l = read(); if (l.open !== on) write({ ...l, open: on }); }
  wanted = on;
  if (on) ask(); else drop();
}

/** For the Menu, so a grown-up can say what they saw. */
export function screenReport(): string {
  const l = read();
  const state = !navigator.wakeLock ? 'This iPad cannot keep the screen on for a web page. Set Auto-Lock to a longer time.' : lock ? 'Keeping the screen on.' : 'The iPad has not agreed to keep the screen on yet.';
  const away = l.away ? ` Went dark or switched away ${l.away} time${l.away > 1 ? 's' : ''}${l.sinceTap === null ? '' : `, last time ${l.sinceTap} s after a tap (screen lock ${l.held ? 'on' : 'off'})`}.` : '';
  return `${state}${away}${l.closed ? ` Closed by surprise ${l.closed} time${l.closed > 1 ? 's' : ''}.` : ''}`;
}
