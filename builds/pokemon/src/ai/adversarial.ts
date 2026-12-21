import { applyAction, getLegalActions, validateAction } from '../rules/engine';
import type { Action, GameState } from '../rules/types';

export interface AdversarialReport {
  attempts: number;
  rejected: number;
  mutated: number;
  wrongReason: number;
  samples: string[];
}

function snapshotZones(state: GameState): string {
  const strip = {
    ...state,
    tips: [],
    lastTip: null,
  };
  return JSON.stringify(strip);
}

const ILLEGAL_PROBES: Action[] = [
  { type: 'ATTACK', attackIndex: 9 },
  { type: 'END_TURN' },
  { type: 'PLAY_BASIC', instanceId: 'nope' },
  { type: 'ATTACH_ENERGY', instanceId: 'nope', target: { zone: 'active' } },
  { type: 'EVOLVE', instanceId: 'nope', target: { zone: 'active' } },
  { type: 'PLAY_TRAINER', instanceId: 'nope' },
  { type: 'RETREAT', benchIndex: 9 },
  { type: 'PROMOTE', benchIndex: 0 },
  { type: 'SEARCH_SELECT', instanceId: 'nope' },
  { type: 'SEARCH_SKIP' },
  { type: 'SETUP_CONFIRM', player: 0 },
];

export function runAdversarialProbe(state: GameState): AdversarialReport {
  const report: AdversarialReport = { attempts: 0, rejected: 0, mutated: 0, wrongReason: 0, samples: [] };
  const legal = new Set(getLegalActions(state).map((a) => JSON.stringify(a)));
  const before = snapshotZones(state);

  for (const action of ILLEGAL_PROBES) {
    if (legal.has(JSON.stringify(action))) continue;
    const verdict = validateAction(state, action);
    report.attempts += 1;
    if (verdict.ok) {
      report.wrongReason += 1;
      report.samples.push(`Expected illegal: ${JSON.stringify(action)}`);
      continue;
    }
    if (!verdict.reason || verdict.reason.length < 4) {
      report.wrongReason += 1;
      report.samples.push(`Empty reason for ${action.type}`);
    }
    const result = applyAction(state, action);
    if (result.ok) {
      report.wrongReason += 1;
      continue;
    }
    report.rejected += 1;
    if (snapshotZones(result.state) !== before) {
      report.mutated += 1;
      report.samples.push(`State mutated on illegal ${action.type}`);
    }
    if (result.reason !== verdict.reason) {
      report.wrongReason += 1;
    }
  }
  return report;
}
