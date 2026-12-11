import type { Pool } from 'pg';
import {
  preparePlayerMutations,
  type UpdatePlayerDetailsParams,
  type UpsertPlayerParams,
} from './players';
import { inTransaction } from '../transaction';
import {
  readCataloguePlayers,
  readCatalogueTeams,
  type CataloguePlayerState,
  type CatalogueTeamState,
} from '../../sync/repositories/catalogue';
import type { UpsertTeamParams } from './players';

export function fillBiwengerBiography(
  writer: Pick<ReturnType<typeof preparePlayerMutations>, 'updatePlayerDetails'>,
  biography: UpdatePlayerDetailsParams
) {
  return writer.updatePlayerDetails(biography);
}

export function saveCataloguePlayer(
  db: Pick<Pool, 'connect'>,
  seasonId: string,
  row: UpsertPlayerParams,
  biography: UpdatePlayerDetailsParams | null,
  ensureOnly = false,
  guard?: { expected: CataloguePlayerState | undefined }
) {
  return inTransaction(db, async (client) => {
    if (guard) {
      await client.query('LOCK TABLE players, player_seasons IN SHARE ROW EXCLUSIVE MODE');
      const [current] = await readCataloguePlayers(client, seasonId, [row.id]);
      if (JSON.stringify(current) !== JSON.stringify(guard.expected)) return false;
    }
    const writer = preparePlayerMutations(client, { seasonId });
    await writer.upsertPlayer(row, ensureOnly);
    if (biography) await fillBiwengerBiography(writer, biography);
    return true;
  });
}

export function saveCatalogueTeam(
  db: Pick<Pool, 'connect'>,
  seasonId: string,
  row: UpsertTeamParams,
  expected: CatalogueTeamState | undefined
) {
  return inTransaction(db, async (client) => {
    await client.query('LOCK TABLE teams, team_seasons IN SHARE ROW EXCLUSIVE MODE');
    const [current] = await readCatalogueTeams(client, seasonId, [row.id]);
    if (JSON.stringify(current) !== JSON.stringify(expected)) return false;
    await preparePlayerMutations(client, { seasonId }).upsertTeam(row);
    return true;
  });
}
