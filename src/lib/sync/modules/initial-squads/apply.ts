import type { Pool } from 'pg';
import { replaceInitialSquads } from '../../../db/mutations/initial-squads';
import type { compareInitialSquads } from './compare';

export function applyInitialSquads(
  db: Pool,
  seasonId: string,
  proposal: ReturnType<typeof compareInitialSquads>
) {
  return replaceInitialSquads(db, seasonId, proposal.rows, proposal.expected, proposal);
}
