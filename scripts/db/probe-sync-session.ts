import { randomInt } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import { createCliPool } from '../../src/lib/db/cli';
import { buildPoolConfig } from '../../src/lib/db/connection-config';
import { inTransaction } from '../../src/lib/db/transaction';

const sessionWait = Number(process.argv[2] ?? 0);
const { host, port = 5432 } = buildPoolConfig(process.env);
const isPooler = /\.pooler\.supabase\.com\.?$/i.test(host ?? '');
const isDirect = /^db\.[a-z0-9]+\.supabase\.co\.?$/i.test(host ?? '');
const target =
  (isPooler || isDirect) && port === 6543
    ? 'supabase-transaction'
    : isPooler && port === 5432
      ? 'supabase-session'
      : isDirect && port === 5432
        ? 'supabase-direct'
        : 'other-postgres';

const pool = createCliPool();
const report = (stage: string) =>
  console.log(JSON.stringify({ probe: 'sync-session', target, stage }));
pool.on('error', () => report('idle-pool-client-error'));
let failure = 'connect-owner';

try {
  const owner = await pool.connect();
  let disconnected = false;
  owner.on('error', () => {
    disconnected = true;
    report('owner-disconnected');
  });
  try {
    if (target === 'supabase-transaction') {
      failure = 'check-transaction-endpoint';
      await owner.query('SELECT pg_backend_pid()');
      failure = 'transaction-endpoint-does-not-support-session-locks';
      throw new Error();
    }

    // PostgreSQL separates two-integer keys from the bigint keys used by sync.
    const key = [0x424957, randomInt(1, 0x7fffffff)];
    failure = 'acquire';
    const acquisition = await owner.query<{ pid: number; acquired: boolean }>(
      'SELECT pg_backend_pid() AS pid, pg_try_advisory_lock($1::int, $2::int) AS acquired',
      key
    );
    const first = acquisition.rows[0];
    if (!first?.acquired) throw new Error();
    report('acquired');

    const checkContender = async (expected: boolean) => {
      const row = await inTransaction(pool, async (contender) => {
        const result = await contender.query<{ pid: number; acquired: boolean }>(
          'SELECT pg_backend_pid() AS pid, pg_try_advisory_xact_lock($1::int, $2::int) AS acquired',
          key
        );
        return result.rows[0];
      });
      if (!row || row.pid === first.pid || row.acquired !== expected) throw new Error();
    };

    failure = 'contender-before-idle';
    await checkContender(false);
    report('contended');
    failure = 'owner-transaction';
    try {
      await owner.query('BEGIN READ ONLY');
      const result = await owner.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
      if (result.rows[0]?.pid !== first.pid) throw new Error();
      await owner.query('COMMIT');
    } catch (error) {
      await owner.query('ROLLBACK').catch(() => undefined);
      throw error;
    }

    failure = 'owner-affinity-after-idle';
    await setTimeout(sessionWait);
    if (disconnected) throw new Error();
    const after = await owner.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
    if (after.rows[0]?.pid !== first.pid) throw new Error();
    report('affinity-confirmed');
    failure = 'contender-after-idle';
    await checkContender(false);
    report('still-contended');

    failure = 'release';
    const release = await owner.query<{ pid: number; unlocked: boolean }>(
      'SELECT pg_backend_pid() AS pid, pg_advisory_unlock($1::int, $2::int) AS unlocked',
      key
    );
    if (!release.rows[0]?.unlocked || release.rows[0].pid !== first.pid) throw new Error();
    report('released');
    failure = 'reacquire';
    await checkContender(true);
    report('reacquired');
  } finally {
    owner.release(true);
  }
} catch {
  // Do not log driver errors that could expose endpoint or account details.
  report(`failed-${failure}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
