import { Pool } from 'pg';
import { CONFIG } from '../../config';

// Using a loose type for the db client to support both pg.Pool and the mock object
export type DbClient =
  | Pool
  | {
      query: (sql: string, params?: any[]) => Promise<{ rows: any[]; rowCount: number }>;
    };

// ==========================================
// INTERFACES
// ==========================================

export interface UpsertPlayerParams {
  id: number;
  name: string;
  team_id?: number | null;
  position?: string | null;
  puntos?: number | null;
  partidos_jugados?: number | null;
  played_home?: number | null;
  played_away?: number | null;
  points_home?: number | null;
  points_away?: number | null;
  points_last_season?: number | null;
  status?: string | null;
  price_increment?: number | null;
  price?: number | null;
  img?: string | null;
}

export interface UpdatePlayerDetailsParams {
  country: string | null;
  birth_date: string | null;
  height: number | null;
  weight: number | null;
  id: number; // biwenger_id
}

export interface UpsertTeamParams {
  id: number;
  name: string;
  short_name: string;
  img: string;
}

export interface PlayerMutations {
  upsertPlayer: (params: UpsertPlayerParams, ensureOnly?: boolean) => Promise<void>;
  updatePlayerDetails: (params: UpdatePlayerDetailsParams) => Promise<boolean>;
  getLastDate: (playerId: number) => Promise<{ last_date: Date | string } | undefined>;
  getPlayerBioStatus: (
    playerId: number
  ) => Promise<{ birth_date: string; height: number; weight: number } | undefined>;
  upsertTeam: (params: UpsertTeamParams) => Promise<void>;
}

export interface PlayerMutationOptions {
  seasonId?: string;
}

/**
 * Player Mutations (Postgres)
 * Handles Write operations for users, players, and teams tables.
 */
export function preparePlayerMutations(
  db: DbClient,
  options: PlayerMutationOptions = {}
): PlayerMutations {
  const seasonId = options.seasonId ?? CONFIG.SEASON.ID;

  return {
    // Insert/Update Player Core Data
    upsertPlayer: async (params: UpsertPlayerParams, ensureOnly = false) => {
      await db.query(
        `
        INSERT INTO players (id, name, img)
        VALUES ($1, $2, $3)
        ON CONFLICT(id) DO NOTHING
      `,
        [params.id, params.name, params.img]
      );

      await db.query(
        `
        INSERT INTO player_seasons (
          season_id, player_id, team_id, position,
          puntos, partidos_jugados,
          played_home, played_away,
          points_home, points_away, points_last_season,
          status, price_increment, price, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW())
        ON CONFLICT(season_id, player_id) ${
          ensureOnly
            ? 'DO NOTHING'
            : `DO UPDATE SET
          team_id = excluded.team_id,
          position = excluded.position,
          puntos = excluded.puntos,
          partidos_jugados = excluded.partidos_jugados,
          played_home = excluded.played_home,
          played_away = excluded.played_away,
          points_home = excluded.points_home,
          points_away = excluded.points_away,
          points_last_season = excluded.points_last_season,
          status = excluded.status,
          price_increment = excluded.price_increment,
          price = excluded.price,
          updated_at = NOW()`
        }
      `,
        [
          seasonId,
          params.id,
          params.team_id,
          params.position,
          params.puntos,
          params.partidos_jugados,
          params.played_home,
          params.played_away,
          params.points_home,
          params.points_away,
          params.points_last_season,
          params.status,
          params.price_increment,
          params.price,
        ]
      );
    },

    // Update bio data fetched from details API
    updatePlayerDetails: async (params: UpdatePlayerDetailsParams) => {
      const sql = `
        UPDATE players
        SET birth_date = CASE WHEN NULLIF(btrim(birth_date), '') IS NULL THEN COALESCE($1::text, birth_date) ELSE birth_date END,
            height = COALESCE(height, $2::int),
            weight = COALESCE(weight, $3::int),
            country = CASE WHEN NULLIF(btrim(country), '') IS NULL THEN COALESCE($5::text, country) ELSE country END
        WHERE id = $4::int
          AND ((NULLIF(btrim(birth_date), '') IS NULL AND $1::text IS NOT NULL)
            OR (height IS NULL AND $2::int IS NOT NULL)
            OR (weight IS NULL AND $3::int IS NOT NULL)
            OR (NULLIF(btrim(country), '') IS NULL AND $5::text IS NOT NULL))
      `;
      const result = await db.query(sql, [
        params.birth_date,
        params.height,
        params.weight,
        params.id,
        params.country,
      ]);
      return (result.rowCount ?? 0) > 0;
    },

    // Get Last Market Value Date (for incremental sync)
    getLastDate: async (playerId: number) => {
      const res = await db.query(
        'SELECT max(date) as last_date FROM market_values WHERE season_id = $1 AND player_id = $2',
        [seasonId, playerId]
      );
      return res.rows[0];
    },

    // Check for missing bio data (for self-healing sync)
    getPlayerBioStatus: async (playerId: number) => {
      const res = await db.query('SELECT birth_date, height, weight FROM players WHERE id = $1', [
        playerId,
      ]);
      return res.rows[0]; // Returns undefined if not found, or row object
    },

    // Insert/Update Team (for Team Sync)
    upsertTeam: async (params: UpsertTeamParams) => {
      await db.query(
        `
        INSERT INTO teams (id, name, short_name, img)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT(id) DO NOTHING
      `,
        [params.id, params.name, params.short_name, params.img]
      );

      await db.query(
        `
        INSERT INTO team_seasons (season_id, team_id, name, short_name, img, updated_at)
        VALUES ($1, $2, $3, $4, $5, NOW())
        ON CONFLICT(season_id, team_id) DO UPDATE SET
          name = excluded.name,
          short_name = excluded.short_name,
          img = COALESCE(team_seasons.img, excluded.img),
          updated_at = NOW()
      `,
        [seasonId, params.id, params.name, params.short_name, params.img]
      );
    },
  };
}
