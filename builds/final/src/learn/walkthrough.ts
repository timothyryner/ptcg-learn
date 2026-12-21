// Beginner walkthrough: every legal kind of move, why it helps, and when a choice is worth a second look.
import { cardOf } from '../data';
import { actorOf, attackDamage, hpLeft, legalActions, missingEnergy, other, topOf } from '../rules/engine';
import type { Action, GameState, PlayerId } from '../rules/types';

export type CheckId = 'draw' | 'play' | 'energy' | 'attack';
export interface CheckStep {
  id: CheckId;
  label: string;
  state: 'done' | 'now' | 'todo' | 'skip';
  note?: string;
}
export interface Option {
  id: string;
  title: string;
  why: string;
  glow: string[];
}
export interface Caution {
  title: string;
  text: string;
  glow: string[];
  stay: string;
  go: string;
}

const glowOf = (a: Action): string[] =>
  a.type === 'attack' ? [`attack-${a.index}`]
    : a.type === 'endTurn' || a.type === 'setupDone' ? ['end']
    : a.type === 'draw' ? ['deck']
    : a.type === 'takePrize' ? [`prize-${a.slot}`]
    : [...('uid' in a && a.uid ? [a.uid] : []), ...('to' in a && a.to ? [a.to] : [])];

const movesOf = (s: GameState) => (s.phase === 'over' ? [] : legalActions(s));
const has = (moves: Action[], type: Action['type']) => moves.some((m) => m.type === type);
const monName = (s: GameState, uid: string) => {
  const me = s.players[actorOf(s)];
  const slot = [me.active, ...me.bench].find((x) => x?.uid === uid);
  return slot ? topOf(slot).name : 'your Pokémon';
};

/** True when ending now would skip a card or attack that still helps. */
export function usefulLeft(s: GameState): Option[] {
  if (s.phase !== 'main' || s.pending.length) return [];
  return optionsFor(s, actorOf(s)).filter((o) => o.id !== 'retreat' && o.id !== 'end');
}

/** Every kind of move the player can make, in plain beginner language. */
export function optionsFor(s: GameState, player: PlayerId): Option[] {
  if (s.phase === 'over' || actorOf(s) !== player) return [];
  const me = s.players[player];
  const moves = movesOf(s);
  const out: Option[] = [];
  const add = (id: string, title: string, why: string, glow: string[]) => { if (glow.length || id === 'end') out.push({ id, title, why, glow }); };

  if (s.pending[0]?.kind === 'prize') {
    add('prize', 'Take a Prize', 'You knocked out a Pokémon, so you get a Prize card. Tap a glowing Prize.', moves.filter((m) => m.type === 'takePrize').flatMap(glowOf));
    return out;
  }
  if (s.pending[0]?.kind === 'promote') {
    add('promote', 'Send in a new Active', 'Your Active was knocked out. Pick a Bench Pokémon to keep fighting.', moves.filter((m) => m.type === 'promote').flatMap(glowOf));
    return out;
  }
  if (s.pending[0]) {
    add('search', 'Pick a card', 'A Trainer asked you to choose a card from your deck.', ['deck']);
    return out;
  }
  if (s.phase === 'setup') {
    if (!me.active) add('play', 'Choose your Active', 'Put a Basic Pokémon in the Active spot. That is the one who fights.', me.hand.filter((c) => { const k = cardOf(c); return k.category === 'Pokemon' && k.stage === 'Basic'; }).map((c) => c.uid));
    else if (has(moves, 'playBasic')) add('play', 'Fill your Bench', 'Bench Pokémon wait safely. If your Active is knocked out, a Bench friend can jump in.', moves.filter((m) => m.type === 'playBasic').flatMap(glowOf));
    add('end', 'Tap Ready', 'When your team is out, tap Ready so the match can start.', ['end']);
    return out;
  }
  if (s.phase === 'draw') {
    add('draw', 'Draw 1 card', 'Every turn starts the same way. Tap your deck.', ['deck']);
    return out;
  }

  const basics = moves.filter((m) => m.type === 'playBasic');
  if (basics.length) add('bench', 'Put a Basic on your Bench', 'If your Active is knocked out and nobody is on the Bench, you lose. Backup first.', basics.flatMap(glowOf));
  const evolves = moves.filter((m) => m.type === 'evolve');
  if (evolves.length) add('evolve', 'Evolve a Pokémon', 'Evolving makes it stronger, and it keeps the Energy already attached.', evolves.flatMap(glowOf));
  const trainers = moves.filter((m) => m.type === 'trainer');
  if (trainers.length) add('trainer', 'Play a Trainer card', 'Trainers can draw cards, heal, or find the card you need. You can still attack after most of them.', trainers.flatMap(glowOf));
  const attaches = moves.filter((m) => m.type === 'attach');
  if (attaches.length) {
    const activeNeed = me.active && topOf(me.active).attacks.some((a) => missingEnergy(me.active!, a.cost).length);
    add('energy', 'Attach 1 Energy', activeNeed
      ? 'Attach Energy to your Active so you can attack. You only get 1 Energy each turn, so spend it where it helps now.'
      : 'Energy stays on the Pokémon. Attach it to whoever you want to attack with soon.', attaches.flatMap(glowOf));
  }
  const retreats = moves.filter((m) => m.type === 'retreat');
  if (retreats.length) add('retreat', 'Retreat or swap', 'Retreat if your Active is hurt or cannot attack. It costs Energy, and you can only do it once.', ['retreat', ...retreats.flatMap(glowOf)]);
  const attacks = moves.filter((m) => m.type === 'attack');
  if (attacks.length) add('attack', 'Attack', 'Attacking is how you knock out Pokémon and take Prizes. Attacking ends your turn.', attacks.flatMap(glowOf));
  if (s.phase === 'main') add('end', attacks.length ? 'Or end your turn' : 'End your turn', attacks.length
    ? 'You can attack now. Ending without attacking leaves the other player a free turn.'
    : 'If nothing else helps, end your turn. The other player goes next.', ['end']);
  return out;
}

