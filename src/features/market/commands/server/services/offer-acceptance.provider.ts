import 'server-only';

import { z } from 'zod';
import type { BiwengerProviderClient, BiwengerRequestContext } from '@/features/provider/server';
import { MarketCommandValidationError } from '../../validation/market-command.schema';

const id = z
  .union([z.number(), z.string().regex(/^[1-9]\d*$/)])
  .transform(Number)
  .pipe(z.number().int().positive());
const squad = z.object({ players: z.array(z.object({ id })) });
const accountOffers = squad.extend({ id, offers: z.array(z.unknown()) });
const offerIdentity = z.object({ id });
const pendingOffer = offerIdentity.extend({
  requestedPlayers: z.array(id).nonempty(),
  status: z.literal('waiting'),
  to: z.object({ id }),
});

async function readAccount(
  client: BiwengerProviderClient,
  context: BiwengerRequestContext,
  fields: string
) {
  const response = await client.query<unknown>(`/user?fields=${fields}`, {
    context,
    cache: 'no-store',
  });
  return response && typeof response === 'object' && 'data' in response ? response.data : response;
}

export async function resolveOfferedPlayer(
  client: BiwengerProviderClient,
  context: BiwengerRequestContext,
  offerId: number,
  requestedPlayerId?: number
) {
  const response = await readAccount(client, context, 'id,players(id),offers');
  const account = accountOffers.safeParse(response);
  if (!account.success || String(account.data.id) !== context.userId) {
    throw new MarketCommandValidationError(
      'Biwenger no ha podido confirmar los datos de la oferta.'
    );
  }
  const candidates = account.data.offers.filter(
    (offer) => offerIdentity.safeParse(offer).data?.id === offerId
  );
  const offer = pendingOffer.safeParse(candidates[0]);
  if (candidates.length !== 1 || !offer.success || offer.data.to.id !== account.data.id) {
    throw new MarketCommandValidationError(
      'Biwenger no ha confirmado una oferta pendiente para tu cuenta.'
    );
  }
  const [playerId, ...otherPlayers] = offer.data.requestedPlayers;
  if (otherPlayers.length > 0) {
    throw new MarketCommandValidationError(
      'Acepta las ofertas de varios jugadores desde Biwenger.'
    );
  }
  if (
    (requestedPlayerId !== undefined && playerId !== requestedPlayerId) ||
    !account.data.players.some(({ id: ownedId }) => ownedId === playerId)
  ) {
    throw new MarketCommandValidationError(
      'La oferta no coincide con tu plantilla actual en Biwenger.'
    );
  }
  return playerId;
}

export async function hasPlayerLeftSquad(
  client: BiwengerProviderClient,
  context: BiwengerRequestContext,
  playerId: number
) {
  const { id: actor, players } = squad
    .extend({ id })
    .parse(await readAccount(client, context, 'id,players(id)'));
  if (String(actor) !== context.userId) return false;
  return !players.some(({ id: ownedId }) => ownedId === playerId);
}
