import { parseScheduledSquad } from '@/features/provider/server';

export function prepareOwnership(received: { userId: string; payload: unknown }[]) {
  return received.map(({ userId, payload }) => {
    const squad = parseScheduledSquad(payload);
    if (!squad.success) throw new Error(`Failed to synchronize squad for user ${userId}.`);
    return { userId, playerIds: squad.data.data.players.map(({ id }) => id) };
  });
}
