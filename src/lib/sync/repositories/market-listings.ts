import type { Pool } from 'pg';
import type { MarketListing } from '../../db/mutations/market-listings';

export async function readMarketSnapshot(
  db: Pick<Pool, 'query'>,
  seasonId: string,
  marketDate: string
): Promise<MarketListing[]> {
  const result = await db.query<MarketListing>(
    `SELECT player_id, price, seller_id FROM market_listings
     WHERE season_id = $1 AND listed_at = $2 ORDER BY player_id`,
    [seasonId, marketDate]
  );
  return result.rows;
}

export function sameMarketSnapshot(left: MarketListing[], right: MarketListing[]) {
  return (
    left.length === right.length &&
    left.every(
      (row, i) =>
        row.player_id === right[i].player_id &&
        row.price === right[i].price &&
        row.seller_id === right[i].seller_id
    )
  );
}
