import type { Pool } from 'pg';
import { inTransaction } from '../../transaction';
import { prepareOfficialCalendarMutations } from './calendar';
import { prepareOfficialMappingMutations } from './mappings';
import { readMasterDataState } from '../../../sync/repositories/official-mappings';
import type { compareMasterData } from '../../../sync/modules/euroleague-master-data/compare';

function fingerprint(state: Awaited<ReturnType<typeof readMasterDataState>>) {
  return JSON.stringify(
    Object.values(state).map((rows) => rows.map((row) => JSON.stringify(row)).sort())
  );
}

export async function applyMasterData(
  db: Pick<Pool, 'connect'>,
  seasonId: string,
  plan: ReturnType<typeof compareMasterData>
) {
  return inTransaction(db, async (client) => {
    const mappings = prepareOfficialMappingMutations(client, seasonId);
    await client.query('LOCK TABLE matches, official_team_standings IN SHARE ROW EXCLUSIVE MODE');
    await client.query(
      'LOCK TABLE official_team_mappings, official_player_mappings IN SHARE ROW EXCLUSIVE MODE'
    );
    if (
      fingerprint(await readMasterDataState(client, seasonId, mappings)) !==
      fingerprint(plan.expected)
    )
      return false;
    const calendar = prepareOfficialCalendarMutations(client, seasonId);
    for (const game of plan.schedule) await calendar.upsertScheduleGame(game);
    for (const row of plan.standings) await calendar.upsertStanding(row);
    for (const row of plan.teams.writes) await mappings.upsertTeamMapping(row);
    for (const row of plan.players.writes) await mappings.upsertPlayerMapping(row);
    return true;
  });
}
