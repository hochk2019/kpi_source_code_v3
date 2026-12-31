import { describe, expect, it } from "vitest";

import {
  declRowView,
  formatDeclDate,
  formatLateNoteDate,
} from "@/components/declarations/model/rowView.js";

// View-model thuần của hàng tờ khai (design 7.3): format ngày, nhãn hiệu, giá trị rỗng.
// Shape đầu vào là row của GET /api/v4/declarations/page (buildCanonicalDeclaration + key/late/duplicate).

const row = (overrides = {}) => ({
  so_tk: "30921364824",
  so_tk_full: "309213648240001",
  branch: "HCM",
  declared_at: "2026-11-05",
  mst: "0300000001",
  company_name: "Công ty TNHH ABC",
  customs_type_code: "A11",
  item_count: 3,
  license_count: 2,
  staff_name_snapshot: "Đặng Thu Hà",
  team_name_snapshot: "Tổ 1",
  agency_text: "Đại lý XYZ",
  is_export: false,
  co_line_count: 0,
  reviewed: false,
  licenseSourceCodes: ["P31", "P32"],
  key: "30921364824_HCM",
  late: false,
  duplicate: false,
  licenseReconcileState: "current",
  late_arrival_at: "",
  deleted_at: "",
  ...overrides,
});

describe("formatDeclDate", () => {
  it("yyyy-mm-dd thành dd/mm/yyyy", () => {
    expect(formatDeclDate("2026-11-05")).toBe("05/11/2026");
    expect(formatDeclDate("2026-01-31")).toBe("31/01/2026");
  });

  it("chuỗi lạ hoặc rỗng trả gạch ngang", () => {
    expect(formatDeclDate("")).toBe("—");
    expect(formatDeclDate("abc")).toBe("—");
    expect(formatDeclDate(undefined)).toBe("—");
  });

  it("timestamp đầy đủ chỉ lấy phần ngày", () => {
    expect(formatDeclDate("2026-12-05 03:00:11+07")).toBe("05/12/2026");
    expect(formatDeclDate("2026-12-05T03:00:11.000Z")).toBe("05/12/2026");
  });
});

describe("formatLateNoteDate — ngày trong câu về muộn", () => {
  it("timestamp ISO thành dd/mm/yyyy", () => {
    expect(formatLateNoteDate("2026-12-05 03:00:11+07")).toBe("05/12/2026");
  });
  it("rỗng trả gạch ngang", () => {
    expect(formatLateNoteDate("")).toBe("—");
  });
});

