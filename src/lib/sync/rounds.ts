export interface BiwengerRound {
  id: number;
  name: string;
  status?: string;
  [key: string]: unknown;
}

const postponedLabel = /\((?:aplazad[ao]|postponed)\)/i;

export function normalizeRoundName(name: string | undefined): string {
  if (!name) return '';
  return name
    .replace(/^Round\s+(\d+)/i, 'Jornada $1')
    .replace(postponedLabel, '')
    .replace(/\s*Playoff\s*/i, '')
    .replace(/\s*Eliminatoria\s*/i, 'Eliminatoria')
    .replace(/\s*Final Four\s*/i, 'Final Four')
    .trim();
}

export function isCompetitionRound(round: BiwengerRound): boolean {
  return /Jornada|^Round\s+\d+|Playoff|Final Four|Eliminatoria|Play-In/i.test(round.name || '');
}

export function canonicalRoundIds(rounds: BiwengerRound[]): Map<string, number> {
  const result = new Map<string, number>();
  for (const round of [...rounds].sort((left, right) => left.id - right.id)) {
    const normalized = normalizeRoundName(round.name);
    if (!result.has(normalized) || round.id < result.get(normalized)!) {
      result.set(normalized, round.id);
    }
  }
  return result;
}

export function resolveRoundId(
  round: Pick<BiwengerRound, 'id' | 'name'>,
  roundIds: Map<string, number>
): number {
  const normalized = normalizeRoundName(round.name);
  if (normalized.includes('Jornada') && roundIds.has(normalized)) {
    return roundIds.get(normalized)!;
  }
  return round.id;
}

export function relevantRounds(rounds: BiwengerRound[]): BiwengerRound[] {
  let eliminationIndex = 1;
  return [...rounds]
    .sort((left, right) => left.id - right.id)
    .filter(isCompetitionRound)
    .map((round) => {
      const normalized = normalizeRoundName(round.name);
      return {
        ...round,
        name: normalized === 'Eliminatoria' ? `Eliminatoria ${eliminationIndex++}` : normalized,
      };
    });
}

export interface RoundSource {
  id: number;
  status?: string;
  postponed: boolean;
}

// IDs identify sources, never revision order. A scheduled replay is not authoritative yet.
export function sourcePriority(source: RoundSource) {
  if (!source.postponed) return 0;
  return source.status === 'active' || source.status === 'finished' ? 1 : -1;
}

export function groupRounds(calendar: BiwengerRound[], resolve: (round: BiwengerRound) => number) {
  const raw = new Map(calendar.map((round) => [round.id, round]));
  return Array.from(Map.groupBy(relevantRounds(calendar), resolve), ([dbId, rounds]) => {
    const sources = Array.from(new Set(rounds.map((r) => r.id)), (id) => {
      const source = raw.get(id)!;
      return {
        id,
        status: source.status,
        postponed: postponedLabel.test(source.name),
      };
    });
    return { ...rounds[0], dbId, sources };
  });
}
