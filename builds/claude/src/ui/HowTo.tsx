import { useState } from 'preact/hooks';
import { cardByName } from '../data';
import { CardFace, Pip } from './Card';
import { store } from './store';

const Pic = ({ names }: { names: string[] }) => <div class="how-pics">{names.map((n) => <div key={n} class="tile"><CardFace card={cardByName(n)} /></div>)}</div>;
const PAGES = [
  { title: 'Win the battle', body: 'Knock out a Pokémon and you take 1 Prize card. Take all your Prizes and you win!', pic: <Pic names={['Budbun', 'Cindercub']} /> },
  { title: 'Your team', body: 'Your Active Pokémon fights in the middle. Up to 5 more wait on your Bench.', pic: <Pic names={['Fizzfinch', 'Snoozeal', 'Dizzymoth']} /> },
  { title: '1. Draw a card', body: 'Every turn starts the same way. Tap your deck.', pic: <Pic names={['Helpful Teacher', 'Snack Berry']} /> },
  { title: '2. Play your cards', body: 'Drag cards to play them. Attach 1 Energy each turn. Pokémon can grow by putting the next one on top.', pic: <Pic names={['Puddlepup', 'Tidehound', 'Water Energy']} /> },
  { title: '3. Attack!', body: <>The little circles are the Energy an attack needs. <Pip type="Colorless" /> means any kind. Attacking ends your turn.</>, pic: <Pic names={['Stormcrest']} /> },
  { title: 'Stuck?', body: 'Cards you can play stand up tall. Tap any card to read it. Tap Hint and the game will show you a good move.', pic: <Pic names={['Friend Finder', 'Energy Lantern']} /> },
];
export function HowTo() {
  const [i, setI] = useState(0);
  const page = PAGES[i];
  const close = () => { store.howTo = false; store.changed(); };
  return (
    <div class="veil">
      <div class="panel how" role="dialog" aria-label="How to play">
        <h2>{page.title}</h2>
        {page.pic}
        <p>{page.body}</p>
        <div class="dots" aria-label={`Page ${i + 1} of ${PAGES.length}`}>{PAGES.map((_, n) => <i key={n} class={n === i ? 'on' : ''} />)}</div>
        <div class="home-go">
          {i > 0 ? <button type="button" class="btn" onClick={() => setI(i - 1)}>Back</button> : <button type="button" class="btn" onClick={close}>Close</button>}
          {i < PAGES.length - 1 ? <button type="button" class="btn ready" onClick={() => setI(i + 1)}>Next</button> : <button type="button" class="btn ready" onClick={close}>Got it!</button>}
        </div>
      </div>
    </div>
  );
}
