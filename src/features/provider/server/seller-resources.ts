import { z } from 'zod';
import { CONFIG } from '@/lib/config';
import type { BiwengerProviderClient } from './client';
import { BiwengerMutationError, BiwengerNetworkError } from './errors';

export interface SellerContext {
  token: string;
  userId: string;
  leagueId: string;
  deadlineAt: number;
}

const id = z
  .union([z.number(), z.string().regex(/^[1-9]\d*$/)])
  .transform(Number)
  .pipe(z.number().int().positive());
const player = z.object({ id: id.pipe(z.int32().positive()) });
const squad = z.object({ players: z.array(player) });
const scheduled = z.object({
  data: squad.extend({ id: id.optional() }),
  success: z.literal(true).optional(),
  status: z.literal(200).optional(),
  error: z.null().optional(),
});
const roster = squad.extend({ id });
const account = roster.extend({ offers: z.array(z.unknown()) });
const offerIdentity = z.object({ id });
const offer = offerIdentity.extend({
  requestedPlayers: z.array(id).nonempty(),
  status: z.string(),
  to: z.object({ id }),
});

export function squadEndpoint(userId: string): string {
  return CONFIG.ENDPOINTS.BIWENGER.USER_PLAYERS(userId);
}

export function parseScheduledSquad(payload: unknown) {
  return scheduled.safeParse(payload);
}

async function readAccount(
  client: Pick<BiwengerProviderClient, 'query'>,
  context: SellerContext,
  fields: string
) {
  const response = await client.query<unknown>(`/user?fields=${fields}`, {
    context,
    cache: 'no-store',
    retries: 0,
    delayMs: 0,
  });
  if (response && typeof response === 'object') {
    if (
      ('error' in response && response.error) ||
      ('success' in response && response.success !== true) ||
      ('status' in response && response.status !== 200)
    )
      return null;
    if ('data' in response) return response.data;
  }
  return response;
}

export async function readSellerOffer(
  client: Pick<BiwengerProviderClient, 'query'>,
  context: SellerContext,
  offerId: number
) {
  const result = account.safeParse(await readAccount(client, context, 'id,players(id),offers'));
  if (!result.success || String(result.data.id) !== context.userId) return null;
  const matches = result.data.offers.filter(
    (candidate) => offerIdentity.safeParse(candidate).data?.id === offerId
  );
  const selected = matches.length === 1 ? offer.safeParse(matches[0]).data : undefined;
  return { actor: result.data.id, players: result.data.players, offer: selected };
}

export async function readSellerSquad(
  client: Pick<BiwengerProviderClient, 'query'>,
  context: SellerContext
) {
  const result = roster.safeParse(await readAccount(client, context, 'id,players(id)'));
  return result.success && String(result.data.id) === context.userId ? result.data.players : null;
}

export type AcceptanceEvidence = 'acknowledged' | 'rejected' | 'unknown';
export function classifyAcceptance(raw: unknown): AcceptanceEvidence {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 'unknown';
  if (('error' in raw && raw.error) || ('success' in raw && raw.success === false))
    return 'rejected';
  if ('raw' in raw || ('success' in raw && raw.success !== true)) return 'unknown';
  if ('status' in raw) {
    if (typeof raw.status !== 'number' || !Number.isInteger(raw.status)) return 'unknown';
    if (raw.status < 200 || raw.status >= 300) return 'rejected';
    return 'acknowledged';
  }
  return 'success' in raw && raw.success === true ? 'acknowledged' : 'unknown';
}

export async function acceptSellerOffer(
  client: BiwengerProviderClient,
  context: SellerContext,
  offerId: number
): Promise<AcceptanceEvidence> {
  if (Date.now() >= context.deadlineAt)
    throw new BiwengerNetworkError('Offer deadline expired before dispatch');
  try {
    const result = await client.command(`/offers/${offerId}`, {
      method: 'PUT',
      body: { status: 'accepted' },
      context,
      requireJson: true,
      delayMs: 0,
    });
    return classifyAcceptance(result.raw);
  } catch (error) {
    if (error instanceof BiwengerNetworkError) return 'unknown';
    if (error instanceof BiwengerMutationError && error.status && error.status >= 500)
      return 'unknown';
    throw error;
  }
}
