import type { Pool } from 'pg';
import { euroleagueSeasonYear } from '../../../api/euroleague/normalization';
import { prepareOfficialMappingMutations } from '../../../db/mutations/official/mappings';
import type { SyncManager } from '../../manager';
import { preparePlayerReconciliation } from './mappings';
import { applyMasterData } from './apply';
import { compareMasterData, readMasterDataState } from './compare';
import { prepareMasterData } from './prepare';
import { retrieveMasterData } from './retrieve';

export async function syncOfficialMasterData(manager: SyncManager) {
  const { db, season, euroleague } = manager.context;
  if (!season?.euroleagueCode) throw new Error('EUROLEAGUE_SEASON_CODE is required.');
  if (!db) throw new Error('The sync database was not initialized.');
  const seasonId = season.seasonId;
  const seasonYear = euroleagueSeasonYear(season.euroleagueCode, seasonId);
  const received = await manager.phase('retrieve', () =>
    retrieveMasterData(euroleague, seasonYear)
  );
  const prepared = await manager.phase('prepare', () =>
    prepareMasterData(received, seasonId, seasonYear)
  );
  manager.context.officialSchedule = prepared.schedule;

  const mappings = prepareOfficialMappingMutations(db, seasonId);
  const plan = await manager.phase('compare', async () =>
    compareMasterData(prepared, await readMasterDataState(mappings))
  );
  const preview = manager.previewPlayerMappings;
  const applied =
    !preview &&
    (await manager.phase('apply', () => applyMasterData(db as Pool, seasonId, prepared, plan)));
  if (preview) {
    for (const { providerCode, playerId, teamCode, name, method, reason } of plan.players
      .decisions) {
      manager.log(
        `${providerCode} ${name} [${teamCode ?? 'no team'}]: ${playerId ?? 'pending'} (${playerId === null ? reason : method})`
      );
    }
  }
  for (const issue of [...plan.teams.issues, ...plan.players.issues]) {
    const suggestion = issue.suggestion
      ? `; suggestion only: ${issue.suggestion.name} (${issue.suggestion.score.toFixed(2)})`
      : '';
    manager.warn(
      `${issue.kind} review required: ${issue.providerName} (${issue.providerCode})${issue.reason ? `: ${issue.reason}` : ''}${suggestion}`
    );
  }
  return {
    status:
      !preview && !applied
        ? ('conflict' as const)
        : plan.pendingPlayers
          ? ('pending' as const)
          : preview
            ? ('completed' as const)
            : ('updated' as const),
    schedule: prepared.schedule.length,
    standings: prepared.standings.length,
    profiles: prepared.profiles.length,
    mappedTeams: plan.teams.mapped,
    mappedPlayers: plan.players.mapped,
    pendingPlayers: plan.pendingPlayers,
    issues: plan.teams.issues.length + plan.pendingPlayers,
  };
}

export async function run(manager: SyncManager) {
  const result = await syncOfficialMasterData(manager);
  return {
    summary: manager.previewPlayerMappings
      ? `Previewed official player mappings without writes; ${result.issues} candidates need review.`
      : result.status === 'conflict'
        ? 'Master data retained because a prerequisite changed. Compare again.'
        : `Imported official master data; ${result.issues} mappings need review.`,
    status: result.status === 'completed' ? undefined : result.status,
    counts: {
      games: result.schedule,
      standings: result.standings,
      profiles: result.profiles,
      mappedTeams: result.mappedTeams,
      mappedPlayers: result.mappedPlayers,
      pendingPlayers: result.pendingPlayers,
    },
  };
}

export async function planGamePlayerIdentities(
  reads: Pick<
    ReturnType<typeof prepareOfficialMappingMutations>,
    'getFantasyPlayers' | 'getPlayerMappings'
  >,
  players: Parameters<typeof preparePlayerReconciliation>[2]
) {
  const [fantasy, existing] = await Promise.all([
    reads.getFantasyPlayers(),
    reads.getPlayerMappings(),
  ]);
  const known = new Set(existing.map((row) => row.provider_player_code));
  const plan = preparePlayerReconciliation(fantasy, existing, players);
  const updated = new Set(
    plan.decisions
      .filter(({ playerId }) => playerId !== null)
      .map(({ providerCode }) => providerCode)
  );
  return {
    ...plan,
    writes: plan.writes.filter(
      ({ providerPlayerCode }) => updated.has(providerPlayerCode) || !known.has(providerPlayerCode)
    ),
  };
}

export async function applyGamePlayerIdentities(
  writer: Pick<ReturnType<typeof prepareOfficialMappingMutations>, 'upsertPlayerMapping'>,
  plan: Awaited<ReturnType<typeof planGamePlayerIdentities>>
) {
  for (const row of plan.writes) await writer.upsertPlayerMapping(row, true);
}
