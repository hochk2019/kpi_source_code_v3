// admin-area-upgrade B4 (design 5.1): tong hop trang thai he thong mot lan render.
// Moi sub-read chay song song; sub-read nao throw dat null vao field cua no va
// ten field vao degraded. Reader vang mat (wiring chua co) chi dat null, khong degraded.

import { runTodoRules, type Todo, type TodoRuleDeps } from './todos/index.js';
import type { LogItem } from './logMerge.js';

export type OverviewDeps = {
  now?: () => number;
  startedAt: string;
  viewerHoldsAccountManage?: boolean;
  readSyncStatus?: () => Promise<Record<string, unknown> | null>;
  readBackupStatus?: () => Promise<Record<string, unknown> | null>;
  readCounts?: () => Promise<Record<string, unknown>>;
  readActivityToday?: () => Promise<{ events: number; actors: number }>;
  readRecentImports?: () => Promise<unknown[]>;
  readRecentActivity?: () => Promise<LogItem[]>;
  readDatabaseStats?: () => Promise<{ latencyMs: number; sizeBytes: number; schemaVersion: number }>;
  responseSnapshot?: () => { avgMs: number; maxMs: number; samples: number };
  isPublicViewerEnabled?: () => boolean;
  todoDeps?: TodoRuleDeps;
};

async function guarded<T>(
  field: string,
  reader: (() => Promise<T>) | undefined,
  degraded: string[],
): Promise<T | null> {
  if (!reader) {
    return null;
  }
  try {
    return await reader();
  } catch {
    degraded.push(field);
    return null;
  }
}

export async function buildOverview(deps: OverviewDeps): Promise<Record<string, unknown>> {
  const now = deps.now ?? (() => Date.now());
  const degraded: string[] = [];

  const [sync, backup, counts, activityToday, recentImports, recentActivity, databaseStats, rulesResult] =
    await Promise.all([
      guarded('sync', deps.readSyncStatus, degraded),
      guarded('backup', deps.readBackupStatus, degraded),
      guarded('counts', deps.readCounts, degraded),
      guarded('activityToday', deps.readActivityToday, degraded),
      guarded('recentImports', deps.readRecentImports, degraded),
      guarded('recentActivity', deps.readRecentActivity, degraded),
      guarded('database', deps.readDatabaseStats, degraded),
      runTodoRules(deps.todoDeps ?? { now }),
    ]);

  degraded.push(...rulesResult.degraded);

  // L10 (design 5.1): nguoi khong co accountManage khong thay todo new-machine-login.
  const todos: Todo[] =
    deps.viewerHoldsAccountManage === false
      ? rulesResult.todos.filter((todo) => todo.id !== 'new-machine-login')
      : rulesResult.todos;

  const incidents = todos.filter((todo) => todo.level === 'incident').length;
  const response = deps.responseSnapshot?.() ?? { avgMs: 0, maxMs: 0, samples: 0 };

  return {
    ok: true,
    generatedAt: new Date(now()).toISOString(),
    degraded,
    headline: {
      level: incidents > 0 ? 'incident' : 'ok',
      incidents,
      todos: todos.length,
    },
    sync,
    backup,
    counts,
    activityToday,
    todos,
    recentImports: recentImports ?? [],
    recentActivity: recentActivity ?? [],
    database: databaseStats ? { ok: true, ...databaseStats } : null,
    server: {
      startedAt: deps.startedAt,
      response,
    },
    publicViewer: { enabled: deps.isPublicViewerEnabled?.() === true },
  };
}
