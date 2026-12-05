import { describe, expect, it } from "vitest";

import {
  computeSlipPoints,
  findSlipOption,
  listSlipOptions,
  slipOptionKeyOf,
} from "../packages/domain/src/slipPoints.js";

// 34 dòng của design 2.3 (spec kpi-adjustments-upgrade), theo đúng thứ tự bảng.
// settings rỗng trừ khi dòng nói khác.

const pts = (optionKey, input = {}) => computeSlipPoints({ optionKey, ...input });

describe("computeSlipPoints - catalogue mặc định", () => {
  it("dòng 1: cancel_staff, quantity 1 → total -1.5, unit -1.5", () => {
    const r = pts("cancel_staff", { quantity: 1 });
    expect(r).toMatchObject({ ok: true, totalPoints: -1.5, unitPoints: -1.5 });
  });
  it("dòng 2: correction_customer, quantity 2 → total 3", () => {
    expect(pts("correction_customer", { quantity: 2 })).toMatchObject({ ok: true, totalPoints: 3 });
  });
  it("dòng 3: support_fixed, quantity 10 → total 0.5", () => {
    expect(pts("support_fixed", { quantity: 10 })).toMatchObject({ ok: true, totalPoints: 0.5 });
  });
  it("dòng 4: support_fixed, quantity 3 → total 0.15 (làm tròn)", () => {
    expect(pts("support_fixed", { quantity: 3 })).toMatchObject({ ok: true, totalPoints: 0.15 });
  });
  it("dòng 5: support_dynamic, quantity 4 → total 1", () => {
    expect(pts("support_dynamic", { quantity: 4 })).toMatchObject({ ok: true, totalPoints: 1 });
  });
  it("dòng 6: license_zb02, quantity 1 → total 2", () => {
    expect(pts("license_zb02", { quantity: 1 })).toMatchObject({ ok: true, totalPoints: 2 });
  });
  it("dòng 7: license_zb03, quantity 2 → total 3", () => {
    expect(pts("license_zb03", { quantity: 2 })).toMatchObject({ ok: true, totalPoints: 3 });
  });
  it("dòng 8: license_zb99, quantity 1 → total 1.5", () => {
    expect(pts("license_zb99", { quantity: 1 })).toMatchObject({ ok: true, totalPoints: 1.5 });
  });
  it("dòng 9: support_misc, quantity 20 → total 2", () => {
    expect(pts("support_misc", { quantity: 20 })).toMatchObject({ ok: true, totalPoints: 2 });
  });
  it("dòng 10: tax_refund_staff, quantity 1 → total -2", () => {
    expect(pts("tax_refund_staff", { quantity: 1 })).toMatchObject({ ok: true, totalPoints: -2 });
  });
  it("dòng 11: tax_refund_customer quantity 1 extra 3 → total 3.5, extraUnit 0.5", () => {
    const r = pts("tax_refund_customer", { quantity: 1, extraQuantity: 3 });
    expect(r).toMatchObject({ ok: true, totalPoints: 3.5, extraUnitPoints: 0.5 });
  });
  it("dòng 12: tax_refund_customer quantity 1 không extra → total 2, extraQuantity 0", () => {
    const r = pts("tax_refund_customer", { quantity: 1 });
    expect(r).toMatchObject({ ok: true, totalPoints: 2, extraQuantity: 0 });
  });
  it("dòng 13: cancel_staff quantity 1 extra 5 → total -1.5, extraQuantity null", () => {
    const r = pts("cancel_staff", { quantity: 1, extraQuantity: 5 });
    expect(r).toMatchObject({ ok: true, totalPoints: -1.5, extraQuantity: null, extraUnitPoints: null });
  });
  it("dòng 14: teamwork grade 10 → total 10, quantity 1", () => {
    expect(pts("teamwork", { grade: 10 })).toMatchObject({ ok: true, totalPoints: 10, quantity: 1 });
  });
  it("dòng 15: customer_attitude grade -5 → total -5", () => {
    expect(pts("customer_attitude", { grade: -5 })).toMatchObject({ ok: true, totalPoints: -5 });
  });
});

