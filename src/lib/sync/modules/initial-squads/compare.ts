import type { InsertInitialSquadParams } from '../../../db/mutations/users';
import { sameInitialSquads } from '../../repositories/initial-squads';
import type { prepareInitialSquads } from './prepare';

export function compareInitialSquads(
  prepared: ReturnType<typeof prepareInitialSquads>,
  expected: InsertInitialSquadParams[],
  evidence: {
    start: string | null;
    inputHash: string;
    coverage: string | undefined;
    refreshed: boolean;
  }
) {
  const { inputHash, coverage, refreshed } = evidence;
  let reason: string | undefined;
  if (!evidence.start) reason = 'Missing season start date';
  else if (prepared.missingPrices) reason = 'Missing opening prices';
  else if (prepared.ambiguousManagers || prepared.unrecognizedOwners)
    reason = 'Ambiguous initial squad owners';
  else if (!refreshed && coverage !== inputHash)
    reason = 'Run bootstrap to verify ownership and full board coverage';

  return {
    reason,
    rows: prepared.rows,
    expected,
    inputHash,
    changed: !sameInitialSquads(expected, prepared.rows),
    record: refreshed && coverage !== inputHash,
  };
}
