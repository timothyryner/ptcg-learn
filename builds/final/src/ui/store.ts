import { strike, stopStrike } from './strike';
// Holds the match and plays back what happened. The engine decides; this only shows it at a human pace.
import { computerMove } from '../ai/bot';
import { deckById, expandDeck } from '../data';
import { quickMatch } from '../learn/quick';
import { hint } from '../learn/coach';
import { cautionFor, glowOf, narrate, nextMove, type Caution } from '../learn/guide';
import { speaker } from '../learn/speech';
import { bestTips } from '../learn/tips';
import { actorOf, apply, check, createGame, newSeed, other, topOf } from '../rules/engine';
import type { Action, CardInstance, GameEvent, GameState, PlayerId } from '../rules/types';
import { bumpSlot, carry, dropOutSlot, floatText, lungeSlot, stopCarrying } from './fx';
import { play, setSound } from './sound';
import { chooseVoice, setVoice } from './voice';
import { getCard } from '../data';
import { keepAwake } from './wake';
import { loadMatch, loadSettings, saveMatch, saveSettings, type Saved, type Settings } from './storage';

export type TipKind = 'rule' | 'no' | 'hint';
export interface ShownTip { id: number; text: string; kind: TipKind; player: PlayerId }
export type Sheet = { kind: 'card'; uid: string; owner: PlayerId } | { kind: 'pile'; pile: 'deck' | 'discard' | 'prizes'; owner: PlayerId };
export interface Drag { uid: string; from: 'hand' | 'slot'; targets: Set<string> }

/** One thing the computer did, or is about to do. `events` and `after` are filled in once it is done. */
export interface Beat { before: GameState; action: Action; text: string; events?: GameEvent[]; after?: GameState }

const params = new URLSearchParams(location.search);
/** `?speed=0` skips the waiting. Used by the browser tests. */
export const SPEED = Number(params.get('speed') ?? 1);
const TIP_SCALE = Number(params.get('tips') ?? 1);

class Store {
  settings: Settings = loadSettings();
  saved: Saved | null = loadMatch();
  screen: 'home' | 'game' = 'home';
  howTo = false;
  menu = false;
  /** Who has the question helper open. */
  asking: PlayerId | null = null;
  /** What the engine says. Always ahead of, or equal to, what is on screen. */
  match: GameState | null = null;
  /** What is on screen. */
  view: GameState | null = null;
  solo = false;
  quick = false;
  busy = false;
  coin: { heads: boolean; why: string; id: number } | null = null;
  banner: string | null = null;
  tips: [ShownTip | null, ShownTip | null] = [null, null];
  lastTip: [ShownTip | null, ShownTip | null] = [null, null];
  glow: string[] = [];
  sheets: [Sheet | null, Sheet | null] = [null, null];
  drag: Drag | null = null;
  undoStack: GameState[] = [];
  /** A move waiting for "are you sure?" */
  ask: { player: PlayerId; action: Action; caution: Caution } | null = null;
  /** Whose "What can I do?" list is open. */
  moves: PlayerId | null = null;
  /** The computer's moves since the player last did something, to look back through. Only the view goes back, never the match. */
  tape: Beat[] = [];
  at = 0;
  /** Paused: the computer moves one step for each tap on Forward. */
  paused = false;

  private botTimer = 0;
  private listeners = new Set<() => void>();
  private run = 0;
  private nextId = 1;
  private tipTimers: [number, number] = [0, 0];
  private seen = new Map<string, number>();

  constructor() { setSound(this.settings.sound); setVoice(this.settings.voice); chooseVoice(this.settings.voiceName); }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  changed = () => this.listeners.forEach((f) => f());

