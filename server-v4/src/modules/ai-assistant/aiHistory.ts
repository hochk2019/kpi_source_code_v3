import { createHash } from "node:crypto";
import type { PgTransactionPool } from "../../persistence/postgresTransaction.js";
import { readMachinesRoster } from "../ecus-operators/ecusOperatorsService.js";
import {
  FIRST_REVIEW_DAY,
  readEvidence,
  shiftDay,
  type OperatorEvidence,
} from "../ecus-operators/operatorEvidence.js";
import { classifyOperatorReview } from "../ecus-operators/operatorReviewPlan.js";
import { readOperatorReviewSettings } from "../ecus-operators/operatorReviewService.js";
import { fullLabelForRow } from "../kpi-adjustments/slipCatalogBridge.js";

export type Pattern = {
  id: string;
  kind: "operator" | "payer" | "assignment" | "adjustment";
  mst: string;
  title: string;
  context: string;
  choice: string;
  count: number;
  total: number;
  examples: { day: string; label: string }[];
  eligible: boolean;
};
export type Candidate = {
  patternId: string;
  no: string;
  day: string;
  enrolled: string;
  key: string;
};

type Group = Pick<Pattern, "kind" | "mst" | "title" | "context"> & { scope: unknown[] };
type OpenCase = Omit<Candidate, "patternId">;

// Chỉ ghép tờ chưa xử lý sau khi đã đếm tất cả lựa chọn trong cùng hoàn cảnh.
function groupHistory() {
  const groups = new Map<
    string,
    {
      choices: Map<string, Pattern>;
      pending: OpenCase[];
      total: number;
    }
  >();
  function group({ kind, mst, title, context, scope }: Group) {
    const key = JSON.stringify([kind, mst, ...scope]);
    const g = groups.get(key) ?? {
      choices: new Map<string, Pattern>(),
      pending: [] as OpenCase[],
      total: 0,
    };
    groups.set(key, g);
    return {
      record(choice: string, day: string, label: string) {
        const pattern: Pattern = g.choices.get(choice) ?? {
          id: createHash("sha256")
            .update(JSON.stringify([key, choice]))
            .digest("hex"),
          kind,
          mst,
          title,
          context,
          choice,
          count: 0,
          total: 0,
          examples: [],
          eligible: false,
        };
        g.total++;
        pattern.count++;
        pattern.examples.push({ day, label });
        g.choices.set(choice, pattern);
      },
      wait({ key, no, day, enrolled }: OpenCase) {
        if (no && Number.isFinite(Date.parse(enrolled))) g.pending.push({ key, no, day, enrolled });
      },
    };
  }
  function result() {
    const patterns: Pattern[] = [];
    const candidates: Candidate[] = [];
    for (const g of groups.values()) {
      for (const p of g.choices.values()) {
        p.total = g.total;
        p.examples = p.examples
          .sort((a, b) => b.day.localeCompare(a.day) || a.label.localeCompare(b.label))
          .slice(0, 5);
        p.eligible =
          (p.kind === "operator" || p.kind === "payer") && p.count >= 5 && p.count === p.total;
        if (p.eligible) for (const c of g.pending) candidates.push({ ...c, patternId: p.id });
        patterns.push(p);
      }
    }
    patterns.sort(
      (a, b) =>
        Number(b.eligible) - Number(a.eligible) || b.count - a.count || a.id.localeCompare(b.id),
    );
    candidates.sort((a, b) => b.day.localeCompare(a.day) || a.key.localeCompare(b.key));
    return { patterns, candidates };
  }
  return { group, result };
}

type Register = ReturnType<typeof groupHistory>["group"];
const direction = (isExport: boolean) => (isExport ? "Xuất" : "Nhập");

// Bỏ quyết định nếu giai đoạn, người làm hay dấu vết trên máy đã đổi sau lúc chốt.
function evidenceStillMatches(e: OperatorEvidence) {
  const saved = e.meta?.evidence as Record<string, unknown> | undefined;
  if (!saved || saved.xml !== false || saved.period !== e.period || saved.assignee !== e.assignee)
    return false;
  return (["draft", "provisional", "official"] as const).every((stage) => {
    const snapshot = saved[stage] as Record<string, unknown> | undefined;
    return (
      snapshot?.person === e[stage] &&
      snapshot.pc === e[`${stage}Pc`] &&
      snapshot.at === e[`${stage}At`] &&
      (stage !== "draft" || snapshot.fields === e.draftFields)
    );
  });
}

