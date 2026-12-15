import 'server-only';

import { and, eq } from 'drizzle-orm';
import { db } from '@/lib/db/client';
import { playerSeasons, seasons } from '@/lib/db/schema';
import { resolveReadSeasonId } from '@/lib/db/season-context';
import { assertWritableSeason } from '@/lib/seasons';

import {
  createSellerOwnershipRepository,
  type SellerScope,
  type SellerOwnershipRepository,
} from '@/features/ownership/server';

async function resolveSellerScope(): Promise<SellerScope> {
  const seasonId = await resolveReadSeasonId();
  const season = await db.query.seasons.findFirst({
    where: and(eq(seasons.id, seasonId), eq(seasons.status, 'active')),
    columns: { sourceLeagueId: true },
  });
  if (!season?.sourceLeagueId?.trim()) throw new Error('Missing writable season or source league');
  return { seasonId, leagueId: season.sourceLeagueId };
}

export interface MarketCommandRepository extends SellerOwnershipRepository {
  resolveSellerScope(): Promise<SellerScope>;
  clearLocalPlayerOwner(playerId: number, ownerId: string): Promise<void>;
}

export const marketCommandRepository: MarketCommandRepository = {
  resolveSellerScope,
  ...createSellerOwnershipRepository(db, resolveSellerScope, assertWritableSeason),
  /**
   * Clears ownership only while the acting manager still owns the player.
   * Ensures write operations only execute against a writable active season.
   */
  async clearLocalPlayerOwner(playerId: number, ownerId: string): Promise<void> {
    const seasonId = await resolveReadSeasonId();
    await assertWritableSeason(seasonId);

    await db
      .update(playerSeasons)
      .set({ ownerId: null, updatedAt: new Date() })
      .where(
        and(
          eq(playerSeasons.seasonId, seasonId),
          eq(playerSeasons.playerId, playerId),
          eq(playerSeasons.ownerId, ownerId)
        )
      );
  },
};
