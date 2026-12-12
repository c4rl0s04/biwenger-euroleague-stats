import type { Pool } from 'pg';
import type { prepareOfficialMappingMutations } from '../../db/mutations/official/mappings';
import { readMasterCalendar } from './official-calendar';

type Reads = Pick<
  ReturnType<typeof prepareOfficialMappingMutations>,
  'getFantasyTeams' | 'getFantasyPlayers' | 'getTeamMappings' | 'getPlayerMappings'
>;

export async function readMasterDataState(db: Pick<Pool, 'query'>, seasonId: string, reads: Reads) {
  const fantasyTeams = await reads.getFantasyTeams();
  const fantasyPlayers = await reads.getFantasyPlayers();
  const teamMappings = await reads.getTeamMappings();
  const playerMappings = await reads.getPlayerMappings();
  const calendar = await readMasterCalendar(db, seasonId);
  const teamDetails = await db.query<{
    provider_team_code: string;
    crest_url: string | null;
    match_method: string | null;
    confidence: number | null;
    raw_payload: Record<string, unknown> | null;
  }>(
    `SELECT provider_team_code, crest_url, match_method, confidence, raw_payload
       FROM official_team_mappings WHERE season_id = $1 AND provider = 'euroleague_advanced'
       ORDER BY provider_team_code`,
    [seasonId]
  );
  const playerDetails = await db.query<{
    provider_player_code: string;
    provider_name: string;
    image_url: string | null;
    age: number | null;
    match_method: string | null;
    confidence: number | null;
    raw_payload: Record<string, unknown> | null;
  }>(
    `SELECT provider_player_code, provider_name, image_url, age, match_method, confidence, raw_payload
       FROM official_player_mappings WHERE season_id = $1 AND provider = 'euroleague_advanced'
       ORDER BY provider_player_code`,
    [seasonId]
  );
  return {
    fantasyTeams,
    fantasyPlayers,
    teamMappings,
    playerMappings,
    ...calendar,
    teamDetails: teamDetails.rows,
    playerDetails: playerDetails.rows,
  };
}

export async function readGamePlayerIdentityState(
  reads: Pick<Reads, 'getFantasyPlayers' | 'getPlayerMappings'>
) {
  const fantasy = await reads.getFantasyPlayers();
  const existing = await reads.getPlayerMappings();
  return {
    fantasy: fantasy.sort((a, b) => a.id - b.id),
    existing: existing.sort((a, b) => a.provider_player_code.localeCompare(b.provider_player_code)),
  };
}
