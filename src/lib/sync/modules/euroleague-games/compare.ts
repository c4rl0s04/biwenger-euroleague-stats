import type { OfficialGameDataInput } from '../../../db/mutations/official/game-data';
import type { planGamePlayerIdentities } from '../euroleague-master-data';

export function canSkipGame(
  game: Pick<OfficialGameDataInput, 'checksum' | 'finalized' | 'expectedChecksum'>,
  force: boolean,
  mapping: Awaited<ReturnType<typeof planGamePlayerIdentities>>,
  hasUnpersistedPlayers: boolean
) {
  return (
    game.finalized &&
    game.checksum !== null &&
    game.checksum === game.expectedChecksum &&
    !force &&
    !mapping.writes.length &&
    !hasUnpersistedPlayers
  );
}
