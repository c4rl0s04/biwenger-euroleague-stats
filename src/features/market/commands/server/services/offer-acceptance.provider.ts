import 'server-only';

import {
  readSellerOffer,
  readSellerSquad,
  type BiwengerProviderClient,
  type SellerContext,
} from '@/features/provider/server';
import { MarketCommandValidationError } from '../../validation/market-command.schema';

export async function resolveOfferedPlayer(
  client: BiwengerProviderClient,
  context: SellerContext,
  offerId: number,
  requestedPlayerId?: number
) {
  const account = await readSellerOffer(client, context, offerId);
  if (!account) {
    throw new MarketCommandValidationError(
      'Biwenger no ha podido confirmar los datos de la oferta.'
    );
  }
  const offer = account.offer;
  if (!offer || offer.status !== 'waiting' || offer.to.id !== account.actor) {
    throw new MarketCommandValidationError(
      'Biwenger no ha confirmado una oferta pendiente para tu cuenta.'
    );
  }
  const [playerId, ...otherPlayers] = offer.requestedPlayers;
  if (otherPlayers.length > 0) {
    throw new MarketCommandValidationError(
      'Acepta las ofertas de varios jugadores desde Biwenger.'
    );
  }
  if (
    (requestedPlayerId !== undefined && playerId !== requestedPlayerId) ||
    !account.players.some(({ id: ownedId }) => ownedId === playerId)
  ) {
    throw new MarketCommandValidationError(
      'La oferta no coincide con tu plantilla actual en Biwenger.'
    );
  }
  return playerId;
}

export async function hasPlayerLeftSquad(
  client: BiwengerProviderClient,
  context: SellerContext,
  playerId: number
) {
  const players = await readSellerSquad(client, context);
  return players !== null && !players.some(({ id }) => id === playerId);
}
