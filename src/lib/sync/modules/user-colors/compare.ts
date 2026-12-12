import type { ActiveMember } from '../../repositories/members';
import type { prepareColors } from './prepare';

export function compareColors(expected: ActiveMember[], desired: ReturnType<typeof prepareColors>) {
  const saved = new Map(expected.map(({ id, color_index }) => [id, color_index]));
  return { expected, changes: desired.filter(({ id, color }) => saved.get(id) !== color) };
}
