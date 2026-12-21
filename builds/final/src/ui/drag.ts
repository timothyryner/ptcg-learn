// Dragging with a finger. One card at a time: a second finger (or sibling) cannot disturb it.
import { cardOf } from '../data';
import { legalActions, slotsOf } from '../rules/engine';
import type { Action, GameState, PlayerId } from '../rules/types';
import { play, unlockSound } from './sound';
import { store } from './store';

/** Places a card can be dropped: `slot:<uid>`, `active:<p>`, `bench:<p>` or `table`. */
export function legalTargets(s: GameState, p: PlayerId, uid: string, from: 'hand' | 'slot'): Set<string> {
  const out = new Set<string>();
  const me = s.players[p];
  const foe = s.players[p === 0 ? 1 : 0];
  for (const a of legalActions(s)) {
    if (from === 'hand' && 'uid' in a && a.uid === uid) {
      if (a.type === 'playBasic') out.add(me.active ? `bench:${p}` : `active:${p}`);
      else if (a.type === 'trainer' && !a.to) out.add('table');
      else if ('to' in a && a.to) out.add(`slot:${a.to}`);
    }
    if (from === 'slot') {
      if (a.type === 'retreat') { if (me.active!.uid === uid) out.add(`slot:${a.to}`); else if (a.to === uid) out.add(`slot:${me.active!.uid}`); }
      if (a.type === 'attack' && me.active!.uid === uid && foe.active) out.add(`slot:${foe.active.uid}`);
      if (a.type === 'promote' && a.to === uid) out.add(`active:${p}`);
    }
  }
  return out;
}

/** What the player meant by this drop. It may be against the rules: the engine then explains why. */
export function meaning(s: GameState, p: PlayerId, uid: string, from: 'hand' | 'slot', target: string): Action | { choose: 'attack' } | null {
  const me = s.players[p];
  const foe = s.players[p === 0 ? 1 : 0];
  const slot = target.startsWith('slot:') ? target.slice(5) : null;
  const mine = slot ? slotsOf(me).some((x) => x.uid === slot) : false;
  if (from === 'slot') {
    if (s.pending[0]?.kind === 'promote') return { type: 'promote', to: uid };
    if (me.active?.uid === uid) {
      if ((slot && foe.active?.uid === slot) || target === `active:${p === 0 ? 1 : 0}`) {
        const attacks = legalActions(s).filter((a) => a.type === 'attack');
        return attacks.length > 1 ? { choose: 'attack' } : attacks[0] ?? { type: 'attack', index: 0 };
      }
      return mine && slot !== uid ? { type: 'retreat', to: slot! } : null;
    }
    return (mine && slot === me.active?.uid) || target === `active:${p}` ? { type: 'retreat', to: uid } : null;
  }
  const card = cardOf(me.hand.find((c) => c.uid === uid)!);
  if (card.category === 'Energy') return { type: 'attach', uid, to: slot ?? 'none' };
  if (card.category === 'Trainer') {
    if (slot) return { type: 'trainer', uid, to: slot };
    // Only one place it could go? Then that is what they meant.
    const options = legalActions(s).filter((a) => a.type === 'trainer' && a.uid === uid);
    return options.length === 1 ? options[0] : { type: 'trainer', uid };
  }
  return card.stage === 'Basic' ? { type: 'playBasic', uid } : { type: 'evolve', uid, to: slot ?? 'none' };
}

const FORGIVE = 46; // a near miss still counts, because small fingers

function targetAt(x: number, y: number, legal: Set<string>): string | null {
  const zones = document.elementsFromPoint(x, y).map((el) => el.closest<HTMLElement>('[data-drop]')?.dataset.drop).filter((d): d is string => !!d);
  if (zones[0] === 'hand') return null;
  const direct = zones.find((z) => z.startsWith('slot:')) ?? zones.find((z) => legal.has(z));
  if (direct) return direct;
  let best: string | null = null, dist = FORGIVE;
  document.querySelectorAll<HTMLElement>('[data-drop]').forEach((el) => {
    if (!legal.has(el.dataset.drop!)) return;
    const b = el.getBoundingClientRect();
    const d = Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));
    if (d < dist) { dist = d; best = el.dataset.drop!; }
  });
  return best ?? zones[0] ?? null;
}

