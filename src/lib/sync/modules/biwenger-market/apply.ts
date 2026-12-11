import type { Pool } from 'pg';
import { applyMarketSnapshot } from '../../../db/mutations/market-listings';
import type { compareMarketSnapshot } from './compare';

export function applyMarketProposal(
  db: Pool,
  seasonId: string,
  proposal: ReturnType<typeof compareMarketSnapshot>
) {
  return applyMarketSnapshot(
    db,
    seasonId,
    proposal.marketDate,
    proposal.expected,
    proposal.listings
  );
}
