import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { PgTransactionPool } from "../../persistence/postgresTransaction.js";
import { vietnamDay } from "../ecus-operators/operatorEvidence.js";
import type { Pattern, Candidate, readHistory } from "./aiHistory.js";

type History = Awaited<ReturnType<typeof readHistory>>;
type Saved = {
  revision: string;
  pattern: Pick<Pattern, "id" | "kind" | "title" | "context" | "choice" | "mst">;
  decision: {
    by: string;
    at: string;
    activeFrom?: string;
    status: "approved" | "ignored" | "paused";
    minCount: number;
  };
};
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const schema = z
  .object({
    id: hash,
    version: hash,
    action: z.enum(["approve", "ignore", "pause", "delete"]),
    minCount: z.number().int().min(5).max(100),
  })
  .strict();

// Không bao giờ dùng trạng thái pending của thao tác ghi nghiệp vụ.
export async function savedRules(pool: PgTransactionPool) {
  const { rows } = await pool.query<{ payload: Saved }>(`
    SELECT payload FROM ai_actions WHERE kind='pattern_rule' AND status='done' ORDER BY updated_at DESC`);
  return rows.map((row) => row.payload);
}

function link(c: Candidate, kind: Pattern["kind"]) {
  const base = "/?section=operations&tab=import&importTab=list&range=all";
  const no = encodeURIComponent(c.no);
  const href =
    kind === "payer"
      ? base + "&payers=1&payerNo=" + no
      : base + "&q=" + no + "&decl=" + encodeURIComponent(c.key);
  return { day: c.day, no: c.no, href };
}

export function patternsFor(history: History, saved: Saved[]) {
  const byId = new Map(saved.map((row) => [row.pattern.id, row]));
  const patterns = new Map(history.patterns.map((p) => [p.id, p]));
  const groups = new Map<string, Candidate[]>();
  for (const c of history.candidates) {
    if (!byId.has(c.patternId)) continue;
    const group = groups.get(c.patternId) ?? [];
    group.push(c);
    groups.set(c.patternId, group);
  }
  for (const item of saved) {
    if (!patterns.has(item.pattern.id)) {
      patterns.set(item.pattern.id, {
        ...item.pattern,
        examples: [],
        count: 0,
        total: 0,
        eligible: false,
      });
    }
  }
  return Array.from(patterns.values(), (p) => {
    const item = byId.get(p.id);
    const decision = item?.decision;
    const version = createHash("sha256")
      .update(JSON.stringify([p, item?.revision]))
      .digest("hex");
    let matched: Candidate[] = [];
    if (
      decision?.status === "approved" &&
      p.eligible &&
      p.count >= decision.minCount &&
      p.count === p.total
    ) {
      const activation = decision.activeFrom ?? decision.at;
      const start = vietnamDay(new Date(activation));
      matched = (groups.get(p.id) ?? []).filter(
        (c) => c.day >= start && Date.parse(c.enrolled) > Date.parse(activation),
      );
    }
    return {
      ...p,
      decision,
      version,
      matchCount: matched.length,
      matches: matched.map((c) => link(c, p.kind)),
    };
  });
}

export async function decidePattern(
  pool: PgTransactionPool,
  history: History,
  saved: Saved[],
  by: string,
  input: unknown,
) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return "invalid";
  const { id, version, action, minCount } = parsed.data;
  const row = patternsFor(history, saved).find((p) => p.id === id);
  if (!row || version !== row.version) return "stale";
  const existing = saved.find((s) => s.pattern.id === id);
  const key = "pattern:" + id;
  if (action === "delete") {
    if (!existing) return "stale";
    const result = await pool.query(
      `DELETE FROM ai_actions WHERE id=$1 AND kind='pattern_rule' AND payload->>'revision'=$2`,
      [key, existing.revision],
    );
    return result.rowCount === 1 ? "ok" : "stale";
  }
  if (
    action === "pause"
      ? existing?.decision.status !== "approved"
      : !row.eligible || (action === "ignore" && existing)
  )
    return "invalid";
  const { kind, title, context, mst, choice } = row;
  const at = new Date().toISOString();
  const activeFrom =
    existing?.decision.status === "approved"
      ? (existing.decision.activeFrom ?? existing.decision.at)
      : at;
  const next: Saved = {
    pattern: { id, kind, title, context, mst, choice },
    revision: randomUUID(),
    decision: {
      by,
      at,
      activeFrom,
      status: action === "approve" ? "approved" : action === "ignore" ? "ignored" : "paused",
      minCount: action === "approve" ? minCount : (existing?.decision.minCount ?? 5),
    },
  };
  // Bảo vệ cả phiên bản đang xem lẫn phiên bản thay đổi trong lúc lưu.
  const result = existing
    ? await pool.query(
        `UPDATE ai_actions SET username=$2,payload=$3::jsonb,updated_at=now()
        WHERE id=$1 AND kind='pattern_rule' AND payload->>'revision'=$4`,
        [key, by, JSON.stringify(next), existing.revision],
      )
    : await pool.query(
        `INSERT INTO ai_actions(id,username,kind,status,payload)
        VALUES($1,$2,'pattern_rule','done',$3::jsonb) ON CONFLICT (id) DO NOTHING`,
        [key, by, JSON.stringify(next)],
      );
  return result.rowCount === 1 ? "ok" : "stale";
}