export function installDrag(board: HTMLElement): () => void {
  let held: { id: number; uid: string; from: 'hand' | 'slot'; owner: PlayerId; el: HTMLElement; x: number; y: number; ghost: HTMLElement | null; legal: Set<string> } | null = null;
  let hot: Element | null = null;
  let swallowClick = false;

  const setHot = (target: string | null) => {
    const next = target ? document.querySelector(`[data-drop="${target}"]`) : null;
    if (next === hot) return;
    hot?.classList.remove('hot');
    next?.classList.add('hot');
    hot = next;
  };
  const down = (e: PointerEvent) => {
    unlockSound();
    swallowClick = false;
    if (held || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const el = (e.target as Element).closest<HTMLElement>('[data-drag]');
    if (!el) return;
    const [from, owner, uid] = el.dataset.drag!.split('|') as ['hand' | 'slot', string, string];
    held = { id: e.pointerId, uid, from, owner: Number(owner) as PlayerId, el, x: e.clientX, y: e.clientY, ghost: null, legal: new Set() };
  };
  const move = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.id) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y;
    if (!held.ghost) {
      if (Math.hypot(dx, dy) < 9) return;
      if (store.actor !== held.owner || !store.view) {
        // Not their turn: say so once instead of ignoring them.
        const s = store.view;
        if (s && !store.busy && !store.isBot(held.owner)) store.act(held.owner, { type: 'endTurn' });
        swallowClick = true;
        held = null;
        return;
      }
      const box = held.el.getBoundingClientRect();
      const ghost = held.el.cloneNode(true) as HTMLElement;
      ghost.removeAttribute('data-fly');
      ghost.removeAttribute('data-slot');
      ghost.removeAttribute('data-drop');
      ghost.classList.add('ghost');
      ghost.style.width = `${box.width}px`;
      ghost.style.height = `${box.height}px`;
      ghost.style.left = `${box.left}px`;
      ghost.style.top = `${box.top}px`;
      if (held.el.closest('.half.turned')) ghost.classList.add('ghost-turned');
      document.getElementById('fx')!.append(ghost);
      held.ghost = ghost;
      held.legal = legalTargets(store.view, held.owner, held.uid, held.from);
      store.drag = { uid: held.uid, from: held.from, targets: held.legal };
      play('tap');
      store.changed();
    }
    held.ghost.style.transform = `translate(${dx}px,${dy}px) ${held.ghost.classList.contains('ghost-turned') ? 'rotate(180deg)' : ''} scale(1.12)`;
    const t = targetAt(e.clientX, e.clientY, held.legal);
    setHot(t && held.legal.has(t) ? t : null);
    e.preventDefault();
  };
  const end = (e: PointerEvent, cancelled: boolean) => {
    if (!held || e.pointerId !== held.id) return;
    const h = held;
    held = null;
    setHot(null);
    if (!h.ghost) return;
    swallowClick = true;
    h.ghost.remove();
    store.drag = null;
    const s = store.view;
    const target = cancelled || !s || store.actor !== h.owner ? null : targetAt(e.clientX, e.clientY, h.legal);
    const m = target && s ? meaning(s, h.owner, h.uid, h.from, target) : null;
    if (!m && !target && !cancelled && h.from === 'hand' && document.elementsFromPoint(e.clientX, e.clientY).some((el) => el.closest(`.half.p${h.owner} .row-hand`))) store.moveInHand(h.owner, h.uid, e.clientX);
    else if (!m) store.changed();
    else if ('choose' in m) store.openSheet(h.owner, { kind: 'card', uid: h.uid, owner: h.owner });
    else if (!store.act(h.owner, m)) store.changed();
  };
  const up = (e: PointerEvent) => end(e, false);
  const cancel = (e: PointerEvent) => end(e, true);
  const click = (e: MouseEvent) => { if (swallowClick) { e.stopPropagation(); e.preventDefault(); swallowClick = false; } };
  const stop = (e: Event) => e.preventDefault();

  board.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move, { passive: false });
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  board.addEventListener('click', click, true);
  board.addEventListener('contextmenu', stop);
  document.addEventListener('gesturestart', stop);
  return () => {
    board.removeEventListener('pointerdown', down);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    board.removeEventListener('click', click, true);
    board.removeEventListener('contextmenu', stop);
    document.removeEventListener('gesturestart', stop);
    held?.ghost?.remove();
    store.drag = null;
  };
}
