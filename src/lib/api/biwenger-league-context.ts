import { AsyncLocalStorage } from 'node:async_hooks';

const activeLeague = new AsyncLocalStorage<string>();

export function getBiwengerRunLeague(): string | undefined {
  return activeLeague.getStore();
}

export function withBiwengerRunLeague<T>(leagueId: string | null | undefined, run: () => T): T {
  return leagueId ? activeLeague.run(leagueId, run) : run();
}
