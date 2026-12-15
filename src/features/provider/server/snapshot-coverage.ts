import { z } from 'zod';
import type { ScheduledSnapshotScope } from './scheduled-snapshot';

type SnapshotRequest = ScheduledSnapshotScope &
  ({ resource: 'standings' } | { resource: 'market'; marketDate: string });

interface Observation {
  payload: unknown;
  verifiedScope?: SnapshotRequest;
}

// Neither scheduled endpoint currently guarantees a complete traversal.
// Only a trusted reader can supply evidence, never a flag copied from the body.
export async function readScheduledSnapshot(
  read: () => Promise<unknown>,
  _request: SnapshotRequest
): Promise<Observation> {
  return { payload: await read() };
}

const signals = z.object({
  partial: z.literal(false).optional(),
  private: z.literal(false).optional(),
  complete: z.literal(true).optional(),
  hasMore: z.literal(false).optional(),
  next: z.null().optional(),
  marketDate: z.string().optional(),
});

export function snapshotCoverage(
  { payload, verifiedScope }: Observation,
  request: SnapshotRequest
): 'unknown' | 'complete' | 'incompatible' {
  const parsed = signals.extend({ data: signals }).safeParse(payload);
  if (!parsed.success) return 'incompatible';
  if (
    request.resource === 'market' &&
    [parsed.data, parsed.data.data].some(
      (row) => row.marketDate !== undefined && row.marketDate !== request.marketDate
    )
  )
    return 'incompatible';
  if (!verifiedScope) return 'unknown';
  if (
    !request.leagueId ||
    request.leagueId !== verifiedScope.leagueId ||
    request.seasonId !== verifiedScope.seasonId ||
    request.resource !== verifiedScope.resource ||
    (request.resource === 'market' &&
      (verifiedScope.resource !== 'market' || request.marketDate !== verifiedScope.marketDate))
  )
    return 'incompatible';
  return 'complete';
}
