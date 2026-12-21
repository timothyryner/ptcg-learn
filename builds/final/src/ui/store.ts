// Holds the match and plays back what happened. The engine decides; this only shows it at a human pace.
import { smartBot } from '../ai/bot';
import { deckById, expandDeck } from '../data';
import { quickMatch } from '../learn/quick';
import { hint } from '../learn/coach';
import { narrate } from '../learn/narrate';
import { speaker } from '../learn/speech';
import { bestTips } from '../learn/tips';
import { cautionFor, type Caution } from '../learn/walkthrough';
import { actorOf, apply, createGame, newSeed, other } from '../rules/engine';
import type { Action, GameEvent, GameState, PlayerId } from '../rules/types';
import { bumpSlot, dropOutSlot, floatText, lungeSlot } from './fx';
import { play, setSound } from './sound';
import { loadMatch, loadSettings, saveMatch, saveSettings, type Saved, type Settings } from './storage';
import { holdScreen } from './wake';

export type TipKind = 'rule' | 'no' | 'hint';
export interface ShownTip { id: number; text: string; kind: TipKind; player: PlayerId }
export type Sheet = { kind: 'card'; uid: string; owner: PlayerId } | { kind: 'pile'; pile: 'deck' | 'discard' | 'prizes'; owner: PlayerId };
export interface Drag { uid: string; from: 'hand' | 'slot'; targets: Set<string> }
export interface Ask { player: PlayerId; action: Action; caution: Caution }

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
  /** What the engine says. Always ahead of, or equal to, what is on screen. */
  match: GameState | null = null;
  /** What is on screen. */
  view: GameState | null = null;
  solo = false;
  quick = false;
  busy = false;
  coin: { heads: boolean; why: string; id: number } | null = null;
  banner: string | null = null;
  thought: string | null = null;
  tips: [ShownTip | null, ShownTip | null] = [null, null];
  lastTip: [ShownTip | null, ShownTip | null] = [null, null];
  glow: string[] = [];
  sheets: [Sheet | null, Sheet | null] = [null, null];
  drag: Drag | null = null;
  undoStack: GameState[] = [];
  ask: Ask | null = null;
  optionsOpen: PlayerId | null = null;

  private listeners = new Set<() => void>();
  private run = 0;
  private nextId = 1;
  private tipTimers: [number, number] = [0, 0];
  private seen = new Map<string, number>();

  constructor() { setSound(this.settings.sound); }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  changed = () => this.listeners.forEach((f) => f());

  set(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch };
    setSound(this.settings.sound);
    saveSettings(this.settings);
    this.changed();
  }
  isBot = (p: PlayerId) => this.solo && p === 1;
  /** The one player whose cards respond right now, or null while something is playing out. */
  get actor(): PlayerId | null {
    if (!this.view || this.busy || this.view.phase === 'over' || this.ask) return null;
    const p = actorOf(this.view);
    return this.isBot(p) ? null : p;
  }
  get canUndo() { return this.actor !== null && this.undoStack.length > 0; }
  get walkthrough() { return this.settings.walkthrough; }
  /** Card flights and AI pauses. Instant in tests. */
  get pace() {
    if (SPEED <= 0) return 0;
    if (this.solo && this.match && actorOf(this.match) === 1) return this.walkthrough ? 4 : 3.2;
    return SPEED;
  }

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
  startQuick(solo: boolean) {
    const names = this.settings.names.map((n, i) => n.trim() || `Player ${i + 1}`) as [string, string];
    const { state, first } = quickMatch(params.has('seed') ? Number(params.get('seed')) : newSeed(), [names[0], solo ? 'Computer' : names[1]], this.settings.prizes);
    this.open(state, solo, true);
    this.save();
    void this.playOut([{ type: 'goesFirst', player: first }], state, state);
  }
  /** Another game of the same kind. */
  again() {
    if (this.quick) this.startQuick(this.solo);
    else this.start(this.match?.prizeCount);
  }
  resume() {
    if (this.saved) { this.open(this.saved.match, this.saved.solo, this.saved.quick); this.botSoon(); }
  }
  private open(state: GameState, solo: boolean, quick = false) {
    this.run++;
    this.quick = quick;
    Object.assign(this, { screen: 'game', match: state, view: state, solo, busy: false, coin: null, banner: null, thought: null, menu: false, howTo: false,
      tips: [null, null], lastTip: [null, null], sheets: [null, null], glow: [], drag: null, undoStack: [], ask: null, optionsOpen: null });
    this.seen.clear();
    holdScreen(state.phase !== 'over');
    this.changed();
  }
  goHome() {
    this.run++;
    this.saved = loadMatch();
    Object.assign(this, { screen: 'home', match: null, view: null, menu: false, busy: false, coin: null, banner: null, thought: null, ask: null, optionsOpen: null });
    this.tipTimers.forEach((t) => clearTimeout(t));
    speaker.stop();
    holdScreen(false);
    this.changed();
  }
  private save() {
    if (this.match) saveMatch(this.match.phase === 'over' ? null : { match: this.match, solo: this.solo, quick: this.quick });
  }

  /** Every tap and drop ends up here. */
  act(player: PlayerId, action: Action, force = false): boolean {
    if (!this.match || this.busy) return false;
    if (!force && this.walkthrough && !this.isBot(player) && actorOf(this.match) === player) {
      const caution = cautionFor(this.match, action);
      if (caution) {
        this.ask = { player, action, caution };
        this.glow = caution.glow;
        this.sheets = [null, null];
        this.optionsOpen = null;
        this.changed();
        return false;
      }
    }
    const before = this.match;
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
    this.sheets = [null, null];
    this.ask = null;
    this.optionsOpen = null;
    this.save();
    if (r.state.phase === 'over') holdScreen(false);
    void this.playOut(r.events, before, r.state);
    return true;
  }
  stayPut() {
    if (!this.ask) return;
    this.glow = this.ask.caution.glow;
    this.ask = null;
    this.changed();
  }
  goAnyway() {
    if (!this.ask) return;
    const { player, action } = this.ask;
    this.ask = null;
    this.act(player, action, true);
  }
  undo() {
    if (!this.canUndo) return;
    this.match = this.view = this.undoStack.pop()!;
    this.save();
    play('draw');
    this.showTip(actorOf(this.match), 'Took it back. Try again!', 'hint');
  }

  private wait = (ms: number) => new Promise<void>((done) => { const t = ms * (SPEED <= 0 ? 0 : SPEED); if (t <= 0) done(); else setTimeout(done, t); });

  /** Show events in order, then the table they led to. A new match cancels whatever was still playing. */
  private async playOut(events: GameEvent[], before: GameState, after: GameState) {
    const run = this.run;
    const live = () => run === this.run;
    this.busy = true;
    try {
      const split = events.findIndex((e) => e.type === 'checkup');
      const mark = split >= 0 ? (events[split] as Extract<GameEvent, { type: 'checkup' }>) : null;
      if (mark) {
        await this.scene(events.slice(0, split), before, mark.table, live);
        const rest = events.slice(split + 1);
        const eventful = rest.some((e) => e.type === 'damage' || e.type === 'coin');
        if (eventful && live()) { this.banner = 'Between turns'; this.changed(); await this.wait(700); }
        await this.scene(rest, mark.table, after, live);
      } else await this.scene(events, before, after, live);
    } finally {
      if (live()) {
        this.busy = false;
        this.banner = null;
        this.coin = null;
        this.view = this.match;
        this.changed();
        this.botSoon();
      }
    }
  }

  private async scene(events: GameEvent[], before: GameState, after: GameState, live: () => boolean) {
    const has = (t: GameEvent['type']) => events.some((e) => e.type === t);
    const slow = this.solo && actorOf(before) === 1 && SPEED > 0;
    this.changed();
    for (const e of events) {
      if (!live()) return;
      if (e.type === 'goesFirst') { this.banner = `${before.players[e.player].name} goes first!`; play('coin'); this.changed(); await this.wait(1300); this.banner = null; }
      else if (e.type === 'attack') { play('attack'); lungeSlot(e.uid, slow ? this.pace : SPEED); await this.wait(slow ? 700 : 260); }
      else if (e.type === 'coin') {
        this.coin = { heads: e.heads, why: e.why, id: this.nextId++ };
        play('coin');
        this.changed();
        await this.wait(1900);
        if (!live()) return;
        this.coin = null;
        this.changed();
      } else if (e.type === 'damage') { floatText(e.uid, `-${e.amount}`, e.weakness ? 'big' : 'hurt', SPEED); bumpSlot(e.uid, SPEED); await this.wait(slow ? 800 : 550); }
      else if (e.type === 'heal') { floatText(e.uid, `+${e.amount}`, 'heal', SPEED); play('heal'); await this.wait(300); }
      else if (e.type === 'ko') { play('ko'); dropOutSlot(e.uid, slow ? this.pace : SPEED); await this.wait(slow ? 900 : 520); }
    }
    if (!live()) return;
    const cue: [GameEvent['type'], string][] = [['win', 'win'], ['prize', 'prize'], ['evolved', 'evolve'], ['attached', 'attach'], ['turnStart', 'turn'], ['draw', 'draw'], ['played', 'place'], ['switched', 'place'], ['retreated', 'place'], ['trainer', 'draw']];
    const sound = cue.find(([t]) => has(t));
    if (sound) play(sound[1]);
    this.view = after;
    for (const t of bestTips(events, before)) {
      const n = (this.seen.get(`${t.player}${t.key}`) ?? 0) + 1;
      this.seen.set(`${t.player}${t.key}`, n);
      if (!this.isBot(t.player) && (this.settings.helper[t.player] || n <= 2 || t.weight >= 6)) this.showTip(t.player, t.text, 'rule', t.say);
    }
    this.changed();
    await this.wait(slow ? 900 : 380);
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
  toggleOptions(player: PlayerId) {
    this.optionsOpen = this.optionsOpen === player ? null : player;
    play('tap');
    this.changed();
  }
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

  private botSoon() {
    const s = this.match;
    if (!s || !this.solo || s.phase === 'over' || actorOf(s) !== 1) {
      if (this.thought) { this.thought = null; this.changed(); }
      return;
    }
    const run = this.run;
    const a = smartBot(s, { rng: 1 });
    this.thought = narrate(s, a);
    this.changed();
    const pause = SPEED <= 0 ? 0 : this.walkthrough ? 2200 : 1500;
    setTimeout(() => {
      if (run !== this.run || this.match !== s || this.busy) return;
      this.act(1, a, true);
    }, pause);
  }
}
export const store = new Store();
