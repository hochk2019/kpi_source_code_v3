// admin-area-upgrade C2 (design 8.4): ham thuan cua ke hoach khoi phuc — khong io.
// restoreRunner doc metadata tu PostgreSQL roi dua vao day de quyet dinh:
// bang nao duoc nap (7b), thu tu INSERT (7e), cot nao insert duoc (7a), va so lan
// goi nextval de duoi sequence (7f, khong dung setval).

export class RestoreUnsupportedError extends Error {
  readonly code = 'restore_unsupported';

  constructor(detail: string) {
    super(detail);
    this.name = 'RestoreUnsupportedError';
  }
}

// T5: khong bao gio ghi de.
const NEVER_RESTORED = new Set(['_migrations', '_cutover_backfill_checkpoint', 'auth_sessions']);
// T5 + 7b: chi nap khi bang dang rong (khoi phuc len mot server moi).
const ONLY_WHEN_EMPTY = new Set(['system_events', 'access_machines', 'access_daily']);

export type ForeignKeyEdge = { child: string; parent: string };

// 7e: cha truoc con. Giu thu tu dau vao giua cac bang ngang hang de ket qua on dinh.
// FK toi chinh no bo qua (khong chan INSERT mot bang); FK toi bang ngoai danh sach bo qua.
// Con lai mot chu trinh → restore_unsupported.
export function sortTablesByDependency(tables: string[], edges: ForeignKeyEdge[]): string[] {
  const inSet = new Set(tables);
  const parentsOf = new Map<string, Set<string>>(tables.map((table) => [table, new Set<string>()]));
  for (const edge of edges) {
    if (edge.child === edge.parent || !inSet.has(edge.child) || !inSet.has(edge.parent)) {
      continue;
    }
    parentsOf.get(edge.child)?.add(edge.parent);
  }

  const placed = new Set<string>();
  const order: string[] = [];
  while (order.length < tables.length) {
    const next = tables.find(
      (table) => !placed.has(table) && [...(parentsOf.get(table) ?? [])].every((parent) => placed.has(parent)),
    );
    if (!next) {
      const stuck = tables.filter((table) => !placed.has(table));
      throw new RestoreUnsupportedError(`khoa ngoai vong tron giua cac bang: ${stuck.join(', ')}`);
    }
    placed.add(next);
    order.push(next);
  }
  return order;
}

// 7b: bang cua file ma hien dang ton tai, tru bang T5; ngoai le system_events,
// access_machines, access_daily vao khi dang rong. Thu tu theo file.
export function chooseRestoreSet(input: {
  fileTables: string[];
  currentTables: string[];
  emptyNow: string[];
}): string[] {
  const current = new Set(input.currentTables);
  const empty = new Set(input.emptyNow);
  return input.fileTables.filter((table) => {
    if (!current.has(table) || NEVER_RESTORED.has(table)) {
      return false;
    }
    if (ONLY_WHEN_EMPTY.has(table)) {
      return empty.has(table);
    }
    return true;
  });
}

export type ColumnInfo = {
  column_name: string;
  is_generated: string | null;
  identity_generation: string | null;
};

// 7a: is_generated = 'NEVER' va identity_generation IS DISTINCT FROM 'ALWAYS'.
export function insertableColumns(columns: ColumnInfo[]): string[] {
  return columns
    .filter((column) => (column.is_generated ?? 'NEVER') === 'NEVER' && column.identity_generation !== 'ALWAYS')
    .map((column) => column.column_name);
}

export const MAX_NEXTVAL_CALLS = 5_000_000;

// 7f: so lan goi nextval. Khong can gi khi gia tri nextval se tra tiep theo
// (is_called ? last_value + 1 : last_value) da lon hon max cua bang, hoac bang rong;
// con lai: max − last_value + 1 khi is_called, max − last_value + 2 khi chua
// (quyet dinh C2 ghi tai progress: cach doc duy nhat khop ca bang test lan cau
// "khoi phuc ban cua chinh database nay khong bao gio can buoc nay").
export function computeNextvalCount(input: { max: number | null; lastValue: number; isCalled: boolean }): number {
  if (input.max == null) {
    return 0;
  }
  const nextValue = input.isCalled ? input.lastValue + 1 : input.lastValue;
  if (nextValue > input.max) {
    return 0;
  }
  return input.max - input.lastValue + (input.isCalled ? 1 : 2);
}
