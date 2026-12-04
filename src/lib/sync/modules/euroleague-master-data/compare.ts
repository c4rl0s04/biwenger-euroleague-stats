import type { prepareOfficialMappingMutations } from '../../../db/mutations/official/mappings';
import { planTeamMappings, preparePlayerReconciliation } from './mappings';
import type { prepareMasterData } from './prepare';

type Reads = Pick<
  ReturnType<typeof prepareOfficialMappingMutations>,
  'getFantasyTeams' | 'getFantasyPlayers' | 'getTeamMappings' | 'getPlayerMappings'
>;

export async function readMasterDataState(reads: Reads) {
  const fantasyTeams = await reads.getFantasyTeams();
  const fantasyPlayers = await reads.getFantasyPlayers();
  const teamMappings = await reads.getTeamMappings();
  const playerMappings = await reads.getPlayerMappings();
  return { fantasyTeams, fantasyPlayers, teamMappings, playerMappings };
}

export function compareMasterData(
  data: ReturnType<typeof prepareMasterData>,
  state: Awaited<ReturnType<typeof readMasterDataState>>
) {
  const teams = planTeamMappings(state.fantasyTeams, data.teams);
  const projected = new Map(state.teamMappings.map((row) => [row.provider_team_code, row.team_id]));
  teams.assignments.forEach((id, code) => projected.set(code, id));
  const byId = new Map(Array.from(projected, ([code, id]) => [id, code]));
  if (byId.size !== projected.size) throw new Error('Conflicting official team mappings');
  const players = preparePlayerReconciliation(
    state.fantasyPlayers,
    state.playerMappings,
    data.profiles,
    {
      allowSurname: true,
      teams: byId,
    }
  );
  const pending = new Set(
    state.playerMappings
      .filter((row) => row.status === 'review_required')
      .map((row) => row.provider_player_code)
  );
  for (const decision of players.decisions) {
    if (decision.playerId === null) pending.add(decision.providerCode);
    else pending.delete(decision.providerCode);
  }
  return { teams, players, pendingPlayers: pending.size, expected: state };
}
