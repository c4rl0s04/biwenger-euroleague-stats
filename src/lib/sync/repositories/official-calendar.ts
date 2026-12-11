import type { Pool } from 'pg';
import type { OfficialPhase } from '../../api/euroleague/phase';

export interface StoredOfficialScheduleGame {
  game_code: number;
  phase_code: OfficialPhase;
  round_code: string | null;
  round_number: number | null;
  home_team_code: string;
  away_team_code: string;
  scheduled_at: Date | null;
  is_played: boolean;
  home_score: number | null;
  away_score: number | null;
}

export async function readOfficialSchedule(db: Pick<Pool, 'query'>, season: string) {
  const { rows } = await db.query<StoredOfficialScheduleGame>(
    `SELECT game_code, phase_code, round_code, round_number, home_team_code, away_team_code,
            scheduled_at, is_played, home_score, away_score
     FROM official_schedule_games WHERE season_id = $1 ORDER BY game_code`,
    [season]
  );
  return rows;
}

export async function readMasterCalendar(db: Pick<Pool, 'query'>, season: string) {
  const matches = await db.query<{
    gameCode: number;
    date: Date | null;
    status: string | null;
    arenaCode: string | null;
    arenaName: string | null;
    arenaCapacity: number | null;
  }>(
    `SELECT official_game_code AS "gameCode", date AT TIME ZONE 'UTC' AS date, status,
              arena_code AS "arenaCode", arena_name AS "arenaName", arena_capacity AS "arenaCapacity"
       FROM matches WHERE season_id = $1 AND official_game_code IS NOT NULL ORDER BY id`,
    [season]
  );
  const standings = await db.query<{
    roundNumber: number;
    teamCode: string;
    position: number | null;
    gamesPlayed: number | null;
    gamesWon: number | null;
    gamesLost: number | null;
    pointsFor: number | null;
    pointsAgainst: number | null;
    raw: unknown;
  }>(
    `SELECT round_number AS "roundNumber", team_code AS "teamCode", position,
              games_played AS "gamesPlayed", games_won AS "gamesWon", games_lost AS "gamesLost",
              points_for AS "pointsFor", points_against AS "pointsAgainst", raw_payload AS raw
       FROM official_team_standings WHERE season_id = $1 ORDER BY round_number, team_code`,
    [season]
  );
  return { matches: matches.rows, standings: standings.rows };
}
