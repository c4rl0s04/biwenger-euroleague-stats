import { z } from 'zod';
import type { UpsertLineupParams, UpsertUserRoundParams } from '../../../db/mutations/users';

const managerId = z.union([z.int().positive(), z.string().regex(/^[1-9]\d*$/)]);
const playerId = managerId.transform(Number).pipe(z.int32().positive());
const mode = z.union([z.string(), z.int32()]);
const managerRow = z.object({
  id: managerId,
  name: z.string().min(1),
  lineup: z
    .object({
      players: z.unknown().optional(),
      captain: z.unknown().optional(),
      points: z.int32().nullish(),
      count: z.boolean().optional(),
      type: mode.nullish(),
    })
    .nullish(),
});
const standings = z.array(z.object({ id: managerId }).passthrough());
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
  const invalid = new Map<string, string>();
  const groups = Map.groupBy(members.data, (member) => String(member.id));
  for (const [key, entries] of Array.from(groups)) {
    if (entries.length !== 1) {
      invalid.set(key, 'duplicate_manager');
      continue;
    }
    const member = managerRow.safeParse(entries[0]);
    if (!member.success) {
      invalid.set(key, member.error.issues[0]?.path.join('.') || 'invalid_manager');
      continue;
    }
    const { name, lineup } = member.data;
    const user = { id: key, name };
    if (!Array.isArray(lineup?.players)) continue;

    const players = slots.safeParse(lineup.players);
    if (!players.success) {
      invalid.set(key, 'invalid_slots');
      continue;
    }
    const present = players.data.filter(Boolean);
    if (new Set(present).size !== present.length) {
      invalid.set(key, 'duplicate_player');
      continue;
    }

    const captain = captainSlot.safeParse(lineup.captain);
    if (
      !captain.success ||
      (captain.data != null && !players.data.slice(0, 5).includes(captain.data))
    ) {
      invalid.set(key, 'invalid_captain');
      continue;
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
    const participated = lineup.count;
    const explicitEmpty = round.finalized && participated === false;
    const result: UpsertUserRoundParams | undefined =
      round.finalized && participated !== undefined && (lineup.points != null || explicitEmpty)
        ? {
            user_id: user.id,
            round_id: round.id,
            round_name: round.name,
            points: lineup.points ?? 0,
            participated,
            alineacion: lineup.type == null ? null : String(lineup.type),
          }
        : undefined;
    const partial = !explicitEmpty && rows.length < 5;
    snapshots.push({ user, rows, result, partial });
  }
  return {
    invalid,
    managerIds: Array.from(groups.keys()),
    fetchedManagers: groups.size,
    snapshots,
  };
}
