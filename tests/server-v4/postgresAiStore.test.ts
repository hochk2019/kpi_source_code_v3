import { describe, expect, it } from 'vitest';

import { allMigrations } from '../../server-v4/src/migration/files/index.ts';
import { DEFAULT_AI_SETTINGS } from '../../server-v4/src/modules/ai-assistant/aiStore.ts';
import { createPostgresAiStore } from '../../server-v4/src/modules/ai-assistant/postgresAiStore.ts';
import { getDataVersion, patchQueryPrototype } from '../../server-v4/src/persistence/pgWriteVersion.ts';

// spec ai-assistant T4: kho PostgreSQL của trợ lý. Mỗi câu hỏi ghi vài dòng — nếu các câu ghi này làm tăng
// bộ đếm phiên bản dữ liệu thì cache báo cáo chết sau mỗi câu hỏi (trong khi trợ lý lại đọc báo cáo).
class FakePool {
  calls: Array<{ text: string; values: unknown[] }> = [];
  rows: Record<string, unknown>[] = [];
  query(text: string, values: unknown[] = []) {
    this.calls.push({ text, values });
    return Promise.resolve({ rows: this.rows });
  }
}
patchQueryPrototype(FakePool.prototype as never);

const T = '2026-12-21T02:00:00.000Z';

describe('createPostgresAiStore', () => {
  it('mọi thao tác ghi chỉ đụng bảng ai_* và KHÔNG làm tăng phiên bản dữ liệu báo cáo', async () => {
    const pool = new FakePool();
    const store = createPostgresAiStore(pool as never);
    const before = getDataVersion();
    await store.saveConnection({ id: 'c1', name: 'A', baseUrl: 'https://a/v1', model: 'm', apiKeySealed: 's', sortOrder: 1, enabled: true }, 'admin');
    await store.deleteConnection('c1');
    await store.writeSettings({ ...DEFAULT_AI_SETTINGS }, 'admin');
    await store.saveConversation({ id: 'v1', username: 'u', title: 't', updatedAt: T });
    await store.addMessage({ id: 'm1', conversationId: 'v1', username: 'u', role: 'user', content: 'x', payload: {}, helpful: null, createdAt: T });
    await store.setMessageHelpful('m1', 'u', true);
    await store.saveLearning({ id: 'l1', kind: 'note', title: '', body: 'b', status: 'pending', createdBy: 'u', reviewedBy: '', uses: 0, helpful: 0, createdAt: T, updatedAt: T });
    await store.bumpLearning('l1', 'uses');
    await store.bumpLearning('l1', 'helpful');
    await store.bumpLearning('l1', 'helpful', -1);
    await store.deleteLearning('l1');
    await store.saveAction({ id: 'a1', username: 'u', conversationId: 'v1', kind: 'assign_mst', payload: {}, status: 'pending', result: null, createdAt: T });
    await store.claimAction('a1', 'u', 'confirm');
    await store.claimAction('a1', 'u', 'cancel');
    await store.addUsage({ username: 'u', connectionName: 'A', kind: 'chat', promptTokens: 1, completionTokens: 2 });
    await store.saveBriefing({ username: 'u', day: '2026-12-21', content: 'c', readAt: '', createdAt: T });
    await store.markBriefingRead('u', '2026-12-21', T);

    expect(getDataVersion() - before).toBe(0);
    expect(pool.calls).toHaveLength(17);
    for (const call of pool.calls) {
      expect(call.text).toMatch(/^(INSERT INTO|UPDATE|DELETE FROM) ai_[a-z]+\b/);
    }
  });

  it('đọc: chuyển dòng thành đối tượng, cài đặt thiếu thì dùng mặc định, tìm kiếm thoát ký tự đặc biệt', async () => {
    const pool = new FakePool();
    const store = createPostgresAiStore(pool as never);
    expect(await store.readSettings()).toEqual(DEFAULT_AI_SETTINGS);
    pool.rows = [{ id: 'c1', name: 'A', base_url: 'https://a/v1', model: 'm', api_key_sealed: 'sealed', sort_order: 2, enabled: true }];
    expect(await store.listConnections()).toEqual([{ id: 'c1', name: 'A', baseUrl: 'https://a/v1', model: 'm', apiKeySealed: 'sealed', sortOrder: 2, enabled: true }]);
    pool.rows = [{ id: 'm2', conversation_id: 'v1', username: 'u', role: 'assistant', content: 'b', payload: { steps: [] }, helpful: true, created_at: new Date(T) },
      { id: 'm1', conversation_id: 'v1', username: 'u', role: 'user', content: 'a', payload: {}, helpful: null, created_at: new Date(T) }];
    expect((await store.listMessages('v1', 12)).map((m) => [m.id, m.role, m.helpful, m.createdAt])).toEqual([['m1', 'user', null, T], ['m2', 'assistant', true, T]]);
    pool.rows = [];
    await store.searchMessages('u', '50%_a', 5);
    expect(pool.calls.at(-1)!.values).toEqual(['u', '%50\\%\\_a%', 5]);
    expect(await store.searchMessages('u', '  ', 5)).toEqual([]);
    pool.rows = [{ n: '1234' }];
    expect(await store.tokensSince(T)).toBe(1234);
  });

  it('A01: nhận việc chỉ khi còn chờ và chưa bị nhận', async () => {
    const pool = new FakePool();
    const store = createPostgresAiStore(pool as never);
    pool.rows = [{ id: 'a1', username: 'u', conversation_id: 'v1', kind: 'assign_mst', payload: {}, status: 'pending', result: { claimed: true }, created_at: T }];
    expect(await store.claimAction('a1', 'u', 'confirm')).toMatchObject({ id: 'a1', status: 'pending', result: { claimed: true } });
    expect(pool.calls.at(-1)!.text).toMatch(/UPDATE ai_actions SET result/);
    expect(pool.calls.at(-1)!.text).toMatch(/status = 'pending'/);
    expect(pool.calls.at(-1)!.text).toMatch(/claimed/);
    pool.rows = [];
    expect(await store.claimAction('a1', 'u', 'cancel')).toBeNull();
    expect(pool.calls.at(-1)!.text).toMatch(/status = 'cancelled'/);
    expect(pool.calls.at(-1)!.text).toMatch(/status = 'pending'/);
  });

  it('migration 033 tạo đủ 8 bảng của trợ lý và chạy lại được', () => {
    const migration = allMigrations.find((m) => m.name === 'ai_assistant')!;
    expect(migration.version).toBe(33);
    const tables = [...migration.up.matchAll(/CREATE TABLE IF NOT EXISTS (ai_[a-z]+)/g)].map((m) => m[1]);
    expect(tables).toEqual(['ai_connections', 'ai_settings', 'ai_conversations', 'ai_messages', 'ai_learnings', 'ai_actions', 'ai_usage', 'ai_briefings']);
    expect(migration.up).not.toMatch(/CREATE (TABLE|INDEX) (?!IF NOT EXISTS)/);
    for (const table of tables) expect(migration.down).toContain(`DROP TABLE IF EXISTS ${table};`);
  });
});
