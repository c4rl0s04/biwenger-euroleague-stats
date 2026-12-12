import type { Pool } from 'pg';
import type {
  UpsertFixtureParams,
  UpsertStandingParams,
  UpsertTournamentParams,
} from '../../db/mutations/tournaments';

export interface TournamentSnapshot {
  tournament: Omit<UpsertTournamentParams, 'updated_at'> | null;
  phases: { id: number; type: string | null; name: string | null; order_index: number | null }[];
  fixtures: UpsertFixtureParams[];
  standings: UpsertStandingParams[];
}

export async function readTournament(
  db: Pick<Pool, 'query'>,
  seasonId: string,
  tournamentId: number
): Promise<TournamentSnapshot> {
  const { rows } = await db.query<TournamentSnapshot>(
    `SELECT
       (SELECT row_to_json(t) FROM (
         SELECT id, league_id, name, type, status, data_json FROM tournaments
         WHERE season_id = $1 AND id = $2
       ) t) AS tournament,
       COALESCE((SELECT json_agg(p ORDER BY p.id) FROM (
         SELECT id, name, type, order_index FROM tournament_phases
         WHERE season_id = $1 AND tournament_id = $2
       ) p), '[]') AS phases,
       COALESCE((SELECT json_agg(f ORDER BY f.id) FROM (
         SELECT id, tournament_id, phase_id, round_name, round_id, group_name, home_user_id,
                away_user_id, home_score, away_score, date, status FROM tournament_fixtures
         WHERE season_id = $1 AND tournament_id = $2
       ) f), '[]') AS fixtures,
       COALESCE((SELECT json_agg(s ORDER BY s.id) FROM (
         SELECT id, tournament_id, phase_name, group_name, user_id, position, points, won, lost,
                drawn, scored, against FROM tournament_standings
         WHERE season_id = $1 AND tournament_id = $2
       ) s), '[]') AS standings`,
    [seasonId, tournamentId]
  );
  return rows[0];
}
