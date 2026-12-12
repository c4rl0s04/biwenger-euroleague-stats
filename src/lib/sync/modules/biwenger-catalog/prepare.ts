import { getShortTeamName } from '@/lib/competition/public';
import { CONFIG } from '../../../config';
import { parseBiwengerPlayerBiography } from './biography';
import type { BiwengerCompetitionSnapshot } from '../../context';

export interface CanonicalBiwengerPlayerSnapshot {
  id: number;
  name: string;
  teamId: number | null;
  position: string | null;
  points: number | null;
  pointsHome: number | null;
  pointsAway: number | null;
  playedHome: number | null;
  playedAway: number | null;
  gamesPlayed: number | null;
  pointsLastSeason: number | null;
  status: string | null;
  priceIncrement: number | null;
  price: number | null;
  img: string | null;
}

export function parseBiwengerNumeric(
  val: unknown,
  fieldName: string,
  playerId: number | string
): number | null {
  if (val === null || val === undefined) {
    return null;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '') {
      return null;
    }
    const n = Number(trimmed);
    if (!Number.isFinite(n)) {
      throw new Error(
        `Malformed numeric value for ${fieldName} on player ${playerId}: ${JSON.stringify(val)}`
      );
    }
    return n;
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) {
      throw new Error(`Malformed numeric value for ${fieldName} on player ${playerId}: ${val}`);
    }
    return val;
  }
  throw new Error(
    `Malformed numeric value for ${fieldName} on player ${playerId}: ${JSON.stringify(val)}`
  );
}

export function normalizeBiwengerPlayer(
  rawId: string | number,
  raw: any,
  positions: Record<string | number, string> = {}
): CanonicalBiwengerPlayerSnapshot {
  const id = typeof rawId === 'number' ? rawId : parseInt(String(rawId), 10);
  if (!id || !Number.isFinite(id) || id <= 0) {
    throw new Error(`Invalid player id: ${JSON.stringify(rawId)}`);
  }
  if (!raw || typeof raw !== 'object') {
    throw new Error(`Invalid player raw payload for player ${id}`);
  }
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) {
    throw new Error(`Missing required player name for player ${id}`);
  }

  const playedHome = parseBiwengerNumeric(raw.playedHome, 'playedHome', id);
  const playedAway = parseBiwengerNumeric(raw.playedAway, 'playedAway', id);
  let gamesPlayed: number | null = null;
  if (playedHome != null || playedAway != null) {
    gamesPlayed = (playedHome ?? 0) + (playedAway ?? 0);
  }

  const rawPos = raw.position != null ? positions[raw.position] : null;

  return {
    id,
    name,
    teamId: parseBiwengerNumeric(raw.teamID ?? raw.team_id, 'teamID', id),
    position: rawPos != null && rawPos.trim() !== '' ? rawPos.trim() : null,
    points: parseBiwengerNumeric(raw.points, 'points', id),
    pointsHome: parseBiwengerNumeric(raw.pointsHome, 'pointsHome', id),
    pointsAway: parseBiwengerNumeric(raw.pointsAway, 'pointsAway', id),
    playedHome,
    playedAway,
    gamesPlayed,
    pointsLastSeason: parseBiwengerNumeric(raw.pointsLastSeason, 'pointsLastSeason', id),
    status:
      raw.status != null && String(raw.status).trim() !== '' ? String(raw.status).trim() : null,
    priceIncrement: parseBiwengerNumeric(raw.priceIncrement, 'priceIncrement', id),
    price: parseBiwengerNumeric(raw.price, 'price', id),
    img: raw.img ? String(raw.img) : null,
  };
}

export function prepareCatalogue(source: BiwengerCompetitionSnapshot) {
  const teams = Object.entries(source.teams).map(([key, team]) => {
    const id = Number(key);
    const name = typeof team?.name === 'string' ? team.name.trim() : '';
    if (!Number.isSafeInteger(id) || id <= 0 || !name) {
      throw new Error('Biwenger catalogue contains a team with an invalid ID or name.');
    }
    return {
      id,
      name,
      short_name: getShortTeamName(name),
      img: team.img || `https://cdn.biwenger.com/teams/${id}.png`,
    };
  });
  const players = Object.entries(source.players).map(([id, raw]) => {
    const player = normalizeBiwengerPlayer(id, raw, CONFIG.POSITIONS);
    return {
      detailsId: raw.slug || raw.id || player.id,
      row: {
        id: player.id,
        name: player.name,
        team_id: player.teamId,
        position: player.position,
        puntos: player.points,
        partidos_jugados: player.gamesPlayed,
        played_home: player.playedHome,
        played_away: player.playedAway,
        points_home: player.pointsHome,
        points_away: player.pointsAway,
        points_last_season: player.pointsLastSeason,
        status: player.status,
        price_increment: player.priceIncrement,
        price: player.price,
        img: player.img,
      },
    };
  });
  return { teams, players };
}

export function prepareLatePlayer(response: unknown, playerId: number) {
  const raw = (response as { data?: Record<string, unknown> })?.data;
  if (!raw || Number(raw.id) !== playerId)
    throw new Error(`Biwenger detail ID mismatch for player ${playerId}.`);
  const player = normalizeBiwengerPlayer(
    playerId,
    { ...raw, team_id: (raw.team as { id?: number })?.id },
    CONFIG.POSITIONS
  );
  return {
    row: {
      id: player.id,
      name: player.name,
      team_id: player.teamId,
      position: player.position,
      status: player.status,
      price: player.price,
      img: player.img,
    },
    biography: parseBiwengerPlayerBiography(response, playerId),
  };
}
