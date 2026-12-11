import type { CataloguePlayerState, CatalogueTeamState } from '../../repositories/catalogue';
import type { prepareCatalogue } from './prepare';

export function compareCatalogue(
  prepared: ReturnType<typeof prepareCatalogue>,
  players: CataloguePlayerState[],
  teams: CatalogueTeamState[]
) {
  const playerById = new Map(players.map((row) => [row.id, row]));
  const teamById = new Map(teams.map((row) => [row.id, row]));
  const playerChanges = prepared.players.flatMap(({ row, detailsId }) => {
    const { id, name, img, ...fields } = row;
    const expected = playerById.get(id);
    const current = expected?.season;
    if (
      current &&
      (Object.keys(fields) as (keyof typeof fields)[]).every((key) => fields[key] === current[key])
    ) {
      return [];
    }
    return [{ row, detailsId, expected }];
  });
  const teamChanges = prepared.teams.flatMap((row) => {
    const expected = teamById.get(row.id);
    const current = expected?.season;
    if (
      current &&
      current.name === row.name &&
      current.short_name === row.short_name &&
      current.img !== null
    ) {
      return [];
    }
    return [{ row, expected }];
  });
  return { playerChanges, teamChanges };
}
