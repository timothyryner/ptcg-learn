// The walkthrough: what you can do now, why it helps, and when a move deserves a second look.
import { rateMoves } from '../ai/bot';
import { cardOf, CARDS } from '../data';
import { actorOf, attackDamage, BENCH_SIZE, check, findSlot, hpLeft, missingEnergy, other, prizesLeft, topOf } from '../rules/engine';
import type { Action, Attack, Card, GameState, PokemonCard, Slot } from '../rules/types';
import { describe } from './coach';

type Of<T extends Action['type']> = Extract<Action, { type: T }>;
type Rated = { action: Action; score: number };
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
const seat = (s: GameState) => { const p = actorOf(s); return { p, me: s.players[p], foe: s.players[other(p)] }; };
const held = (s: GameState, uid: string): Card => { const { me } = seat(s); return cardOf([...me.hand, ...me.deck].find((c) => c.uid === uid)!); };
const hardest = (c: PokemonCard) => c.attacks.reduce((a, b) => ((b.damage ?? 0) >= (a.damage ?? 0) ? b : a));
const best = (list: Rated[]) => list.reduce<Rated | null>((a, b) => (!a || b.score > a.score ? b : a), null);

/** What to light up for a move. */
export const glowOf = (a: Action): string[] =>
  a.type === 'attack' ? [`attack-${a.index}`] : a.type === 'endTurn' || a.type === 'setupDone' ? ['end']
    : a.type === 'draw' ? ['deck'] : a.type === 'takePrize' ? [`prize-${a.slot}`]
    : [...('uid' in a && a.uid ? [a.uid] : []), ...('to' in a && a.to ? [a.to] : [])];

/** The attack this Energy would switch on, if there is one. */
export function unlocks(s: GameState, a: Of<'attach'>): Attack | null {
  const { me } = seat(s);
  const slot = findSlot(me, a.to)!;
  const card = me.hand.find((c) => c.uid === a.uid)!;
  const after = { ...slot, energy: [...slot.energy, card] };
  return topOf(slot).attacks.filter((x) => missingEnergy(slot, x.cost).length && !missingEnergy(after, x.cost).length).pop() ?? null;
}
const canFightNow = (s: GameState, x: Slot) => s.turn > 1 && x.uid === seat(s).me.active?.uid && x.rotated !== 'asleep' && x.rotated !== 'paralyzed';
const wants = (s: GameState, a: Of<'attach'>) => {
  const slot = findSlot(seat(s).me, a.to)!;
  const card = held(s, a.uid);
  const need = missingEnergy(slot, hardest(topOf(slot)).cost);
  return card.category === 'Energy' && (need.includes(card.types[0]) || need.includes('Colorless'));
};
const hit = (s: GameState, index: number) => {
  const { me, foe } = seat(s);
  const attack = topOf(me.active!).attacks[index];
  const amount = foe.active ? attackDamage(me.active!, attack, foe.active).amount : attack.damage ?? 0;
  return { attack, amount, left: foe.active ? hpLeft(foe.active) - amount : 0, foe: foe.active ? topOf(foe.active).name : 'the other Pokémon', ko: !!foe.active && amount >= hpLeft(foe.active) };
};

