import type { QueryResultRow } from 'pg';
import {
  PRICE_HISTORY_CHECKPOINT_PREFIX,
  priceHistoryCheckpointKey,
  type HistoricalPrice,
  type PriceHistoryBounds,
} from '../price-history';

export interface PriceHistoryPlayer {
  playerId: number;
  checkedAt: string | null;
  checkpointBounds: string | null;
}

export interface PriceHistoryRepository {
  load(seasonId: string): Promise<{ bounds: PriceHistoryBounds; players: PriceHistoryPlayer[] }>;
}

export interface PriceHistoryDb {
  query<R extends QueryResultRow>(sql: string, values?: unknown[]): Promise<{ rows: R[] }>;
}

/** Called under SyncManager's advisory lock and writable-season guard. */
export function createPriceHistoryRepository(db: PriceHistoryDb): PriceHistoryRepository {
  return {
    async load(seasonId) {
      const season = await db.query<{ starts_at: string; ends_at: string | null }>(
        'SELECT starts_at::text, ends_at::text FROM seasons WHERE id = $1',
        [seasonId]
      );
      if (!season.rows[0]) throw new Error('Price history season was not found.');
      const result = await db.query<{
        player_id: number;
        updated_at: string | null;
        value: string | null;
      }>(
        `SELECT ps.player_id, sm.updated_at, sm.value
         FROM player_seasons ps
         LEFT JOIN sync_meta sm ON sm.key = $2 || ps.player_id::text
         WHERE ps.season_id = $1 ORDER BY ps.player_id`,
        [seasonId, `${PRICE_HISTORY_CHECKPOINT_PREFIX}${seasonId}:`]
      );
      return {
        bounds: { startsAt: season.rows[0].starts_at, endsAt: season.rows[0].ends_at },
        players: result.rows.map((row) => ({
          playerId: row.player_id,
          checkedAt: row.updated_at,
          checkpointBounds: row.value,
        })),
      };
    },
  };
}

export interface PriceHistoryState {
  bounds: PriceHistoryBounds;
  prices: HistoricalPrice[];
  checked_at: string | null;
  checkpoint_bounds: string | null;
}

export async function readPriceHistoryState(
  db: PriceHistoryDb,
  seasonId: string,
  playerId: number,
  dates: string[]
): Promise<PriceHistoryState | null> {
  const { rows } = await db.query<PriceHistoryState>(
    `SELECT json_build_object('startsAt', s.starts_at::text, 'endsAt', s.ends_at::text) AS bounds,
            sm.updated_at AS checked_at, sm.value AS checkpoint_bounds,
            COALESCE((SELECT json_agg(p ORDER BY p.date) FROM (
              SELECT date::text, price FROM market_values
              WHERE season_id = $1 AND player_id = $2 AND date = ANY($4::date[])
            ) p), '[]') AS prices
     FROM seasons s JOIN player_seasons ps ON ps.season_id = s.id AND ps.player_id = $2
     LEFT JOIN sync_meta sm ON sm.key = $3 WHERE s.id = $1`,
    [seasonId, playerId, priceHistoryCheckpointKey(seasonId, playerId), dates]
  );
  return rows[0] ?? null;
}
