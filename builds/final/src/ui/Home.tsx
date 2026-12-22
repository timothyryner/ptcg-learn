import { DifficultyPicker } from './Difficulty';
import { useState } from 'preact/hooks';
import { deckById, OURS, DECKS, familyDecks, getCard, STARTERS } from '../data';
import { addPack, removePack } from '../data/family';
import type { PlayerId } from '../rules/types';
import { Art, CardFace, Pip } from './Card';
import { unlockSound } from './sound';
import { store } from './store';

/** Set when the game is built. */
declare const __BUILD__: string;
const go = (f: () => void) => () => { unlockSound(); f(); };
const HowButton = () => <button type="button" class="btn" data-act="how" onClick={() => { store.howTo = true; store.changed(); }}>How to play</button>;

function shufflePair(current: [string, string]): [string, string] {
  const pool = DECKS.filter(d => !d.id.startsWith(OURS));
  const pick = (skip: string[]) => {
    const choices = pool.filter(d => !skip.includes(d.id));
    return choices[Math.floor(Math.random() * choices.length)].id;
  };
  const first = pick(current);
  return [first, pick([...current, first])];
}

export function Home() {
  const [pair, setPair] = useState(STARTERS);
  const [setup, setSetup] = useState(false);
  const { saved, settings: o } = store;
  if (setup) return <Setup back={() => setSetup(false)} />;
  return (
    <main class="home">
      <h1>Learn Pokémon</h1>
      <div class="matchup" aria-live="polite">
        {pair.map(id => <div key={id}><CardFace card={getCard(deckById(id).cover)} /><b>{deckById(id).name}</b></div>)}
        <button class="btn" data-act="shuffle" onClick={() => {
          const decks = shufflePair(pair);
          setPair(decks);
          store.set({ decks });
        }}>Shuffle teams</button>
      </div>
      {saved && <button type="button" class="btn ready resume" data-act="resume-game" onClick={go(() => store.resume())}>
        Keep playing<small>{saved.match.players[0].name} and {saved.match.players[1].name}, {saved.match.turn ? `turn ${saved.match.turn}` : 'getting ready'}</small></button>}
      <div class="modes" role="group" aria-label="New game">
        <button type="button" class={`btn play ${saved ? '' : 'ready'}`} data-act="play-solo" onClick={go(() => store.startQuick(true, pair))}>1 Player<small>You and the computer</small></button>
        <button type="button" class={`btn play ${saved ? '' : 'ready'}`} data-act="play" onClick={go(() => store.startQuick(false, pair))}>2 Players<small>Share the iPad</small></button>
      </div>
      <DifficultyPicker />
      <OurCards />
      <label class="switch walk"><input type="checkbox" data-act="guide" checked={o.guide} onChange={() => store.set({ guide: !o.guide })} /><span>Walkthrough<small>New here? It shows your next move and why.</small></span></label>
      <div class="home-go">
        <button type="button" class="btn" data-act="setup" onClick={() => setSetup(true)}>Deal by hand</button>
        <HowButton />
      </div>
      <p class="version">Version {__BUILD__}</p>
    </main>
  );
}

/** One tap to play the family's own cards, once they have been added. */
function OurCards() {
  const [a, b] = familyDecks();
  const [problem, setProblem] = useState<string | null>(null);
  if (!a || !b) return <div class="ours">
    <label class="btn add-cards">Add our cards<input type="file" accept=".json,application/json" onChange={async e => {
      const file = e.currentTarget.files?.[0];
      e.currentTarget.value = '';
      if (file) { setProblem(await addPack(file)); store.changed(); }
    }} /></label>
    <small role="status">{problem || 'Choose our-cards.json once on this device.'}</small>
  </div>;
  // Whoever taps their own name plays that deck, against the other one.
  const solo = (mine: typeof a, theirs: typeof a) => go(() => store.startQuick(true, [mine.id, theirs.id], [mine.name, 'Computer']));
  return (
    <div class="ours" role="group" aria-label="Our cards">
      <h2>Our cards</h2>
      <div class="modes">
        <button type="button" class="btn play" data-act="ours-0" onClick={solo(a, b)}><Art card={getCard(a.cover)} />{a.name}<small>You and the computer</small></button>
        <button type="button" class="btn play" data-act="ours-1" onClick={solo(b, a)}><Art card={getCard(b.cover)} />{b.name}<small>You and the computer</small></button>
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
      <h2>Deal seven cards and pick your Active</h2>
      <button class="btn" onClick={() => store.set({ decks: shufflePair(o.decks) })}>Shuffle teams</button>
      <div class="choice" role="group" aria-label="Who is playing">
        <button type="button" aria-pressed={o.solo} data-act="solo" onClick={() => store.set({ solo: true })}>1 Player</button>
        <button type="button" aria-pressed={!o.solo} onClick={() => store.set({ solo: false })}>2 Players</button>
      </div>
      {o.solo && <DifficultyPicker />}
      <div class="seats">{([0, 1] as PlayerId[]).map((p) => {
        const bot = o.solo && p === 1;
        return (
          <section key={p} class={`seat seat-${p}`}>
            {bot ? <h2>Computer</h2> : <input aria-label={`Name of player ${p + 1}`} value={o.names[p]} maxLength={12} autocomplete="off" autocapitalize="words" spellcheck={false}
              onFocus={(e) => e.currentTarget.select()} onInput={(e) => store.set({ names: put(o.names, p, e.currentTarget.value) })} />}
            <div class="deck-pick">
              <Art card={getCard(deckById(o.decks[p]).cover)} />
              <select aria-label={`Deck for player ${p+1}`} value={o.decks[p]}
                onChange={e => store.set({ decks: put(o.decks, p, e.currentTarget.value) })}>
                {CHOICES.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <span>{deckById(o.decks[p]).types.map(t => <Pip key={t} type={t} />)}</span>
            </div>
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
        {document.getElementById("private-pack") ? null : familyDecks().length
          ? <button type="button" class="btn" data-act="remove-cards" onClick={() => { removePack(); store.set({ decks: STARTERS }); }}>Remove our cards</button>
          : <label class="btn add-cards">Add our cards<input type="file" data-act="add-cards" accept=".json,application/json" onChange={(e) => void pick(e.currentTarget)} /></label>}
        <button type="button" class="btn ready start" data-act="start" onClick={go(() => store.start())}>Start</button>
      </div>
    </main>
  );
}