/** Why a move helps, in one or two short sentences. `helps` is false for moves better saved for later. */
export function why(s: GameState, a: Action, helps = true): string {
  const { me } = seat(s);
  switch (a.type) {
    case 'draw': return 'Every turn starts with drawing 1 card.';
    case 'playBasic': {
      const card = held(s, a.uid) as PokemonCard;
      if (!me.active) return `Your Active does the fighting. ${card.name} has ${card.hp} HP.`;
      if (!me.bench.length) return 'Without a backup, one knockout could lose you the game.';
      const next = CARDS.find((c) => c.category === 'Pokemon' && c.evolveFrom === card.name);
      return next ? `It is safe there, and it can grow into ${next.name} later.` : 'A backup can jump in when your Active is knocked out.';
    }
    case 'setupDone': return 'Your team is out. Time to start!';
    case 'attach': {
      const slot = findSlot(me, a.to)!;
      const name = topOf(slot).name;
      const opens = unlocks(s, a);
      if (opens) return canFightNow(s, slot) ? `Then ${name} can attack with ${opens.name} this turn!` : `Then ${name} will be ready to use ${opens.name}.`;
      return wants(s, a) ? `It gets ${name} closer to ${hardest(topOf(slot)).name}. Energy stays on.` : 'Nobody needs it yet, but spare Energy can pay to Retreat.';
    }
    case 'evolve': {
      const into = held(s, a.uid) as PokemonCard;
      return `${into.name} has ${into.hp} HP and hits for up to ${hardest(into).damage ?? 0}. It keeps its Energy.`;
    }
    case 'trainer': {
      const card = held(s, a.uid);
      if (card.category !== 'Trainer') return '';
      const fx = card.script;
      if (fx.kind === 'heal') { const x = findSlot(me, a.to!)!; return helps ? `${topOf(x).name} has lost ${x.damage} HP. This gives back ${Math.min(x.damage, fx.amount)}.` : `${topOf(x).name} has only lost ${x.damage} HP. Save it for later.`; }
      if (fx.kind === 'switch') return helps ? `${topOf(findSlot(me, a.to!)!).name} can hit harder right now, and swapping this way is free.` : 'Your Active is doing fine. Save it for when it is in trouble.';
      if (fx.kind === 'refresh') return helps ? `You swap your hand for ${fx.count} new cards. Play your other cards first.` : 'It shuffles away the cards you are holding. Save it for a small hand.';
      if (fx.kind === 'draw') return helps ? `You draw ${fx.count} cards. More cards means more choices.` : 'Your deck is getting small, and running out loses the game. Save it.';
      if (!helps) return 'You have what you need for now. Save it.';
      return fx.find === 'basic' ? 'You get to pick a new Pokémon for your team.' : fx.find === 'evolution' ? 'You get to pick a card that helps a Pokémon grow.' : 'You need Energy to attack, and you have none in your hand.';
    }
    case 'retreat': {
      const cost = topOf(me.active!).retreat;
      const price = cost ? `It costs ${cost} Energy.` : 'It is free!';
      return helps ? `${topOf(findSlot(me, a.to)!).name} is a better fighter right now. ${price}` : `You can, but ${topOf(me.active!).name} is fine where it is. ${price}`;
    }
    case 'attack': {
      const h = hit(s, a.index);
      return h.ko ? `It knocks out ${h.foe}, and you take a Prize! Attacking ends your turn.`
        : h.amount ? `It does ${h.amount} damage and leaves ${h.foe} with ${h.left} HP. Attacking ends your turn.`
        : `${h.attack.effect ?? ''} Attacking ends your turn.`.trim();
    }
    case 'endTurn': return endReason(s);
    case 'takePrize': return 'You knocked out a Pokémon. Take all your Prizes to win!';
    case 'promote': return `It has ${hpLeft(findSlot(me, a.to)!)} HP left.`;
    case 'choose': return a.uid ? 'It goes in your hand.' : 'Nothing here helps.';
    case 'ability': return topOf(findSlot(me, a.uid)!).ability!.text;
    case 'snipe': return `It has ${hpLeft(findSlot(seat(s).foe, a.to)!)} HP left.`;
  }
}

/** How to make the move with your finger. */
export function how(s: GameState, a: Action): string {
  const { me } = seat(s);
  const on = (uid: string) => topOf(findSlot(me, uid)!).name;
  switch (a.type) {
    case 'draw': return 'Tap your deck.';
    case 'playBasic': return `Drag ${held(s, a.uid).name} to your ${me.active ? 'Bench' : 'Active spot'}.`;
    case 'setupDone': return 'Tap Ready.';
    case 'attach': case 'evolve': return `Drag ${held(s, a.uid).name} onto ${on(a.to)}.`;
    case 'trainer': return `Drag ${held(s, a.uid).name} ${a.to ? `onto ${on(a.to)}` : 'to the table'}.`;
    case 'retreat': return `Drag ${topOf(me.active!).name} onto ${on(a.to)}.`;
    case 'attack': return `Tap ${topOf(me.active!).attacks[a.index].name}.`;
    case 'endTurn': return 'Tap End turn.';
    case 'takePrize': return 'Tap a glowing Prize card.';
    case 'promote': return `Tap ${on(a.to)}.`;
    case 'choose': return 'Pick a card.';
    case 'ability': return `Tap ${topOf(findSlot(me, a.uid)!).ability!.name}${a.uid === me.active?.uid ? '' : ' on its card'}.`;
    case 'snipe': return 'Tap one of their Bench Pokémon.';
  }
}

/** Why the turn is over, once nothing useful is left. */
export function endReason(s: GameState): string {
  const { me } = seat(s);
  if (s.turn === 1) return 'The player who goes first cannot attack on turn 1.';
  const stuck = me.active?.rotated;
  if (stuck === 'asleep' || stuck === 'paralyzed') return `${topOf(me.active!).name} is ${stuck === 'asleep' ? 'Asleep' : 'Paralyzed'} and cannot attack.`;
  return 'You cannot attack yet, and there is nothing else to play.';
}

