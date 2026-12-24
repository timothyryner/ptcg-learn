import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { coachLine } from '../learn/coach';
import { actorOf } from '../rules/engine';
import { installDrag } from './drag';
import { Flights } from './fx';
import { Half } from './Half';
import { store } from './store';

const speed = Number(new URLSearchParams(location.search).get('speed') ?? 1);

export function Game() {
  const board = useRef<HTMLDivElement>(null);
  const flights = useRef(new Flights());
  useLayoutEffect(() => installDrag(board.current!), []); // ready before the first frame
  useLayoutEffect(() => { flights.current.update(speed); });
  useEffect(() => {
    // Thinking takes time: keep the iPad awake while a match is open.
    let lock: WakeLockSentinel | null = null;
    const hold = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {}); };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => { document.removeEventListener('visibilitychange', hold); void lock?.release().catch(() => {}); };
  }, []);
  const s = store.view!;
  const actor = actorOf(s);
  const step = s.phase === 'over' ? null : coachLine(s, actor).step;
  const steps = [['draw', 'Draw'], ['play', 'Play cards'], ['attack', 'Attack']] as const;
  const at = steps.findIndex(([k]) => k === step);
  const turned = actor === 1 && !store.solo;

  return (
    <div class="board" ref={board}>
      <Half s={s} p={1} />
      <div class={`strip ${s.phase === 'over' ? '' : `strip-p${actor}`}`}>
        <button type="button" class="btn small" data-act="menu" onClick={() => { store.menu = true; store.changed(); }}>Menu</button>
        <div class={`whose ${turned ? 'turned-text' : ''}`} data-turn={actor}>
          {s.phase === 'over' ? <b>Game over</b> : <>
            <b>{s.phase === 'setup' ? `${s.players[actor].name}: get ready` : `${s.players[actor].name}'s turn`}</b>
            {s.phase !== 'setup' && <ol class="steps">{steps.map(([k, word], i) => <li key={k} class={i < at ? 'done' : i === at ? 'now' : ''}>{word}</li>)}</ol>}
          </>}
        </div>
        <button type="button" class="btn small" aria-pressed={store.settings.sound} onClick={() => store.set({ sound: !store.settings.sound })}>{store.settings.sound ? 'Sound on' : 'Sound off'}</button>
      </div>
      <Half s={s} p={0} />

      {store.coin && <div class="coin-layer" key={store.coin.id} role="status">
        {!store.solo && <p class="turned-text">{store.coin.why}</p>}
        <div class={`coin ${store.coin.heads ? 'heads' : 'tails'}`}><div class="coin-spin"><b>{store.coin.heads ? '★' : '—'}</b></div></div>
        <strong>{store.coin.heads ? 'Heads!' : 'Tails!'}</strong>
        <p>{store.coin.why}</p>
      </div>}
      {store.banner && <div class="banner" role="status">{!store.solo && <b class="turned-text">{store.banner}</b>}<b>{store.banner}</b></div>}
      {store.menu && <Menu />}
    </div>
  );
}

function Menu() {
  const [sure, setSure] = useState(false);
  const close = () => { store.menu = false; store.changed(); };
  const { helper, names } = store.settings;
  return (
    <div class="veil" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="panel menu" role="dialog" aria-label="Menu">
        <h2>Menu</h2>
        {sure ? <>
          <p>Start over? This game will be gone.</p>
          <button type="button" class="btn danger" data-act="restart-yes" onClick={() => store.start(store.match!.prizeCount)}>Yes, start over</button>
          <button type="button" class="btn" onClick={() => setSure(false)}>No, keep playing</button>
        </> : <>
          <button type="button" class="btn ready" data-act="resume" onClick={close}>Keep playing</button>
          <button type="button" class="btn" data-act="restart" onClick={() => setSure(true)}>Start over</button>
          <button type="button" class="btn" onClick={() => { store.howTo = true; close(); }}>How to play</button>
          <button type="button" class="btn" data-act="home" onClick={() => store.goHome()}>Save and quit</button>
          {([0, 1] as const).filter((p) => !store.isBot(p)).map((p) => (
            <label key={p} class="switch"><input type="checkbox" checked={helper[p]} onChange={() => store.set({ helper: helper.map((h, i) => (i === p ? !h : h)) as [boolean, boolean] })} />
              <span>Extra help for {store.match?.players[p].name ?? names[p]}<small>Bigger words, slower tips</small></span></label>
          ))}
        </>}
      </div>
    </div>
  );
}
