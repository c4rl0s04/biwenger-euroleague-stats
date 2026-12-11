import type { Pool } from 'pg';
import type { UpsertPlayerParams, UpsertTeamParams } from '../../db/mutations/players';

type PlayerSeason = Omit<UpsertPlayerParams, 'id' | 'name' | 'img'>;
export interface CataloguePlayerState {
  id: number;
  season: PlayerSeason | null;
}

export interface CatalogueTeamState {
  id: number;
  season: (Pick<UpsertTeamParams, 'name' | 'short_name'> & { img: string | null }) | null;
}

export async function readCataloguePlayers(
  db: Pick<Pool, 'query'>,
  seasonId: string,
  ids: number[]
) {
  const { rows } = await db.query<CataloguePlayerState>(
    `SELECT p.id, (
        SELECT row_to_json(ps) FROM (
          SELECT team_id, position, puntos, partidos_jugados, played_home, played_away,
                 points_home, points_away, points_last_season, status, price_increment, price
          FROM player_seasons WHERE season_id = $1 AND player_id = p.id
        ) ps
      ) AS season FROM players p WHERE p.id = ANY($2::int[]) ORDER BY p.id`,
    [seasonId, ids]
  );
  return rows;
}

export async function readCatalogueTeams(db: Pick<Pool, 'query'>, seasonId: string, ids: number[]) {
  const { rows } = await db.query<CatalogueTeamState>(
    `SELECT t.id, (
        SELECT row_to_json(ts) FROM (
          SELECT name, short_name, img FROM team_seasons WHERE season_id = $1 AND team_id = t.id
        ) ts
      ) AS season FROM teams t WHERE t.id = ANY($2::int[]) ORDER BY t.id`,
    [seasonId, ids]
  );
  return rows;
}
