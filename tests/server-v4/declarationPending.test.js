import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { buildDeclarationsRouter } from '../../server-v4/src/modules/declarations/declarationsRoutes.ts';
import { PostgresDeclarationsStore } from '../../server-v4/src/modules/declarations/postgresDeclarationsStore.ts';
import { allMigrations } from '../../server-v4/src/migration/files/index.ts';

const row = { number: '309261716910', mst: '0100000001', branch: '', source: 'ecus', sourceId: '54',
  reason: 'official', message: 'Chờ khai chính thức', rowNumber: 2, date: '2026-12-09' };

describe('Tờ khai chờ xác minh', () => {
  it('ghi cả lô chỉ gồm tờ chờ và hủy cả giao dịch khi không ghi được hàng chờ', async () => {
    const query = vi.fn(async sql => {
      if (sql.includes('INSERT INTO declaration_pending')) throw new Error('queue failed');
      return {rows: [], rowCount: 1};
    });
    const store = new PostgresDeclarationsStore({
      query: async () => ({rows: []}),
      connect: async () => ({ query, release: vi.fn() }),
    });
    for (const entries of [[], [{ key:'30100000011_', kind:'insert', nextRecord:{so_tk:'30100000011'} }]]) {
      query.mockClear();
      await expect(store.commitImportedDeclarations({
        entries, recordPending: queue => queue.record([row], []),
      })).rejects.toThrow('queue failed');
      const sql = query.mock.calls.map(([statement]) => statement);
      expect(sql[0]).toBe('BEGIN');
      expect(sql.at(-1)).toBe('ROLLBACK');
      expect(sql).not.toContain('COMMIT');
    }
  });

  it('ghi theo lô, không tạo trùng, xóa đúng MST, nhánh và phiên bản được nhận', async () => {
    const migration = allMigrations.find(m => m.version === 41);
    expect(migration.up).toContain('CREATE TABLE IF NOT EXISTS declaration_pending');
    expect(migration.down).toContain('DROP TABLE IF EXISTS declaration_pending');
    const query = vi.fn(async () => ({ rows: [{detail: row}] }));
    const queue = new PostgresDeclarationsStore({ query }).pendingDeclarations;
    await queue.record([], []);
    expect(query).not.toHaveBeenCalled();
    const accepted = {number: row.number, mst: row.mst, branch: ''};
    await queue.record([row, row, { ...row, branch: '1' }, { ...row, number: '309261716911' }], [accepted]);
    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = query.mock.calls[0];
    expect(sql).toMatch(/ON CONFLICT/i);
    expect(sql).toMatch(/DELETE FROM declaration_pending/i);
    expect(JSON.parse(params[0])).toEqual([{ ...row, branch: '1' }, { ...row, number: '309261716911' }]);
    expect(JSON.parse(params[1])).toEqual([accepted]);
    await queue.record([row], [{...accepted,number:row.number.slice(0,11)}]);
    expect(JSON.parse(query.mock.calls[1][1][0])).toEqual([]);
    expect(JSON.parse(query.mock.calls[1][1][1])).toEqual([accepted]);
    expect(await queue.list()).toEqual([row]);
  });

  it('chỉ người được nhập file hoặc quản lý đồng bộ xem được danh sách chờ', async () => {
    const own = { ...row, source: 'file', ownerUsername: 'importUpload' };
    const other = { ...own, ownerUsername: 'someoneElse' };
    const list = vi.fn(async () => [row, own, other]);
    const auth = {
      readSession: async token => ({username: token, expiresAt: Date.now() + 60_000}),
      listAccounts: async () => ['viewer', 'importUpload', 'syncManage'].map(username => ({username, permissions: {[username]: true}})),
    };
    const app = express().use(buildDeclarationsRouter({}, {}, {pendingDeclarations: {list}}, auth));
    const get = () => request(app).get('/imports/pending');
    await get().expect(401);
    await get().set('Cookie','kpi_session=viewer').expect(403);
    expect(list).not.toHaveBeenCalled();
    await get().set('Cookie','kpi_session=importUpload').expect(200, {ok:true, rows:[own]});
    await get().set('Cookie','kpi_session=syncManage').expect(200, {ok:true, rows:[row, own, other]});
  });
});
