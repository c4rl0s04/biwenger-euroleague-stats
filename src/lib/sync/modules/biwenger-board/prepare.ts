import { normalizeRoundName } from '../../rounds';
import type { BiwengerBoardPage } from '../../../api/biwenger-board';
import type { InsertFinanceParams, InsertPorraParams } from '../../../db/mutations/market';

export function prepareBoardPayments(
  kind: 'roundFinished' | 'adminTransfer' | 'loan',
  content: any,
  date: string,
  resolveRound: (round: { id: number; name: string }) => number = (round) => round.id
): InsertFinanceParams[] {
  if (kind === 'roundFinished') {
    if (!Array.isArray(content.results)) return [];
    const label = 'Bonus ' + (content.round?.name || 'Unknown');
    const results: {
      description?: unknown;
      bonus: number;
      user: string | number | { id: string | number };
    }[] = content.results;
    return results
      .filter((result) => result.bonus > 0)
      .map((result) => ({
        user_id: String(typeof result.user === 'object' ? result.user.id : result.user),
        round_id: content.round?.id ? resolveRound(content.round) : null,
        date,
        type: 'round_bonus',
        amount: result.bonus,
        description:
          typeof result.description === 'string' && result.description.trim()
            ? label + ' — ' + result.description.trim()
            : label,
      }));
  }
  if (kind === 'adminTransfer') {
    if (!content.to || !content.amount) return [];
    return [
      {
        user_id: String(content.to.id || content.to),
        round_id: null,
        date,
        type: 'admin_bonus',
        amount: content.amount,
        description: content.text || 'Abono Administración',
      },
    ];
  }
  if (!Array.isArray(content)) throw new Error(`Invalid loan board content at ${date}`);
  const rows: InsertFinanceParams[] = [];
  for (const loan of content) {
    if (loan?.amount === 0) continue;
    if (
      !Number.isSafeInteger(loan?.amount) ||
      loan.amount <= 0 ||
      !Number.isSafeInteger(loan.player) ||
      loan.player <= 0 ||
      !Number.isSafeInteger(loan.from?.id) ||
      loan.from.id <= 0 ||
      !Number.isSafeInteger(loan.to?.id) ||
      loan.to.id <= 0 ||
      loan.from.id === loan.to.id
    )
      throw new Error(`Invalid loan fee at ${date} for player ${loan?.player ?? 'unknown'}`);
    for (const [userId, amount] of [
      [loan.from.id, loan.amount],
      [loan.to.id, -loan.amount],
    ]) {
      rows.push({
        user_id: String(userId),
        round_id: null,
        date,
        type: 'loan_fee',
        amount,
        description: `Loan fee for player #${loan.player}`,
      });
    }
  }
  return rows;
}

export function prepareBoardPredictions(
  content: any,
  resolveRound: (round: { id: number; name: string }) => number
): InsertPorraParams[] {
  const pool = content.pool;
  const round = pool?.round;
  if (!round?.id || !Array.isArray(pool.responses)) return [];
  const roundId = resolveRound(round);
  return pool.responses
    .filter((response: any) => Boolean(response.id))
    .map((response: any) => {
      const prediction = response.response ?? response.result ?? '';
      return {
        user_id: String(response.id),
        round_id: roundId,
        round_name: normalizeRoundName(round.name) || 'Unknown Round',
        result: Array.isArray(prediction)
          ? prediction.some((value) => value == null || !String(value).trim())
            ? ''
            : prediction.join('-')
          : String(prediction),
        aciertos: response.hits ?? response.points ?? null,
      };
    })
    .filter((row: InsertPorraParams) => row.result.trim().length > 0);
}

export function prepareBoardPage(page: BiwengerBoardPage, cutoff: Date) {
  if (!Array.isArray(page.data))
    throw new Error('Biwenger board page does not contain an event list.');
  const events = [];
  let reachedCutoff = false;
  for (const event of page.data) {
    if (
      !Number.isSafeInteger(event.date) ||
      event.date <= 0 ||
      !Number.isFinite(new Date(event.date * 1000).getTime())
    ) {
      throw new Error('Invalid Biwenger board event date.');
    }
    if (event.date * 1000 < cutoff.getTime()) {
      reachedCutoff = true;
      break;
    }
    events.push(event);
  }
  return { events, reachedCutoff, received: page.data.length };
}

export { interpretBoardTransfer } from '../../../api/biwenger-board-transfer';
