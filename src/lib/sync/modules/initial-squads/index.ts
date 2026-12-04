import type { Pool } from 'pg';
import { getSeasonStartDate } from '../../repositories/sync-queries';
import {
  readInitialSquads,
  replaceInitialSquads,
  sameInitialSquads,
} from '../../../db/mutations/initial-squads';
import {
  prepareUserMutations,
  type DbClient,
  type InsertInitialSquadParams,
} from '../../../db/mutations/users';
import type { SyncManager, SyncStepResult } from '../../manager';
import { simulateBacktracking } from './prepare';

type InitialSquadInputs = Pick<
  ReturnType<typeof prepareUserMutations>,
  'getAllUsers' | 'getPlayersOwnedByUser' | 'getTransfersForBacktracking' | 'getInitialPrice'
>;

export interface BacktrackerDependencies {
  prepareMutations?: (db: DbClient, options: { seasonId: string }) => InitialSquadInputs;
  readSnapshot?: typeof readInitialSquads;
  publish?: typeof replaceInitialSquads;
  seasonStartDate?: string;
}

export async function run(
  manager: SyncManager,
  dependencies: BacktrackerDependencies = {}
): Promise<SyncStepResult> {
  const { db, seasonId } = manager.context;
  if (!seasonId || !db) {
    throw new Error('Canonical sync season was not resolved before initial squads inference.');
  }
  const inputs = (dependencies.prepareMutations ?? prepareUserMutations)(db as DbClient, {
    seasonId,
  });
  const start =
    dependencies.seasonStartDate ??
    (await manager.phase('compare', () => getSeasonStartDate(seasonId, db)));
  if (!start)
    return {
      status: 'blocked',
      summary: 'Initial squads retained.',
      reason: 'Missing season start date',
      counts: { users: 0, players: 0 },
    };

  const source = await manager.phase('retrieve', async () => {
    const users = (await inputs.getAllUsers()).all() as { id: string; name: string }[];
    const squads = new Map<string, Set<number>>();
    for (const user of users) {
      const owned = await inputs.getPlayersOwnedByUser(user.id);
      squads.set(String(user.id), new Set(owned.map((row) => row.player_id)));
    }
    return { users, squads, transfers: await inputs.getTransfersForBacktracking() };
  });
  const inferred = await manager.phase('prepare', () =>
    simulateBacktracking(
      source.squads,
      new Map(source.users.map((user) => [user.name, String(user.id)])),
      source.transfers
    )
  );
  const proposal = await manager.phase('compare', async () => {
    const rows: InsertInitialSquadParams[] = [];
    let missingPrices = 0;
    for (const user of source.users) {
      for (const playerId of Array.from(inferred.get(String(user.id)) ?? [])) {
        const price = await inputs.getInitialPrice(playerId, start);
        if (!price) {
          missingPrices++;
          continue;
        }
        rows.push({ user_id: String(user.id), player_id: playerId, price: price.price });
      }
    }
    const expected = await (dependencies.readSnapshot ?? readInitialSquads)(db, seasonId);
    return { rows, missingPrices, expected };
  });
  const counts = { users: source.users.length, players: proposal.rows.length };
  if (!proposal.rows.length || proposal.missingPrices) {
    return {
      status: 'blocked',
      summary: 'Initial squads retained.',
      reason: proposal.missingPrices
        ? 'Missing opening prices'
        : 'Missing evidence for an empty initial roster',
      counts: { ...counts, missingPrices: proposal.missingPrices },
    };
  }
  if (sameInitialSquads(proposal.expected, proposal.rows)) {
    return { status: 'unchanged', summary: 'Initial squads unchanged.', counts };
  }
  const applied = await manager.phase('apply', () =>
    (dependencies.publish ?? replaceInitialSquads)(
      db as Pool,
      seasonId,
      proposal.rows,
      proposal.expected
    )
  );
  return applied
    ? {
        status: 'updated',
        summary: 'Initial squads inferred from ownership and transfer history.',
        counts,
      }
    : {
        status: 'conflict',
        summary: 'Initial squads retained.',
        reason: 'Saved snapshot changed during comparison',
        counts,
      };
}
