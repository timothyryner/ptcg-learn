import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { checklist } from '../learn/walkthrough';
import { actorOf } from '../rules/engine';
import { installDrag } from './drag';
import { Flights } from './fx';
import { Half } from './Half';
import { store, SPEED } from './store';
import { holdScreen } from './wake';

export function Game() {
  const board = useRef<HTMLDivElement>(null);
  const flights = useRef(new Flights());
  useLayoutEffect(() => installDrag(board.current!), []); // ready before the first frame
  useLayoutEffect(() => { flights.current.update(store.pace || SPEED); });
  useEffect(() => {
    holdScreen(store.view?.phase !== 'over');
    return () => holdScreen(false);
  }, []);
  const s = store.view!;
  const actor = actorOf(s);
  const steps = s.phase === 'over' || s.phase === 'setup' ? [] : checklist(s, actor);
  const turned = actor === 1 && !store.solo;

  return (
    <div class="board" ref={board}>
      <Half s={s} p={1} />
      <div class={`strip ${s.phase === 'over' ? '' : `strip-p${actor}`}`}>
        <button type="button" class="btn small" data-act="menu" onClick={() => { store.menu = true; store.changed(); }}>Menu</button>
        <div class={`whose ${turned ? 'turned-text' : ''}`} data-turn={actor}>
          {s.phase === 'over' ? <b>Game over</b> : <>
            <b>{s.phase === 'setup' ? `${s.players[actor].name}: get ready` : `${s.players[actor].name}'s turn`}</b>
            {!!steps.length && <ol class="steps" data-checklist aria-label="Turn checklist">{steps.map((step) => (
              <li key={step.id} class={step.state === 'done' || step.state === 'skip' ? 'done' : step.state === 'now' ? 'now' : ''} data-check={step.id} data-state={step.state} title={step.note} aria-label={step.note ? `${step.label}, ${step.note}` : step.label}>
                {step.id === 'draw' ? 'Draw' : step.id === 'play' ? 'Play' : step.id === 'energy' ? 'Energy' : 'Attack'}
              </li>
            ))}</ol>}
          </>}
        </div>
        <button type="button" class="btn small walk-toggle" data-act="walkthrough" aria-pressed={store.walkthrough}
          onClick={() => store.set({ walkthrough: !store.walkthrough })}>{store.walkthrough ? 'Help on' : 'Help off'}</button>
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
      {store.thought && store.solo && <div class="thought" data-thought role="status">{store.thought}</div>}
      {store.ask && <AskBox />}
      {store.menu && <Menu />}
    </div>
  );
}

function AskBox() {
  const ask = store.ask!;
  return (
    <div class="veil">
      <div class="panel confirm" role="dialog" aria-label={ask.caution.title} data-ask={ask.action.type}>
        <h2>{ask.caution.title}</h2>
        <p>{ask.caution.text}</p>
        <button type="button" class="btn ready" data-act="stay" onClick={() => store.stayPut()}>{ask.caution.stay}</button>
        <button type="button" class="btn" data-act={ask.action.type === 'endTurn' ? 'end-anyway' : 'do-anyway'} onClick={() => store.goAnyway()}>{ask.caution.go}</button>
      </div>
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
          <button type="button" class="btn danger" data-act="restart-yes" onClick={() => store.again()}>Yes, start over</button>
          <button type="button" class="btn" onClick={() => setSure(false)}>No, keep playing</button>
        </> : <>
          <button type="button" class="btn ready" data-act="resume" onClick={close}>Keep playing</button>
          <button type="button" class="btn" data-act="restart" onClick={() => setSure(true)}>Start over</button>
          <button type="button" class="btn" onClick={() => { store.howTo = true; close(); }}>How to play</button>
          <button type="button" class="btn" data-act="home" onClick={() => store.goHome()}>Save and quit</button>
          <label class="switch"><input type="checkbox" checked={store.walkthrough} onChange={() => store.set({ walkthrough: !store.walkthrough })} />
            <span>Walkthrough / Guided Help<small>Highlights, options, and “are you sure?”</small></span></label>
          {([0, 1] as const).filter((p) => !store.isBot(p)).map((p) => (
            <label key={p} class="switch"><input type="checkbox" checked={helper[p]} onChange={() => store.set({ helper: helper.map((h, i) => (i === p ? !h : h)) as [boolean, boolean] })} />
              <span>Extra help for {store.match?.players[p].name ?? names[p]}<small>Bigger words, slower tips</small></span></label>
          ))}
        </>}
      </div>
    </div>
  );
}
