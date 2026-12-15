import { describe, expect, it } from 'vitest';
import request from 'supertest';

import { buildV4App, moduleCatalog } from '../../server-v4/src/index.ts';

describe('server-v4 module catalog', () => {
  it('tracks the expected domain boundaries', () => {
    expect(moduleCatalog.map((entry) => entry.id)).toEqual([
      'alerts',
      'auth',
      'admin',
      'filter-presets',
      'declarations',
      'mst-assignments',
      'teams',
      'hq-agencies',
      'kpi-rules',
      'kpi-adjustments',
      'reporting',
      'ecus-operators',
    ]);
  });

  it('admin-area-upgrade D6: khong con 3 module cu trong catalog', () => {
    const ids = moduleCatalog.map((entry) => entry.id);

    expect(ids).not.toContain('backup');
    expect(ids).not.toContain('data-health');
    expect(ids).not.toContain('duplicate-policy');
  });

  it('admin-area-upgrade D6: cac endpoint cu tra 404', async () => {
    const app = buildV4App();

    const dataHealth = await request(app).get('/api/v4/data-health/summary');
    const duplicatePolicy = await request(app).get('/api/v4/duplicate-policy');
    const backups = await request(app).get('/api/v4/backups/summary');

    expect(dataHealth.status).toBe(404);
    expect(duplicatePolicy.status).toBe(404);
    expect(backups.status).toBe(404);
  });

  it('admin-area-upgrade A1: khong con module ai trong catalog', () => {
    expect(moduleCatalog.map((entry) => entry.id)).not.toContain('ai');
  });

  it('admin-area-upgrade A1: GET /api/v4/ai/profile tra 404', async () => {
    const app = buildV4App();

    const response = await request(app).get('/api/v4/ai/profile');

    expect(response.status).toBe(404);
  });

  it('no longer ships the removed feedback-training module', () => {
    expect(moduleCatalog.map((entry) => entry.id)).not.toContain('feedback-training');
  });

  it('lists the import-area routes in the declarations catalog', () => {
    const declarations = moduleCatalog.find((entry) => entry.id === 'declarations');
    const pairs = declarations.routeGroups.flatMap((group) =>
      group.routes.map((route) => `${route.method} ${route.path}`),
    );

    expect(pairs).toEqual(
      expect.arrayContaining([
        'POST /imports/file-preview',
        'POST /imports/file-commit',
        'GET /imports/jobs',
        'GET /imports/jobs/:jobId',
        'POST /imports/delete',
        'POST /imports/restore',
        'POST /imports/duplicates/resolve',
        'GET /imports/duplicates/marks',
      ]),
    );
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it('keeps unique base paths and explicit layers for every module', () => {
    const basePaths = new Set(moduleCatalog.map((entry) => entry.basePath));

    expect(basePaths.size).toBe(moduleCatalog.length);

    for (const entry of moduleCatalog) {
      expect(entry.layers.controller).toMatch(/Controller$/);
      expect(entry.layers.service).toMatch(/Service$/);
      expect(entry.layers.repository).toMatch(/Repository$/);
      expect(entry.routeGroups.length).toBeGreaterThan(0);
      expect(entry.schemaTargets.length).toBeGreaterThan(0);
    }
  });
});