/** The same four steps every turn, with live ticks. */
export function checklist(s: GameState, player: PlayerId): CheckStep[] {
  if (s.phase === 'setup' || s.phase === 'over' || actorOf(s) !== player) return [];
  const me = s.players[player];
  const mine = s.pending.length === 0;
  const moves = mine ? movesOf(s) : [];
  const drew = s.phase !== 'draw';
  const canPlay = moves.some((m) => m.type === 'playBasic' || m.type === 'evolve' || m.type === 'trainer');
  const energyInHand = me.hand.some((c) => cardOf(c).category === 'Energy');
  const canAttach = has(moves, 'attach');
  const canAttack = has(moves, 'attack');
  const playDone = drew && !canPlay;
  const now: CheckId = !drew ? 'draw' : canPlay ? 'play' : canAttach ? 'energy' : 'attack';

  const mark = (id: CheckId, done: boolean, skip = false): CheckStep['state'] =>
    done ? 'done' : skip ? 'skip' : now === id ? 'now' : 'todo';

  const steps: CheckStep[] = [
    { id: 'draw', label: 'Draw 1 card', state: mark('draw', drew) },
    { id: 'play', label: 'Play Pokémon & Trainers', state: mark('play', playDone), note: drew && canPlay ? 'cards ready' : playDone ? 'none left' : undefined },
    { id: 'energy', label: 'Attach 1 Energy', state: mark('energy', s.used.energy, drew && !energyInHand && !s.used.energy), note: s.used.energy ? undefined : drew && !energyInHand ? 'none in hand' : undefined },
    { id: 'attack', label: canAttack ? 'Attack (ends turn)' : 'Attack or End Turn', state: mark('attack', false), note: drew && !canAttack ? 'end turn if you cannot attack' : undefined },
  ];
  return steps;
}

/** A gentle warning when a legal move is likely worse than another one right now. */
export function cautionFor(s: GameState, action: Action): Caution | null {
  if (s.phase !== 'main' || s.pending.length) return null;
  const me = s.players[actorOf(s)];
  const foe = s.players[other(actorOf(s))];
  const moves = movesOf(s);

  if (action.type === 'endTurn') {
    const left = usefulLeft(s);
    if (!left.length) return null;
    const lines = left.map((o) => o.title.toLowerCase());
    const list = lines.length === 1 ? lines[0] : `${lines.slice(0, -1).join(', ')} and ${lines[lines.length - 1]}`;
    return {
      title: 'Are you sure?',
      text: `You can still ${list}. Those moves help you get ready, stay safe, or take a Prize. Ending now skips them.`,
      glow: left.flatMap((o) => o.glow),
      stay: 'Wait, let me do that',
      go: 'End turn anyway',
    };
  }

  if (action.type === 'attach' && me.active && action.to !== me.active.uid && s.turn > 1) {
    const canAttack = has(moves, 'attack');
    const canFeedActive = moves.some((m) => m.type === 'attach' && m.uid === action.uid && m.to === me.active!.uid);
    const activeNeeds = topOf(me.active).attacks.some((a) => missingEnergy(me.active!, a.cost).length);
    if (!canAttack && canFeedActive && activeNeeds) {
      return {
        title: 'Are you sure?',
        text: `${topOf(me.active).name} still needs Energy to attack this turn. You only get 1 Energy each turn, so putting it on your Active is usually better than ${monName(s, action.to)} on the Bench.`,
        glow: [action.uid, me.active.uid],
        stay: 'Pick another move',
        go: 'Do it anyway',
      };
    }
  }

  if (action.type === 'retreat' && me.active && foe.active) {
    const knockout = moves.some((m) => m.type === 'attack' && attackDamage(me.active!, topOf(me.active!).attacks[m.index], foe.active!).amount >= hpLeft(foe.active!));
    const healthy = hpLeft(me.active) * 2 > topOf(me.active).hp;
    if (knockout && healthy) {
      return {
        title: 'Are you sure?',
        text: `${topOf(me.active).name} can attack and knock out ${topOf(foe.active).name} right now. Retreating would skip that Prize.`,
        glow: moves.filter((m) => m.type === 'attack').flatMap(glowOf),
        stay: 'Pick another move',
        go: 'Do it anyway',
      };
    }
  }
  return null;
}

export { glowOf };