describe("computeSlipPoints - lỗi", () => {
  it("dòng 16: teamwork grade 7 → invalid_grade", () => {
    expect(pts("teamwork", { grade: 7 })).toEqual({ ok: false, error: "invalid_grade" });
  });
  it("dòng 17: cancel_staff quantity 0 → invalid_quantity", () => {
    expect(pts("cancel_staff", { quantity: 0 })).toEqual({ ok: false, error: "invalid_quantity" });
  });
  it("dòng 18: cancel_staff quantity 1.5 → invalid_quantity", () => {
    expect(pts("cancel_staff", { quantity: 1.5 })).toEqual({ ok: false, error: "invalid_quantity" });
  });
  it("dòng 19: cancel_staff quantity 1001 → invalid_quantity", () => {
    expect(pts("cancel_staff", { quantity: 1001 })).toEqual({ ok: false, error: "invalid_quantity" });
  });
  it("dòng 20: tax_refund_customer extra -1 → invalid_extra", () => {
    expect(pts("tax_refund_customer", { quantity: 1, extraQuantity: -1 })).toEqual({ ok: false, error: "invalid_extra" });
  });
  it("dòng 21: loại không có → invalid_type", () => {
    expect(pts("nope", { quantity: 1 })).toEqual({ ok: false, error: "invalid_type" });
  });
});

describe("computeSlipPoints - settings ghi đè", () => {
  it("dòng 22: cancel_staff defaultUnit -2 → total -2", () => {
    const r = computeSlipPoints({ optionKey: "cancel_staff", quantity: 1, settings: { categories: { cancel_staff: { defaultUnit: -2 } } } });
    expect(r).toMatchObject({ ok: true, totalPoints: -2 });
  });
  it("dòng 23: license_zb02 licensePoints ZB02 3 → total 3", () => {
    const r = computeSlipPoints({ optionKey: "license_zb02", quantity: 1, settings: { categories: { license_support: { licensePoints: { ZB02: 3 } } } } });
    expect(r).toMatchObject({ ok: true, totalPoints: 3 });
  });
  it("dòng 24: license_zb99 license_support defaultUnit 1 → total 1", () => {
    const r = computeSlipPoints({ optionKey: "license_zb99", quantity: 1, settings: { categories: { license_support: { defaultUnit: 1 } } } });
    expect(r).toMatchObject({ ok: true, totalPoints: 1 });
  });
  it("dòng 25: support_misc modeUnits dynamic 0.2 quantity 5 → total 1", () => {
    const r = computeSlipPoints({ optionKey: "support_misc", quantity: 5, settings: { categories: { support_misc: { modeUnits: { dynamic: 0.2 } } } } });
    expect(r).toMatchObject({ ok: true, totalPoints: 1 });
  });
  it("dòng 26: tax_refund_customer extraUnitPoints 1, extra 2 → total 4", () => {
    const r = computeSlipPoints({ optionKey: "tax_refund_customer", quantity: 1, extraQuantity: 2, settings: { categories: { tax_refund_customer: { extraUnitPoints: 1 } } } });
    expect(r).toMatchObject({ ok: true, totalPoints: 4 });
  });
});

describe("slipOptionKeyOf", () => {
  it("dòng 27: license_support zb02 → license_zb02", () => {
    expect(slipOptionKeyOf("license_support", "zb02")).toBe("license_zb02");
  });
  it("dòng 28: license_support không mã → license_zb99", () => {
    expect(slipOptionKeyOf("license_support", "")).toBe("license_zb99");
  });
  it("dòng 29: teamwork → teamwork", () => {
    expect(slipOptionKeyOf("teamwork")).toBe("teamwork");
  });
  it("dòng 30: unknown → rỗng", () => {
    expect(slipOptionKeyOf("unknown")).toBe("");
  });
});

describe("catalogue", () => {
  it("dòng 31: fullLabel của license_zb03", () => {
    expect(findSlipOption("license_zb03").fullLabel).toBe("Hỗ trợ (xin giấy phép ZB03)");
  });
  it("dòng 32: fullLabel của teamwork là nhãn gốc", () => {
    expect(findSlipOption("teamwork").fullLabel).toBe("Tinh thần hoạt động nhóm");
  });
  it("dòng 33: đủ 16 loại", () => {
    expect(listSlipOptions().length).toBe(16);
  });
  it("license_zb99 mang licenseCode ZB99 (design 2.1)", () => {
    expect(findSlipOption("license_zb99").licenseCode).toBe("ZB99");
  });
  it("dòng 34: needsDeclaration đúng 5 loại của cancel và correction", () => {
    const keys = listSlipOptions().filter((o) => o.needsDeclaration).map((o) => o.optionKey);
    expect(keys.sort()).toEqual(["cancel_customer", "cancel_staff", "co_correction", "correction_customer", "correction_staff"].sort());
  });
});
