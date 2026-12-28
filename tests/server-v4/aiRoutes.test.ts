import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ADMIN_ROLE, DEFAULT_ROLE, getPermissionTemplate, mergePermissions } from '../../packages/domain/src/accountRoles.js';
import { resetSecretBoxForTests } from '../../server-v4/src/config/secretBox.ts';
import { buildAiRouter } from '../../server-v4/src/modules/ai-assistant/aiRoutes.ts';
import { AiService } from '../../server-v4/src/modules/ai-assistant/aiService.ts';
import { createMemoryAiStore } from '../../server-v4/src/modules/ai-assistant/aiStore.ts';

// spec ai-assistant L1: chỉ quản trị viên có sẵn quyền dùng; quản trị viên bật aiUse cho ai thì người đó dùng được.
const BASE = '/api/v4/ai';
const as = (user: string) => ({ Cookie: `kpi_session=session-${user}` });
const account = (username: string, role: string, permissions: Record<string, boolean>) =>
  ({ username, passwordHash: 'x', role, name: username, permissions, memberId: null, memberName: null, teamId: null, teamName: null, updatedAt: '' });
const ACCOUNTS = [
  account('admin', ADMIN_ROLE, getPermissionTemplate(ADMIN_ROLE)),
  account('nhanvien', DEFAULT_ROLE, getPermissionTemplate(DEFAULT_ROLE)),
  { ...account('duoccap', DEFAULT_ROLE, mergePermissions(DEFAULT_ROLE, { aiUse: true })), memberName:'An' },
];
const authStore = {
  listAccounts: async () => structuredClone(ACCOUNTS),
  saveAccounts: async () => {},
  readSession: async (token: string) => (token?.startsWith('session-') ? { token, username: token.slice(8), createdAt: Date.now(), expiresAt: Date.now() + 60_000 } : null),
  createSession: async () => null,
  deleteSession: async () => {},
  deleteSessionsForUser: async () => {},
};
const VIEW = { summary: { summary: { decls: 5, kpi: 9 }, companyInsights: { companies: [] }, offices: [], adjustments: {} }, staff: { items: [] }, teams: { items: [] } };

function createApp() {
  const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'Tháng này có **5** tờ khai.' } }], usage: { prompt_tokens: 9, completion_tokens: 3 } }), { status: 200 }));
  const readOperations = vi.fn(async () => ({
    checkedAt: '2026-12-21T02:00:00Z',
    items: [{ id: 'mismatch', title: 'Tờ lệch', detail: '5 tờ', level: 'warning' as const, href: '/?tab=import', action: 'Kiểm tra' }],
  }));
  const service = new AiService({ store: createMemoryAiStore(), readOperations, readReport: async () => VIEW as never, fetchImpl: fetchImpl as never, now: () => new Date('2026-12-21T09:00:00+07:00') });
  const app = express();
  app.use(express.json());
  app.use(BASE, buildAiRouter({ service, authStore: authStore as never }));
  return { app, fetchImpl, readOperations };
}

beforeEach(() => {
  process.env.KPI_CONFIG_ENCRYPTION_KEY = 'khoa-ma-hoa-danh-cho-test-dai-hon-32-ky-tu';
  resetSecretBoxForTests();
});

