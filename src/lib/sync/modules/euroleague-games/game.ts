import { checksumPayload } from './checksum';
import { euroleagueSeasonYear } from '../../../api/euroleague/normalization';
import { prepareOfficialGameMutations } from '../../../db/mutations/official/game-data';
import { prepareOfficialMappingMutations } from '../../../db/mutations/official/mappings';
import type { SyncManager } from '../../manager';
import { applyGamePlayerIdentities, planGamePlayerIdentities } from '../euroleague-master-data';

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
  const [report, metadata, boxscore, playByPlay, shots] = await manager.phase(
    'retrieve',
    () =>
      Promise.all([
        provider.getGameReport(seasonYear, gameCode),
        provider.getGameMetadata(seasonYear, gameCode),
        provider.getPlayerBoxScore(seasonYear, gameCode),
        provider.getPlayByPlay(seasonYear, gameCode),
        provider.getShots(seasonYear, gameCode),
      ]),
    gameCode
  );

  // A future game can validly return 404/empty data. Keep its schedule row untouched.
  if (!report && !metadata && boxscore.length === 0) {
    manager.log(`Game ${gameCode}: official details not available yet`);
    return { status: 'not_available_yet' as const };
  }

  const { finalized, checksum } = await manager.phase(
    'prepare',
    () => ({
      finalized: Boolean(report?.isPlayed && !metadata?.isLive && boxscore.length > 0),
      checksum:
        playByPlay === null || shots === null
          ? null
          : checksumPayload({ report, metadata, boxscore, playByPlay, shots }),
    }),
    gameCode
  );
  // Game feeds can attempt codes and full names. Surnames require the season catalogue.
  const mapping = await manager.phase(
    'compare',
    () => planGamePlayerIdentities(mappingMutations, boxscore),
    gameCode
  );
  if (mapping.writes.length) {
    await manager.phase(
      'apply',
      () => applyGamePlayerIdentities(mappingMutations, mapping),
      gameCode
    );
    manager.countCommitted('identityMappings', mapping.writes.length);
  }
  if (finalized && checksum !== null && !options.force && options.existingChecksum === checksum) {
    const hasUnpersisted = await manager.phase(
      'compare',
      () =>
        gameMutations.hasUnpersistedMappedPlayers(
          roundId,
          boxscore.map((p) => p.playerCode)
        ),
      gameCode
    );
    if (!hasUnpersisted) {
      manager.log(`Game ${gameCode}: final checksum unchanged`);
      return { status: 'unchanged' as const, finalized: true, checksum };
    }
    manager.log(
      `Game ${gameCode}: final checksum matches but newly mapped player stats require persistence`
    );
  }
  const outcome = await manager.phase(
    'apply',
    () =>
      gameMutations.persistGameData({
        gameCode,
        roundId,
        report,
        metadata,
        boxscore,
        playByPlay,
        shots,
        checksum,
        finalized,
        expectedChecksum: options.existingChecksum,
      }),
    gameCode
  );
  if (outcome === 'conflict') return { status: 'conflict' as const, finalized, checksum };
  manager.countCommitted('games');
  await gameMutations.materializeRoundStats(roundId);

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
