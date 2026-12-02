import type { EuroleagueClient } from '../../../api/euroleague/client';
import type { EuroleagueScheduleGame } from '../../../api/euroleague/types';

export function regularSeasonStandingsRound(schedule: EuroleagueScheduleGame[]) {
  return Math.max(
    1,
    ...schedule
      .filter((game) => game.isPlayed && game.roundCode === 'RS' && game.roundNumber !== null)
      .map((game) => game.roundNumber ?? 1)
  );
}

export async function retrieveMasterData(provider: EuroleagueClient, seasonYear: number) {
  const [schedule, profiles] = await Promise.all([
    provider.getSchedule(seasonYear),
    provider.getPlayerProfiles(seasonYear),
  ]);
  if (!schedule.length) throw new Error(`Official schedule for ${seasonYear} is empty.`);
  const standings = await provider.getStandings(seasonYear, regularSeasonStandingsRound(schedule));
  return { schedule, standings, profiles };
}
