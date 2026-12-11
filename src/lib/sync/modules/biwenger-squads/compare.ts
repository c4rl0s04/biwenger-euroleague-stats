import { sameOwnership, type OwnerAssignment } from '../../repositories/ownership';

export function compareOwnership(
  users: { id: string }[],
  current: OwnerAssignment[],
  ownership: OwnerAssignment[]
) {
  return {
    activeUserIds: new Set(users.map(({ id }) => id)),
    expected: current,
    ownership,
    changed: !sameOwnership(current, ownership),
  };
}
