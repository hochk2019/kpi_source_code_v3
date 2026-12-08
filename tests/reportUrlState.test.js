import { describe, expect, it } from "vitest";
import {
  readReportUrlState,
  writeReportUrlState,
} from "../src/components/reporting/reportUrlState.js";

describe("readReportUrlState — design mục 5", () => {
  it("dòng 1: chỉ có tab -> view overview, kỳ lấy từ tùy chọn đã lưu", () => {
    expect(readReportUrlState("?tab=reports")).toEqual({
      view: "overview",
      range: "",
      from: "",
      to: "",
      staff: "",
      teamKey: "",
    });
  });

  it("dòng 2: kỳ tùy chọn hợp lệ được đọc", () => {
    expect(readReportUrlState("?tab=reports&view=teams&range=custom&from=2026-11-01&to=2026-11-30")).toEqual(
      expect.objectContaining({ view: "teams", range: "custom", from: "2026-11-01", to: "2026-11-30" }),
    );
  });

  it("dòng 3: kỳ tùy chọn sai (đến < từ) bị bỏ qua cả ba tham số", () => {
    expect(readReportUrlState("?tab=reports&range=custom&from=2026-11-30&to=2026-11-01")).toEqual(
      expect.objectContaining({ range: "", from: "", to: "" }),
    );
  });

  it("dòng 3b: custom thiếu ngày hoặc ngày không có thật cũng bị bỏ qua", () => {
    expect(readReportUrlState("?range=custom&from=2026-11-01")).toEqual(expect.objectContaining({ range: "", from: "", to: "" }));
    expect(readReportUrlState("?range=custom&from=2026-02-30&to=2026-03-01")).toEqual(
      expect.objectContaining({ range: "", from: "", to: "" }),
    );
  });

  it("kỳ nhanh hợp lệ: giữ range, không đọc from/to", () => {
    expect(readReportUrlState("?range=last_month&from=2026-11-01&to=2026-11-30")).toEqual(
      expect.objectContaining({ range: "last_month", from: "", to: "" }),
    );
    expect(readReportUrlState("?range=khong_co")).toEqual(expect.objectContaining({ range: "" }));
  });

  it("dòng 4: link cũ view=staff&by=company đọc ra view companies, giữ q ở nơi khác", () => {
    expect(readReportUrlState("?tab=reports&view=staff&by=company&q=samsung").view).toBe("companies");
  });

  it("đọc staff, và team chỉ khi đang ở view teams", () => {
    expect(readReportUrlState("?view=staff&staff=abc&team=t1")).toEqual(
      expect.objectContaining({ view: "staff", staff: "abc", teamKey: "" }),
    );
    expect(readReportUrlState("?view=teams&team=t1")).toEqual(expect.objectContaining({ view: "teams", teamKey: "t1" }));
  });
});

describe("writeReportUrlState — design mục 5", () => {
  it("dòng 5: thêm view companies, giữ mọi tham số khác", () => {
    expect(writeReportUrlState("?tab=reports&x=1", { view: "companies" })).toBe("?tab=reports&x=1&view=companies");
  });

  it("dòng 6: về overview xóa view mặc định và staff đang mở", () => {
    expect(writeReportUrlState("?tab=reports&view=staff&staff=abc", { view: "overview" })).toBe("?tab=reports");
  });

  it("dòng 4: viết lại link cũ by=company thành view=companies, giữ q và bỏ by", () => {
    expect(writeReportUrlState("?tab=reports&view=staff&by=company&q=samsung", {})).toBe(
      "?tab=reports&view=companies&q=samsung",
    );
  });

  it("kỳ tùy chọn ghi cả ba tham số; kỳ nhanh xóa from/to", () => {
    expect(writeReportUrlState("?tab=reports", { range: "custom", from: "2026-11-01", to: "2026-11-30" })).toBe(
      "?tab=reports&range=custom&from=2026-11-01&to=2026-11-30",
    );
    expect(writeReportUrlState("?tab=reports&range=custom&from=2026-11-01&to=2026-11-30", { range: "last_month" })).toBe(
      "?tab=reports&range=last_month",
    );
  });

  it("đổi view xóa staff; rời view teams xóa team đang mở", () => {
    expect(writeReportUrlState("?view=teams&team=t1", { view: "staff" })).toBe("?view=staff");
    expect(writeReportUrlState("?view=staff&staff=abc", { view: "teams" })).toBe("?view=teams");
  });

  it("ghi staff và teamKey, rỗng thì xóa", () => {
    expect(writeReportUrlState("?view=staff", { staff: "abc" })).toBe("?view=staff&staff=abc");
    expect(writeReportUrlState("?view=staff&staff=abc", { staff: "" })).toBe("?view=staff");
    expect(writeReportUrlState("?view=teams", { teamKey: "t1" })).toBe("?view=teams&team=t1");
    expect(writeReportUrlState("?view=teams&team=t1", { teamKey: "" })).toBe("?view=teams");
  });

  it("không đụng tới q/sort/team của view khác khi không đổi view", () => {
    expect(writeReportUrlState("?view=staff&q=an&team=t2&sort=kpi:desc", { staff: "abc" })).toBe(
      "?view=staff&q=an&team=t2&sort=kpi%3Adesc&staff=abc",
    );
  });
});
