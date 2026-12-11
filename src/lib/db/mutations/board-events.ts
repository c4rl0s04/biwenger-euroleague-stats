import type { Pool } from 'pg';
import { isDeepStrictEqual } from 'node:util';
import { readBoardPredictions } from '../../sync/repositories/board-events';
import { inTransaction } from '../transaction';
import { prepareMarketMutations, type InsertFinanceParams, type InsertPorraParams } from './market';

export function applyBoardPayments(db: Pool, seasonId: string, rows: InsertFinanceParams[]) {
  return inTransaction(db, async (client) => {
    await client.query('LOCK TABLE finances IN SHARE ROW EXCLUSIVE MODE');
    const operations = prepareMarketMutations(client, { seasonId });
    let count = 0;
    for (const row of rows) {
      if (await operations.insertFinance(row)) count++;
    }
    return count;
  });
}

export function applyBoardPredictions(
  db: Pool,
  seasonId: string,
  changes: { row: InsertPorraParams; expected: InsertPorraParams | undefined }[]
) {
  return inTransaction(db, async (client) => {
    await client.query('LOCK TABLE porras IN SHARE ROW EXCLUSIVE MODE');
    const current = await readBoardPredictions(
      client,
      seasonId,
      changes.map(({ row }) => row.round_id)
    );
    const byKey = new Map(current.map((row) => [`${row.round_id}:${row.user_id}`, row]));
    if (
      changes.some(
        ({ row, expected }) =>
          !isDeepStrictEqual(expected, byKey.get(`${row.round_id}:${row.user_id}`))
      )
    )
      return null;
    const operations = prepareMarketMutations(client, { seasonId });
    let count = 0;
    for (const { row } of changes) if (await operations.insertPorra(row)) count++;
    return count;
  });
}
