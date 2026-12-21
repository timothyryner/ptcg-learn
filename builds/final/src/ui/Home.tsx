import { useState } from 'preact/hooks';
import { cardByName, DECKS, familyDecks, getCard, STARTERS } from '../data';
import { addPack, removePack } from '../data/family';
import type { PlayerId } from '../rules/types';
import { Art, Pip } from './Card';
import { unlockSound } from './sound';
import { store } from './store';

/** Set when the game is built. */
declare const __BUILD__: string;
const go = (f: () => void) => () => { unlockSound(); f(); };
const HowButton = () => <button type="button" class="btn" data-act="how" onClick={() => { store.howTo = true; store.changed(); }}>How to play</button>;

export function Home() {
  const [setup, setSetup] = useState(false);
  const { saved, settings: o } = store;
  if (setup) return <Setup back={() => setSetup(false)} />;
  return (
    <main class="home">
      <h1>Learn Pokémon</h1>
      <div class="hero"><Art card={cardByName('Solmane')} /><Art card={cardByName('Tidalfur')} /></div>
      {saved && <button type="button" class="btn ready resume" data-act="resume-game" onClick={go(() => store.resume())}>
        Keep playing<small>{saved.match.players[0].name} and {saved.match.players[1].name}, {saved.match.turn ? `turn ${saved.match.turn}` : 'getting ready'}</small></button>}
      <div class="modes" role="group" aria-label="New game">
        <button type="button" class={`btn play ${saved ? '' : 'ready'}`} data-act="play-solo" onClick={go(() => store.startQuick(true))}>1 Player<small>You and the computer</small></button>
        <button type="button" class={`btn play ${saved ? '' : 'ready'}`} data-act="play" onClick={go(() => store.startQuick(false))}>2 Players<small>Share the iPad</small></button>
      </div>
      <OurCards />
      <label class="switch walk"><input type="checkbox" data-act="guide" checked={o.guide} onChange={() => store.set({ guide: !o.guide })} /><span>Walkthrough<small>New here? It shows your next move and why.</small></span></label>
      <div class="home-go">
        <button type="button" class="btn" data-act="setup" onClick={() => setSetup(true)}>More options</button>
        <HowButton />
      </div>
      <p class="version">Version {__BUILD__}</p>
    </main>
  );
}

/** One tap to play the family's own cards, once they have been added. */
function OurCards() {
  const [a, b] = familyDecks();
  if (!a || !b) return null;
  // Whoever taps their own name plays that deck, against the other one.
  const solo = (mine: typeof a, theirs: typeof a) => go(() => store.startQuick(true, [mine.id, theirs.id], [mine.name, 'Computer']));
  return (
    <div class="ours" role="group" aria-label="Our cards">
      <h2>Our cards</h2>
      <div class="modes">
        <button type="button" class="btn play" data-act="ours-0" onClick={solo(a, b)}>{a.name}<small>You and the computer</small></button>
        <button type="button" class="btn play" data-act="ours-1" onClick={solo(b, a)}>{b.name}<small>You and the computer</small></button>
        <button type="button" class="btn play" data-act="ours-both" onClick={go(() => store.startQuick(false, [a.id, b.id], [a.name, b.name]))}>2 Players<small>{a.name} and {b.name}</small></button>
      </div>
    </div>
  );
}

function Setup({ back }: { back: () => void }) {
  const { settings: o } = store;
  const CHOICES = [...DECKS].sort((a, b) => Number(STARTERS.includes(b.id)) - Number(STARTERS.includes(a.id)));
  const [problem, setProblem] = useState<string | null>(null);
  const pick = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setProblem(await addPack(file));
    store.changed();
  };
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
      {problem && <p class="why">{problem}</p>}
      <div class="home-go">
        <button type="button" class="btn" data-act="back" onClick={back}>Back</button>
        {familyDecks().length
          ? <button type="button" class="btn" data-act="remove-cards" onClick={() => { removePack(); store.set({ decks: STARTERS }); }}>Remove our cards</button>
          : <label class="btn add-cards">Add our cards<input type="file" data-act="add-cards" accept=".json,application/json" onChange={(e) => void pick(e.currentTarget)} /></label>}
        <button type="button" class="btn ready start" data-act="start" onClick={go(() => store.start())}>Start</button>
      </div>
    </main>
  );
}
