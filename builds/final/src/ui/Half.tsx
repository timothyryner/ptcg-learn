import { cardOf, getCard } from '../data';
import { coachLine } from '../learn/coach';
import { choices, how } from '../learn/guide';
import { actorOf, legalActions, other, topOf, hpLeft } from '../rules/engine';
import type { Action, GameState, PlayerId, Slot } from '../rules/types';
import { AttackRow, Back, CardFace, conditionsOf, Cost, InPlay } from './Card';
import { SheetView, WinSheet } from './Sheets';
import { sortKey, store } from './store';

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

/** One player's side of the table. Always laid out as if they sit at the bottom; CSS turns it around. */
export function Half({ s, p }: { s: GameState; p: PlayerId }) {
  const me = s.players[p];
  const foe = s.players[other(p)];
  const live = store.actor === p;
  const moves: Action[] = live ? legalActions(s) : [];
  const wait = live ? s.pending[0]?.kind : undefined;
  const can = new Set(moves.flatMap((m) => ('uid' in m && m.uid ? [m.uid] : [])));
  const legal = (type: Action['type']) => moves.some((m) => m.type === type);
  const drag = store.drag;
  const target = (id: string) => !!drag?.targets.has(id);
  const glow = (id: string) => live && store.glow.includes(id);
  const suggested = store.nextGlow(p);
  const next = (id: string) => suggested.includes(id) && 'next';
  const bot = store.isBot(p);
  // Choosing which of this side's Benched Pokémon the other player's attack also hits.
  const aimed = s.pending[0]?.kind === 'snipe' && s.pending[0].player === other(p) && store.actor === other(p);
  const helper = store.settings.helper[p] && !bot;

  const slotView = (slot: Slot, active: boolean) => {
    const promote = wait === 'promote' && !active;
    const draggable = live && !wait && s.phase === 'main';
    const snipe = aimed && !active;
    const card = topOf(slot);
    return (
      <button key={slot.uid} type="button" class={cx('slot', active ? 'slot-active' : 'slot-bench', target(`slot:${slot.uid}`) && 'target', (glow(slot.uid) || promote || snipe) && 'glow', next(slot.uid), drag?.uid === slot.uid && 'lifted')}
        data-slot={slot.uid} data-fly={`slot-${slot.uid}`} data-drop={`slot:${slot.uid}`}
        data-drag={snipe ? undefined : draggable || promote || (!live && !bot && s.phase !== 'over') ? `slot|${p}|${slot.uid}` : undefined}
        data-playable={draggable || promote ? '1' : undefined}
        aria-label={`${card.name}, ${active ? 'Active' : 'Bench'}, ${hpLeft(slot)} HP left${conditionsOf(slot).map((c) => `, ${c}`).join('')}`}
        onClick={() => (snipe ? store.act(other(p), { type: 'snipe', to: slot.uid }) : promote ? store.act(p, { type: 'promote', to: slot.uid }) : store.openSheet(store.sideFor(p, false), { kind: 'card', uid: slot.uid, owner: p }))}>
        <InPlay slot={slot} active={active} />
      </button>
    );
  };

  const hand = store.handOf(p, me.hand);
  // A little space between kinds of card, and a label over each kind that says what it is for.
  const groupOf = (cardId: string) => Number(sortKey(cardId)[0]);
  let gaps = 0;
  const at = hand.map((c, i) => (gaps += i && groupOf(c.cardId) !== groupOf(hand[i - 1].cardId) ? 0.45 : 0) + i);
  const kinds = [0, 1, 2].map((g) => ({ g, idx: hand.flatMap((c, i) => (groupOf(c.cardId) === g ? [at[i]] : [])) })).filter((k) => k.idx.length);
  const n = hand.length + gaps;
  const setup = s.phase === 'setup';
  const over = s.phase === 'over';
  const waiting = !over && actorOf(s) !== p;
  const sheet = store.sheets[p];
  const active = me.active;
  const prizeSlots = me.prizes.length ? me.prizes : Array(s.prizeCount).fill(null);

  return (
    <section class={cx('half', `p${p}`, p === 1 && (store.solo ? 'upsidedown' : 'turned'), !over && !waiting && 'on', waiting && 'waiting', helper && 'helper', target('table') && 'target-table')}
      data-drop="table" data-player={p} aria-label={`${me.name}'s side`}>
      <div class="row-active">
        <button type="button" class={cx('prizes', `prizes-${s.prizeCount}`)} aria-label={`${me.name}'s Prize cards, ${me.prizes.filter(Boolean).length} left`}
          onClick={() => wait !== 'prize' && me.prizes.length && store.openSheet(store.sideFor(p, false), { kind: 'pile', pile: 'prizes', owner: p })}>
          <span class="label">Prizes</span>
          <span class="prize-grid">
            {prizeSlots.map((c, i) => c
              ? <span key={i} role={wait === 'prize' ? 'button' : undefined} class={cx('prize', (wait === 'prize' || glow(`prize-${i}`)) && 'glow', next(`prize-${i}`))} data-prize={i} data-fly={c.uid} aria-label={`Prize ${i + 1}`}
                  onClick={(e) => { if (wait === 'prize') { e.stopPropagation(); store.act(p, { type: 'takePrize', slot: i }); } }}><Back /></span>
              : <span key={i} class="prize taken" />)}
          </span>
        </button>

        <div class="lead-box">
        <div class={cx('active-zone', target(`active:${p}`) && 'target')} data-drop={`active:${p}`}>
          {active ? slotView(active, true) : <div class="empty">Active Pokémon</div>}
        </div>
        <div class="attacks">
          {active && !setup && topOf(active).ability && (topOf(active).ability!.kind === 'shield'
            ? <button type="button" class={cx('ability', legal('ability') && 'ready', glow(active.uid) && 'glow')} data-ability disabled={bot || over || waiting}
                onClick={() => store.act(p, { type: 'ability', uid: active.uid })}><b>{topOf(active).ability!.name}</b><span>{active.abilityUsed ? 'Done for this turn' : `Block ${topOf(active).ability!.amount} damage next turn`}</span></button>
            : <div class="ability" data-ability><b>{topOf(active).ability!.name}</b><span>{active.abilityUsed ? 'Done for this turn' : '1 extra Energy each turn'}</span></div>)}
          {active && !setup && topOf(active).attacks.map((a, index) => {
            const ok = moves.some((m) => m.type === 'attack' && m.index === index);
            return (
              <button key={a.name} type="button" class={cx('attack', ok && 'ready', glow(`attack-${index}`) && 'glow', next(`attack-${index}`))} data-attack={index} data-playable={ok ? '1' : undefined} disabled={bot || over || waiting}
                onClick={() => store.act(p, { type: 'attack', index })}>
                <AttackRow slot={active} foe={foe.active} index={index} />
              </button>
            );
          })}
        </div>
        </div>

        <div class="side">
          {active && !setup && (
            <button type="button" class={cx('retreat', legal('retreat') && 'ready')} disabled={bot || over || waiting}
              onClick={() => { const r = moves.filter((m) => m.type === 'retreat'); if (r.length) store.openSheet(p, { kind: 'card', uid: active.uid, owner: p }); else store.act(p, { type: 'retreat', to: me.bench[0]?.uid ?? '' }); }}>
              Retreat {topOf(active).retreat ? <Cost cost={Array(topOf(active).retreat).fill('Colorless')} /> : <b>free</b>}
            </button>
          )}
          <ul class="turn-list" aria-label="This turn">
            {!setup && <li class="label">Once each turn</li>}
            {!setup && ([['Energy', s.used.energy], ['Supporter', s.used.supporter], ['Retreat', s.used.retreat]] as const).map(([word, used]) => (
              <li key={word} class={cx(live && used && 'used')}><i>{live && used ? '✓' : ''}</i>{word}</li>
            ))}
          </ul>
        </div>

        <div class="piles">
          <button type="button" class={cx('pile deck', live && s.phase === 'draw' && 'glow', glow('deck') && 'glow', next('deck'))} data-pile={`deck-${p}`} data-playable={live && s.phase === 'draw' ? '1' : undefined}
            aria-label={`${me.name}'s deck, ${me.deck.length} cards`}
            onClick={() => (live && s.phase === 'draw' ? store.act(p, { type: 'draw' }) : store.openSheet(store.sideFor(p, false), { kind: 'pile', pile: 'deck', owner: p }))}>
            {me.deck.length ? <Back /> : <div class="empty-pile" />}<span class="pile-count">{me.deck.length}</span><span class="label">Deck</span>
          </button>
          <button type="button" class="pile discard" data-pile={`discard-${p}`} aria-label={`${me.name}'s discard pile, ${me.discard.length} cards`}
            onClick={() => store.openSheet(store.sideFor(p, false), { kind: 'pile', pile: 'discard', owner: p })}>
            {me.discard.length ? <div data-fly={me.discard[me.discard.length - 1].uid} key={me.discard[me.discard.length - 1].uid}><CardFace card={cardOf(me.discard[me.discard.length - 1])} /></div> : <div class="empty-pile" />}
            <span class="pile-count">{me.discard.length}</span><span class="label">Discard</span>
          </button>
        </div>
      </div>

      <div class={cx('row-bench', target(`bench:${p}`) && 'target')} data-drop={`bench:${p}`}>
        {me.bench.map((b) => slotView(b, false))}
        {Array.from({ length: 5 - me.bench.length }, (_, i) => <div key={`e${i}`} class="empty">Bench</div>)}
      </div>

      <Coach s={s} p={p} live={live} glowEnd={glow('end') || !!next('end')} endReady={live && !wait && s.phase === 'main' && !moves.some((m) => m.type !== 'endTurn' && m.type !== 'retreat')} setup={setup} bot={bot} />

      <div class="row-hand" data-drop="hand" style={{ '--n': n }}>
        {kinds.length > 1 && kinds.map(({ g, idx }) => (
          <span key={`k${g}`} class={cx('hand-kind', `kind-${g}`)} data-kind={KINDS[g]} style={{ '--i': (idx[0] + idx[idx.length - 1]) / 2 }}>{KINDS[g]}</span>
        ))}
        {hand.map((c, i) => {
          const card = getCard(c.cardId);
          return (
            <button key={c.uid} type="button" class={cx('hand-card', can.has(c.uid) && 'playable', live && !wait && !can.has(c.uid) && 'resting', glow(c.uid) && 'glow', next(c.uid), drag?.uid === c.uid && 'lifted')}
              style={{ '--i': at[i] }} data-fly={c.uid} data-uid={c.uid} data-card={card.name}
              data-drag={!bot && !wait && !over ? `hand|${p}|${c.uid}` : undefined} data-playable={can.has(c.uid) ? '1' : undefined}
              onClick={() => store.openSheet(store.sideFor(p, true), { kind: 'card', uid: c.uid, owner: p })}>
              <CardFace card={card} />
            </button>
          );
        })}
        {!n && <div class="no-hand">No cards in hand</div>}
      </div>

      {over ? <WinSheet s={s} p={p} /> : wait === 'search' ? <SheetView s={s} at={p} sheet="search" /> : sheet ? <SheetView s={s} at={p} sheet={sheet} /> : store.ask?.player === p ? <Ask /> : store.moves === p && live && <Moves s={s} p={p} />}
    </section>
  );
}

