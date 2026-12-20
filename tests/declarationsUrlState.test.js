// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import {
  readDeclarationsUrlState,
  writeDeclarationsUrlState,
} from "@/components/declarations/model/urlState.js";

// Test trạng thái URL của trang Tờ khai (design 7.2). Mỗi bảng test chạy trong jsdom
// nên window.location/history có thật; reset URL gốc trước mỗi test.

const readFromLocation = () => readDeclarationsUrlState(window.location.search);

beforeEach(() => {
  window.history.replaceState(null, "", "/?tab=import");
});

describe("readDeclarationsUrlState — đọc và chuẩn hóa", () => {
  it("URL trống trả đầy đủ mặc định", () => {
    expect(readDeclarationsUrlState("")).toEqual({
      range: "month",
      month: "",
      from: "",
      to: "",
      q: "",
      staff: "",
      team: "",
      type: "",
      hq: "",
      kind: "",
      flags: "",
      deleted: "",
      sort: "date_desc",
      page: 1,
      size: 50,
      decl: "",
      dtab: "info",
    });
  });

  it("giá trị lạ rơi về mặc định", () => {
    const state = readDeclarationsUrlState(
      "?range=xyz&month=2026-13&kind=xx&sort=nope&page=0&size=30&dtab=abc&deleted=2",
    );
    expect(state.range).toBe("month");
    expect(state.month).toBe("");
    expect(state.kind).toBe("");
    expect(state.sort).toBe("date_desc");
    expect(state.page).toBe(1);
    expect(state.size).toBe(50);
    expect(state.dtab).toBe("info");
    expect(state.deleted).toBe("");
  });

  it("flags lọc tên hợp lệ, bỏ tên lạ và trùng", () => {
    const state = readDeclarationsUrlState("?flags=noStaff,xyz,late,noStaff");
    expect(state.flags).toBe("noStaff,late");
  });

  it("legacy noStaff=1 gộp vào flags khi đọc", () => {
    const state = readDeclarationsUrlState("?tab=import&noStaff=1");
    expect(state.flags).toBe("noStaff");
  });

  it("legacy noTeam=1 và needsReconcile=1 gộp thành noTeam và stale", () => {
    const state = readDeclarationsUrlState("?noTeam=1&needsReconcile=1&flags=late");
    expect(state.flags).toBe("late,noTeam,stale");
  });
});