function operators(rows: OperatorEvidence[], register: Register) {
  for (const e of rows) {
    if (!e.mst || e.xml || e.split || e.ambiguous || e.restored || e.manual) continue;
    const proposal = classifyOperatorReview(e);
    if (!proposal?.target || proposal.legacy) continue;
    const group = register({
      kind: "operator",
      mst: e.mst,
      title: "Xử lý lệch · " + direction(e.isExport),
      context: [
        e.company,
        "Phụ trách " + e.assignee,
        "Nháp " + e.draft,
        "Truyền nháp " + e.provisional,
        "Truyền chính thức " + e.official,
      ].join(" · "),
      scope: [e.isExport, e.period, e.assignee, e.draft, e.provisional, e.official],
    });
    if (!e.decision && !e.meta && !e.reviewed && e.staff === e.assignee) {
      group.wait(e);
      continue;
    }
    if (e.meta?.source !== "manual" || !e.decidedBy || !e.decidedAt || !evidenceStillMatches(e))
      continue;
    if (
      !e.afterStaff ||
      e.staff !== e.afterStaff ||
      !e.team ||
      e.team !== e.afterTeam ||
      ![e.assignee, e.draft, e.provisional, e.official].includes(e.afterStaff)
    )
      continue;
    if (e.decision !== (e.afterStaff === e.assignee ? "keep" : "actual")) continue;
    group.record(e.afterStaff, e.day, "Tờ " + e.no + " · " + e.decidedBy);
  }
}

type PayerCase = OpenCase & {
  mst: string;
  company: string;
  isExport: boolean;
  agency: string;
  reviewed: boolean;
  revision: string;
  decision: {
    revision: string;
    candidates: { taxCode: string; name: string }[];
    direct: boolean;
    state: "agency" | "direct" | "pending";
    payerTaxCode: string | null;
    decidedAt?: string;
    decidedBy?: string;
  };
};

async function payers(pool: PgTransactionPool, from: string, to: string, register: Register) {
  const { rows } = await pool.query<PayerCase>(
    `
    SELECT d.declaration_no AS no, d.declaration_no || '_' || d.branch_code AS key, d.tax_code AS mst,
      d.company_name AS company, d.declared_at::text AS day, d.created_at::text AS enrolled,
      d.reviewed, d.agency_text AS agency, d.payer_decision AS decision, d.is_export AS "isExport",
      (SELECT r.revision::text FROM mst_commercial_roles r
       WHERE r.tax_code=d.tax_code AND r.effective_from<=d.declared_at
       ORDER BY r.effective_from DESC,r.revision DESC LIMIT 1) AS revision
    FROM declarations d
    WHERE d.deleted_at IS NULL AND d.declared_at BETWEEN $1 AND $2 AND d.declaration_no <> ''
      AND d.payer_decision IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM declaration_operators op WHERE op.declaration_no=d.declaration_no AND op.is_import_xml)
      AND NOT EXISTS (SELECT 1 FROM declarations b WHERE b.declaration_no=d.declaration_no
                      AND b.id<>d.id AND b.deleted_at IS NULL)
      AND NOT EXISTS (SELECT 1 FROM declaration_events e WHERE e.declaration_id=d.id
                      AND e.event_type IN ('restore','delete.soft','delete.hard','manual_patch','bulk_patch'))`,
    [from, to],
  );
  for (const row of rows) {
    const d = row.decision;
    if (!row.mst || !row.revision || d?.revision !== row.revision || !Array.isArray(d.candidates))
      continue;
    if (
      !d.candidates.every((c) => c?.taxCode && c.name) ||
      new Set(d.candidates.map((c) => c.taxCode)).size !== d.candidates.length
    )
      continue;
    const options = d.candidates
      .map((c) => [c.taxCode, c.name])
      .sort((a, b) => a[0].localeCompare(b[0]));
    if (options.length + Number(d.direct) < 2) continue;
    const group = register({
      kind: "payer",
      mst: row.mst,
      title: "Bên thuê · " + direction(row.isExport),
      context: row.company + " · Quan hệ số " + row.revision,
      scope: [row.isExport, row.revision, d.direct, options],
    });
    if (
      d.state === "pending" &&
      !row.reviewed &&
      !row.agency &&
      !d.payerTaxCode &&
      !d.decidedBy &&
      !d.decidedAt
    ) {
      group.wait(row);
      continue;
    }
    if (!d.decidedBy || !d.decidedAt || !Number.isFinite(Date.parse(d.decidedAt))) continue;
    const label = "Tờ " + row.no + " · " + d.decidedBy;
    const agency = d.candidates.find((c) => c.taxCode === d.payerTaxCode);
    if (d.state === "agency" && agency && agency.name === row.agency) {
      group.record(agency.name + " · " + agency.taxCode, row.day, label);
    } else if (d.state === "direct" && d.direct && !row.agency && !d.payerTaxCode) {
      group.record("Trực tiếp", row.day, label);
    }
  }
}

