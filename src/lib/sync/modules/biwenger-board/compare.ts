import type { InsertBidParams } from '../../../db/mutations/market';
import { normalizeRoundName } from '../../rounds';
import type { InsertFinanceParams, InsertPorraParams } from '../../../db/mutations/market';

function paymentKey({ user_id, round_id, date, type, amount, description }: InsertFinanceParams) {
  // The provider localizes bonus descriptions and labels replays separately.
  const label =
    type === 'round_bonus' && round_id != null && description?.startsWith('Bonus ')
      ? 'Bonus ' + normalizeRoundName(description.slice(6)).replace(/\s+/g, ' ')
      : description;
  return JSON.stringify([user_id, round_id, date, type, amount, label]);
}

export function comparePayments(rows: InsertFinanceParams[], stored: InsertFinanceParams[]) {
  const known = new Set(stored.map(paymentKey));
  return rows.filter((row) => {
    const key = paymentKey(row);
    if (known.has(key)) return false;
    known.add(key);
    return true;
  });
}

export function predictionKey(row: Pick<InsertPorraParams, 'round_id' | 'user_id'>) {
  return `${row.round_id}:${row.user_id}`;
}

export function comparePredictions(rows: InsertPorraParams[], stored: InsertPorraParams[]) {
  const byKey = new Map(stored.map((row) => [predictionKey(row), row]));
  return rows.flatMap((row) => {
    const expected = byKey.get(predictionKey(row));
    if (expected?.aciertos != null && row.aciertos == null) return [];
    if (expected?.result === row.result && expected?.aciertos === row.aciertos) return [];
    return [{ row, expected }];
  });
}

export type PredictionEvent = { date: number; row: InsertPorraParams };

export function latestPredictions(events: PredictionEvent[]) {
  const rows: InsertPorraParams[] = [];
  let ambiguous = 0;
  for (const group of Array.from(Map.groupBy(events, (e) => predictionKey(e.row)).values())) {
    const latest = Math.max(...group.map((e) => e.date));
    const candidates = group.filter((e) => e.date === latest).map((e) => e.row);
    const first = candidates[0];
    if (candidates.some((row) => row.result !== first.result || row.aciertos !== first.aciertos))
      ambiguous++;
    else rows.push(first);
  }
  return { rows, ambiguous };
}

type Bid = Omit<InsertBidParams, 'transfer_id'>;

export function missingBids(
  incoming: Bid[],
  saved: { bidder_id: string | null; amount: number | null }[]
) {
  const amounts = new Map<string, number>();
  const additions: Bid[] = [];
  for (const bid of saved) {
    if (!bid.bidder_id || bid.amount == null || amounts.has(bid.bidder_id)) return null;
    amounts.set(bid.bidder_id, bid.amount);
  }
  for (const bid of incoming) {
    const id = bid.bidder_id;
    if (
      !id?.trim() ||
      id === '[object Object]' ||
      !Number.isSafeInteger(bid.amount) ||
      bid.amount <= 0 ||
      bid.amount > 2147483647
    )
      return null;
    if (amounts.has(id)) {
      if (amounts.get(id) !== bid.amount) return null;
      continue;
    }
    amounts.set(id, bid.amount);
    additions.push(bid);
  }
  return additions;
}
