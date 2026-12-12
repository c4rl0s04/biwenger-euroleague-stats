import type { EuroleagueClient } from '../../../api/euroleague/client';
import type { OfficialScheduleGame } from '../../../api/euroleague/types';

export function retrievePostseasonSchedule(
  provider: EuroleagueClient,
  seasonYear: number,
  saved?: OfficialScheduleGame[]
) {
  return saved ?? provider.getSchedule(seasonYear);
}

export function retrievePostseasonReport(
  provider: EuroleagueClient,
  seasonYear: number,
  gameCode: number
) {
  return provider.getGameReport(seasonYear, gameCode);
}
