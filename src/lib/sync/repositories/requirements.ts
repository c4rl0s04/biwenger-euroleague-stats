const persistedInputs = {
  official_teams: {
    description: 'Official team mappings for the target season',
    sql: "SELECT EXISTS (SELECT 1 FROM official_team_mappings WHERE season_id = $1 AND provider = 'euroleague_advanced') AS ready",
  },
  linked_games: {
    description: 'Official game links for the target season',
    sql: 'SELECT EXISTS (SELECT 1 FROM matches WHERE season_id = $1 AND official_game_code IS NOT NULL) AS ready',
  },
  fantasy_players: {
    description: 'Fantasy player catalogue for the target season',
    sql: 'SELECT EXISTS (SELECT 1 FROM player_seasons WHERE season_id = $1) AS ready',
  },
  active_managers: {
    description: 'Active managers for the target season',
    sql: "SELECT EXISTS (SELECT 1 FROM user_seasons WHERE season_id = $1 AND COALESCE(status, 'active') = 'active') AS ready",
  },
} as const;

export type PersistedRequirement = keyof typeof persistedInputs;

export async function missingPersistedInput(
  db: { query: (sql: string, values: string[]) => Promise<{ rows: { ready: boolean }[] }> },
  seasonId: string,
  requirement: PersistedRequirement
) {
  const { sql, description } = persistedInputs[requirement];
  const result = await db.query(sql, [seasonId]);
  return result.rows[0]?.ready === true ? null : description;
}
