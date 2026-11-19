import { describe, expect, it } from 'vitest';

import { createNoopDeclarationLifecycleStore } from '../../server-v4/src/modules/declarations/declarationLifecycleStore.ts';
import { PostgresDeclarationLifecycleStore } from '../../server-v4/src/modules/declarations/postgresDeclarationLifecycleStore.ts';
import { SqliteDeclarationLifecycleStore } from '../../server-v4/src/modules/declarations/sqliteDeclarationLifecycleStore.ts';
import { createRuntimePersistence } from '../../server-v4/src/persistence/runtimePersistence.ts';

describe('runtime persistence declarationLifecycleStore', () => {
  it('returns the SQLite lifecycle store in sqlite-dual-write mode', async () => {
    const persistence = createRuntimePersistence({
      dbFile: ':memory:',
      persistenceMode: 'sqlite-dual-write',
      postgresUrl: null,
      postgresLegacySqliteFallback: false,
    });

    expect(persistence.declarationLifecycleStore).toBeInstanceOf(SqliteDeclarationLifecycleStore);
    await persistence.dispose();
  });

  it('returns the PostgreSQL lifecycle store in postgres mode', async () => {
    const persistence = createRuntimePersistence({
      dbFile: null,
      persistenceMode: 'postgres',
      postgresUrl: 'postgres://runtime/kpi',
      postgresLegacySqliteFallback: false,
    });

    expect(persistence.declarationLifecycleStore).toBeInstanceOf(PostgresDeclarationLifecycleStore);
    await persistence.dispose();
  });

  it('noop lifecycle store rejects every operation with 503 lifecycle_unavailable', async () => {
    const store = createNoopDeclarationLifecycleStore();
    const calls = [
      () => store.softDelete([], { actor: 'a' }, 'r'),
      () => store.restore([], { actor: 'a' }, 'r'),
      () => store.hardDelete([], { actor: 'a' }, 'r'),
      () => store.resolveDuplicates([], { actor: 'a' }),
      () => store.readDuplicateReviewMarks(),
    ];

    for (const call of calls) {
      await expect(call()).rejects.toMatchObject({
        statusCode: 503,
        code: 'lifecycle_unavailable',
      });
    }
  });
});
