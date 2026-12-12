import type { ActiveMember } from '../../repositories/members';

export function prepareColors(members: ActiveMember[]) {
  // The reader orders names using the database collation and user ID as a tiebreaker.
  return members.map(({ id }, index) => ({ id, color: index % 13 }));
}
