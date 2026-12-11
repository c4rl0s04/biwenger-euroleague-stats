import { applyOfficialGame } from './apply';
import { canSkipGame } from './compare';
import { prepareGame } from './prepare';
import { retrieveGame } from './retrieve';
import { euroleagueSeasonYear } from '../../../api/euroleague/normalization';
import { prepareOfficialGameMutations } from '../../../db/mutations/official/game-data';
import { prepareOfficialMappingMutations } from '../../../db/mutations/official/mappings';
import type { SyncManager } from '../../manager';
import { readGamePlayerIdentityState, planGamePlayerIdentities } from '../euroleague-master-data';

export async function runGame(
  manager: SyncManager,
  gameCode: number,
  roundId: number,
  _roundName: string,
  options: {
    force?: boolean;
    existingChecksum?: string | null;
    gameMutations?: ReturnType<typeof prepareOfficialGameMutations>;
    mappingMutations?: ReturnType<typeof prepareOfficialMappingMutations>;
  } = {}
) {
  const seasonCode = manager.context.season?.euroleagueCode;
  if (!seasonCode) throw new Error('EUROLEAGUE_SEASON_CODE is required.');
  const seasonId = manager.context.season?.seasonId || manager.context.seasonId;
  if (!seasonId) throw new Error('The writable season was not resolved.');
  const seasonYear = euroleagueSeasonYear(seasonCode, seasonId);
  const provider = manager.context.euroleague;
  const gameMutations =
    options.gameMutations || prepareOfficialGameMutations(manager.context.db as any, seasonId);
  const mappingMutations =
    options.mappingMutations ||
    prepareOfficialMappingMutations(manager.context.db as any, seasonId);

  manager.log(`Syncing official game ${gameCode}`);
  const received = await manager.phase(
    'retrieve',
    () => retrieveGame(provider, seasonYear, gameCode),
    gameCode
  );
  const prepared = await manager.phase('prepare', () => prepareGame(received), gameCode);
  if (!prepared) {
    manager.log(`Game ${gameCode}: official details not available yet`);
    return { status: 'not_available_yet' as const };
  }
  const { finalized, checksum, boxscore, playByPlay, shots } = prepared;
  const input = { ...prepared, gameCode, roundId, expectedChecksum: options.existingChecksum };
  // Game feeds can attempt codes and full names. Surnames require the season catalogue.
  const proposal = await manager.phase(
    'compare',
    async () => {
      const mapping = planGamePlayerIdentities(
        await readGamePlayerIdentityState(mappingMutations),
        boxscore
      );
      const replay =
        finalized && checksum !== null && options.existingChecksum === checksum && !options.force;
      const unpersisted =
        replay &&
        (await gameMutations.hasUnpersistedMappedPlayers(
          roundId,
          boxscore.map((p) => p.playerCode)
        ));
      return { mapping, skip: canSkipGame(input, Boolean(options.force), mapping, unpersisted) };
    },
    gameCode
  );
  if (proposal.skip) {
    manager.log(`Game ${gameCode}: final checksum unchanged`);
    return { status: 'unchanged' as const, finalized, checksum };
  }
  const { mapping } = proposal;
  manager.countProposed('games', 1);
  manager.countProposed('identityMappings', mapping.writes.length);
  const outcome = await manager.phase(
    'apply',
    () => applyOfficialGame(seasonId, gameMutations, input, mapping),
    gameCode
  );
  if (outcome === 'conflict') return { status: 'conflict' as const, finalized, checksum };
  manager.countCommitted('games', 1, gameCode);
  if (mapping.writes.length)
    manager.countCommitted('identityMappings', mapping.writes.length, gameCode);

  manager.log(
    `Game ${gameCode}: ${boxscore.length} boxscore rows, ${playByPlay?.length ?? 'unavailable'} plays, ${shots?.length ?? 'unavailable'} shots, ${mapping.issues.length} pending mappings`
  );
  return {
    status: 'updated' as const,
    finalized,
    checksum,
    matched: mapping.mapped,
    unmatched: mapping.issues.length,
    forced: Boolean(options.force),
  };
}
