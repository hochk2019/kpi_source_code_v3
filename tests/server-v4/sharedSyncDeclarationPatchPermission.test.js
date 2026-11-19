import bcrypt from 'bcryptjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { ADMIN_ROLE, DEFAULT_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { buildV4App, createRuntimePersistence } from '../../server-v4/src/index.ts';
import { authModule } from '../../server-v4/src/modules/auth/auth.module.ts';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '../../server-v4/src/modules/auth/authShared.ts';

async function createApp() {
  const persistence = createRuntimePersistence({
    dbFile: ':memory:',
    persistenceMode: 'sqlite-dual-write',
    postgresUrl: null,
    postgresLegacySqliteFallback: false,
  });
  const passwordHash = await bcrypt.hash('pass1234', 10);
  const accounts = [
    { username: 'viewer', permissions: { ...getPermissionTemplate(ADMIN_ROLE), importEdit: false, accountManage: false } },
    { username: 'editor', permissions: { ...getPermissionTemplate(ADMIN_ROLE), importEdit: true, accountManage: false } },
  ].map(({ username, permissions }) => ({
    username,
    passwordHash,
    role: username === 'viewer' ? DEFAULT_ROLE : ADMIN_ROLE,
    name: username,
    permissions,
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: new Date().toISOString(),
  }));
  await persistence.authStore.saveAccounts(accounts);

  const patchDeclaration = vi.fn(async (target, normalizedPatch) => ({
    ...target.current,
    ...normalizedPatch.patch,
  }));
  const installStubs = () => {
    persistence.declarationsReader = {
      readDeclarationRows: () => [{ declaration_id: 'decl-1', so_tk: 'TK-001', nhanh: 'CN1', agency: 'Old' }],
    };
    persistence.declarationsStore = { patchDeclaration };
  };

  const app = buildV4App({ modules: [authModule], persistence });
  return { app, patchDeclaration, installStubs };
}

async function login(app, username) {
  const agent = request.agent(app);
  const res = await agent.post('/api/v4/auth/login').send({ username, password: 'pass1234' });
  expect(res.status).toBe(200);
  const cookie = res.headers['set-cookie']?.find((entry) => entry.startsWith(`${CSRF_COOKIE_NAME}=`));
  return { agent, csrf: cookie?.split(';')[0]?.split('=')[1] ?? '' };
}

describe('PATCH /api/v4/shared-sync/declarations permission', () => {
  let app = null;

  afterEach(async () => {
    await app?.locals?.runtimePersistenceDispose?.();
    app = null;
  });

  it('returns 403 JSON when the user lacks importEdit and accountManage', async () => {
    const ctx = await createApp();
    app = ctx.app;
    const { agent, csrf } = await login(app, 'viewer');
    ctx.installStubs();

    const res = await agent
      .patch('/api/v4/shared-sync/declarations')
      .set(CSRF_HEADER_NAME, csrf)
      .send({ updates: [{ key: 'TK-001_CN1', updates: { agency: 'New' } }] });

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ ok: false, error: { code: 'forbidden' } });
    expect(ctx.patchDeclaration).not.toHaveBeenCalled();
  });

  it('returns 200 and updates the declaration when the user has importEdit', async () => {
    const ctx = await createApp();
    app = ctx.app;
    const { agent, csrf } = await login(app, 'editor');
    ctx.installStubs();

    const res = await agent
      .patch('/api/v4/shared-sync/declarations')
      .set(CSRF_HEADER_NAME, csrf)
      .send({ updates: [{ key: 'TK-001_CN1', updates: { agency: 'New' } }] });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, updated: 1, skippedKeys: [] });
    expect(ctx.patchDeclaration).toHaveBeenCalledTimes(1);
  });
});




