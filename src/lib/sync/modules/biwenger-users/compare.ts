import type { UpsertUserParams } from '../../../db/mutations/users';
import type { StoredMember } from '../../repositories/members';

export function compareMembers(members: UpsertUserParams[], stored: StoredMember[]) {
  const byId = new Map(stored.map((row) => [row.id, row]));
  const active = new Set(members.map((row) => row.id));
  const updates = members.filter(({ id, name, icon }) => {
    const current = byId.get(id);
    return (
      !current ||
      current.name !== name ||
      current.global_name !== name ||
      current.status !== 'active' ||
      (icon !== null && current.icon !== icon)
    );
  });
  const deactivate = stored.some(({ id, status }) => !active.has(id) && status !== 'inactive');
  return { updates, deactivate, active: Array.from(active) };
}
