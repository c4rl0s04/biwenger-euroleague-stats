import { biwengerFetch } from '../../../api/biwenger-client';
import { CONFIG } from '../../../config';

export interface BiwengerSquadsDependencies {
  fetch: (endpoint: string) => Promise<unknown>;
}

export const defaultSquadsDependencies: BiwengerSquadsDependencies = { fetch: biwengerFetch };

export async function retrieveSquads(
  users: { id: string }[],
  dependencies: BiwengerSquadsDependencies
) {
  const squads: { userId: string; payload: unknown }[] = [];
  for (const { id } of users) {
    try {
      squads.push({
        userId: id,
        payload: await dependencies.fetch(CONFIG.ENDPOINTS.BIWENGER.USER_PLAYERS(id)),
      });
    } catch (cause) {
      throw new Error(`Failed to synchronize squad for user ${id}.`, { cause });
    }
  }
  return squads;
}
