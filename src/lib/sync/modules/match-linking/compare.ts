import { resolveOfficialGame } from '@/lib/competition/public';
import type { BiwengerRoundGame } from '@/features/provider/server';
import type { OfficialScheduleGame } from '../../../api/euroleague/types';
import type { MatchMutations } from '../../../db/mutations/matches';
import type { OfficialTeamMappingRecord } from '../../repositories/sync-queries';
import type { StoredMatchLink } from '../../repositories/match-links';

export function roundNumber(name: string): number | null {
  const match = /(?:Jornada|Round)\s+(\d+)/i.exec(name);
  return match ? Number(match[1]) : null;
}

export function proposeMatchLinks(
  games: BiwengerRoundGame[],
  officialGames: OfficialScheduleGame[],
  mappingResult: OfficialTeamMappingRecord[],
  round: { id: number; name: string }
) {
  const expectedRound = roundNumber(round.name);
  const codeByTeam = new Map<number, string>(
    mappingResult.map((row: any) => [
      row.teamId ?? row.team_id,
      row.providerTeamCode ?? row.provider_team_code,
    ])
  );
  const writes: Parameters<MatchMutations['upsertMatch']>[0][] = [];
  const unresolved: string[] = [];

  for (const game of games) {
    const homeId = game.home?.id;
    const awayId = game.away?.id;
    const homeCode = homeId != null ? codeByTeam.get(homeId) : undefined;
    const awayCode = awayId != null ? codeByTeam.get(awayId) : undefined;
    const { official, reason } = resolveOfficialGame(
      officialGames,
      homeCode,
      awayCode,
      expectedRound,
      typeof game.date === 'number' ? game.date : null
    );
    if (!homeId || !awayId || !official) {
      unresolved.push(
        `${reason} for Biwenger game ${game.id} (${homeCode || homeId} vs ${awayCode || awayId})`
      );
      continue;
    }

    writes.push({
      round_id: round.id,
      round_name: round.name,
      home_id: homeId,
      away_id: awayId,
      date: official.scheduledAt ? new Date(official.scheduledAt).toISOString() : null,
      status: official.isPlayed ? 'finished' : 'scheduled',
      official_game_code: official.gameCode,
      arena_code: official.arenaCode,
      arena_name: official.arenaName,
      arena_capacity: official.arenaCapacity,
    });
  }
  return { writes, unresolved };
}

export function compareMatchLinks(
  candidates: ReturnType<typeof proposeMatchLinks>,
  expected: StoredMatchLink[],
  contested: ReadonlySet<number> = new Set()
) {
  const unresolved = [...candidates.unresolved];
  const writes = candidates.writes.filter((row) => {
    if (row.official_game_code != null && contested.has(row.official_game_code)) {
      unresolved.push(
        `Round ${row.round_id}: competing claims for official game ${row.official_game_code}.`
      );
      return false;
    }
    const saved = expected.find(
      (match) =>
        match.round_id === row.round_id &&
        match.home_id === row.home_id &&
        match.away_id === row.away_id
    );
    const assigned = expected.some(
      (match) => match !== saved && match.official_game_code === row.official_game_code
    );
    const competingTeam = expected.some(
      (match) =>
        match !== saved &&
        match.round_id === row.round_id &&
        [row.home_id, row.away_id].some((id) => match.home_id === id || match.away_id === id)
    );
    const conflicts =
      (saved?.official_game_code != null && saved.official_game_code !== row.official_game_code) ||
      assigned ||
      competingTeam;
    if (conflicts) {
      unresolved.push(
        `Round ${row.round_id}: official game ${row.official_game_code} conflicts with a saved match link.`
      );
      return false;
    }
    return (
      !saved ||
      saved.official_game_code !== row.official_game_code ||
      saved.round_name !== row.round_name ||
      (row.date != null && saved.date?.toISOString() !== row.date) ||
      (row.arena_code != null && saved.arena_code !== row.arena_code) ||
      (row.arena_name != null && saved.arena_name !== row.arena_name) ||
      (row.arena_capacity != null && saved.arena_capacity !== row.arena_capacity) ||
      (!['live', 'finished'].includes(saved.status) && saved.status !== row.status)
    );
  });
  return { writes, unresolved, expected };
}
