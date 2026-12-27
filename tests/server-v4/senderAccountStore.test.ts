import { describe, expect, it } from 'vitest';

import { createPostgresSenderAccountStore } from '../../server-v4/src/modules/report-delivery/senderAccountStore.ts';
import { SENDER_ACCOUNTS_CONFIG_KEY } from '../../server-v4/src/modules/report-delivery/senderAccountModel.ts';

describe('senderAccountStore postgres lock', () => {
  it('tạo document lần đầu trong transaction và khóa hàng trước khi ghi', async () => {
    const queries: string[] = [];
    let document: unknown = null;
    const pool = {
      async query(sql: string, params?: unknown[]) {
        queries.push(sql);
        if (/INSERT INTO config_documents/i.test(sql) && document == null) {
          document = typeof params?.[1] === 'string' ? JSON.parse(String(params[1])) : params?.[1];
          return { rows: [] };
        }
        if (/FOR UPDATE/i.test(sql)) {
          return { rows: document == null ? [] : [{ document }] };
        }
        if (/UPDATE config_documents/i.test(sql)) {
          document = typeof params?.[1] === 'string' ? JSON.parse(String(params[1])) : params?.[1];
          return { rows: [] };
        }
        if (/SELECT document FROM config_documents/i.test(sql)) {
          return { rows: document == null ? [] : [{ document }] };
        }
        return { rows: [] };
      },
    };

    const store = createPostgresSenderAccountStore(pool);
    await store.update((current) => ({
      ...current,
      defaultId: 'acc-1',
      accounts: [{
        id: 'acc-1',
        name: 'Gmail',
        provider: 'gmail',
        host: 'smtp.gmail.com',
        port: 465,
        tls: 'implicit',
        from: 'kpi@gmail.com',
        user: 'kpi@gmail.com',
        passwordSealed: 'enc:v1:dummy',
      }],
    }));

    expect(queries[0]).toMatch(/^BEGIN$/i);
    expect(queries.some((sql) => /ON CONFLICT \(config_key\) DO NOTHING/i.test(sql))).toBe(true);
    expect(queries.some((sql) => /FOR UPDATE/i.test(sql))).toBe(true);
    expect(queries.at(-1)).toMatch(/^COMMIT$/i);
    expect((document as { defaultId: string }).defaultId).toBe('acc-1');
    const read = await store.read();
    expect(read.accounts[0]?.id).toBe('acc-1');
    expect(SENDER_ACCOUNTS_CONFIG_KEY).toBe('report_sender_accounts_v1');
  });
});