  set(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch };
    setSound(this.settings.sound);
    setVoice(this.settings.voice);
    chooseVoice(this.settings.voiceName);
    saveSettings(this.settings);
    this.changed();
  }
  isBot = (p: PlayerId) => this.solo && p === 1;
  /** The one player whose cards respond right now, or null while something is playing out. */
  get actor(): PlayerId | null {
    if (!this.view || this.busy || this.view.phase === 'over' || this.plan) return null;
    const p = actorOf(this.view);
    return this.isBot(p) ? null : p;
  }
  /** The computer's move being told right now, whether new or looked back at. */
  get plan(): Beat | null { return this.tape[this.at] ?? null; }
  get lookingBack() { return !!this.plan?.events && !this.busy; }
  get canRewind() { return this.at > 0 || (this.busy && !!this.plan); }
  /** The things to light up as the suggested next move, or as the computer's plan. */
  nextGlow(p: PlayerId): string[] {
    if (this.isBot(p)) return this.plan && !this.busy ? glowOf(this.plan.action) : [];
    if (!this.settings.guide || this.actor !== p || !this.view || this.glow.length) return [];
    const m = nextMove(this.view);
    return m ? glowOf(m.action) : [];
  }
  /** The computer moves its cards slower, so they can be followed. */
  get flightSpeed() { return SPEED * (this.solo && this.match && this.isBot(this.mover) ? 2.6 : 1); }
  private mover: PlayerId = 0;
  get canUndo() { return this.actor !== null && this.undoStack.length > 0; }

  start(prizes: number = this.settings.prizes) {
    const { names, decks, solo } = this.settings;
    const clean = names.map((n, i) => n.trim() || `Player ${i + 1}`) as [string, string];
    const seed = params.has('seed') ? Number(params.get('seed')) : newSeed();
    const { state, events } = createGame({
      seed, decks: [expandDeck(deckById(decks[0])), expandDeck(deckById(decks[1]))], deckIds: decks,
      names: [clean[0], solo ? 'Computer' : clean[1]], prizes,
    });
    this.open(state, solo);
    this.save();
    void this.playOut(events, state, state);
  }
  /** One tap and both sides are ready: painted decks, creatures already out, 3 Prizes. */
  startQuick(solo: boolean, decks?: [string, string], players?: [string, string]) {
    const names = players ?? this.settings.names.map((n, i) => n.trim() || `Player ${i + 1}`) as [string, string];
    const { state, first } = quickMatch(params.has('seed') ? Number(params.get('seed')) : newSeed(), [names[0], solo ? 'Computer' : names[1]], decks);
    this.open(state, solo, true);
    this.save();
    void this.playOut([{ type: 'goesFirst', player: first }], state, state);
  }
  /** Another game of the same kind. */
  again() {
    const last = this.match?.players;
    if (this.quick && last) this.startQuick(this.solo, [last[0].deckId, last[1].deckId], [last[0].name, last[1].name]);
    else this.start(this.match?.prizeCount);
  }
  resume() {
    if (this.saved) { this.open(this.saved.match, this.saved.solo, this.saved.quick); this.botSoon(); }
  }
  private open(state: GameState, solo: boolean, quick = false) {
    this.run++;
    this.quick = quick;
    Object.assign(this, { screen: 'game', match: state, view: state, solo, busy: false, coin: null, banner: null, menu: false, howTo: false,
      tips: [null, null], lastTip: [null, null], sheets: [null, null], glow: [], drag: null, undoStack: [], ask: null, moves: null, tape: [], at: 0, paused: false });
    this.mover = 0;
    this.asking = null;
    this.order = [[], []];
    clearTimeout(this.botTimer);
    stopCarrying();
    stopStrike();
    keepAwake(state.phase !== 'over');
    this.seen.clear();
    this.changed();
  }
  goHome() {
    this.run++;
    this.saved = loadMatch();
    Object.assign(this, { screen: 'home', match: null, view: null, menu: false, busy: false, coin: null, banner: null, ask: null, moves: null, tape: [], at: 0 });
    clearTimeout(this.botTimer);
    stopCarrying();
    stopStrike();
    this.tipTimers.forEach((t) => clearTimeout(t));
    keepAwake(false);
    speaker.stop();
    this.changed();
  }
  private save() {
    if (this.match) saveMatch(this.match.phase === 'over' ? null : { match: this.match, solo: this.solo, quick: this.quick });
  }

  /** Every tap and drop ends up here. */
  act(player: PlayerId, action: Action, sure = false): boolean {
    if (!this.match || this.busy) return false;
    if (this.lookingBack) { this.showTip(player, 'You are looking back. Tap Play to catch up first.', 'no'); return false; }
    const before = this.match;
    if (!sure && this.settings.guide && !this.isBot(player) && actorOf(before) === player && !check(before, player, action)) {
      const caution = cautionFor(before, action);
      if (caution) {
        this.ask = { player, action, caution };
        this.sheets[player] = null;
        this.moves = null;
        play('tap');
        this.changed();
        return false;
      }
    }
    const r = apply(before, player, action);
    if (!r.ok) {
      this.showTip(player, r.rejection.message, 'no');
      play('no');
      return false;
    }
    // Take-backs are for slips of the finger, so only moves that revealed nothing new can be undone.
    const plain = ['attach', 'playBasic', 'evolve', 'retreat', 'trainer'].includes(action.type) &&
      !r.state.pending.length && !r.events.some((e) => e.type === 'draw' || e.type === 'shuffled' || e.type === 'coin');
    this.undoStack = plain ? [...this.undoStack, before] : [];
    this.match = r.state;
    this.glow = [];
    // The computer never closes a card someone is reading.
    if (!this.isBot(player)) this.sheets = [null, null];
    this.ask = null;
    this.moves = null;
    this.mover = player;
    if (this.isBot(player)) Object.assign(this.plan!, { events: r.events, after: r.state });
    else { this.tape = []; this.at = 0; }
    if (r.state.phase === 'over') keepAwake(false);
    this.save();
    void this.playOut(r.events, before, r.state);
    return true;
  }
  answer(go: boolean) {
    const a = this.ask;
    if (!a) return;
    this.ask = null;
    if (go) { this.act(a.player, a.action, true); return; }
    this.glow = a.caution.glow;
    play('tap');
    this.changed();
  }
  showMoves(player: PlayerId | null) { this.moves = player; play('tap'); this.changed(); }
  /** Picked from the list: light it up and say how, so the player makes the move themselves. */
  showMe(player: PlayerId, action: Action, text: string) {
    this.moves = null;
    this.glow = glowOf(action);
    this.showTip(player, text, 'hint');
  }
  undo() {
    if (!this.canUndo) return;
    this.match = this.view = this.undoStack.pop()!;
    this.save();
    play('draw');
    this.showTip(actorOf(this.match), 'Took it back. Try again!', 'hint');
  }

  private wait = (ms: number) => new Promise<void>((done) => { const t = ms * SPEED; if (t <= 0) done(); else setTimeout(done, t); });

  /** Show events in order, then the table they led to. A new match cancels whatever was still playing. */
  private async playOut(events: GameEvent[], before: GameState, after: GameState, again = false) {
    const run = this.run;
    const live = () => run === this.run;
    this.busy = true;
    try {
      const split = events.findIndex((e) => e.type === 'checkup');
      const mark = split >= 0 ? (events[split] as Extract<GameEvent, { type: 'checkup' }>) : null;
      if (mark) {
        await this.scene(events.slice(0, split), before, mark.table, live, again);
        const rest = events.slice(split + 1);
        const eventful = rest.some((e) => e.type === 'damage' || e.type === 'coin');
        if (eventful && live()) { this.banner = 'Between turns'; this.changed(); await this.wait(700); }
        await this.scene(rest, mark.table, after, live, again);
      } else await this.scene(events, before, after, live, again);
    } finally {
      if (live()) this.settle();
    }
  }
  /** A move has finished playing out. On to the next one, or back to the match as it really is. */
  private settle() {
    if (this.isBot(this.mover) && this.plan) this.at++;
    this.show();
    this.botSoon();
  }
  private show() {
    Object.assign(this, { busy: false, banner: null, coin: null, view: this.plan?.before ?? this.match });
    this.sayPlan();
    this.changed();
  }

  private async scene(events: GameEvent[], before: GameState, after: GameState, live: () => boolean, again: boolean) {
    const has = (t: GameEvent['type']) => events.some((e) => e.type === t);
    this.changed();
    const slow = this.isBot(this.mover) && SPEED > 0;
    const pace = this.settings.guide ? 1 : 0.6;
    if (slow) for (const e of events) {
      if (!live()) return;
      const half = `.half.p1`;
      if (e.type === 'attached' || e.type === 'evolved') await carry(e.uid, `[data-slot="${e.to}"]`, 1300 * pace * SPEED, false);
      else if (e.type === 'played') await carry(e.uid, e.to === 'active' ? `${half} .active-zone` : `${half} .row-bench .empty`, 1300 * pace * SPEED, false);
      else if (e.type === 'trainer') await carry(e.uid, '[data-pile="discard-1"]', 2600 * pace * SPEED, true);
    }
    // Resolve the confusion flip on screen before showing a successful strike.
    const presentation = [...events];
    const i = presentation.findIndex(e => e.type === 'attack' && before.players[e.player].active?.rotated === 'confused');
    if (i >= 0 && presentation[i+1]?.type === 'coin') {
      [presentation[i], presentation[i+1]] = [presentation[i+1], presentation[i]];
    }
    for (const e of presentation) {
      if (!live()) return;
      if (e.type === 'goesFirst') { this.banner = `${before.players[e.player].name} goes first!`; play('coin'); this.changed(); await this.wait(1300); this.banner = null; }
      else if (e.type === 'attack') {
        const slot = before.players[e.player].active;
        if (!slot || has('attackFailed')) continue;
        const card = topOf(slot);
        const attack = card.attacks.find(a => a.name === e.name);
        const gift = !attack?.damage && attack?.script?.some(f => f.kind === 'draw');
        const delay = strike(e.uid, e.target, e.name, card.types[0], attack?.damage ?? 0, !!gift, SPEED);
        if (!gift) lungeSlot(e.uid, SPEED);
        await this.wait(delay);
      }
      else if (e.type === 'coin') {
        this.coin = { heads: e.heads, why: e.why, id: this.nextId++ };
        play('coin');
        this.changed();
        await this.wait(1900);
        if (!live()) return;
        this.coin = null;
        this.changed();
      } else if (e.type === 'damage') { floatText(e.uid, `-${e.amount}`, e.weakness ? 'big' : 'hurt', SPEED); bumpSlot(e.uid, SPEED); await this.wait(slow ? 1000 : 550); }
      else if (e.type === 'heal') { floatText(e.uid, `+${e.amount}`, 'heal', SPEED); play('heal'); await this.wait(300); }
      else if (e.type === 'ko') { play('ko'); dropOutSlot(e.uid, SPEED); await this.wait(520); }
    }
    if (!live()) return;
    const cue: [GameEvent['type'], string][] = [['win', 'win'], ['prize', 'prize'], ['evolved', 'evolve'], ['attached', 'attach'], ['turnStart', 'turn'], ['draw', 'draw'], ['played', 'place'], ['switched', 'place'], ['retreated', 'place'], ['trainer', 'draw']];
    const sound = cue.find(([t]) => has(t));
    if (sound) play(sound[1]);
    this.view = after;
    if (!again) for (const t of bestTips(events, before)) {
      const n = (this.seen.get(`${t.player}${t.key}`) ?? 0) + 1;
      this.seen.set(`${t.player}${t.key}`, n);
      // The walkthrough already says what is next, so small reminders only show once.
      if (this.settings.guide && n > 1 && t.weight < 3) continue;
      if (!this.isBot(t.player) && (this.settings.helper[t.player] || n <= 2 || t.weight >= 6)) this.showTip(t.player, t.text, 'rule', t.say);
    }
    this.changed();
    await this.wait(slow ? 1000 : 380);
  }

  showTip(player: PlayerId, text: string, kind: TipKind, say?: string) {
    const tip: ShownTip = { id: this.nextId++, text, kind, player };
    this.tips[player] = tip;
    this.lastTip[player] = tip;
    speaker.say(say ?? text, player);
    clearTimeout(this.tipTimers[player]);
    const time = (2600 + text.length * 45) * (this.settings.helper[player] ? 1.5 : 1) * TIP_SCALE;
    this.tipTimers[player] = window.setTimeout(() => {
      if (this.tips[player]?.id === tip.id) { this.tips[player] = null; this.glow = []; this.changed(); }
    }, time);
    this.changed();
  }
  /** Show the last tip again. In v0.2 this is also what re-speaks it. */
  replayTip(player: PlayerId) {
    const t = this.lastTip[player];
    if (t) this.showTip(player, t.text, t.kind);
  }
  hint(player: PlayerId) {
    if (this.actor !== player || !this.view) return;
    const h = hint(this.view);
    this.glow = h.glow;
    play('tap');
    this.showTip(player, h.text, 'hint');
  }
  openSheet(at: PlayerId, sheet: Sheet | null) { this.sheets[at] = sheet; if (sheet) play('tap'); this.changed(); }
  /** Which side of the iPad a sheet should face: whoever is playing, unless it is their own hand. */
  sideFor(owner: PlayerId, isHand: boolean): PlayerId {
    if (this.solo) return 0;
    if (isHand || !this.view || this.view.phase === 'over') return owner;
    return actorOf(this.view);
  }
  flipSheet(at: PlayerId) {
    this.sheets[other(at)] = this.sheets[at];
    this.sheets[at] = null;
    this.changed();
  }

  /** Say the next move, wait long enough to read it, then make it. */
  private botSoon() {
    clearTimeout(this.botTimer);
    const s = this.match;
    if (!s || this.busy) return;
    if (!this.plan) {
      if (!this.solo || s.phase === 'over' || actorOf(s) !== 1) return;
      const action = computerMove(s, this.settings.difficulty);
      const text = action.type === 'endTurn' && this.settings.difficulty !== 'hard'
        ? 'I’ll stop here. You can end a turn without attacking, too.'
        : narrate(s, action);
      this.tape.push({ before: s, action, text });
      this.sayPlan();
      this.changed();
    }
    if (this.paused) return;
    const { text } = this.plan!;
    const time = (this.settings.guide ? Math.max(5200, 2200 + text.length * 96) : 1800 + text.length * 32) * SPEED;
    const go = () => {
      // Reading a card or the menu holds the computer up.
      if (this.sheets[0] || this.menu || this.howTo || this.asking !== null) this.botTimer = window.setTimeout(go, 300);
      else this.step();
    };
    this.botTimer = window.setTimeout(go, time);
  }
  private step() {
    clearTimeout(this.botTimer);
    const b = this.plan;
    if (!b || this.busy) return;
    if (!b.events) { this.act(1, b.action); return; }
    this.mover = 1;
    void this.playOut(b.events, b.before, b.after!, true);
  }
  /** Drop whatever is still moving. The match itself is already up to date. */
  private cut() {
    this.run++;
    clearTimeout(this.botTimer);
    stopCarrying();
    stopStrike();
  }
  /** One message further, never more. While a move is still playing out, this jumps to its end. */
  forward() {
    if (!this.plan) return;
    if (!this.busy) this.step();
    else { this.cut(); this.settle(); }
  }
  /** Back to the message before this one, and stay there. */
  rewind() {
    if (!this.canRewind) return;
    const midMove = this.busy;
    this.cut();
    if (!midMove) this.at--;
    Object.assign(this, { paused: true, sheets: [null, null], ask: null, moves: null, glow: [], tips: [null, null] });
    play('tap');
    this.show();
  }
  private saidPlan: Beat | null = null;
  /** Read the computer's words once each time a new message shows. */
  private sayPlan() {
    const b = this.plan;
    if (b && b !== this.saidPlan) speaker.say(b.text, 1);
    this.saidPlan = b;
  }

  /** How each player's hand is laid out: grouped by kind at first, then however they arrange it. */
  private order: [string[], string[]] = [[], []];
  handOf<T extends CardInstance>(p: PlayerId, hand: T[]): T[] {
    // Cards that leave the hand keep their place in the list, so a rewound card comes back where it was.
    for (const c of hand) this.cardOf.set(c.uid, c.cardId);
    const all = this.order[p];
    const key = (u: string) => sortKey(this.cardOf.get(u)!);
    const fresh = hand.filter((c) => !all.includes(c.uid)).sort((a, b) => sortKey(a.cardId).localeCompare(sortKey(b.cardId)));
    for (const c of fresh) {
      const k = sortKey(c.cardId);
      const twin = lastIndex(all, (u) => key(u) === k), kin = lastIndex(all, (u) => key(u)[0] === k[0]);
      const later = all.findIndex((u) => key(u)[0] > k[0]);
      all.splice(twin >= 0 ? twin + 1 : kin >= 0 ? kin + 1 : later >= 0 ? later : all.length, 0, c.uid);
    }
    const byUid = new Map(hand.map((c) => [c.uid, c]));
    return all.filter((u) => byUid.has(u)).map((u) => byUid.get(u)!);
  }
  private cardOf = new Map<string, string>();
  /** A card dropped back among the others moves to where it was let go. */
  moveInHand(p: PlayerId, uid: string, x: number) {
    const row = document.querySelector(`.half.p${p} .row-hand`);
    if (!row || !this.order[p].includes(uid)) return;
    const shown = new Set([...row.querySelectorAll<HTMLElement>('[data-uid]')].map((e) => e.dataset.uid!));
    const rest = this.order[p].filter((u) => u !== uid && shown.has(u));
    const mid = (u: string) => { const b = row.querySelector(`[data-uid="${u}"]`)?.getBoundingClientRect(); return b ? b.left + b.width / 2 : 0; };
    const ltr = rest.length < 2 || mid(rest[0]) < mid(rest[rest.length - 1]);
    const at = rest.filter((u) => (ltr ? mid(u) < x : mid(u) > x)).length;
    rest.splice(at, 0, uid);
    // Keep cards not in the hand right now in their old places among the rest.
    const gone = this.order[p].filter((u) => u !== uid && !shown.has(u));
    this.order[p] = [...rest, ...gone];
    play('tap');
    this.changed();
  }
  togglePause() {
    this.paused = !this.paused;
    play('tap');
    this.changed();
    this.botSoon();
  }
}
const lastIndex = <T,>(a: T[], f: (x: T) => boolean) => { for (let i = a.length - 1; i >= 0; i--) if (f(a[i])) return i; return -1; };
/** Pokémon first (Basic, then Stage 1, then Stage 2), then Trainers, then Energy; the same cards side by side. */
export function sortKey(cardId: string) {
  const c = getCard(cardId);
  const at = c.category === 'Pokemon' ? `0${{ Basic: 0, Stage1: 1, Stage2: 2 }[c.stage]}` : c.category === 'Trainer' ? `1${c.trainerType === 'Supporter' ? 1 : 0}` : '20';
  return `${at}${c.name}`;
}
export const store = new Store();
