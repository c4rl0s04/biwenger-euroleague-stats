import type { Pool, PoolClient } from 'pg';
import { inTransaction } from '../transaction';

interface PriceDriftRow {
  id: number;
  name: string;
  stored_price: number | null;
  latest_price: number;
  latest_date: string;
  delta: number | null;
}

const drift = `WITH latest AS (
  SELECT DISTINCT ON (player_id) player_id, price, date
  FROM market_values WHERE season_id = $1
  ORDER BY player_id, date DESC
), drift AS (
  SELECT p.id, p.name, ps.price AS stored_price, latest.price AS latest_price,
    latest.date::text AS latest_date, latest.price - ps.price AS delta
  FROM player_seasons ps
  JOIN players p ON p.id = ps.player_id
  JOIN latest ON latest.player_id = ps.player_id
  WHERE ps.season_id = $1 AND ps.price IS DISTINCT FROM latest.price
)`;

export async function activePriceRepairSeason(
  db: Pick<Pool, 'query'> | PoolClient,
  seasonId?: string
) {
  const { rows } = await db.query<{ id: string }>(
    `SELECT id FROM seasons WHERE status = 'active' AND is_sync_enabled
       AND ($1::text IS NULL OR id = $1)`,
    [seasonId ?? null]
  );
  if (rows.length !== 1) throw new Error('Price repair requires one active, sync-enabled season.');
  return rows[0].id;
}

export async function readPlayerPriceDrift(db: Pick<Pool, 'query'>, seasonId: string) {
  const { rows } = await db.query<PriceDriftRow>(
    `${drift} SELECT * FROM drift ORDER BY ABS(delta) DESC, name ASC`,
    [seasonId]
  );
  return rows;
}

export async function repairPlayerPrices(pool: Pick<Pool, 'connect'>, seasonId: string) {
  return inTransaction(pool, async (client) => {
    const lock = await client.query<{ locked: boolean }>(
      'SELECT pg_try_advisory_xact_lock($1) AS locked',
      [823744]
    );
    if (!lock.rows[0]?.locked) throw new Error('Another synchronization is already running.');
    await activePriceRepairSeason(client, seasonId);
    const { rows } = await client.query<PriceDriftRow>(
      `${drift} UPDATE player_seasons ps SET price = drift.latest_price
       FROM drift WHERE ps.season_id = $1 AND ps.player_id = drift.id
       RETURNING drift.*`,
      [seasonId]
    );
    return rows;
  });
}
