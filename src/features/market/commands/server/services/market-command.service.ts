import 'server-only';
import { publishDeparture } from '@/features/ownership/server';

import {
  executeUserProviderCommand,
  acceptSellerOffer,
  verifyBiwengerManager,
  BiwengerMutationError,
  BiwengerRateLimitError,
  BiwengerAuthError,
  BiwengerNetworkError,
} from '@/features/provider/server';
import type {
  SellPlayerResult,
  SellAllResult,
  WithdrawPlayerResult,
  AcceptOfferResult,
  RejectOfferResult,
  PlaceBidResult,
} from '../../models/market-command.models';
import {
  validateSellPlayerInput,
  validateSellAllInput,
  validateWithdrawPlayerInput,
  validateAcceptOfferInput,
  validateRejectOfferInput,
  validatePlaceBidInput,
  MarketCommandValidationError,
} from '../../validation/market-command.schema';
import { readLiveBidMarket } from '../../../live/server/services/live-bidding.service';
import {
  marketCommandRepository,
  type MarketCommandRepository,
} from '../repositories/market-command.repository';
import { inspectAcceptance, resolveOfferedPlayer } from './offer-acceptance.provider';

function sanitizeErrorMessage(error: unknown, fallback: string): string {
  if (
    error instanceof Error &&
    !error.message.includes('token') &&
    !error.message.includes('Bearer') &&
    !error.message.includes('authorization')
  ) {
    return error.message;
  }
  return fallback;
}

export class MarketBidConflictError extends Error {
  constructor(
    readonly code:
      | 'listing_changed'
      | 'own_listing'
      | 'existing_offer'
      | 'listing_closed'
      | 'amount_out_of_range'
  ) {
    super(code);
    this.name = 'MarketBidConflictError';
  }
}

export class MarketBidOutcomeUnknownError extends Error {
  constructor() {
    super(
      'No se pudo confirmar si Biwenger recibió la puja. Comprueba tu cuenta antes de repetirla.'
    );
    this.name = 'MarketBidOutcomeUnknownError';
  }
}

export interface MarketCommandService {
  placeBid(userId: string, input: unknown): Promise<PlaceBidResult>;
  sellPlayer(userId: string, input: unknown): Promise<SellPlayerResult>;
  sellAllSquad(userId: string, input: unknown): Promise<SellAllResult>;
  withdrawPlayer(userId: string, input: unknown): Promise<WithdrawPlayerResult>;
  acceptOffer(userId: string, input: unknown): Promise<AcceptOfferResult>;
  rejectOffer(userId: string, input: unknown): Promise<RejectOfferResult>;
}

