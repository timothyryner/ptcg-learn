import { cardOf, getCard } from '../data';
import { describe } from '../learn/coach';
import { check, findSlot, legalActions, matches, other, prizesLeft, topOf } from '../rules/engine';
import type { Action, Card, CardInstance, GameState, PlayerId, Slot } from '../rules/types';
import { AttackRow, CardFace, conditionsOf, Cost, CONDITION_WORD, Pip, stageWord } from './Card';
import { store, type Sheet } from './store';

const CONDITION_HELP = {
  poisoned: 'takes 10 damage after every turn',
  burned: 'takes 20 damage after every turn, then flips a coin to stop burning',
  asleep: 'cannot attack or retreat until it wakes up',
  paralyzed: 'cannot attack or retreat until its next turn ends',
  confused: 'flips a coin to attack; tails hurts itself',
};

/** One tile per different card, with a count, so forty cards stay easy to look through. */
function grouped(list: CardInstance[]): { card: Card; uid: string; count: number }[] {
  const out = new Map<string, { card: Card; uid: string; count: number }>();
  for (const c of list) { const g = out.get(c.cardId); if (g) g.count++; else out.set(c.cardId, { card: cardOf(c), uid: c.uid, count: 1 }); }
  const order = { Pokemon: 0, Trainer: 1, Energy: 2 };
  return [...out.values()].sort((a, b) => order[a.card.category] - order[b.card.category] || Number(a.card.localId) - Number(b.card.localId));
}

export function SheetView({ s, at, sheet }: { s: GameState; at: PlayerId; sheet: Sheet | 'search' }) {
  if (sheet === 'search') {
    const wait = s.pending[0];
    if (wait?.kind !== 'search') return null;
    const me = s.players[at];
    return (
      <div class="sheet" data-sheet="search" data-drop="hand">
        <header><h2>Pick 1 card to put in your hand</h2><button type="button" class="btn small" onClick={() => store.act(at, { type: 'choose', uid: null })}>Skip</button></header>
        <div class="tiles">{grouped(me.deck.filter((c) => matches(c, wait.find))).map((g) => (
          <button key={g.uid} type="button" class="tile glow-soft" data-pick={g.uid} onClick={() => store.act(at, { type: 'choose', uid: g.uid })}><CardFace card={g.card} count={g.count} /></button>
        ))}</div>
      </div>
    );
  }
  const close = <button type="button" class="btn small" data-act="close" onClick={() => store.openSheet(at, null)}>Close</button>;
  const flip = !store.solo && <button type="button" class="btn small" onClick={() => store.flipSheet(at)}>Turn to {s.players[other(at)].name}</button>;
  const owner = s.players[sheet.owner];

  if (sheet.kind === 'pile') {
    const list = sheet.pile === 'prizes' ? owner.prizes.filter((c): c is CardInstance => !!c) : owner[sheet.pile];
    const title = { deck: 'deck', discard: 'discard pile', prizes: 'Prize cards' }[sheet.pile];
    return (
      <div class="sheet" data-sheet={sheet.pile} data-drop="hand">
        <header><h2>{owner.name}'s {title} ({list.length})</h2>{flip}{close}</header>
        {list.length ? <div class="tiles">{grouped(list).map((g) => <div key={g.uid} class="tile"><CardFace card={g.card} count={g.count} /></div>)}</div> : <p class="nothing">Nothing here yet.</p>}
      </div>
    );
  }

  const slot = findSlot(owner, sheet.uid);
  const inHand = owner.hand.find((c) => c.uid === sheet.uid);
  if (!slot && !inHand) return null;
  const card = slot ? topOf(slot) : getCard(inHand!.cardId);
  const mine = store.actor === sheet.owner;
  const moves = mine ? legalActions(s).filter((m) => relates(s, m, sheet.uid, sheet.owner)) : [];
  const why = mine && !moves.length && inHand ? whyNot(s, sheet.owner, inHand, card) : null;
  return (
    <div class="sheet" data-sheet="card" data-drop="hand">
      <header><h2>{card.name}</h2>{flip}{close}</header>
      <div class="detail">
        <div class="detail-card"><CardFace card={card} /></div>
        <div class="detail-text">
          <p class="kind">{stageWord(card)}{card.category === 'Pokemon' && <> <Pip type={card.types[0]} /> {card.hp} HP{card.evolveFrom && `, grows from ${card.evolveFrom}`}</>}</p>
          {card.category === 'Trainer' && <p class="big">{card.effect}</p>}
          {card.category === 'Trainer' && <p>{card.trainerType === 'Item' ? 'Items: play as many as you like.' : 'Supporters: only 1 each turn.'}</p>}
          {card.category === 'Energy' && <p class="big">Attach it to a Pokémon to pay for attacks. You can attach 1 each turn.</p>}
          {card.category === 'Pokemon' && card.ability && <div class="detail-attack"><b class="atk-name">Ability: {card.ability.name}</b><span class="atk-text">{card.ability.text}</span></div>}
          {card.category === 'Pokemon' && card.attacks.map((a, i) => slot
            ? <div key={i} class="detail-attack"><AttackRow slot={slot} foe={s.players[other(sheet.owner)].active} index={i} /></div>
            : <div key={i} class="detail-attack"><span class="atk-top"><Cost cost={a.cost} /><b class="atk-name">{a.name}</b>{!!a.damage && <b class="dmg">{a.damage}</b>}</span>{a.effect && <span class="atk-text">{a.effect}</span>}</div>)}
          {card.category === 'Pokemon' && <p class="fine">Weak to {card.weaknesses?.length ? <><Pip type={card.weaknesses[0].type} /> (double damage)</> : 'nothing'}. Retreat {card.retreat ? <Cost cost={Array(card.retreat).fill('Colorless')} /> : 'is free'}.</p>}
          {slot && conditionsOf(slot).map((c) => <p key={c} class="fine"><b>{CONDITION_WORD[c]}:</b> {CONDITION_HELP[c]}.</p>)}
          {!slot && card.description && <p class="flavor">{card.description}</p>}
        </div>
        <div class="detail-moves">
          {moves.map((m, i) => <button key={i} type="button" class={`btn ${i ? '' : 'ready'}`} data-move={m.type} onClick={() => store.act(sheet.owner, m)}>{label(s, m, slot)}</button>)}
          {why && <p class="why">{why}</p>}
        </div>
      </div>
    </div>
  );
}

