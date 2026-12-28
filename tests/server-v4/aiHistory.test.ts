import { describe, expect, it } from "vitest";
import { AiService } from "../../server-v4/src/modules/ai-assistant/aiService.js";
import { createMemoryAiStore } from "../../server-v4/src/modules/ai-assistant/aiStore.js";
import { parseAppShellLocation, planTabShellWrite } from "../../src/lib/appShellNavigation";
import { readHistory } from "../../server-v4/src/modules/ai-assistant/aiHistory.js";
import type { PgTransactionPool } from "../../server-v4/src/persistence/postgresTransaction.js";

const today = "2026-12-28";
const day = "2026-12-21";
const mst = "0999000011";
const members = [
  { id: "a", name: "An" },
  { id: "b", name: "Bình" },
];
const teams = {
  readTeamRoster: async () => ({
    version: 1,
    teams: [{ id: "t", name: "Tổ 1", members }],
    memberships: members.map((m) => ({ memberId: m.id, teamId: "t", from: null, to: null })),
  }),
};
function row(i: number) {
  return {
    id: String(i),
    key: i + "_1",
    no: String(i),
    day,
    mst,
    company: "Mẫu",
    isExport: false,
    enrolled: day + "T12:00:00Z",
    reviewed: false,
    manual: false,
    restored: false,
    ambiguous: false,
    xml: false,
  };
}
function operator(i: number, after = "Bình", source = "manual") {
  const at = day + " 13:24:00";
  const stage = { person: "Bình", pc: "B", at };
  return {
    ...row(i),
    assignee: "An",
    staff: after || "An",
    period: "p",
    team: "Tổ 1",
    split: false,
    official: "Bình",
    provisional: "Bình",
    draft: "Bình",
    draftPc: "B",
    provisionalPc: "B",
    officialPc: "B",
    officialLocal: true,
    provisionalAt: at,
    officialAt: at,
    draftAt: at,
    draftFields: 2,
    afterStaff: after,
    afterTeam: "Tổ 1",
    decidedBy: "tester",
    decidedAt: day + "T12:00:00Z",
    decision: after === "An" ? "keep" : after ? "actual" : "",
    meta: after
      ? {
          version: 1,
          source,
          kind: "cover",
          evidence: {
            assignee: "An",
            period: "p",
            xml: false,
            localDraftEditor: "",
            draft: { ...stage, fields: 2 },
            provisional: stage,
            official: stage,
          },
        }
      : null,
  };
}
function history(
  operators: unknown[],
  payers: unknown[] = [],
  mode = "suggest",
  assignments: unknown[] = [],
  adjustments: unknown[] = [],
) {
  const pool = {
    query: async (sql: string) => {
      if (!/^SELECT/i.test(sql.trim())) throw Error("Chỉ được đọc");
      if (sql.includes("FROM config_documents")) return { rows: [{ document: { mode } }] };
      if (sql.includes("payer_decision")) return { rows: payers };
      if (sql.includes("FROM declarations")) return { rows: structuredClone(operators) };
      if (sql.includes("FROM mst_assignment_events")) return { rows: assignments };
      if (sql.includes("FROM kpi_adjustments")) return { rows: adjustments };
      throw Error(sql);
    },
  } as unknown as PgTransactionPool;
  return readHistory(pool, teams, today);
}
describe("Kinh nghiệm từ xử lý lệch", () => {
  const five = [1, 2, 3, 4, 5].map((i) => operator(i));
  it("không nạp danh sách nhân viên hay đọc toàn bộ dấu vết nếu không có quyết định thủ công", async () => {
    const pool = { query: async () => ({ rows: [] }) } as unknown as PgTransactionPool;
    const unexpected = {
      readTeamRoster: async () => {
        throw Error("Không cần tải tổ đội");
      },
    };
    expect((await readHistory(pool, unexpected, "2027-01-30")).from).toBe("2027-01-01");
  });
  it("chỉ gợi ý khi cả năm lần chốt nhất trí, cùng chiều và giai đoạn, bỏ qua tự động và hoàn tác", async () => {
    const result = await history([
      ...five,
      operator(6, "An", "auto"),
      operator(7, "An", "undo"),
      operator(8, ""),
      { ...operator(9, ""), reviewed: true },
      { ...operator(10, ""), isExport: true },
      { ...operator(11, ""), period: "mới" },
      { ...operator(12, ""), restored: true },
      { ...operator(13, ""), xml: true },
      { ...operator(14, ""), manual: true },
      { ...operator(15, ""), ambiguous: true },
      { ...operator(16, ""), split: true },
    ]);
    expect(result.from).toBe("2026-12-01");
    expect(result.patterns).toHaveLength(1);
    expect(result.patterns[0]).toMatchObject({
      kind: "operator",
      choice: "Bình",
      count: 5,
      total: 5,
      eligible: true,
    });
    expect(result.candidates).toEqual([
      { patternId: result.patterns[0].id, day, key: "8_1", no: "8", enrolled: day + "T12:00:00Z" },
    ]);
  });
  it("không biến chốt giữ người cũ thành làm hộ, tính cả trường hợp trái chiều", async () => {
    const result = await history([...five, operator(6, "An"), operator(7, "")]);
    expect(result.patterns).toMatchObject([
      { choice: "Bình", count: 5, total: 6, eligible: false },
      { choice: "An", count: 1, total: 6, eligible: false },
    ]);
    expect(result.candidates).toHaveLength(0);
  });
  it("không dùng dấu vết đã thay đổi hoặc nhân viên khác với lần chốt, tôn trọng chế độ tắt", async () => {
    const changed = await history([
      ...five.slice(0, 4),
      { ...operator(6), draftPc: "C" },
      { ...operator(7), staff: "An" },
    ]);
    expect(changed.patterns).toMatchObject([{ count: 4, eligible: false }]);
    expect((await history(five, [], "off")).patterns).toHaveLength(0);
  });
});

