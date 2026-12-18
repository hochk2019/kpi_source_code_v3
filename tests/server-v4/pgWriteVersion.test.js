import { afterAll, describe, expect, it } from 'vitest';
import { Client, Pool } from 'pg';

import {
  bumpDataVersion,
  getDataVersion,
  leadingSqlVerb,
  patchQueryPrototype,
  writeTargetTable,
} from '../../server-v4/src/persistence/pgWriteVersion.ts';

// perf-read-speedup design 5.1 + 5.3 (1): bộ đếm phiên bản tăng sau mỗi lần GHI thành công qua pg.

function createFakeClientClass() {
  class FakeClient {
    constructor() {
      this.calls = [];
    }

    query(text, values, callback) {
      const sql = typeof text === 'string' ? text : text?.text;
      this.calls.push(sql);
      const fail = /FAIL/.test(sql ?? '');
      const cb = typeof values === 'function' ? values : callback;
      if (cb) {
        setTimeout(() => (fail ? cb(new Error('boom')) : cb(undefined, { rows: [] })), 0);
        return undefined;
      }
      return fail ? Promise.reject(new Error('boom')) : Promise.resolve({ rows: [] });
    }
  }
  patchQueryPrototype(FakeClient.prototype);
  return FakeClient;
}

async function delta(run) {
  const before = getDataVersion();
  await run();
  return getDataVersion() - before;
}

describe('leadingSqlVerb', () => {
  it.each([
    ['INSERT INTO t VALUES (1)', 'INSERT'],
    ['  \n\tupdate t set a = 1', 'UPDATE'],
    ['-- ghi chu\n/* khoi */ DELETE FROM t', 'DELETE'],
    ['/* a */ -- b\n  with x as (select 1) insert into t select * from x', 'WITH'],
    [{ text: 'TRUNCATE t' }, 'TRUNCATE'],
    ['SELECT 1', 'SELECT'],
    ['', ''],
    ['(SELECT 1)', ''],
  ])('%j -> %s', (query, verb) => {
    expect(leadingSqlVerb(query)).toBe(verb);
  });
});

describe('writeTargetTable', () => {
  it.each([
    ['INSERT INTO access_daily (day) VALUES (1)', 'access_daily'],
    ['  update ONLY public."auth_sessions" set a = 1', 'auth_sessions'],
    ['-- x\nDELETE FROM Access_Machines WHERE ip = $1', 'access_machines'],
    [{ text: 'UPDATE declarations SET a = 1' }, 'declarations'],
    ['WITH x AS (SELECT 1) INSERT INTO t SELECT * FROM x', null],
    ['SELECT * FROM access_daily', null],
    ['TRUNCATE access_daily', null],
  ])('%j -> %s', (query, table) => {
    expect(writeTargetTable(query)).toBe(table);
  });
});

