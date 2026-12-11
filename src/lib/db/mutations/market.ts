import { CONFIG } from '../../config';

export interface DbClient {
  query: (
    sql: string,
    params?: unknown[]
  ) => Promise<{ rows: { id?: number }[]; rowCount: number | null }>;
}

// ==========================================
// INTERFACES
// ==========================================

export interface InsertTransferParams {
  timestamp: number;
  fecha: string;
  player_id: number;
  precio: number;
  vendedor: string;
  comprador: string;
}

export interface InsertBidParams {
  transfer_id: number;
  bidder_id: string | null; // text in schema
  bidder_name: string;
  amount: number;
}

export interface InsertFinanceParams {
  user_id: string;
  round_id: number | null;
  date: string;
  type: string;
  amount: number;
  description: string;
}

export interface InsertPorraParams {
  user_id: string;
  round_id: number;
  round_name: string;
  result: string;
  aciertos: number;
}

export interface InsertPlayerFallbackParams {
  id: number;
  name: string;
  position: string;
  puntos: number;
  partidos_jugados: number;
  played_home: number;
  played_away: number;
  points_home: number;
  points_away: number;
  points_last_season: number;
}

export interface MarketMutations {
  insertTransfer: (
    params: InsertTransferParams
  ) => Promise<{ id: number | null; created: boolean }>;
  insertBid: (params: InsertBidParams) => Promise<void>;
  insertFinance: (params: InsertFinanceParams) => Promise<boolean>;
  insertPorra: (params: InsertPorraParams) => Promise<boolean>;
  insertPlayerFallback: (params: InsertPlayerFallbackParams) => Promise<void>;
}

export interface MarketMutationOptions {
  seasonId?: string;
}

/**
 * Market & Board Mutations (Postgres)
 * Handles Write operations for transfers, finances, betting pool (porras).
 */
export function prepareMarketMutations(
  db: DbClient,
  options: MarketMutationOptions = {}
): MarketMutations {
  const seasonId = options.seasonId ?? CONFIG.SEASON.ID;

  return {
    insertTransfer: async (params: InsertTransferParams) => {
      // Postgres: INSERT ... ON CONFLICT DO NOTHING RETURNING id
      // Since DO NOTHING prevents RETURNING from working if conflict,
      // we need to handle it.
      // If it exists, we don't need the ID because we wouldn't add bids again.
      const sql = `
        INSERT INTO fichajes (season_id, timestamp, fecha, player_id, precio, vendedor, comprador)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (season_id, timestamp, player_id, vendedor, comprador, precio) DO NOTHING
        RETURNING id
      `;
      const res = await db.query(sql, [
        seasonId,
        params.timestamp,
        params.fecha,
        params.player_id,
        params.precio,
        params.vendedor,
        params.comprador,
      ]);

      // Mimic info object behavior: if row created, return ID.
      if (res.rowCount != null && res.rowCount > 0) {
        return { id: res.rows[0].id ?? null, created: true };
      }
      return { id: null, created: false };
    },

    insertBid: async (params: InsertBidParams) => {
      await db.query(
        'INSERT INTO transfer_bids (season_id, transfer_id, bidder_id, bidder_name, amount) VALUES ($1, $2, $3, $4, $5)',
        [seasonId, params.transfer_id, params.bidder_id, params.bidder_name, params.amount]
      );
    },

    insertFinance: async (params: InsertFinanceParams) => {
      // shortcut: board events have no stored source ID; distinct identical payments need one.
      const res = await db.query(
        `INSERT INTO finances (season_id, user_id, round_id, date, type, amount, description)
         SELECT $1, $2, $3, $4, $5, $6, $7
         WHERE NOT EXISTS (
           SELECT 1 FROM finances
           WHERE season_id = $1
             AND user_id IS NOT DISTINCT FROM $2::text
             AND round_id IS NOT DISTINCT FROM $3::integer
             AND date IS NOT DISTINCT FROM $4::text
             AND type IS NOT DISTINCT FROM $5::text
             AND amount IS NOT DISTINCT FROM $6::integer
             AND description IS NOT DISTINCT FROM $7::text
         )`,
        [
          seasonId,
          params.user_id,
          params.round_id,
          params.date,
          params.type,
          params.amount,
          params.description,
        ]
      );
      return (res.rowCount ?? 0) > 0;
    },

    insertPorra: async (params: InsertPorraParams) => {
      const sql = `
        INSERT INTO porras (season_id, user_id, round_id, round_name, result, aciertos)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT(season_id, user_id, round_id) DO UPDATE SET
          result=excluded.result,
          aciertos=excluded.aciertos
        WHERE (porras.result, porras.aciertos) IS DISTINCT FROM (excluded.result, excluded.aciertos)
      `;
      const result = await db.query(sql, [
        seasonId,
        params.user_id,
        params.round_id,
        params.round_name,
        params.result,
        params.aciertos,
      ]);
      return (result.rowCount ?? 0) > 0;
    },

    insertPlayerFallback: async (params: InsertPlayerFallbackParams) => {
      const sql = `
        INSERT INTO players (
          id, name, position, 
          puntos, partidos_jugados, 
          played_home, played_away, 
          points_home, points_away, points_last_season
        ) 
        VALUES (
          $1, $2, $3, 
          $4, $5, 
          $6, $7, 
          $8, $9, $10
        )
        ON CONFLICT(id) DO NOTHING
      `;
      await db.query(sql, [
        params.id,
        params.name,
        params.position,
        params.puntos,
        params.partidos_jugados,
        params.played_home,
        params.played_away,
        params.points_home,
        params.points_away,
        params.points_last_season,
      ]);
    },
  };
}
