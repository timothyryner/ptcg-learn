import { useState } from 'preact/hooks';
import { cardByName, DECKS, getCard, STARTERS } from '../data';
import type { PlayerId } from '../rules/types';
import { Art, Pip } from './Card';
import { unlockSound } from './sound';
import { store } from './store';

const go = (f: () => void) => () => { unlockSound(); f(); };
const HowButton = () => <button type="button" class="btn" data-act="how" onClick={() => { store.howTo = true; store.changed(); }}>How to play</button>;

export function Home() {
  const [setup, setSetup] = useState(false);
  const { saved, settings: o } = store;
  if (setup) return <Setup back={() => setSetup(false)} />;
  return (
    <main class="home">
      <h1>PTCG Learn</h1>
      <p class="lead">Pick 1 Player or 2 Players, then battle.</p>
      <div class="hero"><Art card={cardByName('Solmane')} /><Art card={cardByName('Tidalfur')} /></div>
      {saved && <button type="button" class="btn ready resume" data-act="resume-game" onClick={go(() => store.resume())}>
        Keep playing<small>{saved.match.players[0].name} and {saved.match.players[1].name}, {saved.match.turn ? `turn ${saved.match.turn}` : 'getting ready'}</small></button>}
      <div class="mode-picks">
        <button type="button" class={`btn play ${saved ? '' : 'ready'}`} data-act="play-solo" onClick={go(() => store.startQuick(true))}>1 Player<small>Play against the computer</small></button>
        <button type="button" class={`btn play ${saved ? '' : 'ready'}`} data-act="play" onClick={go(() => store.startQuick(false))}>2 Players<small>Pass and play on this iPad</small></button>
      </div>
      <label class="switch walk-home"><input type="checkbox" data-act="walkthrough" checked={o.walkthrough} onChange={() => store.set({ walkthrough: !o.walkthrough })} />
        <span>Walkthrough / Guided Help<small>Shows what you can do, and asks before a skipped move</small></span></label>
      <div class="choice" role="group" aria-label="Game length">
        <button type="button" aria-pressed={o.prizes === 3} onClick={() => store.set({ prizes: 3 })}>Quick game<small>3 Prizes</small></button>
        <button type="button" aria-pressed={o.prizes === 6} onClick={() => store.set({ prizes: 6 })}>Full game<small>6 Prizes</small></button>
      </div>
      <div class="home-go">
        <button type="button" class="btn" data-act="setup" onClick={() => setSetup(true)}>More options / Names & decks</button>
        <HowButton />
      </div>
    </main>
  );
}

const CHOICES = [...DECKS].sort((a, b) => Number(STARTERS.includes(b.id)) - Number(STARTERS.includes(a.id)));

function Setup({ back }: { back: () => void }) {
  const { settings: o } = store;
  const put = <T,>(list: [T, T], p: PlayerId, v: T) => list.map((x, i) => (i === p ? v : x)) as [T, T];
  return (
    <main class="home setup">
      <div class="choice" role="group" aria-label="Who is playing">
        <button type="button" aria-pressed={o.solo} data-act="solo" onClick={() => store.set({ solo: true })}>1 Player</button>
        <button type="button" aria-pressed={!o.solo} onClick={() => store.set({ solo: false })}>2 Players</button>
      </div>
      <div class="seats">{([0, 1] as PlayerId[]).map((p) => {
        const bot = o.solo && p === 1;
        return (
          <section key={p} class={`seat seat-${p}`}>
            {bot ? <h2>Computer</h2> : <input aria-label={`Name of player ${p + 1}`} value={o.names[p]} maxLength={12} autocomplete="off" autocapitalize="words" spellcheck={false}
              onFocus={(e) => e.currentTarget.select()} onInput={(e) => store.set({ names: put(o.names, p, e.currentTarget.value) })} />}
            <div class="deck-picks">{CHOICES.map((d) => (
              <button key={d.id} type="button" class="deck-pick" data-deck={d.id} aria-pressed={o.decks[p] === d.id} onClick={() => store.set({ decks: put(o.decks, p, d.id) })}>
                <Art card={getCard(d.cover)} /><b>{d.name}</b><span>{d.types.map((t) => <Pip key={t} type={t} />)}</span>
              </button>
            ))}</div>
            <p class="blurb">{DECKS.find((d) => d.id === o.decks[p])?.blurb}</p>
            {!bot && <label class="switch"><input type="checkbox" checked={o.helper[p]} onChange={() => store.set({ helper: put(o.helper, p, !o.helper[p]) })} /><span>Extra help<small>Bigger words, slower tips</small></span></label>}
          </section>
        );
      })}</div>
      <div class="choice" role="group" aria-label="Game length">
        <button type="button" aria-pressed={o.prizes === 3} onClick={() => store.set({ prizes: 3 })}>Quick game<small>3 Prizes</small></button>
        <button type="button" aria-pressed={o.prizes === 6} onClick={() => store.set({ prizes: 6 })}>Full game<small>6 Prizes</small></button>
      </div>
      <label class="switch"><input type="checkbox" checked={o.walkthrough} onChange={() => store.set({ walkthrough: !o.walkthrough })} />
        <span>Walkthrough / Guided Help<small>Highlights, options, and “are you sure?”</small></span></label>
      <div class="home-go">
        <button type="button" class="btn" data-act="back" onClick={back}>Back</button>
        <button type="button" class="btn ready start" data-act="start" onClick={go(() => store.start())}>Start</button>
      </div>
    </main>
  );
}