describe('pgWriteVersion: vá query (prototype giả)', () => {
  const FakeClient = createFakeClientClass();

  it('INSERT tăng sau khi xong; SELECT/SHOW/SET/VALUES/EXPLAIN không tăng', async () => {
    const client = new FakeClient();
    const pending = client.query('INSERT INTO t VALUES (1)');
    const beforeDone = getDataVersion();
    await pending;
    expect(getDataVersion()).toBe(beforeDone + 1);
    for (const sql of ['SELECT 1', 'SHOW search_path', 'SET search_path TO x', 'VALUES (1)', 'EXPLAIN SELECT 1']) {
      expect(await delta(() => client.query(sql))).toBe(0);
    }
  });

  it.each(['UPDATE', 'DELETE', 'MERGE', 'CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'WITH', 'COPY', 'DO', 'GRANT', 'REVOKE', 'LOCK'])(
    'động từ ghi %s tăng phiên bản',
    async (verb) => {
      const client = new FakeClient();
      expect(await delta(() => client.query(`${verb.toLowerCase()} something`))).toBe(1);
    },
  );

  it('object query { text } được xử lý như chuỗi', async () => {
    const client = new FakeClient();
    expect(await delta(() => client.query({ text: 'DELETE FROM t WHERE id = $1', values: [1] }))).toBe(1);
    expect(await delta(() => client.query({ text: 'SELECT * FROM t' }))).toBe(0);
  });

  it('câu ghi lỗi không tăng', async () => {
    const client = new FakeClient();
    expect(await delta(() => client.query('INSERT FAIL').catch(() => undefined))).toBe(0);
  });

  it('kiểu callback: tăng TRƯỚC khi callback chạy, lỗi thì không tăng', async () => {
    const client = new FakeClient();
    const before = getDataVersion();
    const seen = await new Promise((resolve) => client.query('INSERT INTO t VALUES (1)', [], () => resolve(getDataVersion())));
    expect(seen).toBe(before + 1);
    expect(await delta(() => new Promise((resolve) => client.query('UPDATE FAIL', [], () => resolve())))).toBe(0);
  });

  it('BEGIN/COMMIT không kèm câu ghi: không tăng', async () => {
    const client = new FakeClient();
    expect(
      await delta(async () => {
        await client.query('BEGIN');
        await client.query('SELECT 1');
        await client.query('COMMIT');
      }),
    ).toBe(0);
  });

  it('BEGIN, UPDATE, COMMIT: tăng sau UPDATE và tăng lại khi COMMIT xong', async () => {
    const client = new FakeClient();
    await client.query('BEGIN');
    expect(await delta(() => client.query('UPDATE t SET a = 1'))).toBe(1);
    expect(await delta(() => client.query('COMMIT'))).toBe(1);
    expect(await delta(() => client.query('COMMIT'))).toBe(0);
  });

  it('ROLLBACK xoá trạng thái ghi dở; ROLLBACK TO SAVEPOINT thì giữ', async () => {
    const client = new FakeClient();
    await client.query('BEGIN');
    await client.query('INSERT INTO t VALUES (1)');
    await client.query('ROLLBACK');
    expect(await delta(() => client.query('COMMIT'))).toBe(0);

    await client.query('BEGIN');
    await client.query('INSERT INTO t VALUES (1)');
    await client.query('ROLLBACK TO SAVEPOINT s1');
    expect(await delta(() => client.query('COMMIT'))).toBe(1);
  });

  it('vá hai lần không bọc chồng: mỗi câu ghi chỉ tăng 1', async () => {
    patchQueryPrototype(FakeClient.prototype);
    patchQueryPrototype(FakeClient.prototype);
    const client = new FakeClient();
    expect(await delta(() => client.query('INSERT INTO t VALUES (1)'))).toBe(1);
  });

  // Đo thật 18/12: accessTracker flush 30 giây/lần khi có người dùng làm cache báo cáo chết
  // sau mỗi 30 giây dù không ai sửa dữ liệu.
  it('ghi vào bảng sổ sách truy cập (access_machines, access_daily, auth_sessions) không tăng', async () => {
    const client = new FakeClient();
    for (const sql of [
      'INSERT INTO access_machines (ip, first_seen_at) SELECT v.ip, v.seen FROM unnest($1::text[]) v ON CONFLICT (ip) DO UPDATE SET hits = 1',
      'INSERT INTO access_daily (day, ip, hits) VALUES ($1, $2, $3)',
      'UPDATE access_machines SET machine_name = $1 WHERE ip = $2 AND machine_name IS NULL',
      'UPDATE auth_sessions SET last_seen_at = $1 WHERE session_token = $2',
      'DELETE FROM auth_sessions WHERE expires_at <= $1',
      'insert into public.access_daily (day) values ($1)',
      'UPDATE ONLY "auth_sessions" SET last_seen_at = 1',
    ]) {
      expect(await delta(() => client.query(sql))).toBe(0);
    }
  });

  it('transaction chỉ ghi bảng sổ sách truy cập: COMMIT không tăng; có ghi bảng khác thì tăng', async () => {
    const client = new FakeClient();
    await client.query('BEGIN');
    await client.query('UPDATE auth_sessions SET last_seen_at = 1');
    expect(await delta(() => client.query('COMMIT'))).toBe(0);

    await client.query('BEGIN');
    await client.query('UPDATE auth_sessions SET last_seen_at = 1');
    expect(await delta(() => client.query('UPDATE declarations SET reviewed = true'))).toBe(1);
    expect(await delta(() => client.query('COMMIT'))).toBe(1);
  });

  it('bảng khác (kể cả tên gần giống) vẫn tăng; WITH luôn tăng', async () => {
    const client = new FakeClient();
    for (const sql of [
      'INSERT INTO access_daily_report (day) VALUES (1)',
      'UPDATE auth_accounts SET last_login_at = $1 WHERE username = $2',
      'DELETE FROM declarations WHERE id = $1',
      'WITH x AS (DELETE FROM auth_sessions RETURNING 1) INSERT INTO declarations SELECT 1',
    ]) {
      expect(await delta(() => client.query(sql))).toBe(1);
    }
  });

  it('bumpDataVersion tăng đúng 1', () => {
    const before = getDataVersion();
    bumpDataVersion();
    expect(getDataVersion()).toBe(before + 1);
  });
});

describe('pgWriteVersion: prototype thật của pg đã được vá khi nạp module', () => {
  it('Pool.prototype và Client.prototype mang dấu đã vá', () => {
    const marker = Symbol.for('kpi.pgWriteVersion.patched');
    expect(Object.prototype.hasOwnProperty.call(Pool.prototype, marker)).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(Client.prototype, marker)).toBe(true);
  });
});

// Chỉ chạy khi có DB thử cô lập; chỉ dùng bảng TEMP trên một kết nối, không để lại dữ liệu.
const TEST_PG_URL = process.env.KPI_TEST_POSTGRES_URL;
const describeRealPg = TEST_PG_URL ? describe : describe.skip;

describeRealPg('pgWriteVersion: Pool thật tới DB thử (design 5.3 mục 1)', () => {
  const pool = TEST_PG_URL ? new Pool({ connectionString: TEST_PG_URL, max: 1 }) : null;

  afterAll(async () => {
    await pool?.end();
  });

  it('INSERT tăng; SELECT không; BEGIN/COMMIT không; UPDATE qua client checkout tăng', async () => {
    await pool.query('CREATE TEMP TABLE IF NOT EXISTS perf_write_version_probe (id int PRIMARY KEY, v int)');
    expect(await delta(() => pool.query('INSERT INTO perf_write_version_probe VALUES (1, 1)'))).toBeGreaterThan(0);
    expect(await delta(() => pool.query('SELECT * FROM perf_write_version_probe'))).toBe(0);
    expect(
      await delta(async () => {
        await pool.query('BEGIN');
        await pool.query('COMMIT');
      }),
    ).toBe(0);
    const client = await pool.connect();
    try {
      expect(await delta(() => client.query('UPDATE perf_write_version_probe SET v = 2 WHERE id = 1'))).toBeGreaterThan(0);
      expect(await delta(() => client.query('SELECT v FROM perf_write_version_probe'))).toBe(0);
      await client.query('DROP TABLE perf_write_version_probe');
    } finally {
      client.release();
    }
  });
});