function relates(s: GameState, m: Action, uid: string, owner: PlayerId): boolean {
  if ('uid' in m && m.uid === uid) return true;
  const active = s.players[owner].active?.uid;
  if (m.type === 'attack') return uid === active;
  if (m.type === 'retreat') return uid === active || m.to === uid;
  return m.type === 'promote' && m.to === uid;
}
function label(s: GameState, m: Action, slot?: Slot): string {
  if (m.type === 'attack') return topOf(slot!).attacks[m.index].name;
  const words = describe(s, m);
  return words[0].toUpperCase() + words.slice(1);
}
/** Nothing to do with this card right now? Say why, using the engine's own words. */
function whyNot(s: GameState, p: PlayerId, c: CardInstance, card: Card): string | null {
  if (s.pending.length) return null;
  const me = s.players[p];
  const uid = c.uid;
  const fits = card.category === 'Pokemon' && card.evolveFrom ? [me.active, ...me.bench].find((x) => x && topOf(x).name === card.evolveFrom) : null;
  const a: Action = card.category === 'Energy' ? { type: 'attach', uid, to: me.active?.uid ?? '' }
    : card.category === 'Trainer' ? { type: 'trainer', uid, to: me.bench[0]?.uid ?? me.active?.uid }
    : card.stage === 'Basic' ? { type: 'playBasic', uid } : { type: 'evolve', uid, to: fits?.uid ?? '' };
  return check(s, p, a)?.message ?? null;
}

export function WinSheet({ s, p }: { s: GameState; p: PlayerId }) {
  const won = s.winner === p;
  const tie = s.winner === null;
  const winner = s.winner === null ? '' : s.players[s.winner].name;
  const loser = s.winner === null ? '' : s.players[other(s.winner)].name;
  const reason = tie ? 'You both finished at the very same time!'
    : s.winReason === 'prizes' ? `${winner} took the last Prize card.`
    : s.winReason === 'no-pokemon' ? `${loser} has no Pokémon left to fight.`
    : `${loser} ran out of cards to draw.`;
  return (
    <div class={`sheet win ${won ? 'won' : ''}`} data-sheet="win">
      {won && <div class="confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>}
      <h2>{tie ? "It's a tie!" : won ? 'You win!' : 'Good game!'}</h2>
      <p>{reason}</p>
      <p class="fine">{prizesLeft(s.players[p])} Prize {prizesLeft(s.players[p]) === 1 ? 'card' : 'cards'} left, {Math.ceil(s.turn / 2)} {s.turn <= 2 ? 'round' : 'rounds'} played</p>
      {!store.isBot(p) && <div class="win-buttons">
        {tie ? <button type="button" class="btn ready" onClick={() => store.start(1)}>Tie-breaker: 1 Prize</button> : <button type="button" class="btn ready" data-act="again" onClick={() => store.again()}>Play again</button>}
        <button type="button" class="btn" onClick={() => store.goHome()}>Change decks</button>
      </div>}
    </div>
  );
}
