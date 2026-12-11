import type {
  OfficialGameDataInput,
  prepareOfficialGameMutations,
} from '../../../db/mutations/official/game-data';
import { prepareOfficialMappingMutations } from '../../../db/mutations/official/mappings';
import {
  applyGamePlayerIdentities,
  planGamePlayerIdentities,
  readGamePlayerIdentityState,
} from '../euroleague-master-data';

export function applyOfficialGame(
  seasonId: string,
  writer: Pick<ReturnType<typeof prepareOfficialGameMutations>, 'persistGameData'>,
  input: OfficialGameDataInput,
  mapping: Awaited<ReturnType<typeof planGamePlayerIdentities>>
) {
  return writer.persistGameData(input, async (client) => {
    if (input.boxscore.length === 0) return true;
    const operations = prepareOfficialMappingMutations(client, seasonId);
    const current = await readGamePlayerIdentityState(operations);
    const refreshed = planGamePlayerIdentities(current, input.boxscore);
    if (
      JSON.stringify(refreshed.writes) !== JSON.stringify(mapping.writes) ||
      JSON.stringify(refreshed.decisions) !== JSON.stringify(mapping.decisions)
    )
      return false;
    await applyGamePlayerIdentities(operations, mapping);
    return true;
  });
}
