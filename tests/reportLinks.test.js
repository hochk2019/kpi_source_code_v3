import { describe, expect, it } from "vitest";
import {
  adjustmentsHref,
  declarationsHref,
  mstHref,
  rulesHref,
  staffReportHref,
} from "../src/components/reporting/shared/reportLinks.js";

const BASE = "?tab=import&importTab=list&range=custom&from=2026-11-01&to=2026-11-30";

describe("declarationsHref — design mục 7", () => {
  it("dòng 1: chỉ kỳ", () => {
    expect(declarationsHref({ from: "2026-11-01", to: "2026-11-30" })).toBe(BASE);
  });

  it("dòng 2: kèm bộ lọc flags", () => {
    expect(declarationsHref({ from: "2026-11-01", to: "2026-11-30", flags: "noStaff" })).toBe(`${BASE}&flags=noStaff`);
  });

  it("dòng 3: kèm tên nhân viên được mã hóa", () => {
    expect(declarationsHref({ from: "2026-11-01", to: "2026-11-30", staff: "Vũ Đức Thắng" })).toBe(
      `${BASE}&staff=V%C5%A9+%C4%90%E1%BB%A9c+Th%E1%BA%AFng`,
    );
  });

  it("dòng 4: không có kỳ thì bỏ range, from, to", () => {
    expect(declarationsHref({ q: "2300861878" })).toBe("?tab=import&importTab=list&q=2300861878");
  });

  it("team, q và giá trị rỗng", () => {
    expect(declarationsHref({ from: "2026-11-01", to: "2026-11-30", team: "Tổ 1", q: "", flags: "" })).toBe(
      `${BASE}&team=T%E1%BB%95+1`,
    );
  });

  it("thiếu một đầu của kỳ thì bỏ cả ba tham số kỳ", () => {
    expect(declarationsHref({ from: "2026-11-01" })).toBe("?tab=import&importTab=list");
  });

  it("spec hq-office-stats D6: kèm hq thì link mang hq=<ma> (deep link tu tab Theo hai quan)", () => {
    expect(declarationsHref({ from: "2026-11-01", to: "2026-11-30", hq: "18A3" })).toBe(
      BASE + "&hq=18A3",
    );
  });

  it("pseudo-office: hq=__none__ giu nguyen sentinel cua bo loc D7 (to khai chua co chi cuc)", () => {
    expect(declarationsHref({ from: "2026-11-01", to: "2026-11-30", hq: "__none__" })).toBe(
      BASE + "&hq=__none__",
    );
  });

  it("hq rong/khong truyen thi khong them param", () => {
    expect(declarationsHref({ from: "2026-11-01", to: "2026-11-30", hq: "" })).toBe(BASE);
    expect(declarationsHref({ from: "2026-11-01", to: "2026-11-30" })).toBe(BASE);
  });
});

describe("mstHref / adjustmentsHref / rulesHref", () => {
  it("dòng 5: mstHref", () => {
    expect(mstHref({ q: "2300861878" })).toBe("?tab=mst-hq&q=2300861878");
    expect(mstHref()).toBe("?tab=mst-hq");
  });

  it("các trang khác", () => {
    expect(adjustmentsHref()).toBe("?tab=adjustments");
    expect(rulesHref()).toBe("?tab=rules");
  });

  it("adjustmentsHref mở đúng tháng của kỳ một tháng và lọc trạng thái (cng-182o)", () => {
    expect(adjustmentsHref({ from: "2026-11-01", to: "2026-11-30", status: "pending" })).toBe(
      "?tab=adjustments&month=2026-11&status=pending",
    );
    expect(adjustmentsHref({ from: "2026-11-01", to: "2026-11-30" })).toBe("?tab=adjustments&month=2026-11");
    // Kỳ trải hai tháng: không đoán tháng, chỉ giữ lọc trạng thái.
    expect(adjustmentsHref({ from: "2026-10-15", to: "2026-11-14", status: "pending" })).toBe(
      "?tab=adjustments&status=pending",
    );
    expect(adjustmentsHref({ from: "sai", to: "2026-11-30" })).toBe("?tab=adjustments");
  });
});

describe("staffReportHref — admin-area-upgrade E3 (design 11.2)", () => {
  // Browser check E3: param staff cua trang bao cao la KEY nhan vien (khong dau, thuong —
  // normalizeName trong storeCoreHelpers), khong phai ho ten co dau. Truyen ten co dau thi
  // dialog chi tiet khong mo va param bi go khoi dia chi.
  it("param staff la key khong dau viet thuong de trang bao cao mo dung nguoi", () => {
    expect(staffReportHref({ staff: "Nguyễn Văn An" })).toBe(
      "?tab=reports&view=staff&staff=nguyen+van+an",
    );
    expect(staffReportHref({ staff: "Dương Hoàng Huy" })).toBe(
      "?tab=reports&view=staff&staff=duong+hoang+huy",
    );
  });

  it("chu đ giu nguyen trong key, chi bo dau thanh (browser check da xac nhan)", () => {
    // Probe thuc te: click ten "Đỗ Thị Lan" trong bang xep hang mo dialog voi key
    // "đo thi lan" — normalizeName KHONG bien đ thanh d (khac stripDiacritics phia server).
    expect(staffReportHref({ staff: "Đỗ Thị Lan" })).toBe(
      "?tab=reports&view=staff&staff=%C4%91o+thi+lan",
    );
  });

  it("khong truyen staff thi van mo view staff", () => {
    expect(staffReportHref()).toBe("?tab=reports&view=staff");
    expect(staffReportHref({ staff: "" })).toBe("?tab=reports&view=staff");
  });
});
