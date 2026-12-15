import { and, eq, sql } from 'drizzle-orm';
import type { db as applicationDb } from '@/lib/db/client';
import { playerSeasons, seasons } from '@/lib/db/schema';
import type { SellerScope, SellerSnapshot, ClearConfirmedOwner } from '../departure';

const rowVersion = sql<string>`xmin::text`;

export interface SellerOwnershipRepository {
  capturePlayerOwnership(
    playerId: number,
    ownerId: string,
    scope: SellerScope
  ): Promise<SellerSnapshot | null>;
  clearConfirmedPlayerOwner: ClearConfirmedOwner;
}

export function createSellerOwnershipRepository(
  db: Pick<typeof applicationDb, 'select' | 'update'>,
  resolveSellerScope: () => Promise<SellerScope>,
  assertWritableSeason: (seasonId: string) => Promise<unknown>
): SellerOwnershipRepository {
  return {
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
      return row ? { seasonId, leagueId, ownerId, playerId, version: row.version } : null;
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
  };
}
