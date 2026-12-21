import { cardOf, getCard } from '../data';
import { coachLine } from '../learn/coach';
import { optionsFor } from '../learn/walkthrough';
import { actorOf, legalActions, other, topOf, hpLeft } from '../rules/engine';
import type { Action, GameState, PlayerId, Slot } from '../rules/types';
import { AttackRow, Back, CardFace, conditionsOf, Cost, InPlay } from './Card';
import { SheetView, WinSheet } from './Sheets';
import { store } from './store';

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
  const bot = store.isBot(p);
  const helper = store.settings.helper[p] && !bot;
  const walk = store.walkthrough && live;

  const slotView = (slot: Slot, active: boolean) => {
    const promote = wait === 'promote' && !active;
    const draggable = live && !wait && s.phase === 'main';
    const hot = walk && (promote || moves.some((m) => ('to' in m && m.to === slot.uid) || (m.type === 'attack' && active)));
    const card = topOf(slot);
    return (
      <button key={slot.uid} type="button" class={cx('slot', active ? 'slot-active' : 'slot-bench', target(`slot:${slot.uid}`) && 'target', (glow(slot.uid) || promote) && 'glow', hot && 'walk', drag?.uid === slot.uid && 'lifted')}
        data-slot={slot.uid} data-fly={`slot-${slot.uid}`} data-drop={`slot:${slot.uid}`}
        data-drag={draggable || promote || (!live && !bot && s.phase !== 'over') ? `slot|${p}|${slot.uid}` : undefined}
        data-playable={draggable || promote ? '1' : undefined}
        aria-label={`${card.name}, ${active ? 'Active' : 'Bench'}, ${hpLeft(slot)} HP left${conditionsOf(slot).map((c) => `, ${c}`).join('')}`}
        onClick={() => (promote ? store.act(p, { type: 'promote', to: slot.uid }) : store.openSheet(store.sideFor(p, false), { kind: 'card', uid: slot.uid, owner: p }))}>
        <InPlay slot={slot} active={active} />
      </button>
    );
  };

  const n = me.hand.length;
  const setup = s.phase === 'setup';
  const over = s.phase === 'over';
  const sheet = store.sheets[p];
  const active = me.active;
  const prizeSlots = me.prizes.length ? me.prizes : Array(s.prizeCount).fill(null);

  return (
    <section class={cx('half', `p${p}`, p === 1 && (store.solo ? 'upsidedown' : 'turned'), !over && actorOf(s) === p && 'on', helper && 'helper', walk && 'walk-on', target('table') && 'target-table')}
      data-drop="table" data-player={p} aria-label={`${me.name}'s side`}>
      <div class="row-active">
        <button type="button" class={cx('prizes', `prizes-${s.prizeCount}`)} aria-label={`${me.name}'s Prize cards, ${me.prizes.filter(Boolean).length} left`}
          onClick={() => wait !== 'prize' && me.prizes.length && store.openSheet(store.sideFor(p, false), { kind: 'pile', pile: 'prizes', owner: p })}>
          <span class="label">Prizes</span>
          <span class="prize-grid">
            {prizeSlots.map((c, i) => c
              ? <span key={i} role={wait === 'prize' ? 'button' : undefined} class={cx('prize', (wait === 'prize' || glow(`prize-${i}`)) && 'glow')} data-prize={i} data-fly={c.uid} aria-label={`Prize ${i + 1}`}
                  onClick={(e) => { if (wait === 'prize') { e.stopPropagation(); store.act(p, { type: 'takePrize', slot: i }); } }}><Back /></span>
              : <span key={i} class="prize taken" />)}
          </span>
        </button>

        <div class="lead-box">
        <div class={cx('active-zone', target(`active:${p}`) && 'target')} data-drop={`active:${p}`}>
          {active ? slotView(active, true) : <div class="empty">Active Pokémon</div>}
        </div>
        <div class="attacks">
          {active && !setup && topOf(active).attacks.map((a, index) => {
            const ok = moves.some((m) => m.type === 'attack' && m.index === index);
            return (
              <button key={a.name} type="button" class={cx('attack', ok && 'ready', walk && ok && 'walk', glow(`attack-${index}`) && 'glow')} data-attack={index} data-playable={ok ? '1' : undefined} disabled={bot || over}
                onClick={() => store.act(p, { type: 'attack', index })}>
                <AttackRow slot={active} foe={foe.active} index={index} />
              </button>
            );
          })}
        </div>
        </div>

        <div class="side">
          {active && !setup && (
            <button type="button" class={cx('retreat', legal('retreat') && 'ready', walk && legal('retreat') && 'walk')} data-playable={legal('retreat') ? '1' : undefined} disabled={bot || over}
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
          <button type="button" class={cx('pile deck', live && s.phase === 'draw' && 'glow', walk && live && s.phase === 'draw' && 'walk', glow('deck') && 'glow')} data-pile={`deck-${p}`} data-playable={live && s.phase === 'draw' ? '1' : undefined}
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

      <Coach s={s} p={p} live={live} glowEnd={glow('end')} endReady={live && !wait && s.phase === 'main' && !legal('attack')} setup={setup} bot={bot} />

      <div class="row-hand" data-drop="hand" style={{ '--n': n }}>
        {me.hand.map((c, i) => {
          const card = getCard(c.cardId);
          return (
            <button key={c.uid} type="button" class={cx('hand-card', can.has(c.uid) && 'playable', walk && can.has(c.uid) && 'walk', live && !wait && !can.has(c.uid) && 'resting', glow(c.uid) && 'glow', drag?.uid === c.uid && 'lifted')}
              style={{ '--i': i }} data-fly={c.uid} data-uid={c.uid} data-card={card.name}
              data-drag={!bot && !wait && !over ? `hand|${p}|${c.uid}` : undefined} data-playable={can.has(c.uid) ? '1' : undefined}
              onClick={() => store.openSheet(store.sideFor(p, true), { kind: 'card', uid: c.uid, owner: p })}>
              <CardFace card={card} />
            </button>
          );
        })}
        {!n && <div class="no-hand">No cards in hand</div>}
      </div>

      {store.optionsOpen === p && <Options s={s} p={p} />}
      {over ? <WinSheet s={s} p={p} /> : wait === 'search' ? <SheetView s={s} at={p} sheet="search" /> : sheet && <SheetView s={s} at={p} sheet={sheet} />}
    </section>
  );
}

function Coach({ s, p, live, glowEnd, endReady, setup, bot }: { s: GameState; p: PlayerId; live: boolean; glowEnd: boolean; endReady: boolean; setup: boolean; bot: boolean }) {
  const tip = store.tips[p];
  const waiting = s.pending.length > 0;
  const ready = setup && !!s.players[p].active;
  const walk = store.walkthrough && live;
  if (bot) return <div class="row-coach"><div class="bubble thought-bubble" data-thought-bubble><p>{store.thought && actorOf(s) === p ? store.thought : actorOf(s) === p ? 'The computer is thinking…' : 'The computer is waiting for you.'}</p></div></div>;
  return (
    <div class="row-coach">
      <div class={cx('bubble', tip && `tip tip-${tip.kind}`)} aria-live="polite" data-tip={tip ? tip.kind : undefined}>
        {tip ? <p key={tip.id}>{tip.text}</p> : <p>{store.busy ? 'Watch what happens…' : coachLine(s, p).text}</p>}
        {!tip && store.lastTip[p] && <button type="button" class="again" aria-label="Show the last tip again" onClick={() => store.replayTip(p)}>↻</button>}
      </div>
      {walk && <button type="button" class="btn small" data-act="options" onClick={() => store.toggleOptions(p)}>Options</button>}
      {live && store.canUndo && <button type="button" class="btn small" data-act="undo" onClick={() => store.undo()}>Undo</button>}
      {live && !waiting && <button type="button" class="btn small" data-act="hint" onClick={() => store.hint(p)}>Hint</button>}
      {live && !waiting && (setup
        ? <button type="button" class={cx('btn end', ready && 'ready', glowEnd && 'glow')} data-act="end" onClick={() => store.act(p, { type: 'setupDone' })}>Ready</button>
        : <button type="button" class={cx('btn end', endReady && 'ready', walk && 'walk', glowEnd && 'glow')} data-act="end" data-playable="1" onClick={() => store.act(p, { type: 'endTurn' })}>End turn</button>)}
    </div>
  );
}

function Options({ s, p }: { s: GameState; p: PlayerId }) {
  const list = optionsFor(s, p);
  return (
    <div class="sheet options" data-sheet="options">
      <header><h2>What are my options?</h2><button type="button" class="btn small" data-act="close" onClick={() => store.toggleOptions(p)}>Close</button></header>
      <div class="option-list">{list.map((o) => (
        <button key={o.id} type="button" class="option" data-option={o.id} onClick={() => { store.glow = o.glow; store.optionsOpen = null; store.changed(); }}>
          <b>{o.title}</b><span>{o.why}</span>
        </button>
      ))}</div>
    </div>
  );
}
