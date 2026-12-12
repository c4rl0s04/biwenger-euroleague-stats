import { readBiwengerRoundGames } from '@/features/provider/server';
import { euroleagueSeasonYear } from '../../../api/euroleague/normalization';
import type { SyncExecutionContext } from '../../context';
import type { MatchesDependencies } from './service';

export { readBiwengerRoundGames };

export async function retrieveSchedule(
  context: SyncExecutionContext,
  seasonId: string,
  fetchSchedule?: MatchesDependencies['getSchedule']
) {
  if (context.officialSchedule?.length) return context.officialSchedule;

  const provider = context.euroleague;
  const getSchedule = fetchSchedule ?? provider?.getSchedule?.bind(provider);
  if (!getSchedule) return [];

  const seasonCode = context.season?.euroleagueCode;
  if (!seasonCode) throw new Error(`Season ${seasonId} has no official EuroLeague code binding.`);
  const schedule = await getSchedule(euroleagueSeasonYear(seasonCode, seasonId));
  context.officialSchedule = schedule;
  return schedule;
}

export async function retrieveRoundGames(
  sources: { id: number }[],
  fetchGames: typeof readBiwengerRoundGames
) {
  const batches = [];
  for (const source of sources) batches.push(await fetchGames(source.id));
  return batches;
}