/** The best next move, the same one Hint would pick. */
export const nextMove = (s: GameState): Rated | null => (s.phase === 'over' ? null : best(rateMoves(s)));

// ---- the turn, step by step ----

export type StepId = 'draw' | 'play' | 'energy' | 'attack';
export interface TurnStep { id: StepId; word: string; state: 'done' | 'now' | 'later' | 'none' }
const STEP_OF: Partial<Record<Action['type'], StepId>> = { draw: 'draw', playBasic: 'play', evolve: 'play', trainer: 'play', retreat: 'play', choose: 'play', ability: 'play', snipe: 'attack', attach: 'energy', attack: 'attack', endTurn: 'attack', takePrize: 'attack' };

/** The same four steps every turn, ticked off as they are finished. */
export function turnSteps(s: GameState): TurnStep[] {
  if (s.phase === 'setup' || s.phase === 'over') return [];
  const rated = rateMoves(s);
  const now = STEP_OF[best(rated)!.action.type];
  const drawn = s.phase !== 'draw';
  const more = rated.some((m) => m.score > 0 && STEP_OF[m.action.type] === 'play');
  const energy = s.players[s.current].hand.some((c) => cardOf(c).category === 'Energy');
  const state = (id: StepId, done: boolean): TurnStep['state'] => (now === id ? 'now' : done ? 'done' : 'later');
  return [
    { id: 'draw', word: 'Draw', state: state('draw', drawn) },
    { id: 'play', word: 'Play cards', state: state('play', drawn && !more) },
    { id: 'energy', word: 'Energy', state: drawn && !s.used.energy && !energy ? 'none' : state('energy', s.used.energy) },
    { id: 'attack', word: 'Attack or end', state: state('attack', false) },
  ];
}

// ---- "What can I do?" ----

export type Kind = 'draw' | 'bench' | 'evolve' | 'trainer' | 'energy' | 'retreat' | 'attack' | 'end' | 'choice' | 'ability';
/** `best` is the one to try first, `good` helps now, `save` is allowed but better later, `no` is not possible now. */
export interface Choice { kind: Kind; title: string; why: string; rating: 'best' | 'good' | 'save' | 'no'; action?: Action }
const KIND_OF: Record<Action['type'], Kind> = { draw: 'draw', playBasic: 'bench', evolve: 'evolve', trainer: 'trainer', attach: 'energy', retreat: 'retreat', attack: 'attack', endTurn: 'end', setupDone: 'end', takePrize: 'choice', promote: 'choice', choose: 'choice', ability: 'ability', snipe: 'choice' };

export function choices(s: GameState): Choice[] {
  if (s.phase === 'over') return [];
  const rated = rateMoves(s);
  const top = best(rated)!;
  const out: Choice[] = [];
  const add = (m: Rated) => out.push({ kind: KIND_OF[m.action.type], title: cap(describe(s, m.action)), why: why(s, m.action, m.score > 0), action: m.action,
    rating: m === top ? 'best' : m.score > 0 || m.action.type === 'setupDone' ? 'good' : 'save' });
  const of = (type: Action['type']) => rated.filter((m) => m.action.type === type);
  const one = (type: Action['type']) => { const m = best(of(type)); if (m) add(m); return !!m; };
  if (s.pending.length) { add(top); return out; }
  if (s.phase === 'draw') { one('draw'); return out; }
  if (s.phase === 'setup') { one('playBasic'); one('setupDone'); return out; }

  const { p, me } = seat(s);
  const no = (kind: Kind, title: string, text: string) => out.push({ kind, title, why: text, rating: 'no' });
  const refused = (a: Action, fallback: string) => check(s, p, a)?.message ?? fallback;
  const holding = (f: (c: Card) => boolean) => me.hand.find((c) => f(cardOf(c)));

  if (!one('playBasic')) no('bench', 'Add to your Bench', me.bench.length >= BENCH_SIZE ? 'Your Bench is full.' : 'You have no Basic Pokémon in your hand.');
  if (!one('evolve')) {
    const fit = me.hand.map((c) => [c, cardOf(c)] as const).flatMap(([c, k]) => { const x = k.category === 'Pokemon' && k.evolveFrom ? [me.active, ...me.bench].find((y) => y && topOf(y).name === k.evolveFrom) : null; return x ? [{ uid: c.uid, to: x.uid }] : []; })[0];
    no('evolve', 'Evolve a Pokémon', fit ? refused({ type: 'evolve', ...fit }, '') : 'You have no card in your hand that grows one of your Pokémon.');
  }
  const trainers = new Map<string, Rated>();
  for (const m of of('trainer')) { const name = held(s, (m.action as Of<'trainer'>).uid).name; if (m.score > (trainers.get(name)?.score ?? -Infinity)) trainers.set(name, m); }
  [...trainers.values()].sort((a, b) => b.score - a.score).slice(0, 3).forEach(add);
  if (!trainers.size) {
    const t = holding((c) => c.category === 'Trainer');
    no('trainer', 'Play a Trainer card', t ? refused({ type: 'trainer', uid: t.uid, to: me.bench[0]?.uid ?? me.active?.uid }, 'Nothing in your hand would work right now.') : 'You have no Trainer cards in your hand.');
  }
  if (!one('attach')) no('energy', 'Attach Energy', s.used.energy ? 'Done! You can only attach 1 each turn.' : 'You have no Energy in your hand.');
  one('ability');
  if (!one('attack')) no('attack', 'Attack', refused({ type: 'attack', index: 0 }, 'Not right now.'));
  if (!one('retreat')) no('retreat', 'Retreat', refused({ type: 'retreat', to: me.bench[0]?.uid ?? '' }, 'Not right now.'));
  const useful = rated.some((m) => m.score > 0);
  out.push({ kind: 'end', title: 'End your turn', why: useful ? 'Do this last. There is still something useful to do.' : endReason(s), rating: useful ? 'save' : 'best', action: { type: 'endTurn' } });
  return out;
}

