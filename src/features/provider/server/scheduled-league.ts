import { z } from 'zod';
import { isSuccessfulScheduledSnapshot, type ScheduledSnapshotScope } from './scheduled-snapshot';

const managerId = z.union([z.int().positive(), z.string().regex(/^[1-9]\d*$/)]).transform(String);
const member = z.object({
  id: managerId,
  teamSize: z.int().nonnegative().optional().catch(undefined),
  name: z.string().refine((name) => name.trim().length > 0 && !name.includes('\0')),
  icon: z
    .string()
    .refine((icon) => !icon.includes('\0'))
    .nullish(),
});

const leagueStandings = z.object({
  data: z.object({
    id: managerId.optional(),
    users: z
      .array(z.object({ id: managerId }))
      .optional()
      .catch(undefined),
    standings: z.array(member).min(1),
  }),
});

export function parseScheduledLeague(
  payload: unknown,
  scope: ScheduledSnapshotScope,
  actor: string | undefined
) {
  if (!isSuccessfulScheduledSnapshot(payload, 'standings', scope))
    throw new Error('Biwenger returned empty or invalid league standings.');
  const league = leagueStandings.safeParse(payload);
  if (!league.success) throw new Error('Biwenger returned empty or invalid league standings.');
  const members = league.data.data.standings.map(({ id, name, icon }) => ({
    id,
    name,
    icon: icon?.trim() ? `https://cdn.biwenger.com/${icon}` : null,
  }));
  if (new Set(members.map(({ id }) => id)).size !== members.length) {
    throw new Error('Biwenger league standings contain duplicate member IDs.');
  }
  const { id, users, standings } = league.data.data;
  const ids = new Set(users?.map((user) => user.id));
  if (!actor || !id || id !== scope.leagueId) return { members, membership: null };
  const matches =
    ids.has(actor) &&
    ids.size === users?.length &&
    ids.size === members.length &&
    members.every((row) => ids.has(row.id));
  const membership = matches
    ? {
        seasonId: scope.seasonId,
        leagueId: id,
        actor,
        sizes: new Map(standings.map((row) => [row.id, row.teamSize])),
      }
    : null;
  return { members, membership };
}
