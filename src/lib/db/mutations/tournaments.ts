import type { Pool } from 'pg';
import { inTransaction } from '../transaction';
import type { SyncExecutionContext } from '../../sync/context';
import { readTournament } from '../../sync/repositories/tournaments';
import type { compareTournament } from '../../sync/modules/biwenger-tournaments/compare';

import { pool as defaultDb } from '../client';
import { CONFIG } from '../../config';

// ==========================================
// INTERFACES
// ==========================================

export interface UpsertTournamentParams {
  id: number;
  league_id: number;
  name: string;
  type: string;
  status: string;
  data_json: string | null;
  updated_at: number;
}

export interface TournamentMutationOptions {
  seasonId?: string;
}

export type TournamentDbClient = {
  query: (sql: string, params?: any[]) => Promise<{ rows: any[]; rowCount?: number | null }>;
};

export interface TournamentMutations {
  upsertTournament: (tournament: UpsertTournamentParams) => Promise<void>;
  upsertPhase: (phase: UpsertPhaseParams) => Promise<number>;
  upsertFixture: (fixture: UpsertFixtureParams) => Promise<void>;
  upsertStanding: (standing: UpsertStandingParams) => Promise<void>;
}

export interface UpsertPhaseParams {
  tournament_id: number;
  name: string;
  type: string;
  order_index: number;
  id?: number;
}

export interface UpsertFixtureParams {
  id: number;
  tournament_id: number;
  phase_id: number | null;
  round_name: string | null;
  round_id: number | null;
  group_name: string | null;
  home_user_id: string | null; // text in schema
  away_user_id: string | null; // text in schema
  home_score: number | null;
  away_score: number | null;
  date: number | null; // stored as integer in schema for fixtures
  status: string | null;
}

export interface UpsertStandingParams {
  tournament_id: number;
  phase_name: string | null;
  group_name: string | null;
  user_id: string | null; // text in schema
  position: number | null;
  points: number | null;
  won: number | null;
  lost: number | null;
  drawn: number | null;
  scored: number | null;
  against: number | null;
}

// ==========================================
// MUTATIONS
// ==========================================

export function prepareTournamentMutations(
  db: TournamentDbClient = defaultDb,
  options: TournamentMutationOptions = {}
): TournamentMutations {
  const seasonId = options.seasonId ?? CONFIG.SEASON.ID;

  return {
    upsertTournament: async (tournament: UpsertTournamentParams) => {
      const { id, league_id, name, type, status, data_json, updated_at } = tournament;

      await db.query(
        `
        INSERT INTO tournaments (season_id, id, league_id, name, type, status, data_json, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT(season_id, id) DO UPDATE SET
          league_id = EXCLUDED.league_id,
          name = EXCLUDED.name,
          type = EXCLUDED.type,
          status = EXCLUDED.status,
          data_json = EXCLUDED.data_json,
          updated_at = EXCLUDED.updated_at
      `,
        [seasonId, id, league_id, name, type, status, data_json, updated_at]
      );
    },

    upsertPhase: async (phase: UpsertPhaseParams): Promise<number> => {
      const { tournament_id, name, type, order_index, id } = phase;
      if (id !== undefined) {
        const updated = await db.query(
          `UPDATE tournament_phases SET name = $4, type = $5, order_index = $6
           WHERE season_id = $1 AND tournament_id = $2 AND id = $3 RETURNING id`,
          [seasonId, tournament_id, id, name, type, order_index]
        );
        if (!updated.rows.length) throw new Error(`Tournament phase ${id} no longer exists.`);
        return id;
      }

      // Note: We don't have a stable ID from API for phases usually,
      // but we have a unique constraint on (season_id, tournament_id, order_index).
      const res = await db.query(
        `
        INSERT INTO tournament_phases (season_id, tournament_id, name, type, order_index)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT(season_id, tournament_id, order_index) DO UPDATE SET
          name = EXCLUDED.name,
          type = EXCLUDED.type
        RETURNING id
      `,
        [seasonId, tournament_id, name, type, order_index]
      );

      return res.rows[0].id; // RETURNING clause ensures we get the ID
    },

    upsertFixture: async (fixture: UpsertFixtureParams) => {
      const {
        id,
        tournament_id,
        phase_id,
        round_name,
        round_id,
        group_name,
        home_user_id,
        away_user_id,
        home_score,
        away_score,
        date,
        status,
      } = fixture;

      await db.query(
        `
        INSERT INTO tournament_fixtures (
          season_id, id, tournament_id, phase_id,
          round_name, round_id, group_name,
          home_user_id, away_user_id,
          home_score, away_score,
          date, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        ON CONFLICT(season_id, tournament_id, id) DO UPDATE SET
          phase_id = EXCLUDED.phase_id,
          round_name = EXCLUDED.round_name,
          round_id = EXCLUDED.round_id,
          group_name = EXCLUDED.group_name,
          home_user_id = EXCLUDED.home_user_id,
          away_user_id = EXCLUDED.away_user_id,
          home_score = EXCLUDED.home_score,
          away_score = EXCLUDED.away_score,
          date = EXCLUDED.date,
          status = EXCLUDED.status
      `,
        [
          seasonId,
          id,
          tournament_id,
          phase_id,
          round_name,
          round_id,
          group_name,
          home_user_id,
          away_user_id,
          home_score,
          away_score,
          date,
          status,
        ]
      );
    },

    upsertStanding: async (standing: UpsertStandingParams) => {
      const {
        tournament_id,
        phase_name,
        group_name,
        user_id,
        position,
        points,
        won,
        lost,
        drawn,
        scored,
        against,
      } = standing;

      await db.query(
        `
        WITH existing AS (
          SELECT id FROM tournament_standings
          WHERE season_id = $1 AND tournament_id = $2
            AND phase_name IS NOT DISTINCT FROM $3
            AND group_name IS NOT DISTINCT FROM $4
            AND user_id IS NOT DISTINCT FROM $5
        ), updated AS (
          UPDATE tournament_standings
          SET position = $6, points = $7, won = $8, lost = $9, drawn = $10, scored = $11, against = $12
          WHERE id = (SELECT id FROM existing)
        )
        INSERT INTO tournament_standings (
          season_id, tournament_id, phase_name, group_name, user_id, position, points, won, lost, drawn, scored, against
        )
        SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
        WHERE NOT EXISTS (SELECT 1 FROM existing)
        ON CONFLICT(season_id, tournament_id, phase_name, group_name, user_id) DO UPDATE SET
          position = EXCLUDED.position,
          points = EXCLUDED.points,
          won = EXCLUDED.won,
          lost = EXCLUDED.lost,
          drawn = EXCLUDED.drawn,
          scored = EXCLUDED.scored,
          against = EXCLUDED.against
      `,
        [
          seasonId,
          tournament_id,
          phase_name,
          group_name,
          user_id,
          position,
          points,
          won,
          lost,
          drawn,
          scored,
          against,
        ]
      );
    },
  };
}

