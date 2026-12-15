import 'server-only';

import {
  readSellerOffer,
  readSellerSquad,
  verifyBiwengerManager,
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

export async function inspectAcceptance(
  client: Pick<BiwengerProviderClient, 'query'>,
  context: SellerContext,
  attempt: { offerId: number; playerId: number; acknowledged: boolean },
  scopeMatches: () => Promise<boolean>
): Promise<'unknown' | 'pending' | 'departed'> {
  const { offerId, playerId, acknowledged } = attempt;
  const fallback = acknowledged ? 'pending' : 'unknown';
  const expired = () => Date.now() >= context.deadlineAt;
  try {
    if (expired()) return fallback;
    if (acknowledged) {
      const players = await readSellerSquad(client, context);
      if (!players || expired()) return 'pending';
      if (!players.some((p) => p.id === playerId)) return 'departed';
    }
    // One bounded follow-up for a delayed roster or a lost command response.
    if (
      expired() ||
      !(await scopeMatches()) ||
      expired() ||
      !(await verifyBiwengerManager(client, context)) ||
      expired()
    )
      return fallback;
    if (acknowledged) {
      const players = await readSellerSquad(client, context);
      return players && !expired() && !players.some((p) => p.id === playerId)
        ? 'departed'
        : 'pending';
    }
    const account = await readSellerOffer(client, context, offerId);
    const offer = account?.offer;
    if (
      expired() ||
      !account ||
      !offer ||
      offer.status !== 'accepted' ||
      offer.to.id !== account.actor ||
      offer.requestedPlayers.length !== 1 ||
      offer.requestedPlayers[0] !== playerId
    )
      return 'unknown';
    return account.players.some((p) => p.id === playerId) ? 'pending' : 'departed';
  } catch {
    return fallback;
  }
}
