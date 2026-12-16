import { biwengerFetch } from '../../../api/biwenger-client';
import {
  squadEndpoint,
  readScheduledSnapshot,
  type ScheduledObservation,
  type ScheduledSnapshotScope,
} from '@/features/provider/server';

export interface BiwengerSquadsDependencies {
  fetchLeague?: () => Promise<unknown>;
  fetch: (endpoint: string) => Promise<unknown>;
}

export const defaultSquadsDependencies: BiwengerSquadsDependencies = { fetch: biwengerFetch };

export async function retrieveSquads(
  users: { id: string }[],
  dependencies: BiwengerSquadsDependencies,
  scope: ScheduledSnapshotScope
) {
  const squads: { userId: string; observation: ScheduledObservation }[] = [];
  for (const { id } of users) {
    try {
      squads.push({
        userId: id,
        observation: await readScheduledSnapshot(() => dependencies.fetch(squadEndpoint(id)), {
          ...scope,
          resource: 'squad',
          managerId: id,
        }),
      });
    } catch (cause) {
      throw new Error(`Failed to synchronize squad for user ${id}.`, { cause });
    }
  }
  return squads;
}
