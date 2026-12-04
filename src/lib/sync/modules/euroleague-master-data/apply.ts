import type { Pool } from 'pg';
import { inTransaction } from '../../../db/transaction';
import { prepareOfficialCalendarMutations } from '../../../db/mutations/official/calendar';
import { prepareOfficialMappingMutations } from '../../../db/mutations/official/mappings';
import { readMasterDataState, type compareMasterData } from './compare';
import type { prepareMasterData } from './prepare';

function fingerprint(state: Awaited<ReturnType<typeof readMasterDataState>>) {
  return JSON.stringify(
    Object.values(state).map((rows) => rows.map((row) => JSON.stringify(row)).sort())
  );
}

export async function applyMasterData(
  db: Pick<Pool, 'connect'>,
  seasonId: string,
  data: ReturnType<typeof prepareMasterData>,
  plan: ReturnType<typeof compareMasterData>
) {
  return inTransaction(db, async (client) => {
    const mappings = prepareOfficialMappingMutations(client, seasonId);
    await client.query(
      'LOCK TABLE official_team_mappings, official_player_mappings IN SHARE ROW EXCLUSIVE MODE'
    );
    if (fingerprint(await readMasterDataState(mappings)) !== fingerprint(plan.expected))
      return false;
    const calendar = prepareOfficialCalendarMutations(client, seasonId);
    for (const game of data.schedule) await calendar.upsertScheduleGame(game);
    for (const row of data.standings) await calendar.upsertStanding(row);
    for (const row of plan.teams.writes) await mappings.upsertTeamMapping(row);
    for (const row of plan.players.writes) await mappings.upsertPlayerMapping(row);
    return true;
  });
}
