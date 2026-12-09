import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import zlib from 'node:zlib';

import { gzipJsonResponses } from '../../server-v4/src/app/gzip-json-response.ts';
import { buildV4App } from '../../server-v4/src/index.ts';

function buildTestApp() {
  const app = express();
  app.use(gzipJsonResponses());
  app.get('/big-json', (req, res) => {
    const rows = [];
    for (let index = 0; index < 200; index += 1) {
      rows.push({ id: index, name: `nhan-vien-so-${index}`, note: 'to khai hai quan '.repeat(4) });
    }
    res.json({ ok: true, rows });
  });
  app.get('/small-json', (req, res) => {
    res.json({ ok: true });
  });
  app.get('/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.write('event: ready\ndata: {"ok":true}\n\n');
    res.end('event: done\ndata: {"ok":true}\n\n');
  });
  app.get('/binary', (req, res) => {
    res.setHeader('Content-Type', 'application/octet-stream');
    res.send(Buffer.alloc(4096, 7));
  });
  return app;
}

describe('gzipJsonResponses middleware', () => {
  it('nén JSON lớn khi client chấp nhận gzip, thân giải nén đúng dữ liệu gốc', async () => {
    const response = await request(buildTestApp())
      .get('/big-json')
      .set('Accept-Encoding', 'gzip');

    expect(response.status).toBe(200);
    expect(response.headers['content-encoding']).toBe('gzip');
    expect(String(response.headers.vary || '').toLowerCase()).toContain('accept-encoding');
    expect(response.body.ok).toBe(true);
    expect(response.body.rows).toHaveLength(200);
    expect(response.body.rows[3].name).toBe('nhan-vien-so-3');
  });

  it('không nén khi client không chấp nhận gzip', async () => {
    const response = await request(buildTestApp())
      .get('/big-json')
      .set('Accept-Encoding', 'identity');

    expect(response.status).toBe(200);
    expect(response.headers['content-encoding']).toBeUndefined();
    expect(response.body.rows).toHaveLength(200);
  });

  it('không nén JSON nhỏ dưới ngưỡng', async () => {
    const response = await request(buildTestApp())
      .get('/small-json')
      .set('Accept-Encoding', 'gzip');

    expect(response.status).toBe(200);
    expect(response.headers['content-encoding']).toBeUndefined();
    expect(response.body.ok).toBe(true);
  });

  it('luồng SSE đi qua nguyên vẹn, không bị đệm hay nén', async () => {
    const response = await request(buildTestApp())
      .get('/events')
      .set('Accept-Encoding', 'gzip')
      .parse((res, callback) => {
        let body = '';
        res.on('data', (chunk) => { body += chunk.toString('utf8'); });
        res.on('end', () => callback(null, body));
      })
      .buffer(true);

    expect(response.status).toBe(200);
    expect(response.headers['content-encoding']).toBeUndefined();
    expect(response.body).toContain('event: ready');
    expect(response.body).toContain('event: done');
  });

  it('dữ liệu nhị phân đi qua nguyên vẹn', async () => {
    const response = await request(buildTestApp())
      .get('/binary')
      .set('Accept-Encoding', 'gzip');

    expect(response.status).toBe(200);
    expect(response.headers['content-encoding']).toBeUndefined();
  });

  it('kích thước nén nhỏ hơn đáng kể so với bản gốc', async () => {
    const plain = await request(buildTestApp()).get('/big-json');
    const plainBytes = JSON.stringify(plain.body).length;

    const app = buildTestApp();
    const server = await new Promise((resolve) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    try {
      const address = server.address();
      const wireBytes = await new Promise((resolve, reject) => {
        import('node:http').then(({ get }) => {
          get(
            {
              host: '127.0.0.1',
              port: address.port,
              path: '/big-json',
              headers: { 'accept-encoding': 'gzip' },
            },
            (wireResponse) => {
              const chunks = [];
              wireResponse.on('data', (chunk) => chunks.push(chunk));
              wireResponse.on('end', () => {
                expect(wireResponse.headers['content-encoding']).toBe('gzip');
                const compressed = Buffer.concat(chunks);
                const gunzipped = zlib.gunzipSync(compressed).toString('utf8');
                expect(JSON.parse(gunzipped).rows).toHaveLength(200);
                resolve(compressed.length);
              });
            },
          ).on('error', reject);
        });
      });
      expect(wireBytes).toBeLessThan(plainBytes * 0.5);
    } finally {
      server.close();
    }
  });
});

describe('buildV4App tích hợp nén gzip', () => {
  it('endpoint health trả lời đúng khi client chấp nhận gzip', async () => {
    const app = buildV4App({
      dbFile: 'package.json',
      persistenceMode: 'postgres',
      persistence: createDualWritePersistenceStubForGzip(),
    });
    const response = await request(app)
      .get('/api/v4/health')
      .set('Accept-Encoding', 'gzip');

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    const healthBytes = JSON.stringify(response.body).length;
    if (healthBytes >= 1024) {
      expect(response.headers['content-encoding']).toBe('gzip');
    }
  });
});

function createDualWritePersistenceStubForGzip() {
  const notReady = async () => {
    throw new Error('not needed for health');
  };
  return new Proxy(
    {},
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        if (prop === 'authStore' || prop === 'uiPreferencesStore' || prop === 'auditLogStore') {
          return new Proxy({}, { get: () => notReady });
        }
        return undefined;
      },
    },
  );
}
