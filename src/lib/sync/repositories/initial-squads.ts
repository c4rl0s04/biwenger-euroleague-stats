import { createHash } from 'node:crypto';
import type { Pool } from 'pg';
import type { InsertInitialSquadParams } from '../../db/mutations/users';
import type { TransferHistoryItem } from '../modules/initial-squads/prepare';

export interface InitialSquadInputs {
  start: string | null;
  users: { id: string; name: string }[];
  ownership: { owner_id: string; player_id: number }[];
  transfers: TransferHistoryItem[];
  prices: { player_id: number; price: number }[];
}

export function initialSquadCoverageKey(seasonId: string) {
  return `initial-squads:coverage:${seasonId}`;
}

export function initialSquadInputHash(inputs: InitialSquadInputs) {
  return createHash('sha256').update(JSON.stringify(inputs)).digest('hex');
}

export async function readInitialSquadInputs(db: Pick<Pool, 'query'>, seasonId: string) {
  const { rows } = await db.query<InitialSquadInputs>(
    `SELECT
       (SELECT starts_at::text FROM seasons WHERE id = $1) AS start,
       COALESCE((SELECT json_agg(u ORDER BY u.id) FROM (
         SELECT user_id AS id, name FROM user_seasons
         WHERE season_id = $1 AND COALESCE(status, 'active') = 'active'
       ) u), '[]') AS users,
       COALESCE((SELECT json_agg(o ORDER BY o.player_id) FROM (
         SELECT owner_id, player_id FROM player_seasons
         WHERE season_id = $1 AND owner_id IS NOT NULL
       ) o), '[]') AS ownership,
       COALESCE((SELECT json_agg(t ORDER BY t.timestamp DESC, t.id DESC) FROM (
         SELECT id, timestamp, player_id, vendedor, comprador FROM fichajes WHERE season_id = $1
       ) t), '[]') AS transfers,
       COALESCE((SELECT json_agg(p ORDER BY p.player_id) FROM (
         SELECT DISTINCT ON (player_id) player_id, price FROM market_values
         WHERE season_id = $1 AND date <= (SELECT starts_at FROM seasons WHERE id = $1)
         ORDER BY player_id, date DESC
       ) p), '[]') AS prices`,
    [seasonId]
  );
  return rows[0];
}

export async function readInitialSquadCoverage(
  db: Pick<Pool, 'query'>,
  seasonId: string
): Promise<string | undefined> {
  const { rows } = await db.query<{ value: string }>('SELECT value FROM sync_meta WHERE key = $1', [
    initialSquadCoverageKey(seasonId),
  ]);
  return rows[0]?.value;
}

export async function readInitialSquads(
  db: { query: (sql: string, values: string[]) => Promise<{ rows: InsertInitialSquadParams[] }> },
  seasonId: string
): Promise<InsertInitialSquadParams[]> {
  const { rows } = await db.query(
    'SELECT user_id, player_id, price FROM initial_squads WHERE season_id = $1',
    [seasonId]
  );
  return rows;
}

export function sameInitialSquads(
  left: readonly InsertInitialSquadParams[],
  right: readonly InsertInitialSquadParams[]
): boolean {
  const prices = new Map(left.map((row) => [`${row.user_id}:${row.player_id}`, row.price]));
  return (
    left.length === right.length &&
    right.every((row) => prices.get(`${row.user_id}:${row.player_id}`) === row.price)
  );
}
