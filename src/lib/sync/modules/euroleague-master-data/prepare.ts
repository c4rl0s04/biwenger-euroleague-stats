import { validateAdvancedProviderSnapshot } from '../../preflight';
import type { planTeamMappings } from './mappings';
import type { retrieveMasterData } from './retrieve';

export function prepareMasterData(
  data: Awaited<ReturnType<typeof retrieveMasterData>>,
  seasonId: string,
  seasonYear: number
) {
  validateAdvancedProviderSnapshot({ ...data, seasonYear, expectedSeasonId: seasonId });
  const teams = new Map<string, Parameters<typeof planTeamMappings>[1][number]>();
  for (const row of data.standings) {
    teams.set(row.teamCode, {
      code: row.teamCode,
      name: row.teamName,
      crestUrl: row.crestUrl,
      raw: row.raw,
    });
  }
  for (const game of data.schedule) {
    if (!teams.has(game.homeTeamCode))
      teams.set(game.homeTeamCode, { code: game.homeTeamCode, name: game.homeTeamName });
    if (!teams.has(game.awayTeamCode))
      teams.set(game.awayTeamCode, { code: game.awayTeamCode, name: game.awayTeamName });
  }
  return { ...data, teams: Array.from(teams.values()) };
}