describe("declRowView — map hàng server thành view", () => {
  it("hiện tên viết tắt theo MST trên bảng và giữ tên nguồn để đối chiếu", () => {
    const data = row({ agency_text:"CÔNG TY TNHH PHOENIX INTERNATIONAL FORWARDING", agencyDisplayName:"PHOENIX", payerState:"agency" });
    expect(declRowView(data)).toMatchObject({ agency:data.agency_text, agencyLabel:"PHOENIX" });
    expect(declRowView({ ...data, agencyDisplayName:"" }).agencyLabel).toBe(data.agency_text);
    expect(declRowView({ ...data, payerState:"direct" }).agencyLabel).toBe("Trực tiếp");
    expect(declRowView({ ...data, payerState:"pending" }).agencyLabel).toBe("Chờ xác nhận");
  });

  it("giữ key của server, không tự ghép lại", () => {
    const view = declRowView(row());
    expect(view.key).toBe("30921364824_HCM");
  });

  it("key thiếu thì ghép từ so_tk và branch", () => {
    const view = declRowView(row({ key: "" }));
    expect(view.key).toBe("30921364824_HCM");
  });

  it("format ngày và các trường cơ bản", () => {
    const view = declRowView(row());
    expect(view.date).toBe("2026-11-05");
    expect(view.dateLabel).toBe("05/11/2026");
    expect(view.number).toBe("30921364824");
    expect(view.numberFull).toBe("309213648240001");
    expect(view.company).toBe("Công ty TNHH ABC");
    expect(view.mst).toBe("0300000001");
    expect(view.typeCode).toBe("A11");
    expect(view.isExport).toBe(false);
    expect(view.itemCount).toBe(3);
    expect(view.staff).toBe("Đặng Thu Hà");
    expect(view.team).toBe("Tổ 1");
    expect(view.agency).toBe("Đại lý XYZ");
  });

  it("C/O hiện số dòng, không có thì gạch ngang", () => {
    expect(declRowView(row({ co_line_count: 4 })).coLabel).toBe("4");
    expect(declRowView(row({ co_line_count: 0 })).coLabel).toBe("—");
  });

  it("giấy phép theo license_count, thiếu thì đếm mã còn hiệu lực (khớp panel chi tiết)", () => {
    expect(declRowView(row()).licenseCount).toBe(2);
    expect(declRowView(row({ license_count: 0, licenseSourceCodes: [] })).licenseCount).toBe(0);
    expect(declRowView(row({ license_count: 0, licenseCodes: ["P31"], licenseSourceCodes: ["P31"] })).licenseCount).toBe(1);
  });

  it("mã giấy phép bị quy tắc loại trừ hết thì số giấy phép là 0 (design 5 Q1, tờ 30921316701)", () => {
    const view = declRowView(
      row({ license_count: 0, licenseCodes: [], licenseSourceCodes: ["HDGC"], licenseExcludedCodes: ["HDGC"] }),
    );
    expect(view.licenseCount).toBe(0);
  });

  it("trường chữ rỗng thành gạch ngang ở nhãn hiển thị", () => {
    const view = declRowView(row({ staff_name_snapshot: "", agency_text: "" }));
    expect(view.staffLabel).toBe("—");
    expect(view.agencyLabel).toBe("—");
  });

  it("badges rỗng khi hàng bình thường chưa rà soát", () => {
    expect(declRowView(row()).badges).toEqual([]);
  });

  it("đủ badge theo thứ tự: rà soát, về muộn, đối chiếu, trùng số, đã xoá", () => {
    const view = declRowView(row({
      reviewed: true,
      late: true,
      licenseReconcileState: "stale",
      duplicate: true,
      deleted_at: "2026-12-01 01:00:00+07",
    }));
    expect(view.badges).toEqual(["reviewed", "late", "stale", "duplicate", "deleted"]);
  });

  it("stale badge theo licenseReconcileState, không phải cờ riêng", () => {
    expect(declRowView(row({ licenseReconcileState: "stale" })).badges).toEqual(["stale"]);
    expect(declRowView(row({ licenseReconcileState: "current" })).badges).toEqual([]);
    expect(declRowView(row({ licenseReconcileState: "manual" })).badges).toEqual([]);
  });

  it("deleted khi deleted_at khác rỗng", () => {
    expect(declRowView(row({ deleted_at: "2026-12-01" })).badges).toContain("deleted");
    expect(declRowView(row({ deleted_at: "" })).badges).not.toContain("deleted");
  });

  it("hàng null/undefined vẫn trả view an toàn", () => {
    const view = declRowView(null);
    expect(view.key).toBe("");
    expect(view.badges).toEqual([]);
    expect(view.dateLabel).toBe("—");
    expect(view.channel).toBe("");
    expect(view.channelLabel).toBe("");
  });

  it("K1: chuẩn hóa customs_channel thành channel và channelLabel", () => {
    expect(declRowView(row({ customs_channel: "xanh" }))).toMatchObject({ channel: "xanh", channelLabel: "Xanh" });
    expect(declRowView(row({ customs_channel: "Vàng" }))).toMatchObject({ channel: "vang", channelLabel: "Vàng" });
    expect(declRowView(row({ customs_channel: "do" }))).toMatchObject({ channel: "do", channelLabel: "Đỏ" });
    expect(declRowView(row({ customs_channel: "" }))).toMatchObject({ channel: "", channelLabel: "" });
  });
});

// Số tờ khai 12 chữ số (Lan 2026-12-07): chữ số thứ 12 là số lần khai sửa đổi, bổ sung (Công văn
// 5922/TCHQ-VNACCS). Bảng hiện 11 số chính + chữ số 12 nhạt màu.
describe("declRowView — chữ số thứ 12 (lần khai sửa đổi, bổ sung)", () => {
  it("tách chữ số 12 khi số đủ 12 chữ số khớp 11 số chính", () => {
    expect(declRowView({ so_tk: "30921316701", so_tk_full: "309213167011" }).numberSuffix).toBe("1");
    expect(declRowView({ so_tk: "30921316701", so_tk_full: "309213167010" }).numberSuffix).toBe("0");
  });

  it("không có chữ số 12 khi số đầy đủ thiếu, chỉ 11 số, hoặc không khớp 11 số chính", () => {
    expect(declRowView({ so_tk: "30921316701" }).numberSuffix).toBe("");
    expect(declRowView({ so_tk: "30921316701", so_tk_full: "30921316701" }).numberSuffix).toBe("");
    expect(declRowView({ so_tk: "30921316701", so_tk_full: "309999999991" }).numberSuffix).toBe("");
  });
});
