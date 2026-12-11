import type { Pool } from 'pg';
import { prepareOfficialCalendarMutations } from './calendar';
import { inTransaction } from '../../transaction';
import { readOfficialSchedule } from '../../../sync/repositories/official-calendar';
import type { comparePostseasonSchedule } from '../../../sync/modules/euroleague-postseason/compare';
import type { preparePostseasonScore } from '../../../sync/modules/euroleague-postseason/prepare';

type Score = NonNullable<ReturnType<typeof preparePostseasonScore>>;
type ScheduleProposal = ReturnType<typeof comparePostseasonSchedule>;

export async function writePostseason(
  writer: ReturnType<typeof prepareOfficialCalendarMutations>,
  writes: ScheduleProposal['writes'],
  scores: Score[]
) {
  let changed = 0;
  let scored = 0;
  for (const { game, phase } of writes) {
    if (await writer.upsertOfficialScheduleGame(game, phase)) changed++;
  }
  for (const score of scores) {
    if (await writer.setOfficialScheduleGameScore(score.gameCode, score.homeScore, score.awayScore))
      scored++;
  }
  return { changed, scored };
}

export function applyPostseason(
  pool: Pool,
  seasonId: string,
  proposal: ScheduleProposal,
  scores: Score[]
) {
  return inTransaction(pool, async (client) => {
    await client.query('LOCK TABLE official_schedule_games IN SHARE ROW EXCLUSIVE MODE');
    if (
      JSON.stringify(await readOfficialSchedule(client, seasonId)) !==
      JSON.stringify(proposal.expected)
    )
      return null;
    return writePostseason(
      prepareOfficialCalendarMutations(client, seasonId),
      proposal.writes,
      scores
    );
  });
}