// ---- "Are you sure?" ----

export interface Caution { text: string; missing: { title: string; why: string }[]; glow: string[]; go: string }

/** Things worth doing before the turn ends, one of each kind. Small extras are left out, so this never nags. */
function unfinished(s: GameState, ending: boolean): Rated[] {
  const { me } = seat(s);
  const rated = rateMoves(s).filter((m) => m.score > 0 && (m.action.type === 'attach' ? wants(s, m.action) : m.action.type === 'playBasic' ? me.bench.length < 3 : m.action.type === 'evolve' || m.action.type === 'trainer' || m.action.type === 'ability' || (ending && m.action.type === 'attack')));
  const kinds = [...new Set(rated.map((m) => m.action.type))];
  return kinds.map((k) => best(rated.filter((m) => m.action.type === k))!).sort((a, b) => b.score - a.score).slice(0, 3);
}

/** A second look at a legal move a beginner may regret. Null means go ahead. */
export function cautionFor(s: GameState, a: Action): Caution | null {
  if (s.phase !== 'main' || s.pending.length) return null;
  const { me, foe } = seat(s);
  const list = (moves: Rated[]) => ({ missing: moves.map((m) => ({ title: cap(describe(s, m.action)), why: why(s, m.action) })), glow: moves.flatMap((m) => glowOf(m.action)) });
  const instead = (text: string, action: Action): Caution => ({ text, ...list([{ action, score: 1 }]), go: 'Do it anyway' });
  const rated = rateMoves(s);

  if (a.type === 'endTurn') {
    const left = unfinished(s, true);
    return left.length ? { text: 'You can still do this first:', ...list(left), go: 'End turn anyway' } : null;
  }
  if (a.type === 'attack') {
    const mine = hit(s, a.index);
    if (mine.ko && (prizesLeft(me) === 1 || !foe.bench.length)) return null; // that wins!
    const stronger = best(rated.filter((m) => m.action.type === 'attack' && hit(s, m.action.index).ko));
    if (stronger && !mine.ko) return instead('Your other attack would do more:', stronger.action);
    const left = unfinished(s, false);
    return left.length ? { text: 'Attacking ends your turn. You can do this first:', ...list(left), go: 'Attack anyway' } : null;
  }
  if (a.type === 'attach') {
    if (unlocks(s, a) && canFightNow(s, findSlot(me, a.to)!)) return null;
    const others = rated.filter((m): m is Rated & { action: Of<'attach'> } => m.action.type === 'attach');
    const fight = rated.some((m) => m.action.type === 'attack') ? null : best(others.filter((m) => canFightNow(s, findSlot(me, m.action.to)!) && unlocks(s, m.action as Of<'attach'>)));
    const mine = others.find((m) => m.action.uid === a.uid && m.action.to === a.to)?.score ?? 0;
    if (fight && fight.score > mine) return instead('You can only attach 1 Energy each turn. This would let you attack now:', fight.action);
    const useful = best(others.filter((m) => wants(s, m.action as Of<'attach'>)));
    return !wants(s, a) && useful && useful.score > mine ? instead(`${topOf(findSlot(me, a.to)!).name} does not need that Energy. This would help more:`, useful.action) : null;
  }
  if (a.type === 'retreat' || (a.type === 'trainer' && a.to && held(s, a.uid).category === 'Trainer' && (held(s, a.uid) as { script: { kind: string } }).script.kind === 'switch')) {
    const score = rated.find((m) => m.action.type === a.type && 'to' in m.action && m.action.to === a.to)?.score ?? 1;
    const attack = best(rated.filter((m) => m.action.type === 'attack'));
    return score <= 0 && attack ? instead(`${topOf(me.active!).name} can attack right now if it stays:`, attack.action) : null;
  }
  if (a.type === 'trainer') {
    const m = rated.find((r) => r.action.type === 'trainer' && r.action.uid === a.uid && r.action.to === a.to);
    return m && m.score <= 0 ? { text: why(s, a, false), missing: [], glow: [], go: 'Play it anyway' } : null;
  }
  return null;
}

