import 'server-only';

import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db/client';
import { playerSeasons, seasons } from '@/lib/db/schema';
import { resolveReadSeasonId } from '@/lib/db/season-context';
import { assertWritableSeason } from '@/lib/seasons';

const rowVersion = sql<string>`xmin::text`;

interface SellerScope {
  seasonId: string;
  leagueId: string;
}

async function resolveSellerScope(): Promise<SellerScope> {
  const seasonId = await resolveReadSeasonId();
  const season = await db.query.seasons.findFirst({
    where: and(eq(seasons.id, seasonId), eq(seasons.status, 'active')),
    columns: { sourceLeagueId: true },
  });
  if (!season?.sourceLeagueId?.trim()) throw new Error('Missing writable season or source league');
  return { seasonId, leagueId: season.sourceLeagueId };
}

export interface MarketCommandRepository {
  resolveSellerScope(): Promise<SellerScope>;
  capturePlayerOwnership(
    playerId: number,
    ownerId: string,
    scope: SellerScope
  ): Promise<{
    seasonId: string;
    version: string;
  } | null>;
  clearConfirmedPlayerOwner(
    playerId: number,
    ownerId: string,
    snapshot: SellerScope & { version: string }
  ): Promise<boolean>;
  clearLocalPlayerOwner(playerId: number, ownerId: string): Promise<void>;
}

export const marketCommandRepository: MarketCommandRepository = {
  resolveSellerScope,
  async capturePlayerOwnership(playerId, ownerId, scope) {
    const { seasonId, leagueId } = await resolveSellerScope();
    if (seasonId !== scope.seasonId || leagueId !== scope.leagueId)
      throw new Error('Seller scope changed');
    const [row] = await db
      .select({ version: rowVersion })
      .from(playerSeasons)
      .where(
        and(
          eq(playerSeasons.seasonId, seasonId),
          eq(playerSeasons.playerId, playerId),
          eq(playerSeasons.ownerId, ownerId)
        )
      );
    return row ? { seasonId, version: row.version } : null;
  },

  async clearConfirmedPlayerOwner(playerId, ownerId, { seasonId, version, leagueId }) {
    await assertWritableSeason(seasonId);
    const [row] = await db
      .update(playerSeasons)
      .set({ ownerId: null, updatedAt: new Date() })
      .where(
        and(
          eq(playerSeasons.seasonId, seasonId),
          eq(playerSeasons.playerId, playerId),
          eq(playerSeasons.ownerId, ownerId),
          eq(rowVersion, version),
          sql`exists (select 1 from ${seasons} where ${seasons.id} = ${seasonId} and ${seasons.status} = 'active' and ${seasons.sourceLeagueId} = ${leagueId})`
        )
      )
      .returning({ playerId: playerSeasons.playerId });
    return Boolean(row);
  },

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
