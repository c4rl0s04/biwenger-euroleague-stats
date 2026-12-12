import { readBiwengerRoundGames } from '@/features/provider/server';
import { fetchAllPlayers, fetchPlayerDetails } from '../../../api/biwenger-client';

export interface BiwengerCatalogDependencies {
  fetchAllPlayers: typeof fetchAllPlayers;
  fetchRoundGames: typeof readBiwengerRoundGames;
  fetchPlayerDetails: typeof fetchPlayerDetails;
  sleep: (ms: number) => Promise<void>;
}

export const defaultCatalogDependencies: BiwengerCatalogDependencies = {
  fetchAllPlayers,
  fetchRoundGames: readBiwengerRoundGames,
  fetchPlayerDetails,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

export async function retrieveNewPlayerDetails(
  dependencies: BiwengerCatalogDependencies,
  detailsId: string | number
) {
  await dependencies.sleep(600);
  return dependencies.fetchPlayerDetails(detailsId);
}
