import type { Pool } from 'pg';
import {
  preparePlayerMutations,
  type UpdatePlayerDetailsParams,
  type UpsertPlayerParams,
} from '../../../db/mutations/players';
import { inTransaction } from '../../../db/transaction';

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
  ensureOnly = false
) {
  return inTransaction(db, async (client) => {
    const writer = preparePlayerMutations(client, { seasonId });
    await writer.upsertPlayer(row, ensureOnly);
    if (biography) await fillBiwengerBiography(writer, biography);
  });
}