function Coach({ s, p, live, glowEnd, endReady, setup, bot }: { s: GameState; p: PlayerId; live: boolean; glowEnd: boolean; endReady: boolean; setup: boolean; bot: boolean }) {
  const tip = store.tips[p];
  const waiting = s.pending.length > 0;
  const ready = setup && !!s.players[p].active;
  const guide = store.settings.guide;
  if (bot) return (
    <div class="row-coach">
      <div class={cx('bubble', store.plan && 'says', (store.plan?.text.length ?? 0) > 90 && 'long')} aria-live="polite" data-plan={store.plan?.action.type} data-at={store.at}><p>{store.plan?.text ?? (store.busy && actorOf(s) === p ? 'Watch what happens…' : 'The computer is waiting for you.')}</p></div>
<Playback />
    </div>
  );
  const line = store.lookingBack ? 'You are looking back. Tap Play to catch up.' : store.busy ? 'Watch what happens…' : coachLine(s, p, guide);
  return (
    <div class="row-coach">
      <div class={cx('bubble', (tip?.text ?? line).length > 72 && 'long', tip && `tip tip-${tip.kind}`)} aria-live="polite" data-tip={tip ? tip.kind : undefined}>
        {tip ? <p key={tip.id}>{tip.text}</p> : <p>{line}</p>}
        {!tip && store.lastTip[p] && <button type="button" class="again" aria-label="Show the last tip again" onClick={() => store.replayTip(p)}>↻</button>}
      </div>
      {live && store.canUndo && <button type="button" class="btn small" data-act="undo" onClick={() => store.undo()}>Undo</button>}
      {live && !waiting && (guide
        ? <button type="button" class="btn small" data-act="moves" onClick={() => store.showMoves(p)}>What can I do?</button>
        : <button type="button" class="btn small" data-act="hint" onClick={() => store.hint(p)}>Hint</button>)}
      {live && !waiting && (setup
        ? <button type="button" class={cx('btn end', ready && 'ready', glowEnd && 'glow')} data-act="end" onClick={() => store.act(p, { type: 'setupDone' })}>Ready</button>
        : <button type="button" class={cx('btn end', endReady && 'ready', glowEnd && 'glow')} data-act="end" onClick={() => store.act(p, { type: 'endTurn' })}>End turn</button>)}
    </div>
  );
}

