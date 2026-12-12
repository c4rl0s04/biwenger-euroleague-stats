import type { Pool } from 'pg';
import { replaceLineupSnapshot } from '../../../db/mutations/lineups';
import type { compareLineups } from './compare';

export function applyLineupProposal(
  pool: Pool,
  seasonId: string,
  roundId: number,
  proposal: ReturnType<typeof compareLineups>[number],
  replace: (
    ...args: Parameters<typeof replaceLineupSnapshot>
  ) => Promise<boolean | void> = replaceLineupSnapshot
) {
  return replace(
    pool,
    seasonId,
    proposal.user.id,
    roundId,
    proposal.rows,
    proposal.result,
    proposal.user,
    proposal.expected
  );
}