function payer(i: number, state = "agency") {
  const pending = state === "pending";
  return {
    ...row(i),
    agency: state === "agency" ? "Đại lý mẫu" : "",
    revision: "7",
    decision: {
      state,
      revision: "7",
      candidates: [{ name: "Đại lý mẫu", taxCode: "0999000012" }],
      direct: true,
      payerTaxCode: state === "agency" ? "0999000012" : null,
      ...(pending ? {} : { decidedBy: "tester", decidedAt: day + "T12:00:00Z" }),
    },
  };
}
describe("Kinh nghiệm từ bên thuê", () => {
  const five = [1, 2, 3, 4, 5].map((i) => payer(i));
  it("chuông gộp các tờ mới và mở đúng gợi ý sau khi ứng dụng khởi động", async () => {
    const [pattern] = (await history([],five)).patterns;
    const payload = { pattern, revision:"a", decision:{status:"approved",minCount:5,at:day+"T01:00:00Z"} };
    const pool = {query:async (sql:string)=>{
      if(sql.includes("FROM ai_actions")) return {rows:[{payload}]};
      if(sql.includes("payer_decision"))return {rows:[...five,payer(8,"pending"),payer(9,"pending")]};
      return {rows:[]};
    }} as unknown as PgTransactionPool;
    const service = new AiService({
      store:createMemoryAiStore(), readReport:async()=>({} as never), now:()=>new Date(today),
      learning:{pool,teamsReader:teams},readOperations:async()=>({checkedAt:today,items:[]}),
    });
    const currentUser={role:"admin",name:"A",username:"admin",permissions:{
      aiUse:true,accountManage:true,mstEdit:true,adjustApprove:true,importEdit:true,
    }};
    const {items}=await service.operations(currentUser);
    expect(items).toHaveLength(1);
    expect(items[0].detail).toContain("2 gợi ý");
    const currentSearch=new URL(items[0].href,"http://localhost").search;
    const activeTab=parseAppShellLocation(currentSearch,currentUser).tab;
    expect(planTabShellWrite({currentSearch,currentUser,activeTab}).nextSearch).toContain("aiSuggestions=1");
    currentUser.permissions.mstEdit=false;
    expect((await service.operations(currentUser)).items).toEqual([]);
  });
  it("chỉ học quyết định thủ công cùng phiên bản, đưa ra tờ chờ đúng phạm vi", async () => {
    const open = payer(6, "pending");
    const result = await history(
      [],
      [
        ...five,
        open,
        { ...payer(7), revision: "8" },
        { ...payer(8), agency: "Khác" },
        { ...payer(9), decision: { ...payer(9).decision, decidedBy: "" } },
        { ...payer(10, "pending"), isExport: true },
        { ...payer(11, "pending"), reviewed: true },
        { ...payer(12, "pending"), revision: "8" },
        { ...payer(13, "pending"), decision: { ...open.decision, candidates: [] } },
      ],
    );
    expect(result.patterns).toMatchObject([
      { kind: "payer", mst, choice: "Đại lý mẫu · 0999000012", count: 5, total: 5, eligible: true },
    ]);
    expect(result.candidates.map((c) => c.no)).toEqual(["6"]);
  });
  it("tạm dừng khi phát sinh một lần trực tiếp, không bỏ phiếu thiểu số", async () => {
    const result = await history([], [...five, payer(6, "direct"), payer(7, "pending")]);
    expect(result.patterns).toMatchObject([
      { count: 5, total: 6, eligible: false },
      { choice: "Trực tiếp", count: 1, total: 6 },
    ]);
    expect(result.candidates).toEqual([]);
  });
});

it("tách phân công theo chiều và phiếu theo bên thuê, luôn chỉ thống kê kể cả với năm lần giống nhau", async () => {
  const assignment = {
    mst,
    day,
    field: "person_import",
    before: "An",
    after: "Bình",
    actor: "tester",
    period: "p",
  };
  const slip = { mst, day, staff: "An", category: "cancel_staff", payer: "0999000012", points: 2 };
  const result = await history(
    [],
    [],
    "suggest",
    [assignment, { ...assignment, field: "person_export" }, { ...assignment, period: "p2" }],
    [
      ...Array.from({ length: 5 }, (_, i) => ({ ...slip, id: String(i) })),
      { ...slip, id: "6", payer: "0999000013" },
    ],
  );
  expect(result.patterns.filter((p) => p.kind === "assignment")).toHaveLength(3);
  expect(result.patterns.filter((p) => p.kind === "adjustment").map((p) => p.count)).toEqual([
    5, 1,
  ]);
  expect(result.patterns.some((p) => p.eligible)).toBe(false);
  expect(result.candidates).toEqual([]);
});
