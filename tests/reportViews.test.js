// tests/reportViews.test.js — spec ui-refresh-2026 task 2.2 Slice B/C
// Bang test bat buoc cua spec + URL helpers giu nguyen cac params khac.
import { describe, expect, it } from "vitest";
import {
  REPORT_VIEWS,
  REPORT_VIEW_LABELS,
  readReportViewParam,
  writeQueryParam,
  resolveReportView,
  writeReportViewParam,
} from "../src/components/reporting/reportViews.js";

describe("reportViews — hang so", () => {
  it("REPORT_VIEWS dung thu tu 7 view (hq them boi spec hq-office-stats D6, sau companies truoc adjustments)", () => {
    expect(REPORT_VIEWS).toEqual(["overview", "teams", "staff", "companies", "hq", "adjustments", "schedule"]);
  });

  it("moi view deu co nhan tieng Viet", () => {
    for (const view of REPORT_VIEWS) {
      expect(typeof REPORT_VIEW_LABELS[view]).toBe("string");
      expect(REPORT_VIEW_LABELS[view].length).toBeGreaterThan(0);
    }
  });
});

describe("resolveReportView — bang test spec 2.2", () => {
  it("(undefined, khach=false) -> overview", () => {
    expect(resolveReportView(undefined, { isGuest: false })).toBe("overview");
  });

  it("(teams, khach=false) -> teams", () => {
    expect(resolveReportView("teams", { isGuest: false })).toBe("teams");
  });

  it("(xyz, khach=false) -> overview", () => {
    expect(resolveReportView("xyz", { isGuest: false })).toBe("overview");
  });

  it("(schedule, khach=false) -> schedule", () => {
    expect(resolveReportView("schedule", { isGuest: false })).toBe("schedule");
  });

  it("(schedule, khach=true) -> overview", () => {
    expect(resolveReportView("schedule", { isGuest: true })).toBe("overview");
  });

  it("(hq, khach=false) -> hq — view moi cua spec hq-office-stats", () => {
    expect(resolveReportView("hq", { isGuest: false })).toBe("hq");
  });

  it("(hq, khach=true) -> hq — khach van doc duoc nhu moi tab phan tich khac", () => {
    expect(resolveReportView("hq", { isGuest: true })).toBe("hq");
  });
});

describe("readReportViewParam / writeReportViewParam", () => {
  it("doc param view tu query string", () => {
    expect(readReportViewParam("?tab=reports&view=teams&from=2026-11-01")).toBe("teams");
  });

  it("tra undefined khi khong co view", () => {
    expect(readReportViewParam("?tab=reports&from=2026-11-01")).toBeUndefined();
  });

  it("ghi view vao URL rong khong loai bo gi", () => {
    expect(writeReportViewParam("?tab=reports", "teams")).toBe("?tab=reports&view=teams");
  });

  it("ghi view giu nguyen cac params khac", () => {
    const out = writeReportViewParam("?tab=reports&from=2026-11-01&to=2026-11-30&view=overview", "staff");
    expect(out).toContain("tab=reports");
    expect(out).toContain("from=2026-11-01");
    expect(out).toContain("to=2026-11-30");
    expect(out).toContain("view=staff");
    expect(out).not.toContain("view=overview");
  });

  it("xoa view khi ghi undefined — giu params khac", () => {
    const out = writeReportViewParam("?tab=reports&view=teams&from=2026-11-01", undefined);
    expect(out).not.toContain("view=");
    expect(out).toContain("tab=reports");
    expect(out).toContain("from=2026-11-01");
  });
});

describe("writeQueryParam — helper generic giữ nguyên params khác", () => {
  it("ghi param mới, giữ nguyên param có sẵn", () => {
    const out = writeQueryParam("?view=teams&tab=reports", "sort", "total:desc");
    expect(out).toContain("view=teams");
    expect(out).toContain("tab=reports");
    expect(out).toContain("sort=total%3Adesc");
  });

  it("value null xoá param", () => {
    const out = writeQueryParam("?view=teams&sort=name:asc", "sort", null);
    expect(out).toContain("view=teams");
    expect(out).not.toContain("sort=");
  });

  it("xoá param cuối cùng -> chuỗi rỗng", () => {
    expect(writeQueryParam("?sort=name:asc", "sort", null)).toBe("");
  });
});
