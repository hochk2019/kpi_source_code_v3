// Câu lịch sử của bảng Tổ đội (design 6.5): một sự kiện team_events thành một câu tiếng Việt.
// Thuần, không React; ngày trong payload là yyyy-mm-dd, hiển thị dd/mm/yyyy.

import { formatDisplayDate } from "../../../../packages/domain/src/format.js";

const day = (ymd) => formatDisplayDate(ymd);

const updatedClauses = (changes) =>
  (changes ?? []).map((change) => {
    if (change.field === "name") return `Đổi tên ${change.from} thành ${change.to}`;
    if (change.field === "aliases") return `Tên gọi khác: ${change.to || "không có"}`;
    return `Ghi chú: ${change.to || "trống"}`;
  });

/** Câu mô tả một sự kiện tổ đội; loại không biết nhận câu mặc định. */
export function eventText(event) {
  const payload = event?.payload ?? {};
  switch (event?.type) {
    case "team_created":
      return `Thêm tổ mới: ${payload.name}.`;
    case "team_renamed": {
      const base = `Đổi tên tổ: ${payload.from} thành ${payload.to}.`;
      const declarations = payload.declarations ?? 0;
      const adjustments = payload.adjustments ?? 0;
      if (declarations + adjustments > 0) return `${base} Cập nhật ${declarations} tờ khai, ${adjustments} điểm cộng trừ.`;
      return base;
    }
    case "team_removed":
      return `Xóa tổ: ${payload.name}.`;
    case "teams_reordered":
      return `Sắp lại thứ tự tổ: ${(payload.order ?? []).join(", ")}.`;
    case "lead_changed":
      return payload.to
        ? `${payload.to} làm trưởng tổ của ${payload.teamName}.`
        : `${payload.teamName} không còn trưởng tổ (trước là ${payload.from}).`;
    case "member_added":
      return `Thêm ${payload.name} vào ${payload.teamName}.`;
    case "member_updated": {
      const clauses = updatedClauses(payload.changes);
      const renamed = (payload.changes ?? []).some((change) => change.field === "name");
      const body = clauses.join("; ");
      return renamed ? `${body}.` : `${payload.name}: ${body}.`;
    }
    case "member_moved": {
      const base = `Chuyển ${payload.name} từ ${payload.fromTeam} sang ${payload.toTeam} từ ${day(payload.from)}.`;
      if ((payload.declarations ?? 0) > 0) return `${base} Cập nhật tổ trên ${payload.declarations} tờ khai.`;
      return base;
    }
    case "member_left":
      return `${payload.name} (${payload.teamName}) nghỉ từ ${day(payload.from)}.`;
    case "member_returned":
      return `${payload.name} đi làm lại ở ${payload.teamName} từ ${day(payload.from)}.`;
    case "member_removed":
      return `Xóa ${payload.name} khỏi ${payload.teamName}.`;
    case "period_date_changed": {
      const what = { move: "chuyển tổ", return: "đi làm lại", start: "vào tổ", leave: "nghỉ" }[payload.kind] ?? "trong tổ";
      const where = payload.kind === "move" ? `${payload.fromTeam} → ${payload.team}` : payload.team;
      const base = `Sửa ngày ${what} của ${payload.name} (${where}): ${day(payload.oldDate)} thành ${day(payload.newDate)}.`;
      if ((payload.declarations ?? 0) > 0) return `${base} Cập nhật tổ trên ${payload.declarations} tờ khai.`;
      return base;
    }
    case "roster_replaced":
      return `Lưu lại toàn bộ danh sách (${payload.teams} tổ, ${payload.members} nhân viên).`;
    default:
      return "Thay đổi khác.";
  }
}
