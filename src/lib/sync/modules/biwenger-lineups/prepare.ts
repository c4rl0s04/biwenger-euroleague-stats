import { z } from 'zod';
import type { UpsertLineupParams, UpsertUserRoundParams } from '../../../db/mutations/users';

const managerId = z.union([z.int().positive(), z.string().regex(/^[1-9]\d*$/)]);
const playerId = managerId.transform(Number).pipe(z.int32().positive());
const mode = z.union([z.string(), z.int32()]);
const participationCount = z.union([z.int32().nonnegative(), z.boolean().transform(Number)]);
const managerRow = z.object({
  id: managerId,
  name: z.string().min(1),
  lineup: z
    .object({
      players: z.unknown().optional(),
      captain: z.unknown().optional(),
      points: z.int32().nullish(),
      count: participationCount.nullish(),
      type: mode.nullish(),
    })
    .nullish(),
});
const standings = z.array(managerRow);
const source = z.object({
  data: z.object({
    round: z.object({ standings: z.unknown().optional() }).nullish(),
    league: z.object({ standings: z.unknown().optional() }).nullish(),
  }),
});
const slots = z.array(z.union([z.literal(null), z.literal(0), playerId])).max(10);
const captainSlot = z
  .union([playerId, z.object({ id: playerId }).transform(({ id }) => id)])
  .nullish();

export function prepareLineups(
  raw: unknown,
  round: { id: number; name: string; finalized: boolean }
) {
  const data = source.safeParse(raw);
  if (!data.success) throw new Error(`Round ${round.id} returned no usable standings.`);
  const members = standings.safeParse(
    data.data.data.round?.standings ?? data.data.data.league?.standings
  );
  if (!members.success)
    throw new Error(
      `Round ${round.id} returned invalid standings at ${members.error.issues[0]?.path.join('.') || 'standings'}; existing snapshots retained.`
    );

  const snapshots = [];
  const seen = new Set<string>();
  for (const { id, name, lineup } of members.data) {
    const user = { id: String(id), name };
    if (seen.has(user.id)) throw new Error(`Duplicate manager ${user.id} in round ${round.id}.`);
    seen.add(user.id);
    if (!Array.isArray(lineup?.players)) continue;

    const players = slots.safeParse(lineup.players);
    if (!players.success) throw new Error(`Invalid lineup snapshot for manager ${id}; retained.`);
    const present = players.data.filter(Boolean);
    if (new Set(present).size !== present.length)
      throw new Error(`Invalid lineup snapshot for manager ${id}; retained.`);

    const captain = captainSlot.safeParse(lineup.captain);
    if (
      !captain.success ||
      (captain.data != null && !players.data.slice(0, 5).includes(captain.data))
    ) {
      throw new Error(`Invalid captain in round snapshot for manager ${id}.`);
    }

    const rows: UpsertLineupParams[] = players.data.flatMap((id, index) =>
      id
        ? [
            {
              user_id: user.id,
              round_id: round.id,
              round_name: round.name,
              player_id: id,
              is_captain: id === captain.data,
              role: index < 5 ? 'titular' : index === 5 ? '6th_man' : 'suplente',
            },
          ]
        : []
    );
    const result: UpsertUserRoundParams | undefined =
      round.finalized && (lineup.points != null || lineup.count === 0)
        ? {
            user_id: user.id,
            round_id: round.id,
            round_name: round.name,
            points: lineup.points ?? 0,
            participated: Boolean(lineup.count),
            alineacion: lineup.type == null ? null : String(lineup.type),
          }
        : undefined;
    const explicitEmpty = round.finalized && lineup.count === 0;
    const partial = !explicitEmpty && (rows.length === 0 || players.data.length < 5);
    snapshots.push({ user, rows, result, partial });
  }
  return { fetchedManagers: members.data.length, snapshots };
}