const KINDS = ['Pokémon', 'Trainers', 'Energy'];
const ICON = { rewind: 'M12 5v14L3 12zM21 5v14l-9-7z', forward: 'M3 5v14l9-7zM12 5v14l9-7z', play: 'M6 4v16l14-8z', pause: 'M6 4h4.500v16H6zM13.500 4H18v16h-4.500z' };
const Icon = ({ name }: { name: keyof typeof ICON }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[name]} fill="currentColor" /></svg>;
/** Look back over the computer's turn, hold it, or take it one message at a time. */
const Playback = () => (
  <div class="playback" role="group" aria-label="The computer's turn">
    <button type="button" class="btn small" data-act="rewind" aria-label="Rewind one move" disabled={!store.canRewind} onClick={() => store.rewind()}><Icon name="rewind" /></button>
    <button type="button" class={cx('btn small', store.paused && 'ready')} data-act="pause" aria-label={store.paused ? 'Play' : 'Pause'} onClick={() => store.togglePause()}><Icon name={store.paused ? 'play' : 'pause'} /></button>
    <button type="button" class="btn small" data-act="forward" aria-label="Forward one move" disabled={!store.plan} onClick={() => store.forward()}><Icon name="forward" /></button>
  </div>
);
const RATING = { best: 'Try this first', good: 'Helps now', save: 'Can wait', no: 'Not now' };