export function createMarketCommandService(
  repository: MarketCommandRepository = marketCommandRepository
): MarketCommandService {
  return {
    async placeBid(userId: string, input: unknown): Promise<PlaceBidResult> {
      if (!userId) throw new MarketCommandValidationError('Se requiere un usuario autenticado');
      const validated = validatePlaceBidInput(input);
      const result = await executeUserProviderCommand(
        userId,
        'market.bid.place',
        async (client, context) => {
          const { market, providerContext } = await readLiveBidMarket(client, context, userId);
          const matches = market.listings.filter((item) => item.playerId === validated.playerId);
          if (matches.length !== 1) throw new MarketBidConflictError('listing_changed');
          const listing = matches[0];
          if (
            listing.sellerId !== validated.expectedListing.sellerId ||
            listing.price !== validated.expectedListing.price ||
            listing.closesAt !== validated.expectedListing.closesAt
          ) {
            throw new MarketBidConflictError('listing_changed');
          }
          if (listing.isOwnListing) throw new MarketBidConflictError('own_listing');
          if (listing.ownWaitingOffers.length) throw new MarketBidConflictError('existing_offer');
          if (Date.parse(listing.closesAt) <= Date.now()) {
            throw new MarketBidConflictError('listing_closed');
          }
          if (validated.amount < listing.price || validated.amount > market.maximumBid) {
            throw new MarketBidConflictError('amount_out_of_range');
          }

          try {
            return await client.command(
              '/offers',
              {
                method: 'POST',
                body: {
                  to: listing.sellerId,
                  type: 'purchase',
                  amount: validated.amount,
                  requestedPlayers: [listing.playerId],
                },
                retries: 0,
              },
              providerContext
            );
          } catch (error) {
            if (error instanceof BiwengerNetworkError) throw new MarketBidOutcomeUnknownError();
            throw error;
          }
        }
      );
      const rawId = (result.raw as { data?: { id?: unknown } } | undefined)?.data?.id;
      return {
        status: 'completed',
        playerId: validated.playerId,
        amount: validated.amount,
        offerId:
          typeof rawId === 'number' && Number.isSafeInteger(rawId) && rawId > 0 ? rawId : null,
      };
    },
    /**
     * Lists a player on the Biwenger market or executes an immediate sale.
     * Enforces fail-closed provider boundaries and updates local ownership on immediate sales.
     */
    async sellPlayer(userId: string, input: unknown): Promise<SellPlayerResult> {
      if (!userId) {
        throw new Error('User ID is required to list players on the market');
      }

      const validated = validateSellPlayerInput(input);

      try {
        await executeUserProviderCommand(userId, 'market.place', async (client, context) => {
          return client.command('/market', {
            method: 'POST',
            body: {
              type: validated.type,
              player: validated.playerId,
              price: validated.price,
            },
            context,
          });
        });

        if (validated.type === 'immediateSell') {
          try {
            await repository.clearLocalPlayerOwner(validated.playerId, userId);
          } catch (dbErr) {
            console.error('Failed to update player owner in DB after immediate sell:', dbErr);
          }
        }

        return {
          status: 'completed',
          playerId: validated.playerId,
          mode: validated.type ?? 'sell',
          message: 'Jugador procesado en el mercado correctamente',
        };
      } catch (error: unknown) {
        if (
          error instanceof MarketCommandValidationError ||
          error instanceof BiwengerMutationError ||
          error instanceof BiwengerRateLimitError ||
          error instanceof BiwengerAuthError ||
          error instanceof BiwengerNetworkError
        ) {
          throw error;
        }

        const safeMessage = sanitizeErrorMessage(
          error,
          'Biwenger no pudo completar la venta del jugador.'
        );
        throw new BiwengerMutationError(safeMessage, undefined, '/market');
      }
    },

    /**
     * Lists all squad players on the market at a given percentage of their value.
     */
    async sellAllSquad(userId: string, input: unknown): Promise<SellAllResult> {
      if (!userId) {
        throw new Error('User ID is required to list squad on the market');
      }

      const validated = validateSellAllInput(input);

      try {
        await executeUserProviderCommand(userId, 'market.place-team', async (client, context) => {
          return client.command('/market', {
            method: 'POST',
            body: {
              type: 'team',
              price: validated.pricePercentage,
            },
            context,
          });
        });

        return {
          status: 'completed',
          message: 'Plantilla entera puesta en mercado',
        };
      } catch (error: unknown) {
        if (
          error instanceof MarketCommandValidationError ||
          error instanceof BiwengerMutationError ||
          error instanceof BiwengerRateLimitError ||
          error instanceof BiwengerAuthError ||
          error instanceof BiwengerNetworkError
        ) {
          throw error;
        }

        const safeMessage = sanitizeErrorMessage(
          error,
          'Biwenger no pudo completar la venta masiva de la plantilla.'
        );
        throw new BiwengerMutationError(safeMessage, undefined, '/market');
      }
    },

    /**
     * Withdraws a player listing from the Biwenger market.
     */
    async withdrawPlayer(userId: string, input: unknown): Promise<WithdrawPlayerResult> {
      if (!userId) {
        throw new Error('User ID is required to withdraw player from market');
      }

      const validated = validateWithdrawPlayerInput(input);

      try {
        await executeUserProviderCommand(userId, 'market.withdraw', async (client, context) => {
          return client.command(`/market?player=${validated.playerId}`, {
            method: 'DELETE',
            context,
          });
        });

        return {
          status: 'completed',
          playerId: validated.playerId,
          message: 'Jugador retirado del mercado correctamente',
        };
      } catch (error: unknown) {
        if (
          error instanceof MarketCommandValidationError ||
          error instanceof BiwengerMutationError ||
          error instanceof BiwengerRateLimitError ||
          error instanceof BiwengerAuthError ||
          error instanceof BiwengerNetworkError
        ) {
          throw error;
        }

        const safeMessage = sanitizeErrorMessage(
          error,
          'Biwenger no pudo retirar al jugador del mercado.'
        );
        throw new BiwengerMutationError(
          safeMessage,
          undefined,
          `/market?player=${validated.playerId}`
        );
      }
    },

    /**
     * Accepts an incoming transfer offer on Biwenger.
     * Reconciles the seller projection only after Biwenger confirms departure.
     */
    async acceptOffer(userId: string, input: unknown): Promise<AcceptOfferResult> {
      if (!userId) {
        throw new Error('User ID is required to accept transfer offers');
      }

      const validated = validateAcceptOfferInput(input);

      try {
        let playerId: number | undefined;
        let ownership: AcceptOfferResult['ownership'] = 'pending';
        let persistence: AcceptOfferResult['persistence'] = 'pending';
        // Share one 20s provider budget and reserve 5s for the departure read.
        const deadlineAt = Date.now() + 20_000;
        const scope = await repository.resolveSellerScope();
        await executeUserProviderCommand(userId, 'offer.accept', async (client, credentials) => {
          if (
            !credentials.token?.trim() ||
            credentials.userId !== userId ||
            !scope.leagueId.trim() ||
            (credentials.leagueId !== undefined && credentials.leagueId !== scope.leagueId)
          ) {
            throw new MarketCommandValidationError('No se pudo verificar la cuenta de Biwenger.');
          }
          const context = {
            token: credentials.token,
            userId,
            leagueId: scope.leagueId,
            deadlineAt: deadlineAt - 5000,
          };
          if (!(await verifyBiwengerManager(client, context))) {
            throw new MarketCommandValidationError('No se pudo verificar la liga de Biwenger.');
          }
          playerId = await resolveOfferedPlayer(
            client,
            context,
            validated.offerId,
            validated.playerId
          );
          const snapshot = await repository.capturePlayerOwnership(playerId, userId, scope);
          const evidence = await acceptSellerOffer(client, context, validated.offerId);
          if (evidence === 'rejected')
            throw new BiwengerMutationError('Biwenger rechazó la oferta.');
          const outcome = await inspectAcceptance(
            client,
            { ...context, deadlineAt },
            { offerId: validated.offerId, playerId, acknowledged: evidence === 'acknowledged' },
            async () => {
              const current = await repository.resolveSellerScope();
              return scope.leagueId === current.leagueId && scope.seasonId === current.seasonId;
            }
          );
          if (outcome === 'unknown')
            throw new BiwengerMutationError(
              'No se pudo confirmar la aceptación. Comprueba Biwenger antes de repetirla.'
            );
          const departed = outcome === 'departed';
          try {
            if (departed) ownership = 'departed';
            const publication = await publishDeparture(
              {
                playerId,
                ownerId: userId,
                scope,
                snapshot,
                acknowledged: true,
                departed,
              },
              repository.clearConfirmedPlayerOwner
            );
            if (publication.status === 'applied') persistence = 'updated';
          } catch {
            console.error('[Market Offer Accept] Ownership reconciliation unavailable');
          }
        });

        return {
          status: 'completed',
          offerId: validated.offerId,
          ...(playerId ? { playerId } : {}),
          ownership,
          persistence,
          history: 'pending',
          message: 'Oferta aceptada correctamente',
        };
      } catch (error: unknown) {
        if (
          error instanceof MarketCommandValidationError ||
          error instanceof BiwengerMutationError ||
          error instanceof BiwengerRateLimitError ||
          error instanceof BiwengerAuthError ||
          error instanceof BiwengerNetworkError
        ) {
          throw error;
        }

        const safeMessage = sanitizeErrorMessage(
          error,
          'Biwenger no pudo completar la aceptación de la oferta.'
        );
        throw new BiwengerMutationError(safeMessage, undefined, `/offers/${validated.offerId}`);
      }
    },

    /**
     * Rejects an incoming transfer offer on Biwenger.
     */
    async rejectOffer(userId: string, input: unknown): Promise<RejectOfferResult> {
      if (!userId) {
        throw new Error('User ID is required to reject transfer offers');
      }

      const validated = validateRejectOfferInput(input);

      try {
        await executeUserProviderCommand(userId, 'offer.reject', async (client, context) => {
          return client.command(`/offers/${validated.offerId}`, {
            method: 'PUT',
            body: {
              status: 'rejected',
            },
            context,
          });
        });

        return {
          status: 'completed',
          offerId: validated.offerId,
          message: 'Oferta rechazada correctamente',
        };
      } catch (error: unknown) {
        if (
          error instanceof MarketCommandValidationError ||
          error instanceof BiwengerMutationError ||
          error instanceof BiwengerRateLimitError ||
          error instanceof BiwengerAuthError ||
          error instanceof BiwengerNetworkError
        ) {
          throw error;
        }

        const safeMessage = sanitizeErrorMessage(error, 'Biwenger no pudo rechazar la oferta.');
        throw new BiwengerMutationError(safeMessage, undefined, `/offers/${validated.offerId}`);
      }
    },
  };
}

export const marketCommandService: MarketCommandService = createMarketCommandService();
