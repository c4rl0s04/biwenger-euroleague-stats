import type { BiwengerRoundGame } from '@/features/provider/server';
import type { OfficialScheduleGame } from '../../../api/euroleague/types';
import type { MatchMutations } from '../../../db/mutations/matches';
import type { OfficialTeamMappingRecord } from '../../repositories/sync-queries';
import type { StoredMatchLink } from '../../repositories/match-links';

export function roundNumber(name: string): number | null {
  const match = /(?:Jornada|Round)\s+(\d+)/i.exec(name);
  return match ? Number(match[1]) : null;
}

export function closestOfficialGame<
  T extends Pick<OfficialScheduleGame, 'roundNumber' | 'scheduledAt'>,
>(candidates: T[], expectedRound: number | null, biwengerDate: number | null): T | null {
  if (candidates.length === 0) return null;
  const ranked = candidates
    .map((game) => ({
      game,
      roundPenalty: expectedRound != null && game.roundNumber !== expectedRound ? 1 : 0,
      distance:
        biwengerDate && game.scheduledAt
          ? Math.abs(new Date(game.scheduledAt).getTime() - biwengerDate * 1000)
          : Number.MAX_SAFE_INTEGER,
    }))
    .sort(
      (left, right) => left.roundPenalty - right.roundPenalty || left.distance - right.distance
    );
  const [best, next] = ranked;
  if (next && best.roundPenalty === next.roundPenalty && best.distance === next.distance)
    return null;
  return best.game;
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
    const candidates = officialGames.filter(
      (item) => item.homeTeamCode === homeCode && item.awayTeamCode === awayCode
    );
    const official = closestOfficialGame(
      candidates,
      expectedRound,
      typeof game.date === 'number' ? game.date : null
    );

    if (!homeId || !awayId || !official) {
      unresolved.push(
        `Official game not linked for Biwenger game ${game.id} (${homeCode || homeId} vs ${awayCode || awayId})`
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
  expected: StoredMatchLink[]
) {
  const unresolved = [...candidates.unresolved];
  const writes = candidates.writes.filter((row) => {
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
