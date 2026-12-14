import type { Pool } from 'pg';
import type {
  InsertFinanceParams,
  InsertPorraParams,
  InsertTransferParams,
} from '../../db/mutations/market';

export async function readBoardTransfer(
  db: Pick<Pool, 'query'>,
  season: string,
  row: InsertTransferParams
) {
  const { rows } = await db.query<{ id: number }>(
    `SELECT id FROM fichajes WHERE season_id = $1 AND timestamp = $2 AND player_id = $3
       AND vendedor = $4 AND comprador = $5 AND precio = $6`,
    [season, row.timestamp, row.player_id, row.vendedor, row.comprador, row.precio]
  );
  return rows[0]?.id;
}

export async function readTransferBids(db: Pick<Pool, 'query'>, season: string, id: number) {
  const { rows } = await db.query<{ bidder_id: string | null; amount: number | null }>(
    'SELECT bidder_id, amount FROM transfer_bids WHERE season_id=$1 AND transfer_id=$2 ORDER BY id',
    [season, id]
  );
  return rows;
}

export async function readBoardPayments(db: Pick<Pool, 'query'>, season: string, date: string) {
  const { rows } = await db.query<InsertFinanceParams>(
    `SELECT user_id, round_id, date, type, amount, description
     FROM finances WHERE season_id = $1 AND date = $2`,
    [season, date]
  );
  return rows;
}

export async function readBoardPredictions(
  db: Pick<Pool, 'query'>,
  season: string,
  rounds: number[]
) {
  const { rows } = await db.query<InsertPorraParams>(
    `SELECT user_id, round_id, round_name, result, aciertos FROM porras
     WHERE season_id = $1 AND round_id = ANY($2::int[]) ORDER BY round_id, user_id`,
    [season, rounds]
  );
  return rows;
}