describe("writeDeclarationsUrlState — ghi và round trip", () => {
  it("round trip mọi tham số được quản lý", () => {
    const written = writeDeclarationsUrlState({
      range: "custom",
      from: "2026-10-01",
      to: "2026-10-31",
      q: "3092",
      staff: "Lê Thị Mai",
      team: "Tổ 2",
      type: "E42",
      kind: "export",
      flags: "late,co",
      deleted: "1",
      sort: "company_asc",
      page: 3,
      size: 100,
      decl: "30921364824_",
      dtab: "kpi",
    });
    const search = window.location.search;
    expect(search).toContain("range=custom");
    expect(search).toContain("from=2026-10-01");
    expect(search).toContain("to=2026-10-31");
    expect(search).toContain("kind=export");
    expect(search).toContain("deleted=1");
    expect(search).toContain("sort=company_asc");
    expect(search).toContain("page=3");
    expect(search).toContain("size=100");
    expect(search).toContain("dtab=kpi");
    expect(readFromLocation()).toEqual(written);
  });

  it("mặc định không ghi lên URL", () => {
    writeDeclarationsUrlState({ q: "abc" });
    const search = window.location.search;
    expect(search).not.toContain("range=");
    expect(search).not.toContain("sort=");
    expect(search).not.toContain("page=");
    expect(search).not.toContain("size=");
    expect(search).not.toContain("dtab=");
    expect(search).not.toContain("deleted=");
  });

  it("giữ nguyên tham số ngoài tầm quản lý", () => {
    window.history.replaceState(null, "", "/?tab=import&view=x1&month=2026-10");
    writeDeclarationsUrlState({ q: "abc" });
    const search = window.location.search;
    expect(search).toContain("tab=import");
    expect(search).toContain("view=x1");
    expect(search).toContain("month=2026-10");
  });

  it("ghi bằng replaceState chứ không pushState", () => {
    const before = window.history.length;
    writeDeclarationsUrlState({ q: "abc" });
    expect(window.history.length).toBe(before);
  });

  it("đổi filter reset page về 1", () => {
    writeDeclarationsUrlState({ page: 4 });
    const next = writeDeclarationsUrlState({ staff: "Lê Thị Mai" });
    expect(next.page).toBe(1);
    expect(window.location.search).not.toContain("page=");
  });

  it("đổi kỳ (month/range/from/to) cũng reset page về 1", () => {
    writeDeclarationsUrlState({ page: 4 });
    expect(writeDeclarationsUrlState({ month: "2026-09" }).page).toBe(1);
    writeDeclarationsUrlState({ page: 4 });
    expect(writeDeclarationsUrlState({ range: "all" }).page).toBe(1);
    writeDeclarationsUrlState({ page: 4 });
    expect(writeDeclarationsUrlState({ from: "2026-01-01" }).page).toBe(1);
  });

  it("đổi q reset page về 1", () => {
    writeDeclarationsUrlState({ page: 4 });
    expect(writeDeclarationsUrlState({ q: "30" }).page).toBe(1);
  });

  it("patch tự chỉ page thì không bị reset", () => {
    writeDeclarationsUrlState({ q: "abc" });
    expect(writeDeclarationsUrlState({ page: 3 }).page).toBe(3);
  });

  it("đổi sort reset page về 1", () => {
    writeDeclarationsUrlState({ page: 4 });
    expect(writeDeclarationsUrlState({ sort: "soTk_asc" }).page).toBe(1);
  });

  it("mở panel (decl/dtab) KHÔNG reset page", () => {
    writeDeclarationsUrlState({ page: 4 });
    const next = writeDeclarationsUrlState({ decl: "30921364824_" });
    expect(next.page).toBe(4);
    expect(window.location.search).toContain("page=4");
  });

  it("patch kèm page tường minh thì dùng page đó", () => {
    writeDeclarationsUrlState({ page: 2 });
    expect(writeDeclarationsUrlState({ q: "x", page: 5 }).page).toBe(5);
  });

  it("legacy params bị xóa khỏi URL sau khi ghi", () => {
    window.history.replaceState(null, "", "/?tab=import&noStaff=1&needsReconcile=1");
    const next = writeDeclarationsUrlState({});
    const search = window.location.search;
    expect(search).not.toContain("noStaff=1");
    expect(search).not.toContain("needsReconcile=1");
    expect(next.flags).toBe("noStaff,stale");
    expect(search).toContain("flags=noStaff%2Cstale");
  });

  it("xóa một filter bằng cách patch về rỗng", () => {
    writeDeclarationsUrlState({ staff: "Lê Thị Mai", team: "Tổ 1" });
    writeDeclarationsUrlState({ staff: "" });
    const search = window.location.search;
    expect(search).not.toContain("staff=");
    expect(search).toContain("team=");
  });
});

// spec hq-office-stats design 6: tham số hq hành xử y hệt staff/team/type.
describe("hq — tham số lọc chi cục (spec hq-office-stats)", () => {
  it("mặc định hq rỗng", () => {
    expect(readDeclarationsUrlState("").hq).toBe("");
  });

  it("đọc hq từ URL, round trip khi ghi", () => {
    const written = writeDeclarationsUrlState({ hq: "18A3" });
    expect(window.location.search).toContain("hq=18A3");
    expect(readFromLocation().hq).toBe("18A3");
    expect(written.hq).toBe("18A3");
  });

  it("hq=__none__ round trip nguyên vẹn", () => {
    writeDeclarationsUrlState({ hq: "__none__" });
    expect(window.location.search).toContain("hq=__none__");
    expect(readFromLocation().hq).toBe("__none__");
  });

  it("hq rỗng không ghi lên URL", () => {
    writeDeclarationsUrlState({ hq: "" });
    expect(window.location.search).not.toContain("hq=");
  });

  it("đổi hq reset page về 1", () => {
    writeDeclarationsUrlState({ page: 4 });
    expect(writeDeclarationsUrlState({ hq: "18A3" }).page).toBe(1);
  });

  it("patch các filter khác giữ nguyên hq đang có", () => {
    writeDeclarationsUrlState({ hq: "18A3" });
    writeDeclarationsUrlState({ staff: "Lê Thị Mai" });
    expect(readFromLocation().hq).toBe("18A3");
  });

  it("hq viết thường trong URL chuẩn hoá thành HOA (khớp option của select)", () => {
    expect(readDeclarationsUrlState("?hq=18a3").hq).toBe("18A3");
  });

  it("hq=__NONE__ (hoa) chuẩn hoá về sentinel thường __none__", () => {
    expect(readDeclarationsUrlState("?hq=__NONE__").hq).toBe("__none__");
    expect(readDeclarationsUrlState("?hq=__None__").hq).toBe("__none__");
  });
});