async function assignments(pool: PgTransactionPool, from: string, to: string, register: Register) {
  const { rows } = await pool.query<{
    mst: string;
    day: string;
    field: string;
    before: string;
    after: string;
    period: string;
    actor: string;
  }>(
    `
    SELECT tax_code AS mst, assignment_id AS period, actor_username AS actor,
           (occurred_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS day,
           payload->>'field' AS field, payload->>'from' AS "before", payload->>'to' AS "after"
    FROM mst_assignment_events
    WHERE occurred_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
      AND occurred_at < (($2::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
      AND actor_username NOT IN ('','system','auto-sync','migration')
      AND event_type IN ('create','update') AND payload->>'field' IN ('person_import','person_export')`,
    [from, to],
  );
  for (const r of rows) {
    if (!r.mst || !r.after) continue;
    register({
      kind: "assignment",
      mst: r.mst,
      title: "Phân công · " + direction(r.field === "person_export"),
      context: r.before ? "Thay " + r.before : "Gán người phụ trách",
      scope: [r.period, r.field, r.before],
    }).record(r.after, r.day, "Người gán · " + r.actor);
  }
}

async function adjustments(pool: PgTransactionPool, from: string, to: string, register: Register) {
  const { rows } = await pool.query<{
    mst: string;
    payer: string;
    staff: string;
    category: string;
    license: string;
    id: string;
    day: string;
    points: string;
  }>(
    `
    SELECT id, COALESCE(NULLIF(beneficiary_tax_code,''), NULLIF(tax_code,''), customer_tax_code, '') AS mst,
           COALESCE(customer_tax_code,'') AS payer, staff_name_snapshot AS staff, total_points AS points,
           category, COALESCE(license_code,'') AS license, (approved_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS day
    FROM kpi_adjustments
    WHERE status='approved' AND deleted_at IS NULL
      AND approved_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
      AND approved_at < (($2::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')`,
    [from, to],
  );
  for (const r of rows) {
    if (!r.staff || !r.category) continue;
    const label = fullLabelForRow(r.category, r.license, null, undefined, r.category);
    register({
      kind: "adjustment",
      mst: r.mst,
      title: "Điểm cộng trừ · " + label,
      context: r.payer ? "Bên thuê " + r.payer : "Phiếu đã duyệt",
      scope: [r.category, r.license, r.payer],
    }).record(
      r.staff,
      r.day,
      "Phiếu " + r.id + " · " + Number(r.points).toLocaleString("vi-VN") + " điểm",
    );
  }
}

export async function readHistory(
  pool: PgTransactionPool,
  teamsReader: { readTeamRoster(): Promise<unknown> },
  today: string,
) {
  const from = [FIRST_REVIEW_DAY, shiftDay(today, -29)].sort()[1];
  const history = groupHistory();
  const settings = await readOperatorReviewSettings(pool);
  if (settings.mode !== "off") {
    // Chỉ đọc bằng chứng ECUS cho MST và chiều đã có người chốt trong kỳ.
    const { rows } = await pool.query<{ id: string }>(
      `
      SELECT d.id FROM declarations d
      WHERE d.deleted_at IS NULL AND d.declared_at BETWEEN $1 AND $2
        AND (d.tax_code,d.is_export) IN (
          SELECT h.tax_code,h.is_export FROM declarations h
          JOIN declaration_operator_decisions c ON c.declaration_id=h.id
          WHERE h.deleted_at IS NULL AND h.declared_at BETWEEN $1 AND $2
            AND c.review_meta->>'source'='manual')
        AND NOT EXISTS (SELECT 1 FROM declaration_events e WHERE e.declaration_id=d.id
                        AND e.event_type IN ('manual_patch','bulk_patch'))`,
      [from, today],
    );
    if (rows.length) {
      const roster = await readMachinesRoster(teamsReader);
      operators(await readEvidence(pool, roster, { ids: rows.map((r) => r.id) }), history.group);
    }
  }
  await payers(pool, from, today, history.group);
  await assignments(pool, from, today, history.group);
  await adjustments(pool, from, today, history.group);
  return { from, to: today, ...history.result() };
}
