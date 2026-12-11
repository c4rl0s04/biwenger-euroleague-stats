import { isDeepStrictEqual } from 'node:util';
import type { readMasterDataState } from '../../repositories/official-mappings';
import { planTeamMappings, preparePlayerReconciliation } from './mappings';
import type { prepareMasterData } from './prepare';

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
  const storedTeams = new Map(state.teamMappings.map((row) => [row.provider_team_code, row]));
  const teamDetails = new Map(state.teamDetails.map((row) => [row.provider_team_code, row]));
  const storedPlayers = new Map(state.playerMappings.map((row) => [row.provider_player_code, row]));
  const playerDetails = new Map(state.playerDetails.map((row) => [row.provider_player_code, row]));
  const keepWebsite = (raw: Record<string, unknown> | null) => raw?.website_image !== undefined;
  const sourceRaw = (raw: Record<string, unknown> | null) => {
    const { website_image: websiteImage, ...providerRaw } = raw ?? {};
    return providerRaw;
  };

  teams.writes = teams.writes.filter((row) => {
    const saved = storedTeams.get(row.providerTeamCode);
    const details = teamDetails.get(row.providerTeamCode);
    return (
      !saved ||
      !details ||
      row.teamId !== saved.team_id ||
      row.providerName !== saved.provider_name ||
      row.matchMethod !== details.match_method ||
      row.confidence !== details.confidence ||
      Boolean(
        row.crestUrl && !keepWebsite(details.raw_payload) && row.crestUrl !== details.crest_url
      ) ||
      !isDeepStrictEqual(row.raw ?? {}, sourceRaw(details.raw_payload))
    );
  });
  players.writes = players.writes.filter((row) => {
    const saved = storedPlayers.get(row.providerPlayerCode);
    const details = playerDetails.get(row.providerPlayerCode);
    if (!saved || !details) return true;
    const canLink = saved.status !== 'matched' && saved.status !== 'ignored';
    const websiteImage = details.raw_payload?.website_image;
    const websitePortrait =
      details.image_url?.trim() &&
      websiteImage &&
      typeof websiteImage === 'object' &&
      !Array.isArray(websiteImage);
    return (
      (canLink &&
        (saved.player_id !== row.playerId ||
          saved.status !== row.status ||
          details.match_method !== row.matchMethod ||
          details.confidence !== row.confidence)) ||
      row.providerName !== details.provider_name ||
      row.providerTeamCode !== saved.provider_team_code ||
      (row.age != null && row.age !== details.age) ||
      Boolean(
        row.imageUrl?.trim() && !websitePortrait && row.imageUrl.trim() !== details.image_url
      ) ||
      !isDeepStrictEqual(row.raw ?? {}, sourceRaw(details.raw_payload))
    );
  });

  const matches = new Map(state.matches.map((row) => [row.gameCode, row]));
  const currentStandings = new Map(
    state.standings.map((row) => [`${row.roundNumber}:${row.teamCode}`, row])
  );
  const schedule = data.schedule.filter((game) => {
    const saved = matches.get(game.gameCode);
    if (!saved) return false;
    return (
      (game.scheduledAt !== null && game.scheduledAt.toISOString() !== saved.date?.toISOString()) ||
      (game.arenaCode !== null && game.arenaCode !== saved.arenaCode) ||
      (game.arenaName !== null && game.arenaName !== saved.arenaName) ||
      (game.arenaCapacity !== null && game.arenaCapacity !== saved.arenaCapacity) ||
      (saved.status !== 'finished' &&
        saved.status !== 'live' &&
        saved.status !== (game.isPlayed ? 'finished' : 'scheduled'))
    );
  });
  const standings = data.standings.filter(
    ({ teamName, crestUrl, ...row }) =>
      !isDeepStrictEqual(row, currentStandings.get(`${row.roundNumber}:${row.teamCode}`))
  );

  return { teams, players, pendingPlayers: pending.size, schedule, standings, expected: state };
}
