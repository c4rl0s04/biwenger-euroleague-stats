import type { Pool } from 'pg';
import { euroleagueSeasonYear } from '../../../api/euroleague/normalization';
import type { SyncManager } from '../../manager';
import { readOfficialSchedule } from '../../repositories/official-calendar';
import { applyPostseason } from './apply';
import { comparePostseasonSchedule } from './compare';
import { preparePostseasonSchedule, preparePostseasonScore } from './prepare';
import { retrievePostseasonReport, retrievePostseasonSchedule } from './retrieve';

export async function syncOfficialPostseason(manager: SyncManager) {
  const seasonCode = manager.context.season?.euroleagueCode;
  if (!seasonCode) throw new Error('EUROLEAGUE_SEASON_CODE is required.');
  const seasonId = manager.context.season?.seasonId || manager.context.seasonId;
  const { db, euroleague: provider } = manager.context;
  if (!seasonId || !db || 'release' in db) throw new Error('The writable season was not resolved.');
  const pool = db as Pool;
  const seasonYear = euroleagueSeasonYear(seasonCode, seasonId);
  const schedule = await manager.phase('retrieve', () =>
    retrievePostseasonSchedule(provider, seasonYear, manager.context.officialSchedule)
  );
  const prepared = await manager.phase('prepare', () =>
    preparePostseasonSchedule(schedule, seasonYear)
  );
  const proposal = await manager.phase('compare', async () =>
    comparePostseasonSchedule(prepared, await readOfficialSchedule(pool, seasonId))
  );
  const scores: NonNullable<ReturnType<typeof preparePostseasonScore>>[] = [];
  let unavailable = 0;
  for (const game of proposal.pending) {
    const report = await manager.phase(
      'retrieve',
      () => retrievePostseasonReport(provider, seasonYear, game.gameCode),
      game.gameCode
    );
    const score = await manager.phase(
      'prepare',
      () => preparePostseasonScore(report, game),
      game.gameCode
    );
    if (score) scores.push(score);
    else unavailable++;
  }
  manager.countProposed('scheduleGames', proposal.writes.length);
  manager.countProposed('postseasonScores', scores.length);
  const applied =
    proposal.writes.length || scores.length
      ? await manager.phase('apply', () => applyPostseason(pool, seasonId, proposal, scores))
      : { changed: 0, scored: 0 };
  if (applied?.changed) manager.countCommitted('scheduleGames', applied.changed);
  if (applied?.scored) manager.countCommitted('postseasonScores', applied.scored);
  return {
    games: schedule.length,
    ...proposal.phases,
    unavailable,
    changed: applied?.changed ?? 0,
    scored: applied?.scored ?? 0,
    conflicts: applied ? 0 : 1,
  };
}
