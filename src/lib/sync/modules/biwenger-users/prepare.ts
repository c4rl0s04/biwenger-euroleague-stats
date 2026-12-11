import { z } from 'zod';

const member = z.object({
  id: z.union([z.int().positive(), z.string().regex(/^[1-9]\d*$/)]),
  name: z.string().refine((name) => name.trim().length > 0 && !name.includes('\0')),
  icon: z
    .string()
    .refine((icon) => !icon.includes('\0'))
    .nullish(),
});

const leagueStandings = z.object({ data: z.object({ standings: z.array(member).min(1) }) });

export function prepareMembers(payload: unknown) {
  const league = leagueStandings.safeParse(payload);
  if (!league.success) throw new Error('Biwenger returned empty or invalid league standings.');
  const members = league.data.data.standings.map(({ id, name, icon }) => ({
    id: String(id),
    name,
    icon: icon?.trim() ? `https://cdn.biwenger.com/${icon}` : null,
  }));
  if (new Set(members.map(({ id }) => id)).size !== members.length) {
    throw new Error('Biwenger league standings contain duplicate member IDs.');
  }
  return members;
}
