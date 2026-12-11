import type { Pool } from 'pg';
import type { OfficialScheduleGame } from '../../api/euroleague/types';
import { prepareMatchMutations, type MatchMutations, type UpsertMatchParams } from './matches';
import { prepareOfficialCalendarMutations } from './official/calendar';
import { inTransaction } from '../transaction';
import { readMatchLinks } from '../../sync/repositories/match-links';
import type { compareMatchLinks } from '../../sync/modules/match-linking/compare';

export async function applyMatchLinksWith(
  writer: Pick<MatchMutations, 'upsertMatch'>,
  rows: UpsertMatchParams[]
) {
  for (const row of rows) await writer.upsertMatch(row);
  return true;
}

export function applyMatchLinks(
  pool: Pool,
  seasonId: string,
  roundId: number,
  proposal: ReturnType<typeof compareMatchLinks> & { gameCodes: number[] },
  schedule: OfficialScheduleGame[]
) {
  return inTransaction(pool, async (client) => {
    await client.query('LOCK TABLE matches IN SHARE ROW EXCLUSIVE MODE');
    const current = await readMatchLinks(client, seasonId, roundId, proposal.gameCodes);
    if (JSON.stringify(current) !== JSON.stringify(proposal.expected)) return false;
    const matches = prepareMatchMutations(client, { seasonId });
    const calendar = prepareOfficialCalendarMutations(client, seasonId);
    const games = new Map(schedule.map((game) => [game.gameCode, game]));
    for (const row of proposal.writes) {
      await matches.upsertMatch({
        round_id: row.round_id,
        round_name: row.round_name,
        home_id: row.home_id,
        away_id: row.away_id,
        date: null,
        status: 'scheduled',
        official_game_code: row.official_game_code,
      });
      const game = games.get(row.official_game_code!);
      if (game) await calendar.upsertScheduleGame(game);
    }
    return true;
  });
}
