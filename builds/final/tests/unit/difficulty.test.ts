import { expect, it } from 'vitest';
import { computerMove, smartBot } from '../../src/ai/bot';
import { actorOf, apply } from '../../src/rules/engine';
import { quickMatch } from '../../src/learn/quick';
import { checkInvariants } from '../../src/rules/invariants';
import { table } from '../table';

it('gives the player breathing room at different rounds and keeps the original Hard opponent', () => {
  for (const turn of [4, 6]) {
    const s = table({}, {active: {name:'Tidehound',energy:['Water','Water']}}, {current:1, turn});
    expect(computerMove(s,'easy').type).toBe(turn === 4 ? 'endTurn' : 'attack');
    expect(computerMove(s,'normal').type).toBe(turn === 6 ? 'endTurn' : 'attack');
    expect(computerMove(s,'hard')).toEqual(smartBot(s,{rng:1}));
    expect(computerMove(s,'hard').type).toBe('attack');
  }
});

for (const level of ['easy','normal','hard'] as const) it(level + ' completes games with only legal moves', () => {
  for (let i=0;i<20;i++) {
    let {state} = quickMatch(9137*i,['A','B']);
    for (let n=0;n<1500 && state.phase!=='over';n++) {
      const p = actorOf(state);
      const result = apply(state,p,computerMove(state,p===1 ? level : 'normal'));
      if (!result.ok) throw Error(result.rejection.message);
      state = result.state;
    }
    expect(state.phase).toBe('over');
    expect(checkInvariants(state)).toEqual([]);
  }
});
