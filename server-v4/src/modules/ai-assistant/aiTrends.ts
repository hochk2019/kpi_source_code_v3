import type { PgTransactionPool } from "../../persistence/postgresTransaction.js";
import { shiftDay } from "../ecus-operators/operatorEvidence.js";

type Sample = {
  recent: boolean;
  mst: string;
  out: boolean;
  person: string;
  n: number;
  missing: number;
  mismatch: number;
  pending: number;
};
type Trend = { title: string; detail: string; level: "warning" | "info"; href?: string };
const dmy = (day: string) => day.split("-").reverse().join("/");
const fmt = (n: number) => n.toLocaleString("vi-VN");
const list = "/?section=operations&tab=import&importTab=list";
const period = (start: string, end: string) => list + "&range=custom&from=" + start + "&to=" + end;

function dominant(counts: Map<string, number>) {
  const total = Array.from(counts.values()).reduce((a, b) => a + b, 0);
  return Array.from(counts).find(([name, n]) => name && n >= 5 && n >= 0.8 * total);
}

export async function readTrends(pool: PgTransactionPool, today: string) {
  const first = shiftDay(today, -14),
    second = shiftDay(today, -7),
    last = shiftDay(today, -1);
  const { rows } = await pool.query<Sample>(
    `
    SELECT d.declared_at >= $2::date AS recent, d.tax_code AS mst, d.is_export AS out,
      CASE WHEN v.transmit_source='official' AND op.official_local AND NOT op.is_import_xml
           THEN coalesce(v.actual_staff,'') ELSE '' END AS person,
      count(*)::int AS n,
      count(*) FILTER(WHERE btrim(d.staff_name_snapshot)='')::int AS missing,
      count(*) FILTER(WHERE v.state='mismatch')::int AS mismatch,
      count(*) FILTER(WHERE d.payer_decision->>'state'='pending' AND NOT d.reviewed
        AND d.agency_text='' AND d.declared_at>=DATE '2026-12-01')::int AS pending
    FROM declarations d
    LEFT JOIN declaration_operator_view v ON v.declaration_id=d.id
    LEFT JOIN declaration_operators op ON op.declaration_no=d.declaration_no
    WHERE d.deleted_at IS NULL AND d.declared_at >= $1::date AND d.declared_at < $3::date
    GROUP BY 1,2,3,4`,
    [first, second, today],
  );
  const { rows: slips } = await pool.query(
    `SELECT count(*)::int AS n FROM kpi_adjustments
    WHERE deleted_at IS NULL AND status='pending' AND month_start=date_trunc('month',$1::date)::date`,
    [today],
  );
  const weeks = [0, 1].map((index) =>
    rows
      .filter((r) => Number(r.recent) === index)
      .reduce(
        (sum, r) => ({
          volume: sum.volume + r.n,
          missing: sum.missing + r.missing,
          mismatch: sum.mismatch + r.mismatch,
          pending: sum.pending + r.pending,
        }),
        { volume: 0, missing: 0, mismatch: 0, pending: 0 },
      ),
  );
  const [before, after] = weeks;
  const diff = after.volume - before.volume;
  const rate = before.volume ? (Math.abs(diff) * 100) / before.volume : null;
  const change =
    rate === null
      ? "Kỳ trước chưa có dữ liệu để tính tỷ lệ."
      : diff === 0
        ? "Không đổi."
        : (diff > 0 ? "Tăng " : "Giảm ") +
          rate.toLocaleString("vi-VN", { maximumFractionDigits: 1 }) +
          "%.";
  const trends: Trend[] = [
    {
      title: "Sản lượng · 7 ngày trọn vẹn",
      detail:
        fmt(after.volume) +
        " tờ từ " +
        dmy(second) +
        " đến " +
        dmy(last) +
        " so với " +
        fmt(before.volume) +
        " tờ từ " +
        dmy(first) +
        " đến " +
        dmy(shiftDay(second, -1)) +
        ". " +
        change,
      href: period(second, last),
      level: rate !== null && rate >= 30 && Math.abs(diff) >= 10 ? "warning" : "info",
    },
  ];
  const queue = (key: "missing" | "mismatch" | "pending", title: string, href: string) => {
    trends.push({
      title,
      href,
      level: after[key] ? "warning" : "info",
      detail:
        fmt(after[key]) + " tờ trong 7 ngày trên. Tuần trước còn " + fmt(before[key]) + " tờ.",
    });
  };
  queue("missing", "Chưa gán người phụ trách", period(second, last) + "&flags=noStaff");
  queue("mismatch", "Lệch người làm", period(second, last) + "&flags=mismatch");
  queue("pending", "Chờ xác nhận bên thuê · điểm giấy phép có thể đổi", list + "&payers=1");
  const pendingSlips = Number(slips[0]?.n ?? 0);
  trends.push({
    title: "Phiếu điểm chờ duyệt",
    level: pendingSlips ? "warning" : "info",
    detail:
      fmt(pendingSlips) + " phiếu của tháng " + today.slice(5, 7) + "/" + today.slice(0, 4) + ".",
    href: "/?tab=adjustments&status=pending&month=" + today.slice(0, 7),
  });
  const groups = new Map<string, { mst: string; out: boolean; counts: Map<string, number>[] }>();
  for (const r of rows) {
    if (!r.mst) continue;
    const id = r.mst + ":" + r.out;
    const g = groups.get(id) ?? {
      mst: r.mst,
      out: r.out,
      counts: [new Map<string, number>(), new Map<string, number>()],
    };
    const counts = g.counts[Number(r.recent)];
    counts.set(r.person, (counts.get(r.person) ?? 0) + r.n);
    groups.set(id, g);
  }
  let shifts = 0;
  for (const { mst, out, counts } of groups.values()) {
    const previous = dominant(counts[0]),
      current = dominant(counts[1]);
    if (!previous || !current || previous[0] === current[0]) continue;
    shifts++;
    trends.push({
      title: "Thay đổi người truyền · " + (out ? "Xuất" : "Nhập") + " · " + mst,
      detail:
        previous[0] +
        " (" +
        fmt(previous[1]) +
        " tờ) → " +
        current[0] +
        " (" +
        fmt(current[1]) +
        " tờ). Mỗi người truyền ít nhất 80% và 5 tờ trong tuần tương ứng. Kiểm tra lại phân công.",
      level: "warning",
      href:
        period(first, last) +
        "&q=" +
        encodeURIComponent(mst) +
        "&kind=" +
        (out ? "export" : "import"),
    });
  }
  // Chỉ các số đếm từ danh sách cố định được phép đi qua cổng AI.
  const facts = { before, after, pendingSlips, shifts };
  const options = [
    { id: "mismatch", exists: after.mismatch > 0, action: `Đối chiếu ${fmt(after.mismatch)} tờ lệch người làm trong tuần vừa qua với phân công theo giai đoạn. Tuần trước có ${fmt(before.mismatch)} tờ lệch.` },
    { id: "missing", exists: after.missing > 0, action: `Kiểm tra ${fmt(after.missing)} tờ chưa gán người phụ trách trước khi chốt điểm.` },
    { id: "pending", exists: after.pending > 0, action: `Xác minh bên thuê của ${fmt(after.pending)} tờ đang chờ trong tuần vừa qua trước khi kết luận điểm giấy phép.` },
    { id: "shifts", exists: shifts > 0, action: `Kiểm tra ${fmt(shifts)} nhóm có thay đổi người truyền giữa hai tuần với trưởng tổ.` },
    { id: "slips", exists: pendingSlips > 0, action: `Rà lại ${fmt(pendingSlips)} phiếu điểm đang chờ duyệt trong tháng này.` },
    { id: "volume", exists: trends[0].level === "warning", action: `Kiểm tra phân bổ công việc khi sản lượng thay đổi từ ${fmt(before.volume)} tờ ${diff > 0 ? "lên" : "xuống"} ${fmt(after.volume)} tờ.` },
  ].filter(option => option.exists).map(({ id, action }) => ({ id, action }));
  const guidance = options.map(option => option.action).join(" ") ||
    "Tiếp tục theo dõi sản lượng tờ khai trong tuần tới.";
  return { trends, facts, guidance, options };
}
