import type { Pool } from 'pg';
import { inTransaction } from '../transaction';
import {
  initialSquadCoverageKey,
  initialSquadInputHash,
  readInitialSquadInputs,
  readInitialSquads,
  sameInitialSquads,
} from '../../sync/repositories/initial-squads';
import { prepareUserMutations, type InsertInitialSquadParams } from './users';

export async function replaceInitialSquads(
  pool: Pick<Pool, 'connect'>,
  seasonId: string,
  rows: readonly InsertInitialSquadParams[],
  expected: readonly InsertInitialSquadParams[],
  coverage?: { inputHash: string; changed: boolean; record: boolean }
): Promise<boolean> {
  return inTransaction(pool, async (client) => {
    if (coverage) {
      await client.query(
        'LOCK TABLE seasons, user_seasons, player_seasons, fichajes, market_values IN SHARE MODE'
      );
      if (
        initialSquadInputHash(await readInitialSquadInputs(client, seasonId)) !== coverage.inputHash
      ) {
        return false;
      }
    }
    await client.query('LOCK TABLE initial_squads IN SHARE ROW EXCLUSIVE MODE');
    if (!sameInitialSquads(await readInitialSquads(client, seasonId), expected)) return false;
    if (!coverage || coverage.changed) {
      const mutations = prepareUserMutations(client, { seasonId });
      await mutations.clearInitialSquads();
      for (const row of rows) await mutations.insertInitialSquad(row);
    }
    if (coverage?.record) {
      await client.query(
        `INSERT INTO sync_meta (key, value, updated_at) VALUES ($1, $2, $3)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
        [initialSquadCoverageKey(seasonId), coverage.inputHash, new Date().toISOString()]
      );
    }
    return true;
  });
}
