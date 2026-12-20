import { describe, expect, it } from "vitest";

import { buildStaffHqModel } from "../src/components/reporting/hq/staffHqModel.js";
import { loaiHinhName } from "../src/components/reporting/hq/loaiHinhNames.js";

// Bảng test design mục 3 (spec staff-hq-tab) — kỳ vọng tính tay, không suy ra từ code.
function row(maHq, loaiHinh, isExport, kpi) {
  return { so_tk: `${maHq}-${loaiHinh}-${kpi}`, ma_hq: maHq, loai_hinh: loaiHinh, isExport, kpi };
}

function fixture() {
  return {
    rows: [
      row("18A3", "E31", false, 2),
      row("18A3", "E31", false, 1.5),
      row("18A3", "B11", true, 1),
      row("18B1", "E11", false, 3),
      row("", "A12", false, 0.5),
      { isAdjustment: true, kpi: -1.5, loai_hinh: "" },
    ],
    offices: [
      { maHq: "18A3", displayName: "HQ Bắc Ninh", decls: 6 },
      { maHq: "18B1", displayName: "HQ Thái Nguyên", decls: 1 },
      { maHq: "", displayName: "Chưa rõ chi cục", decls: 4 },
    ],
  };
}

describe("buildStaffHqModel (spec staff-hq-tab design 3)", () => {
  it("bỏ phiếu điểm, gom theo chi cục, xếp decls giảm, hoà theo mã, mã rỗng cuối", () => {
    const model = buildStaffHqModel(fixture());
    expect(model.total).toBe(5);
    expect(model.offices.map((office) => office.maHq)).toEqual(["18A3", "18B1", ""]);
  });

  it("số liệu một chi cục: nhập/xuất, KPI, tỷ lệ, phần của công ty, đầu mối, loại hình", () => {
    const office = buildStaffHqModel(fixture()).offices[0];
    expect(office).toMatchObject({
      maHq: "18A3",
      name: "HQ Bắc Ninh",
      decls: 3,
      imports: 2,
      exports: 1,
      companyDecls: 6,
      isLead: true,
    });
    expect(office.kpi).toBeCloseTo(4.5, 6);
    expect(office.share).toBeCloseTo(0.6, 6);
    expect(office.companyShare).toBeCloseTo(0.5, 6);
    expect(office.loaiHinh).toEqual([
      { code: "E31", decls: 2 },
      { code: "B11", decls: 1 },
    ]);
  });

  it("chi cục công ty dưới 5 tờ không là đầu mối; mã rỗng tên 'Chưa rõ chi cục'", () => {
    const [, thaiNguyen, unknown] = buildStaffHqModel(fixture()).offices;
    expect(thaiNguyen.isLead).toBe(false);
    expect(thaiNguyen.companyShare).toBeCloseTo(1, 6);
    expect(unknown.name).toBe("Chưa rõ chi cục");
  });

  it("tổng quát: số loại hình, loại hình đứng đầu, số đầu mối, màu 4 loại đầu rồi xám", () => {
    const model = buildStaffHqModel(fixture());
    expect(model.loaiHinhCount).toBe(4);
    expect(model.topLoaiHinh).toEqual({ code: "E31", decls: 2 });
    expect(model.leadCount).toBe(1);
    expect(["E31", "A12", "B11", "E11"].map(model.colorOf)).toEqual([1, 2, 3, 4]);
    expect(model.colorOf("G13")).toBe(5);
  });

  it("ghi chú đầu mối", () => {
    expect(buildStaffHqModel(fixture()).notes).toEqual(["Đầu mối của công ty tại HQ Bắc Ninh (3/6 tờ)."]);
  });

  it("ghi chú chuyên một loại hình (≥ 10 tờ, loại đầu ≥ 85%); không có tên chi cục thì hiện mã", () => {
    const rows = [...Array.from({ length: 11 }, (_, i) => row("18ID", "E42", true, i)), row("18ID", "B11", true, 0)];
    const model = buildStaffHqModel({ rows, offices: [{ maHq: "18ID", decls: 40 }] });
    expect(model.offices[0].name).toBe("18ID");
    expect(model.notes).toContain("Tại 18ID gần như chỉ khai E42 — xuất sản phẩm của DN chế xuất (11/12 tờ).");
  });

  it("chi cục không có trong số liệu công ty: companyShare null, không là đầu mối", () => {
    const model = buildStaffHqModel({ rows: [row("01PR", "A11", false, 1)], offices: [] });
    expect(model.offices[0].companyShare).toBeNull();
    expect(model.offices[0].isLead).toBe(false);
  });

  it("không có dòng nào", () => {
    const model = buildStaffHqModel({ rows: [], offices: [] });
    expect(model.total).toBe(0);
    expect(model.offices).toEqual([]);
    expect(model.notes).toEqual([]);
  });
});

describe("loaiHinhName", () => {
  it("tên theo danh mục, mã lạ báo chưa có tên", () => {
    expect(loaiHinhName("E31")).toBe("Nhập nguyên liệu sản xuất xuất khẩu");
    expect(loaiHinhName("e42")).toBe("Xuất sản phẩm của DN chế xuất");
    expect(loaiHinhName("Z99")).toBe("Chưa có tên trong danh mục");
  });
});
