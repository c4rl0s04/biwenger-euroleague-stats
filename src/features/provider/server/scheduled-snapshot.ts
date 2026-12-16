import { z } from 'zod';

const identifier = z.union([z.string().min(1), z.int().positive()]).transform(String);
const reference = z.union([identifier, z.object({ id: identifier }).transform(({ id }) => id)]);
const metadata = z.object({
  id: z.unknown().optional(),
  leagueId: identifier.optional(),
  league: reference.optional(),
  seasonId: identifier.optional(),
  season: reference.optional(),
});
const envelope = metadata.extend({
  success: z.literal(true).optional(),
  status: z.literal(200).optional(),
  error: z.null().optional(),
  data: metadata,
});

export interface ScheduledSnapshotScope {
  leagueId: string | undefined;
  seasonId: string;
}

export function isSuccessfulScheduledSnapshot(
  payload: unknown,
  resource: 'standings' | 'market' | 'squad',
  scope: ScheduledSnapshotScope
): boolean {
  const result = envelope.safeParse(payload);
  if (!result.success) return false;

  // A league response identifies the league with id. A market response does not.
  return [result.data, result.data.data].every(({ id, leagueId, league, seasonId, season }) => {
    if (resource === 'standings' && id !== undefined) {
      const parsed = identifier.safeParse(id);
      if (!parsed.success || parsed.data !== scope.leagueId) return false;
    }
    return (
      [leagueId, league].every((value) => value === undefined || value === scope.leagueId) &&
      [seasonId, season].every((value) => value === undefined || value === scope.seasonId)
    );
  });
}
