import { describe, expect, it } from "vitest";

import { PAGE_SIZES, paginate, parsePageSizeParam, serializePageSize, parsePageParam, serializePage } from "@/components/reporting/pagination.js";

// Bang test design muc 10 (spec report-page-upgrade D3).
describe("paginate", () => {
  it("row 1: 93 rows, trang 1, size 50", () => {
    expect(paginate(93, 1, 50)).toEqual({ size: 50, page: 1, pages: 2, start: 0, end: 50 });
  });

  it("row 2: 93 rows, trang 2, size 50", () => {
    expect(paginate(93, 2, 50)).toEqual({ size: 50, page: 2, pages: 2, start: 50, end: 93 });
  });

  it("row 3: trang vuot qua thi kep ve trang cuoi", () => {
    expect(paginate(93, 9, 50)).toEqual({ size: 50, page: 2, pages: 2, start: 50, end: 93 });
  });

  it("row 4: size khong hop le (30) thi ve 50", () => {
    expect(paginate(93, 1, 30).size).toBe(50);
  });

  it("row 5: khong co row nao thi pages la 1, start va end la 0", () => {
    expect(paginate(0, 1, 25)).toEqual({ size: 25, page: 1, pages: 1, start: 0, end: 0 });
  });

  it("row 6: size 200 lon hon total thi mot trang duy nhat", () => {
    expect(paginate(93, 1, 200)).toEqual({ size: 200, page: 1, pages: 1, start: 0, end: 93 });
  });
});

describe("PAGE_SIZES va URL params", () => {
  it("PAGE_SIZES la 25/50/100/200", () => {
    expect(PAGE_SIZES).toEqual([25, 50, 100, 200]);
  });

  it("parsePageSizeParam chi chap nhan size hop le, mac dinh 50", () => {
    expect(parsePageSizeParam(null)).toBe(50);
    expect(parsePageSizeParam("25")).toBe(25);
    expect(parsePageSizeParam("200")).toBe(200);
    expect(parsePageSizeParam("30")).toBe(50);
    expect(parsePageSizeParam("abc")).toBe(50);
  });

  it("serializePageSize bo mac dinh 50, giu gia tri khac", () => {
    expect(serializePageSize(50)).toBeNull();
    expect(serializePageSize(25)).toBe("25");
  });

  it("parsePageParam la so nguyen tu 1, mac dinh 1", () => {
    expect(parsePageParam(null)).toBe(1);
    expect(parsePageParam("2")).toBe(2);
    expect(parsePageParam("0")).toBe(1);
    expect(parsePageParam("-3")).toBe(1);
    expect(parsePageParam("abc")).toBe(1);
  });

  it("serializePage bo mac dinh 1, giu trang khac", () => {
    expect(serializePage(1)).toBeNull();
    expect(serializePage(3)).toBe("3");
  });
});
