// Keep the iPad awake during a match. Safari only grants a lock after a tap, and drops it when the page hides.
let wanted = false;
let lock: WakeLockSentinel | null = null;
let wired = false;

const acquire = () => {
  if (!wanted || document.visibilityState !== 'visible' || lock) return;
  navigator.wakeLock?.request('screen').then((next) => {
    if (!wanted || document.visibilityState !== 'visible') { void next.release().catch(() => {}); return; }
    lock = next;
    next.addEventListener('release', () => { if (lock === next) lock = null; });
  }).catch(() => { /* unsupported, denied, or no user gesture yet */ });
};

const release = () => {
  const held = lock;
  lock = null;
  void held?.release().catch(() => {});
};

function wire() {
  if (wired) return;
  wired = true;
  const onTap = () => acquire();
  document.addEventListener('pointerdown', onTap, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') acquire();
    else release();
  });
  window.addEventListener('pagehide', () => release());
}

/** Ask for a screen lock. The next tap (or a return to the tab) actually requests it. */
export function holdScreen(on: boolean) {
  wire();
  wanted = on;
  if (!on) release();
}
