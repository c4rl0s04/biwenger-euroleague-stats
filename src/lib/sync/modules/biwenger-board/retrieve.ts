import { readBiwengerBoardPage } from '../../../api/biwenger-board';
import { biwengerFetch } from '../../../api/biwenger-client';

export interface BoardDependencies {
  fetch: typeof biwengerFetch;
  leagueId?: string;
}

export const defaultBoardDependencies: BoardDependencies = { fetch: biwengerFetch };

export function retrieveBoardPage(
  dependencies: BoardDependencies,
  leagueId: string,
  offset: number,
  limit: number
) {
  return readBiwengerBoardPage(dependencies.fetch, leagueId, offset, limit, {
    skipVersionCheck: true,
  });
}
