import { createHash } from 'node:crypto';

export type SignalRow = {
  key: string;
  no: string;
  day: string;
  mst: string;
  company: string;
  isExport: boolean;
  period: string;
  assignee: string;
  draft: string;
  provisional: string;
  official: string;
};

type Stage = 'full' | 'official' | 'draft' | 'provisional';
type Kind = 'handover' | 'share' | 'assist';
type Evidence = Pick<SignalRow, 'key' | 'no' | 'day' | 'draft' | 'provisional' | 'official'>;

export type OperatorSignal = Pick<SignalRow, 'mst' | 'company' | 'isExport' | 'assignee'> & {
  id: string;
  token: string;
  person: string;
  kind: Kind;
  stage: Stage;
  total: number;
  hits: number;
  days: number;
  firstDay: string;
  lastDay: string;
  rows: Evidence[];
};

// Cùng người có thể dùng nhiều máy. Đầu vào đã quy đổi chủ máy theo ngày khai.
function fullOperator(row: SignalRow): string {
  return row.draft && row.draft === row.provisional && row.draft === row.official ? row.draft : '';
}

function fingerprint(parts: unknown[]): string {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 32);
}

const KIND_ORDER: Record<Kind, number> = { handover: 0, share: 1, assist: 2 };
const STAGES: Stage[] = ['full', 'official', 'draft', 'provisional'];

function uniqueDays(rows: SignalRow[]): number {
  return new Set(rows.map((r) => r.day)).size;
}

function makeSignal(person: string, kind: Kind, stage: Stage, total: number, matches: SignalRow[]): OperatorSignal {
  const latest = matches[0];
  const { mst, company, isExport, assignee, period } = latest;
  const id = fingerprint([mst, isExport, period, assignee, person]);
  const rows = matches.map(({ key, no, day, draft, provisional, official }) => ({
    key, no, day, draft, provisional, official,
  }));
  // Không nhắc lại khi mở rộng cửa sổ hoặc tờ cũ rời kỳ. Cảnh báo mới khi đổi
  // mức, đổi bước hoặc có tờ liên quan mới hơn, kể cả khi đã chốt hỗ trợ.
  const token = fingerprint([id, kind, stage, rows[0]]);
  return {
    id, token, mst, company, isExport, assignee, person, kind, stage, total,
    hits: rows.length, days: uniqueDays(matches), firstDay: rows[rows.length - 1].day, lastDay: latest.day, rows,
  };
}

function signalsForPeriod(group: SignalRow[]): OperatorSignal[] {
  if (group.length < 3) return [];
  group.sort((a, b) => b.day.localeCompare(a.day) ||
    b.no.localeCompare(a.no, 'en', { numeric: true }) || b.key.localeCompare(a.key));
  const { assignee } = group[0];
  const best = new Map<string, OperatorSignal>();
  const latest = fullOperator(group[0]);
  let consecutive = 0;
  if (latest && latest !== assignee) {
    // Tờ thiếu dữ kiện hoặc có người hỗ trợ một phần ngắt chuỗi, không bỏ qua.
    while (consecutive < group.length && fullOperator(group[consecutive]) === latest) consecutive++;
    if (consecutive < 5 || !group.slice(consecutive).some((row) => fullOperator(row) === assignee)) {
      consecutive = 0;
    }
  }

  for (const stage of STAGES) {
    const byPerson = new Map<string, SignalRow[]>();
    let total = 0;
    for (const row of group) {
      const person = stage === 'full' ? fullOperator(row) : row[stage];
      if (!person) continue;
      total++;
      const matches = byPerson.get(person) ?? [];
      matches.push(row);
      byPerson.set(person, matches);
    }

    const sharing = stage === 'full' && total >= 10 &&
      [...byPerson.values()].filter((matches) => matches.length * 5 >= total).length >= 2;
    for (const [person, matches] of byPerson) {
      if (person === assignee) continue;
      const current = best.get(person);
      if (current && (current.stage === 'full' || current.hits >= matches.length)) continue;
      if (stage === 'full' && latest === person && consecutive > 0) {
        const streak = group.slice(0, consecutive);
        if (uniqueDays(streak) >= 2) {
          best.set(person, makeSignal(person, 'handover', stage, total, streak));
          continue;
        }
      }
      if (sharing && matches.length * 5 >= total) {
        best.set(person, makeSignal(person, 'share', stage, total, matches));
      } else if (matches.length >= 3 && uniqueDays(matches) >= 2) {
        best.set(person, makeSignal(person, 'assist', stage, total, matches));
      }
    }
  }
  return [...best.values()];
}

/** Cửa sổ ngày, máy ngoài, XML, quản lý và MST đang chia được lọc ở bên đọc. */
export function buildOperatorSignals(rows: readonly SignalRow[]): OperatorSignal[] {
  const grouped = new Map<string, Map<string, SignalRow>>();
  for (const row of rows) {
    if (!row.key || !row.mst || !row.assignee || !row.period || !row.day) continue;
    const groupKey = JSON.stringify([row.mst, row.isExport, row.period, row.assignee]);
    const declarations = grouped.get(groupKey) ?? new Map<string, SignalRow>();
    declarations.set(row.key, row);
    grouped.set(groupKey, declarations);
  }
  return [...grouped.values()].flatMap((group) => signalsForPeriod([...group.values()]))
    .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      b.lastDay.localeCompare(a.lastDay) || b.hits - a.hits || a.id.localeCompare(b.id));
}
