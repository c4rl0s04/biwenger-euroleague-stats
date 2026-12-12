import { z } from 'zod';

const squadResponse = z.object({
  data: z.object({ players: z.array(z.object({ id: z.int32().positive() })) }),
});

export function prepareOwnership(received: { userId: string; payload: unknown }[]) {
  const ownership = new Map<number, string>();
  for (const { userId, payload } of received) {
    const squad = squadResponse.safeParse(payload);
    if (!squad.success) throw new Error(`Failed to synchronize squad for user ${userId}.`);
    for (const { id } of squad.data.data.players) {
      const owner = ownership.get(id);
      if (owner !== undefined && owner !== userId) {
        throw new Error(`Failed to synchronize squad for user ${userId}.`, {
          cause: new Error('Biwenger returned the same player in multiple squads.'),
        });
      }
      ownership.set(id, userId);
    }
  }
  return Array.from(ownership, ([player_id, owner_id]) => ({ player_id, owner_id })).sort(
    (a, b) => a.player_id - b.player_id
  );
}
