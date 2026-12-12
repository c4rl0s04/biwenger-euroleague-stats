import type { EuroleagueClient } from '../../../api/euroleague/client';

export async function retrieveGame(
  provider: EuroleagueClient,
  seasonYear: number,
  gameCode: number
) {
  const [report, metadata, boxscore, playByPlay, shots] = await Promise.all([
    provider.getGameReport(seasonYear, gameCode),
    provider.getGameMetadata(seasonYear, gameCode),
    provider.getPlayerBoxScore(seasonYear, gameCode),
    provider.getPlayByPlay(seasonYear, gameCode),
    provider.getShots(seasonYear, gameCode),
  ]);
  return { report, metadata, boxscore, playByPlay, shots };
}
