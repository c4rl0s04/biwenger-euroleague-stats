import type { Pool } from 'pg';
import { inTransaction } from '@/lib/db/transaction';
import { readOwnershipBaseline } from './snapshot';
import { sameBaseline, type OwnershipProposal } from '../policy';
import type { PublicationResult } from '../../public';

export async function publishRoster(
  pool: Pool,
  proposal: OwnershipProposal
): Promise<PublicationResult> {
  const { expected, ownership, affected } = proposal;
  const { seasonId } = expected;
  return inTransaction<PublicationResult>(pool, async (db) => {
    await db.query('LOCK TABLE user_seasons IN SHARE MODE');
    await db.query('LOCK TABLE player_seasons IN SHARE ROW EXCLUSIVE MODE');
    const current = await readOwnershipBaseline(db, seasonId, true);
    if (!sameBaseline(expected, current)) return { status: 'conflict', affected: [] };
    if (!affected.length) return { status: 'unchanged', affected: [] };
    // Assigned and cleared rows are disjoint, so one statement replaces ownership atomically.
    await db.query(
      `WITH incoming AS (
           SELECT player_id, owner_id
           FROM jsonb_to_recordset($2::jsonb) AS assignment(player_id integer, owner_id text)
         ), assigned AS (
           INSERT INTO player_seasons (season_id, player_id, owner_id, updated_at)
           SELECT $1, player_id, owner_id, NOW() FROM incoming
           ON CONFLICT (season_id, player_id) DO UPDATE SET
             owner_id = EXCLUDED.owner_id,
             updated_at = NOW()
           WHERE player_seasons.owner_id IS DISTINCT FROM EXCLUDED.owner_id
         )
         UPDATE player_seasons AS existing
         SET owner_id = NULL, updated_at = NOW()
         WHERE existing.season_id = $1 AND existing.owner_id IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM incoming WHERE incoming.player_id = existing.player_id)`,
      [seasonId, JSON.stringify(ownership)]
    );

    return { status: 'applied', affected };
  });
}
