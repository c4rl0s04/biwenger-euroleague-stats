import type { StoredOfficialScheduleGame } from '../../repositories/official-calendar';
import type { preparePostseasonSchedule } from './prepare';

export function comparePostseasonSchedule(
  schedule: ReturnType<typeof preparePostseasonSchedule>,
  expected: StoredOfficialScheduleGame[]
) {
  const byCode = new Map(expected.map((row) => [row.game_code, row]));
  const pending = new Map(
    expected
      .filter(
        (row) =>
          row.phase_code !== 'RS' &&
          row.is_played &&
          (row.home_score === null || row.away_score === null)
      )
      .map((row) => [
        row.game_code,
        {
          gameCode: row.game_code,
          homeTeamCode: row.home_team_code,
          awayTeamCode: row.away_team_code,
        },
      ])
  );
  const phases = { RS: 0, PI: 0, PO: 0, FF: 0 };
  const writes = schedule.filter(({ game, phase }) => {
    phases[phase]++;
    const saved = byCode.get(game.gameCode);
    pending.delete(game.gameCode);
    if (
      phase !== 'RS' &&
      game.isPlayed &&
      (saved?.home_score == null || saved?.away_score == null)
    ) {
      pending.set(game.gameCode, game);
    }
    return (
      !saved ||
      phase !== saved.phase_code ||
      (game.phase?.trim() || null) !== saved.round_code ||
      game.roundNumber !== saved.round_number ||
      game.homeTeamCode !== saved.home_team_code ||
      game.awayTeamCode !== saved.away_team_code ||
      (game.scheduledAt?.toISOString() ?? null) !== (saved.scheduled_at?.toISOString() ?? null) ||
      game.isPlayed !== saved.is_played
    );
  });
  return {
    writes,
    expected,
    pending: Array.from(pending.values()).sort((a, b) => a.gameCode - b.gameCode),
    phases,
  };
}