// ---- the computer thinks out loud ----

/** What the computer is about to do and why, before it does it. */
export function narrate(s: GameState, a: Action): string {
  const { me } = seat(s);
  const on = (uid: string) => topOf(findSlot(me, uid)!).name;
  switch (a.type) {
    case 'draw': return 'My turn! First I draw a card, like every turn.';
    case 'playBasic': return me.active ? `I put ${[me.active, ...me.bench].some((x) => topOf(x!).name === held(s, a.uid).name) ? 'another ' : ''}${held(s, a.uid).name} on my Bench. ${me.bench.length ? 'More friends means more choices.' : 'Now I have a backup if my Active is knocked out.'}` : `I pick ${held(s, a.uid).name} to be my Active. It will fight first.`;
    case 'setupDone': return 'My team is ready!';
    case 'attach': {
      const x = findSlot(me, a.to)!;
      const opens = unlocks(s, a);
      return `I give ${held(s, a.uid).name} to ${on(a.to)}. ${opens ? (canFightNow(s, x) ? `Now it can use ${opens.name}!` : `Now it is ready to use ${opens.name} later.`) : wants(s, a) ? `It needs more Energy for ${hardest(topOf(x)).name}.` : 'Spare Energy can pay to Retreat.'}`;
    }
    case 'evolve': return `${on(a.to)} grows into ${held(s, a.uid).name}! More HP and stronger attacks.`;
    case 'trainer': {
      const card = held(s, a.uid);
      if (card.category !== 'Trainer') return '';
      const fx = card.script;
      const because = fx.kind === 'heal' ? `${on(a.to!)} is hurt, so I heal it.` : fx.kind === 'switch' ? `${on(a.to!)} can hit harder, so I swap for free.` : fx.kind === 'draw' ? `I want more choices, so I draw ${fx.count} cards.`
        : fx.kind === 'refresh' ? `My hand is small, so I swap it for ${fx.count} new cards.` : fx.find === 'basic' ? 'I want another Pokémon for my Bench.' : fx.find === 'evolution' ? 'I want a card that helps a Pokémon grow.' : 'I need Energy, so I look for one.';
      return `I play ${card.name}. ${because}`;
    }
    case 'retreat': return `I retreat ${topOf(me.active!).name}. ${on(a.to)} is a better fighter right now.`;
    case 'attack': { const h = hit(s, a.index); return `I attack with ${h.attack.name}${h.amount ? ` for ${h.amount} damage` : ''}! ${h.ko ? `That should knock out ${h.foe}.` : 'Attacking ends my turn.'}`; }
    case 'endTurn': return s.turn === 1 ? 'I went first, so I cannot attack yet. I end my turn.' : 'I cannot attack yet and have nothing else to play. I end my turn.';
    case 'takePrize': return 'I knocked out a Pokémon, so I take a Prize card.';
    case 'promote': return `My Active was knocked out. I send in ${on(a.to)}.`;
    case 'ability': return `I use ${topOf(findSlot(me, a.uid)!).ability!.name}!`;
    case 'snipe': return `My attack also hits ${topOf(findSlot(seat(s).foe, a.to)!).name} on your Bench.`;
    case 'choose': return a.uid ? `I pick ${held(s, a.uid).name} and put it in my hand.` : 'Nothing here helps me, so I skip.';
  }
}
