import { z } from 'zod';
import type { ScheduledSnapshotScope } from './scheduled-snapshot';

export type SnapshotRequest = ScheduledSnapshotScope &
  (
    | { resource: 'standings' }
    | { resource: 'squad'; managerId: string }
    | { resource: 'market'; marketDate: string }
  );

export interface ScheduledObservation {
  payload: unknown;
  verifiedScope?: SnapshotRequest;
}

// No scheduled endpoint currently guarantees a complete traversal.
// Only a trusted reader can supply evidence, never a flag copied from the body.
export async function readScheduledSnapshot(
  read: () => Promise<unknown>,
  _request: SnapshotRequest
): Promise<ScheduledObservation> {
  return { payload: await read() };
}

const signals = z.object({
  hidden: z.literal(false).optional(),
  restricted: z.literal(false).optional(),
  nextCursor: z.null().optional(),
  // These readers do not traverse pages. A pagination envelope needs an explicit contract.
  pagination: z.null().optional(),
  cycleId: z.union([z.string(), z.int()]).transform(String).optional(),
  partial: z.literal(false).optional(),
  private: z.literal(false).optional(),
  complete: z.literal(true).optional(),
  hasMore: z.literal(false).optional(),
  next: z.null().optional(),
  marketDate: z.string().optional(),
});

export function snapshotCoverage(
  { payload, verifiedScope }: ScheduledObservation,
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
  if (
    request.resource === 'market' &&
    parsed.data.cycleId !== undefined &&
    parsed.data.data.cycleId !== undefined &&
    parsed.data.cycleId !== parsed.data.data.cycleId
  )
    return 'incompatible';
  if (!verifiedScope) return 'unknown';
  if (
    !request.leagueId ||
    request.leagueId !== verifiedScope.leagueId ||
    request.seasonId !== verifiedScope.seasonId ||
    request.resource !== verifiedScope.resource ||
    (request.resource === 'squad' &&
      (verifiedScope.resource !== 'squad' || request.managerId !== verifiedScope.managerId)) ||
    (request.resource === 'market' &&
      (verifiedScope.resource !== 'market' || request.marketDate !== verifiedScope.marketDate))
  )
    return 'incompatible';
  return 'complete';
}
