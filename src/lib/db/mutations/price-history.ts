import type { Pool } from 'pg';
import type { DbClient } from './matches';
import { preparePlayerMutations } from './players';
import { inTransaction } from '../transaction';
import { readPriceHistoryState } from '../../sync/repositories/price-history';
import { fillBiwengerBiography } from './catalogue';
import type { comparePriceHistory } from '../../sync/modules/biwenger-price-history/compare';

import {
  priceHistoryBoundsKey,
  priceHistoryCheckpointKey,
  type HistoricalPrice,
  type PriceHistoryBounds,
  type PriceHistoryCounts,
} from '../../sync/price-history';
import type { PriceHistoryDb } from '../../sync/repositories/price-history';

export interface PriceHistoryMutations {
  invalidateCheckpoints(seasonId: string, playerIds: number[]): Promise<void>;
  reconcile(
    seasonId: string,
    playerId: number,
    prices: HistoricalPrice[],
    bounds: PriceHistoryBounds,
    checkedAt: string
  ): Promise<PriceHistoryCounts>;
}

export function createPriceHistoryMutations(db: PriceHistoryDb): PriceHistoryMutations {
  return {
    async invalidateCheckpoints(seasonId, playerIds) {
      if (!playerIds.length) return;
      await db.query('DELETE FROM sync_meta WHERE key = ANY($1::text[])', [
        playerIds.map((id) => priceHistoryCheckpointKey(seasonId, id)),
      ]);
    },
    async reconcile(seasonId, playerId, prices, bounds, checkedAt) {
      // One atomic statement: a failed price write cannot leave a successful checkpoint.
      // Counts use the pre-write snapshot; unchanged rows are not updated and absent dates survive.
      const result = await db.query<PriceHistoryCounts>(
        `WITH incoming AS MATERIALIZED (
           SELECT date, price FROM unnest($3::date[], $4::integer[]) AS p(date, price)
         ), counts AS MATERIALIZED (
           SELECT COUNT(*) FILTER (WHERE mv.date IS NULL)::int AS inserted,
             COUNT(*) FILTER (WHERE mv.date IS NOT NULL AND mv.price IS DISTINCT FROM i.price)::int AS corrected,
             COUNT(*) FILTER (WHERE mv.date IS NOT NULL AND mv.price IS NOT DISTINCT FROM i.price)::int AS unchanged
           FROM incoming i LEFT JOIN market_values mv
             ON mv.season_id = $1 AND mv.player_id = $2 AND mv.date = i.date
         ), written AS (
           INSERT INTO market_values (season_id, player_id, date, price)
           SELECT $1, $2, date, price FROM incoming
           ON CONFLICT (season_id, player_id, date) DO UPDATE SET price = EXCLUDED.price
           WHERE market_values.price IS DISTINCT FROM EXCLUDED.price
           RETURNING 1
         ), checkpoint AS (
           INSERT INTO sync_meta (key, value, updated_at)
           SELECT $5, $6, $7 FROM (SELECT COUNT(*) FROM written) w
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at
           RETURNING key
         ) SELECT counts.* FROM counts CROSS JOIN checkpoint`,
        [
          seasonId,
          playerId,
          prices.map((price) => price.date),
          prices.map((price) => price.price),
          priceHistoryCheckpointKey(seasonId, playerId),
          priceHistoryBoundsKey(bounds),
          checkedAt,
        ]
      );
      return result.rows[0];
    },
  };
}

type PriceProposal = ReturnType<typeof comparePriceHistory>;

export async function applyPriceHistoryWith(
  db: DbClient,
  seasonId: string,
  proposal: PriceProposal,
  mutations: PriceHistoryMutations,
  changesOnly = false
) {
  const biographyUpdated = proposal.biography
    ? await fillBiwengerBiography(preparePlayerMutations(db, { seasonId }), proposal.biography)
    : false;
  const prices = changesOnly ? proposal.changes : proposal.prices;
  const result = await mutations.reconcile(
    seasonId,
    proposal.playerId,
    prices,
    proposal.bounds,
    proposal.checkedAt
  );
  return {
    ...result,
    biographyUpdated,
    unchanged: result.unchanged + proposal.prices.length - prices.length,
  };
}

export function applyPriceHistory(db: Pool, seasonId: string, proposal: PriceProposal) {
  return inTransaction(db, async (client) => {
    await client.query('LOCK TABLE seasons, player_seasons IN SHARE MODE');
    await client.query('LOCK TABLE market_values, sync_meta IN SHARE ROW EXCLUSIVE MODE');
    const dates = proposal.prices.map(({ date }) => date);
    const current = await readPriceHistoryState(client, seasonId, proposal.playerId, dates);
    if (
      !current ||
      JSON.stringify(current.bounds) !== JSON.stringify(proposal.bounds) ||
      JSON.stringify(current) !== JSON.stringify(proposal.expected)
    )
      return null;
    return applyPriceHistoryWith(
      client,
      seasonId,
      proposal,
      createPriceHistoryMutations(client),
      true
    );
  });
}
