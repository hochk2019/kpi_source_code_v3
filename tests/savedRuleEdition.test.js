import { expect, it } from "vitest";
import { savedRuleEdition } from "@/components/rules-editor/model/savedRuleEdition.js";

it("gắn hiệu lực theo đúng phiên bản đã lưu, kể cả khi bộ mặc định đã đổi", () => {
  const timeline = [
    { ruleSetId: "first", ruleVersion: 2, effectiveFrom: "2026-11-01", rules: { id: "first", version: 2 } },
    { ruleSetId: "next", ruleVersion: 3, effectiveFrom: "2027-01-01", rules: { id: "next", version: 3 } },
  ];
  const today = "2026-12-30";
  const collection = { timeline, activeId: "next" };
  expect(savedRuleEdition({ id: "first", version: 2 }, collection, today))
    .toMatchObject({ isDefault: false, status: "Đang áp dụng", effectiveFrom: "2026-11-01" });
  expect(savedRuleEdition({ id: "next", version: 3 }, collection, today))
    .toMatchObject({ isDefault: true, status: "Chờ hiệu lực", effectiveFrom: "2027-01-01" });
  expect(savedRuleEdition({ id: "first", version: 4 }, collection, today))
    .toMatchObject({ status: null, effectiveFrom: null });
});

it("khôi phục bản cùng số phiên bản có dữ liệu khác chỉ khớp mốc của nội dung được khôi phục", () => {
  const old = { id: "rule", version: 2, name: "Bộ cũ" };
  const saved = { ...old, name: "Bộ khôi phục" };
  const timeline = [
    { ruleSetId: old.id, ruleVersion: 2, effectiveFrom: "2026-11-01", rules: old },
    { ruleSetId: saved.id, ruleVersion: 2, effectiveFrom: "2027-01-01", rules: saved },
  ];
  expect(savedRuleEdition(saved, { timeline, activeId: old.id }, "2026-12-30"))
    .toMatchObject({ status: "Chờ hiệu lực", effectiveFrom: "2027-01-01" });
});
