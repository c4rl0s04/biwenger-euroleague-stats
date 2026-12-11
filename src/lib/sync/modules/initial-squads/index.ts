import type { Pool } from 'pg';
import type { SyncManager, SyncStepResult } from '../../manager';
import {
  initialSquadInputHash,
  readInitialSquadCoverage,
  readInitialSquads,
} from '../../repositories/initial-squads';
import { applyInitialSquads } from './apply';
import { compareInitialSquads } from './compare';
import { prepareInitialSquads } from './prepare';
import { readInitialSquadInputs } from './retrieve';

export interface BacktrackerDependencies {
  readInputs?: typeof readInitialSquadInputs;
  readCoverage?: typeof readInitialSquadCoverage;
  readSnapshot?: typeof readInitialSquads;
  publish?: typeof applyInitialSquads;
}

export async function run(
  manager: SyncManager,
  dependencies: BacktrackerDependencies = {}
): Promise<SyncStepResult> {
  const { db, seasonId, fullBoardSeason, completeOwnershipSeason } = manager.context;
  if (!seasonId || !db || 'release' in db) {
    throw new Error('Canonical sync season was not resolved before initial squads inference.');
  }
  const pool = db as Pool;
  const inputs = await manager.phase('retrieve', () =>
    (dependencies.readInputs ?? readInitialSquadInputs)(pool, seasonId)
  );
  const prepared = await manager.phase('prepare', () => prepareInitialSquads(inputs));
  const proposal = await manager.phase('compare', async () => {
    const [expected, coverage] = await Promise.all([
      (dependencies.readSnapshot ?? readInitialSquads)(pool, seasonId),
      (dependencies.readCoverage ?? readInitialSquadCoverage)(pool, seasonId),
    ]);
    return compareInitialSquads(prepared, expected, {
      start: inputs.start,
      inputHash: initialSquadInputHash(inputs),
      coverage,
      refreshed: fullBoardSeason === seasonId && completeOwnershipSeason === seasonId,
    });
  });
  const counts = { users: inputs.users.length, players: proposal.rows.length };
  if (proposal.reason) {
    return {
      status: 'blocked',
      summary: 'Initial squads retained.',
      reason: proposal.reason,
      counts: { ...counts, missingPrices: prepared.missingPrices },
    };
  }
  if (!proposal.changed && !proposal.record) {
    return { status: 'unchanged', summary: 'Initial squads unchanged.', counts };
  }
  manager.countProposed('initialSquadSnapshots', proposal.changed ? 1 : 0);
  manager.countProposed('initialSquadCoverage', proposal.record ? 1 : 0);
  const applied = await manager.phase('apply', () =>
    (dependencies.publish ?? applyInitialSquads)(pool, seasonId, proposal)
  );
  if (!applied) {
    return {
      status: 'conflict',
      summary: 'Initial squads retained.',
      reason: 'Saved inputs or snapshot changed',
      counts,
    };
  }
  manager.countCommitted(proposal.changed ? 'initialSquadSnapshots' : 'initialSquadCoverage');
  return { status: 'updated', summary: 'Initial squads and coverage verified.', counts };
}