describe('route /api/v4/ai', () => {
  it('kinh nghiệm không lộ cho người được cấp quyền trò chuyện hay khi chưa cài nguồn', async () => {
    const { app, fetchImpl } = createApp();
    const url = BASE + '/learning';
    await request(app).get(url).expect(401);
    await request(app).get(url + '?role=admin').set(as('duoccap')).expect(403);
    await request(app).get(url).set(as('admin')).expect(503);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('bản tin vận hành dùng phiên quản trị và không cần kết nối AI', async () => {
    const { app, fetchImpl, readOperations } = createApp();
    const url = BASE + '/operations';
    await request(app).get(url).expect(401);
    await request(app).get(url + '?role=admin').set(as('duoccap')).expect(403);
    expect(readOperations).not.toHaveBeenCalled();
    const result = await request(app).get(url).set(as('admin')).expect(200);
    expect(result.body.data.items[0].detail).toEqual('5 tờ');
    expect(readOperations).toHaveBeenCalledOnce();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it('status: khách và nhân viên thường không dùng được; quản trị viên dùng và cài đặt được; người được cấp quyền thì dùng được', async () => {
    const { app } = createApp();
    expect((await request(app).get(`${BASE}/status`)).body.data).toEqual({ canUse: false, canManage: false, configured: false, briefingUnread: false });
    expect((await request(app).get(`${BASE}/status`).set(as('nhanvien'))).body.data.canUse).toBe(false);
    expect((await request(app).get(`${BASE}/status`).set(as('admin'))).body.data).toMatchObject({ canUse: true, canManage: true });
    expect((await request(app).get(`${BASE}/status`).set(as('duoccap'))).body.data).toMatchObject({ canUse: true, canManage: false });
  });

  it('luồng đầy đủ qua HTTP: quản trị viên thêm kết nối, người được cấp quyền hỏi, khen hữu ích, xem lại hội thoại', async () => {
    const { app, fetchImpl } = createApp();
    const forbidden = await request(app).post(`${BASE}/admin/connections`).set(as('duoccap')).send({ name: 'A', baseUrl: 'https://a.test/v1', model: 'm' });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toEqual({ ok: false, error: { code: 'forbidden', message: 'Chỉ quản trị viên được cài đặt trợ lý AI.' } });

    const created = await request(app).post(`${BASE}/admin/connections`).set(as('admin')).send({ name: 'A', baseUrl: 'https://a.test/v1', model: 'm', apiKey: 'sk-1' });
    expect(created.body.data.connection).toMatchObject({ name: 'A', hasKey: true });
    expect(JSON.stringify(created.body)).not.toContain('sk-1');

    const denied = await request(app).post(`${BASE}/chat`).set(as('nhanvien')).send({ message: 'hỏi' });
    expect(denied.status).toBe(403);
    expect(denied.body.error.message).toBe('Tài khoản này chưa được cấp quyền dùng trợ lý AI.');
    expect((await request(app).post(`${BASE}/chat`).send({ message: 'hỏi' })).status).toBe(401);

    const chat = await request(app).post(`${BASE}/chat`).set(as('duoccap')).send({ message: 'Tháng này bao nhiêu tờ?', context: { page: 'Báo cáo KPI' } });
    expect(chat.status).toBe(200);
    expect(chat.body.data.message).toMatchObject({
      role: 'assistant',
      text: expect.stringContaining('0 tờ khai, 0 điểm KPI'),
      connectionName: 'Nội bộ',
      steps: expect.arrayContaining([{ label: 'Đã tra lại số liệu trong báo cáo nội bộ' }]),
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const feedback = await request(app).post(`${BASE}/messages/${chat.body.data.message.id}/feedback`).set(as('duoccap')).send({ helpful: true });
    expect(feedback.body).toEqual({ ok: true, data: { helpful: true } });
    const list = await request(app).get(`${BASE}/conversations`).set(as('duoccap'));
    expect(list.body.data.conversations).toEqual([expect.objectContaining({ id: chat.body.data.conversationId, title: 'Tháng này bao nhiêu tờ?' })]);
    const detail = await request(app).get(`${BASE}/conversations/${chat.body.data.conversationId}`).set(as('duoccap'));
    expect(detail.body.data.messages.map((m: { role: string; helpful: boolean | null }) => [m.role, m.helpful])).toEqual([['user', null], ['assistant', true]]);
    expect((await request(app).get(`${BASE}/conversations/${chat.body.data.conversationId}`).set(as('admin'))).status).toBe(404);

    const admin = await request(app).get(`${BASE}/admin`).set(as('admin'));
    expect(admin.body.data.usage).toEqual({ monthTokens: 12, byUser: [{ username: 'duoccap', questions: 1, tokens: 12 }] });
    expect((await request(app).put(`${BASE}/admin/settings`).set(as('admin')).send({ learningApproval: 'auto' })).body.data.settings.learningApproval).toBe('auto');
  });
});
