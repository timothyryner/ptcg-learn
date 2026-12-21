import { describe, expect, it } from 'vitest';
import { coachLine } from '../../src/learn/coach';
import { narrate } from '../../src/learn/narrate';
import { cautionFor, checklist, optionsFor, usefulLeft } from '../../src/learn/walkthrough';
import { apply } from '../../src/rules/engine';
import { hand, mon, table } from '../table';

describe('coach and walkthrough', () => {
  it('never tells the player to end the turn while a Trainer is still playable', () => {
    const s = table({ hand: ['Helpful Teacher'] }, {});
    const line = coachLine(s, 0).text;
    expect(line.toLowerCase()).not.toMatch(/end turn/);
    expect(line).toMatch(/Helpful Teacher|Trainer/);
    expect(usefulLeft(s).some((o) => o.id === 'trainer')).toBe(true);
  });
  it('lists every kind of move a beginner can make, with a reason', () => {
    const s = table({ bench: [{ name: 'Budbun' }], hand: ['Grass Energy', 'Cloudlamb', 'Helpful Teacher', 'Hedgehare'] }, {}, { turn: 5 });
    const ids = optionsFor(s, 0).map((o) => o.id);
    expect(ids).toEqual(expect.arrayContaining(['bench', 'trainer', 'energy', 'end']));
    expect(optionsFor(s, 0).every((o) => o.why.length > 20)).toBe(true);
  });
  it('asks before ending a turn that still has useful moves', () => {
    const s = table({ hand: ['Grass Energy', 'Budbun'] }, {});
    const ask = cautionFor(s, { type: 'endTurn' });
    expect(ask?.go).toBe('End turn anyway');
    expect(ask?.text).toMatch(/Energy|Bench|Budbun|attach/i);
  });
  it('warns when Energy goes to the Bench while the Active still needs it to attack', () => {
    const s = table({ active: { name: 'Joltoad' }, bench: [{ name: 'Budbun' }], hand: ['Lightning Energy'] }, {}, { turn: 5 });
    const ask = cautionFor(s, { type: 'attach', uid: hand(s, 0, 'Lightning Energy'), to: mon(s, 0, 0) });
    expect(ask?.stay).toBe('Pick another move');
    expect(cautionFor(s, { type: 'attach', uid: hand(s, 0, 'Lightning Energy'), to: mon(s, 0, -1) })).toBeNull();
  });
  it('warns when retreating a healthy Active that could knock the other Pokémon out', () => {
    const s = table({ active: { name: 'Mosshell', energy: ['Grass', 'Grass'] }, bench: [{ name: 'Budbun' }] }, { active: { name: 'Puddlepup', damage: 50 } }, { turn: 5 });
    const ask = cautionFor(s, { type: 'retreat', to: mon(s, 0, 0) });
    expect(ask?.text).toMatch(/knock out|Prize/i);
  });
});

describe('turn checklist', () => {
  it('walks through draw, play, energy and attack as the turn goes on', () => {
    let s = table({ hand: ['Grass Energy', 'Cloudlamb'] }, {}, { phase: 'draw', turn: 5 });
    expect(checklist(s, 0).map((c) => [c.id, c.state])).toEqual([['draw', 'now'], ['play', 'todo'], ['energy', 'todo'], ['attack', 'todo']]);
    s = (apply(s, 0, { type: 'draw' }) as { ok: true; state: typeof s }).state;
    expect(checklist(s, 0).find((c) => c.id === 'draw')?.state).toBe('done');
    expect(checklist(s, 0).find((c) => c.id === 'play')?.state).toBe('now');
    s = (apply(s, 0, { type: 'playBasic', uid: hand(s, 0, 'Cloudlamb') }) as { ok: true; state: typeof s }).state;
    expect(checklist(s, 0).find((c) => c.id === 'energy')?.state).toBe('now');
    s = (apply(s, 0, { type: 'attach', uid: hand(s, 0, 'Grass Energy'), to: mon(s, 0, -1) }) as { ok: true; state: typeof s }).state;
    expect(checklist(s, 0).find((c) => c.id === 'energy')?.state).toBe('done');
    expect(checklist(s, 0).find((c) => c.id === 'attack')?.state).toBe('now');
  });
  it('marks Energy as none in hand when there is nothing to attach', () => {
    const s = table({ hand: ['Cloudlamb'] }, {}, { turn: 5 });
    const energy = checklist(s, 0).find((c) => c.id === 'energy')!;
    expect(energy.note).toBe('none in hand');
  });
});

describe('computer narration', () => {
  it('says what the computer is doing in beginner words', () => {
    const s = table({}, { hand: ['Fire Energy'] }, { current: 1, phase: 'draw' });
    expect(narrate(s, { type: 'draw' })).toMatch(/drawing a card/);
    const main = table({ active: { name: 'Joltoad' } }, { active: { name: 'Snoozeal' }, hand: ['Fire Energy', 'Puddlepup'] }, { current: 1, turn: 5 });
    expect(narrate(main, { type: 'playBasic', uid: hand(main, 1, 'Puddlepup') })).toMatch(/Bench/);
    expect(narrate(main, { type: 'attach', uid: hand(main, 1, 'Fire Energy'), to: mon(main, 1, -1) })).toMatch(/Energy/);
  });
});
