import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Game } from './Game';
import { Home } from './Home';
import { HowTo } from './HowTo';
import { store } from './store';
import { watchScreen } from './wake';
import './styles.css';

/** Size the two playmat layouts without remounting a match when the tablet turns. */
function fit() {
  const w = window.innerWidth, h = window.innerHeight;
  const wide = w > h;
  const root = document.documentElement;
  root.classList.toggle('wide', wide);
  root.style.fontSize = `${wide ? Math.min(w / 112, h / 76) : Math.min(w / 76.8, h / 92)}px`;
  document.documentElement.style.setProperty('--vh', `${h}px`);
}
fit();
window.addEventListener('resize', fit);
watchScreen();

function App() {
  const [, redraw] = useState(0);
  useEffect(() => store.subscribe(() => redraw((n) => n + 1)), []);
  return <>{store.screen === 'home' ? <Home /> : <Game />}{store.howTo && <HowTo />}<div id="fx" /></>;
}
render(<App />, document.getElementById('app')!);

// Installing and offline copies only exist for a served page. From a folder it is already offline.
if (location.protocol.startsWith('http')) {
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = './manifest.webmanifest';
  document.head.append(link);
  if (isSecureContext && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
}
