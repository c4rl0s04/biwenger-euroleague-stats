import { parseOfficialPhase } from '../../../api/euroleague/phase';
import type { OfficialGameReport, OfficialScheduleGame } from '../../../api/euroleague/types';

export function preparePostseasonSchedule(schedule: OfficialScheduleGame[], seasonYear: number) {
  if (!schedule.length) throw new Error(`Official schedule for ${seasonYear} is empty.`);
  return schedule.map((game) => ({ game, phase: parseOfficialPhase(game.roundCode, game.phase) }));
}

export function preparePostseasonScore(
  report: OfficialGameReport | null,
  game: { gameCode: number; homeTeamCode: string; awayTeamCode: string }
) {
  if (
    !report?.isPlayed ||
    report.homeScore == null ||
    report.awayScore == null ||
    !Number.isSafeInteger(report.homeScore) ||
    !Number.isSafeInteger(report.awayScore) ||
    report.homeScore < 0 ||
    report.awayScore < 0
  )
    return null;
  if (report.homeTeamCode !== game.homeTeamCode || report.awayTeamCode !== game.awayTeamCode) {
    throw new Error(`Official game ${game.gameCode} report teams do not match the schedule.`);
  }
  return { gameCode: game.gameCode, homeScore: report.homeScore, awayScore: report.awayScore };
}
