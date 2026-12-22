import { DifficultyPicker } from './Difficulty';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { turnSteps } from '../learn/guide';
import { actorOf } from '../rules/engine';
import { Ask, askUrl } from './Ask';
import { installDrag } from './drag';
import { Flights } from './fx';
import { Half } from './Half';
import { store } from './store';
import { screenReport } from './wake';
import { voices } from './voice';
import { speaker } from '../learn/speech';

const STEP_WORD = { done: 'done', now: 'do this now', later: 'later', none: 'none in hand' };

export function Game() {
  const board = useRef<HTMLDivElement>(null);
  const flights = useRef(new Flights());
  useLayoutEffect(() => installDrag(board.current!), []); // ready before the first frame
  useLayoutEffect(() => { flights.current.update(store.flightSpeed); });
  const s = store.view!;
  const actor = actorOf(s);
  const steps = turnSteps(s);
  const turned = actor === 1 && !store.solo;

  return (
    <div class="board" ref={board}>
      <Half s={s} p={1} />
      <div class={`strip ${s.phase === 'over' ? '' : `strip-p${actor}`}`}>
        <button type="button" class="btn small" data-act="menu" onClick={() => { store.menu = true; store.changed(); }}>Menu</button>
        {!!askUrl() && s.phase !== 'over' && <button type="button" class="btn small" data-act="ask" onClick={() => { store.asking = store.solo ? 0 : actor; store.changed(); }}>Ask</button>}
        <div class={`whose ${turned ? 'turned-text' : ''}`} data-turn={actor}>
          {s.phase === 'over' ? <b>Game over</b> : <>
            <b>{s.phase === 'setup' ? `${s.players[actor].name}: get ready` : `${s.players[actor].name}'s turn`}</b>
            {!!steps.length && <ol class="steps" aria-label="This turn">{steps.map((x, i) => <li key={x.id} class={x.state} data-step={x.id} data-state={x.state} aria-label={`${x.word}: ${STEP_WORD[x.state]}`}><i>{x.state === 'done' ? '✓' : x.state === 'none' ? '–' : i + 1}</i>{x.word}</li>)}</ol>}
          </>}
        </div>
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
      {store.asking !== null && <Ask p={store.asking} close={() => { store.asking = null; store.changed(); }} />}
    </div>
  );
}

function Menu() {
  const [sure, setSure] = useState(false);
  const close = () => { store.menu = false; store.changed(); };
  const { helper, names, guide, sound, voice, voiceName } = store.settings;
  const choices = voices();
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
          {store.solo && <DifficultyPicker />}
          <button type="button" class="btn" data-act="restart" onClick={() => setSure(true)}>Start over</button>
          <button type="button" class="btn" onClick={() => { store.howTo = true; close(); }}>How to play</button>
          <button type="button" class="btn" data-act="home" onClick={() => store.goHome()}>Save and quit</button>
          <label class="switch"><input type="checkbox" data-act="guide" checked={guide} onChange={() => store.set({ guide: !guide })} /><span>Walkthrough<small>Shows your next move and why</small></span></label>
          <label class="switch"><input type="checkbox" data-act="sound" checked={sound} onChange={() => store.set({ sound: !sound })} /><span>Sound</span></label>
          <label class="switch"><input type="checkbox" data-act="voice" checked={voice} onChange={() => store.set({ voice: !voice })} /><span>Read aloud<small>Says tips and the computer's moves</small></span></label>
          {voice && choices.length > 1 && <label class="switch pick"><span>Voice</span>
            <select data-act="voice-name" value={voiceName} onChange={(e) => { store.set({ voiceName: e.currentTarget.value }); speaker.say('Hi! I will read for you. Do you like my voice?', 0); }}>
              <option value="">Best available</option>
              {choices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name}</option>)}
            </select></label>}
          {([0, 1] as const).filter((p) => !store.isBot(p)).map((p) => (
            <label key={p} class="switch"><input type="checkbox" checked={helper[p]} onChange={() => store.set({ helper: helper.map((h, i) => (i === p ? !h : h)) as [boolean, boolean] })} />
              <span>Extra help for {store.match?.players[p].name ?? names[p]}<small>Bigger words, slower tips</small></span></label>
          ))}
          <p class="fine" data-screen>{screenReport()}</p>
        </>}
      </div>
    </div>
  );
}