/** Every kind of move there is, what it would do right now, and why some have to wait. */
function Moves({ s, p }: { s: GameState; p: PlayerId }) {
  return (
    <div class="sheet" data-sheet="moves" data-drop="hand">
      <header><h2>What can I do?</h2><button type="button" class="btn small" data-act="close" onClick={() => store.showMoves(null)}>Close</button></header>
      <div class="choices">{choices(s).map((c, i) => (
        <button key={i} type="button" class={`option is-${c.rating}`} data-choice={c.kind} data-rating={c.rating} disabled={!c.action} onClick={() => c.action && store.showMe(p, c.action, how(s, c.action))}>
          <span class="option-top"><b>{c.title}</b><i>{RATING[c.rating]}</i></span><span>{c.why}</span>
        </button>
      ))}</div>
    </div>
  );
}

/** Faces the player who is deciding, like everything else on their side. */
function Ask() {
  const { caution } = store.ask!;
  return (
    <div class="sheet ask" role="dialog" aria-label="Are you sure?" data-sheet="ask" data-drop="hand">
      <h2>Are you sure?</h2>
      <p>{caution.text}</p>
      {!!caution.missing.length && <ul>{caution.missing.map((m) => <li key={m.title}><b>{m.title}</b>{m.why}</li>)}</ul>}
      <div class="win-buttons">
        <button type="button" class="btn ready" data-act="go-back" onClick={() => store.answer(false)}>Go back</button>
        <button type="button" class="btn" data-act="anyway" onClick={() => store.answer(true)}>{caution.go}</button>
      </div>
    </div>
  );
}
