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