const defaultMutations = prepareTournamentMutations(defaultDb);

export async function upsertTournament(tournament: UpsertTournamentParams): Promise<void> {
  return defaultMutations.upsertTournament(tournament);
}

export async function upsertPhase(phase: UpsertPhaseParams): Promise<number> {
  return defaultMutations.upsertPhase(phase);
}

export async function upsertFixture(fixture: UpsertFixtureParams): Promise<void> {
  return defaultMutations.upsertFixture(fixture);
}

export async function upsertStanding(standing: UpsertStandingParams): Promise<void> {
  return defaultMutations.upsertStanding(standing);
}

export type TournamentWriterFactory = (
  db: unknown,
  options: { seasonId: string }
) => TournamentMutations;

export async function applyTournament(
  db: SyncExecutionContext['db'],
  seasonId: string,
  plan: ReturnType<typeof compareTournament>,
  createWriter?: TournamentWriterFactory
) {
  if (createWriter) {
    await persistTournament(createWriter(db, { seasonId }), plan);
    return true;
  }
  if (!db || 'release' in db) throw new Error('Tournament sync requires a pool.');
  return inTransaction(db as Pool, async (client) => {
    await client.query(
      'LOCK TABLE tournaments, tournament_phases, tournament_fixtures, tournament_standings IN SHARE ROW EXCLUSIVE MODE'
    );
    const current = await readTournament(client, seasonId, plan.id);
    if (JSON.stringify(current) !== JSON.stringify(plan.expected)) return false;
    await persistTournament(prepareTournamentMutations(client, { seasonId }), plan);
    return true;
  });
}

async function persistTournament(
  writer: TournamentMutations,
  plan: ReturnType<typeof compareTournament>
) {
  if (plan.tournament) await writer.upsertTournament(plan.tournament);
  const phaseIds = new Map(plan.activePhaseIds);
  for (const phase of plan.phases) {
    const id = await writer.upsertPhase({
      tournament_id: plan.id,
      ...(phase.id === undefined ? {} : { id: phase.id }),
      name: phase.name,
      type: phase.type,
      order_index: phase.order,
    });
    phaseIds.set(phase.type, id);
  }
  for (const { phaseType, ...fixture } of plan.fixtures) {
    await writer.upsertFixture({ ...fixture, phase_id: phaseIds.get(phaseType)! });
  }
  for (const row of plan.standings) await writer.upsertStanding(row);
}
