import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { MANAGER_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { buildDeclarationsRouter } from '../../server-v4/src/modules/declarations/declarationsRoutes.ts';
import { createNoopDeclarationsStore } from '../../server-v4/src/modules/declarations/noopDeclarationsStore.ts';

function buildApp() {
  const app = express();
  app.use(express.json());
  let coCodeConfig: unknown = null;
  const store = createNoopDeclarationsStore();
  store.readCoCodeConfig = async () => coCodeConfig as never;
  store.writeCoCodeConfig = async (config) => {
    coCodeConfig = config;
    return config;
  };
  app.use(
    buildDeclarationsRouter(
      {
        id: 'declarations',
        name: 'declarations',
        version: '4.0.0',
        basePath: '/api/v4/declarations',
        dependencies: [],
      },
      { getLegacyDbFile: () => null, readDeclarationRows: async () => [] } as never,
      store,
      {
        async listAccounts() {
          return [
            {
              username: 'manager',
              role: MANAGER_ROLE,
              name: 'Quản lý',
              passwordHash: 'x',
              permissions: getPermissionTemplate(MANAGER_ROLE),
              memberId: null,
              memberName: null,
              teamId: null,
              teamName: null,
            },
          ];
        },
        async saveAccounts() {},
        async readSession(token: string) {
          if (token !== 'session-manager') return null;
          return { token, username: 'manager', createdAt: Date.now(), expiresAt: Date.now() + 60_000 };
        },
        async createSession() {
          return null;
        },
        async deleteSession() {},
        async deleteSessionsForUser() {},
      } as never,
    ),
  );
  return app;
}

describe('gỡ Đối soát C/O (C4)', () => {
  it('C4.1 GET/PUT/POST /imports/co-discrepancy* trả 404', async () => {
    const app = buildApp();
    const cookie = { Cookie: 'kpi_session=session-manager' };
    const responses = await Promise.all([
      request(app).get('/imports/co-discrepancy').set(cookie),
      request(app).put('/imports/co-discrepancy/config').set(cookie).send({ config: { enabled: true } }),
      request(app).post('/imports/co-discrepancy/run').set(cookie).send({}),
    ]);
    for (const response of responses) {
      expect(response.status).toBe(404);
    }
  });

  it('C4.3 GET/PUT /imports/co-codes vẫn hoạt động', async () => {
    const app = buildApp();
    const cookie = { Cookie: 'kpi_session=session-manager' };
    const read = await request(app).get('/imports/co-codes').set(cookie);
    expect(read.status).toBe(200);
    expect(read.body.config).toMatchObject({
      version: 1,
      whitelist: [],
      blacklist: ['B01', 'B03', 'B30', 'B02'],
    });
    const write = await request(app)
      .put('/imports/co-codes')
      .set(cookie)
      .send({ config: { whitelist: ['B05'], blacklist: ['B01'] } });
    expect(write.status).toBe(200);
    expect(write.body.config).toMatchObject({ whitelist: ['B05'], blacklist: ['B01'] });
  });
});
