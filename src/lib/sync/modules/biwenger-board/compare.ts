import type { InsertFinanceParams, InsertPorraParams } from '../../../db/mutations/market';

function paymentKey({ user_id, round_id, date, type, amount, description }: InsertFinanceParams) {
  return JSON.stringify([user_id, round_id, date, type, amount, description]);
}

export function comparePayments(rows: InsertFinanceParams[], stored: InsertFinanceParams[]) {
  const known = new Set(stored.map(paymentKey));
  return rows.filter((row) => !known.has(paymentKey(row)));
}

export function predictionKey(row: Pick<InsertPorraParams, 'round_id' | 'user_id'>) {
  return `${row.round_id}:${row.user_id}`;
}

export function comparePredictions(rows: InsertPorraParams[], stored: InsertPorraParams[]) {
  const byKey = new Map(stored.map((row) => [predictionKey(row), row]));
  return rows.flatMap((row) => {
    const expected = byKey.get(predictionKey(row));
    if (expected?.result === row.result && expected?.aciertos === row.aciertos) return [];
    return [{ row, expected }];
  });
}
