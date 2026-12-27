// Trạng thái người làm của một dòng: máy chủ tính (view declaration_operator_view, design 5.5);
// trình duyệt không tính lại — đọc row.operatorState nếu có, không thì row.operator.state.

const BADGE_TONES = Object.freeze({
  mismatch: "warning",
  pending_machine: "warning",
  external: "muted",
  settled_actual: "muted",
  auto_split: "muted",
  shared_only: "muted",
});

export function rowOperatorState(row) {
  if (!row || typeof row !== "object") return "";
  if (typeof row.operatorState === "string" && row.operatorState) return row.operatorState;
  return typeof row.operator?.state === "string" ? row.operator.state : "";
}

/** Tông của badge trạng thái hoặc "" khi trạng thái này không có badge. */
export function operatorBadgeTone(state) {
  return BADGE_TONES[state] ?? "";
}

/** yyyy-mm-dd hh:mm:ss -> { date: dd/mm/yyyy, time: hh:mm } (time rỗng khi 00:00:00). */
export function splitTransmitTime(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return { date: "", time: "" };
  const date = raw.slice(0, 10).split("-").reverse().join("/");
  const seconds = raw.slice(11, 19);
  return { date, time: seconds && seconds !== "00:00:00" ? raw.slice(11, 16) : "" };
}

/**
 * Chuyển giao hẳn MST (lựa chọn thứ ba của L6, design 6.3): không ghi hàng loạt — mỗi MST và người
 * làm thực tế của các tờ lệch đã chọn có một dòng đếm và link sang Gán MST, ngày chuyển giao là
 * ngày lệch sớm nhất.
 */
export function handoverLines(rows) {
  const groups = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const name = row?.operator?.actualStaff;
    if (rowOperatorState(row) !== "mismatch" || !name || !row?.mst) continue;
    const id = `${row.mst}\u0000${name}`;
    const group = groups.get(id) ?? { mst: row.mst, name, count: 0, from: "" };
    group.count += 1;
    const date = String(row.date ?? "").slice(0, 10);
    if (date && (!group.from || date < group.from)) group.from = date;
    groups.set(id, group);
  }
  return [...groups.values()].map((group) => {
    const params = new URLSearchParams({ tab: "mst-hq", mstTab: "mst", mst: group.mst, handoverTo: group.name });
    if (group.from) params.set("handoverFrom", group.from);
    return { ...group, href: `?${params.toString()}` };
  });
}

/**
 * Dòng "Người truyền" của kết quả đồng bộ (design 6.4): N tờ, M máy mới, mệnh đề tự chia K tờ chỉ
 * khi có chia; `failed` được hiện riêng. Trả "" khi không có operators.
 */
export function syncOperatorsLine(operators, copy) {
  if (!operators || typeof operators !== "object") return "";
  const fill = (template, values) => String(template).replace(/\{(\w+)\}/g, (m, key) => (key in values ? String(values[key]) : m));
  let line = fill(copy.line, { n: Number(operators.stored) || 0, m: Number(operators.machinesAdded) || 0 });
  if (operators.split && typeof operators.split === "object") {
    line += fill(copy.split, { k: Number(operators.split.changed) || 0 });
  }
  if (Number(operators.review?.changed) > 0) {
    line += fill(copy.review, { k: Number(operators.review.changed) });
  }
  return line + copy.end;
}
