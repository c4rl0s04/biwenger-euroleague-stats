import 'server-only';

export {
  BiwengerProviderClient,
  biwengerProviderClient,
  createBiwengerProviderClient,
  type ProviderClientConfig,
} from './server/client';

export {
  readBiwengerRoundGames,
  parseBiwengerRoundGames,
  type BiwengerRoundGame,
} from './server/round-games';

export { verifyBiwengerManager } from './server/account-membership';

export { executeUserProviderCommand, executeUserProviderQuery } from './server/credentials';

export {
  BiwengerAuthError,
  BiwengerMutationError,
  BiwengerNetworkError,
  BiwengerProviderError,
  BiwengerRateLimitError,
  sanitizeErrorMessage,
} from './server/errors';

export {
  COMMAND_RETRY_POLICY,
  READ_RETRY_POLICY,
  executeWithRetry,
  type RetryContext,
} from './server/retry';

export type {
  BiwengerCommandOptions,
  BiwengerQueryOptions,
  BiwengerRequestContext,
  ProviderCommandResult,
  ProviderRetryPolicy,
} from './server/types';

export {
  acceptSellerOffer,
  readSellerOffer,
  readSellerSquad,
  parseScheduledSquad,
  squadEndpoint,
  type SellerContext,
} from './server/seller-resources';
export {
  isSuccessfulScheduledSnapshot,
  type ScheduledSnapshotScope,
} from './server/scheduled-snapshot';
export {
  readScheduledSnapshot,
  snapshotCoverage,
  type ScheduledObservation,
} from './server/snapshot-coverage';
export { parseScheduledLeague } from './server/scheduled-league';
