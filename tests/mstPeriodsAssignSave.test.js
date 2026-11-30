import { describe, expect, it, vi } from "vitest";

import { saveUnifiedAssignment } from "@/components/mst-periods/dialogs/assignSave.js";

const CHANGES = [{ op: "create", row: { mst: "0109999999" } }];

describe("assignSave — unified assignment T10", () => {
  it("agency rỗng → không ghi agency, chỉ applyMstChanges", async () => {
    const saveAgency = vi.fn().mockResolvedValue({ ok: true });
    const applyChanges = vi.fn().mockResolvedValue({ rows: [] });

    const outcome = await saveUnifiedAssignment({
      mst: "0109999999",
      agency: "  ",
      changes: CHANGES,
      saveAgency,
      applyChanges,
    });

    expect(saveAgency).not.toHaveBeenCalled();
    expect(applyChanges).toHaveBeenCalledTimes(1);
    expect(outcome.agency).toMatchObject({ attempted: false, skipped: true, ok: true });
    expect(outcome.persons).toMatchObject({ attempted: true, ok: true });
  });

  it("agency ok + persons ok → agency ghi trước persons, cả hai outcome ok", async () => {
    const saveAgency = vi.fn().mockResolvedValue({ id: "agency-row" });
    const applyChanges = vi.fn().mockResolvedValue({ rows: [{}] });

    const outcome = await saveUnifiedAssignment({
      mst: "0109999999",
      company: "Công ty Mới",
      agency: "Đại lý A",
      changes: CHANGES,
      actor: "admin",
      saveAgency,
      applyChanges,
    });

    expect(saveAgency).toHaveBeenCalledWith(
      { mst: "0109999999", company: "Công ty Mới", agents: ["Đại lý A"] },
      expect.objectContaining({ actor: "admin" }),
    );
    expect(saveAgency.mock.invocationCallOrder[0]).toBeLessThan(applyChanges.mock.invocationCallOrder[0]);
    expect(outcome.agency).toMatchObject({ attempted: true, ok: true, result: { id: "agency-row" } });
    expect(outcome.persons).toMatchObject({ attempted: true, ok: true, result: { rows: [{}] } });
  });

  it("agency fail nhưng persons ok → vẫn apply persons và trả lỗi agency trong outcome", async () => {
    const agencyError = Object.assign(new Error("agency lỗi"), { code: "hq_save_failed" });
    const saveAgency = vi.fn().mockRejectedValue(agencyError);
    const applyChanges = vi.fn().mockResolvedValue({ rows: [{}] });

    const outcome = await saveUnifiedAssignment({
      mst: "0109999999",
      agency: "Đại lý A",
      changes: CHANGES,
      saveAgency,
      applyChanges,
    });

    expect(applyChanges).toHaveBeenCalledTimes(1);
    expect(outcome.agency).toMatchObject({ attempted: true, ok: false, error: agencyError });
    expect(outcome.persons).toMatchObject({ attempted: true, ok: true });
  });

  it("persons fail sau khi agency ok → lỗi persons được thu thập, không ném ra ngoài", async () => {
    const periodError = Object.assign(new Error("overlap"), { code: "mst_period_overlap", status: 409 });
    const saveAgency = vi.fn().mockResolvedValue({ ok: true });
    const applyChanges = vi.fn().mockRejectedValue(periodError);

    const outcome = await saveUnifiedAssignment({
      mst: "0109999999",
      agency: "Đại lý A",
      changes: CHANGES,
      saveAgency,
      applyChanges,
    });

    expect(outcome.agency).toMatchObject({ attempted: true, ok: true });
    expect(outcome.persons).toMatchObject({ attempted: true, ok: false, error: periodError });
  });

  it("agency mode skipPersons → chỉ ghi agency, không gọi applyMstChanges", async () => {
    const saveAgency = vi.fn().mockResolvedValue({ ok: true });
    const applyChanges = vi.fn().mockResolvedValue({ rows: [] });

    const outcome = await saveUnifiedAssignment({
      mst: "0101234567",
      agency: "Đại lý A",
      skipPersons: true,
      changes: [],
      saveAgency,
      applyChanges,
    });

    expect(saveAgency).toHaveBeenCalledTimes(1);
    expect(applyChanges).not.toHaveBeenCalled();
    expect(outcome.persons).toMatchObject({ attempted: false, skipped: true, ok: true });
  });

  it("nhiều đại lý ngăn cách bằng dấu phẩy → giữ thành các agent riêng", async () => {
    const saveAgency = vi.fn().mockResolvedValue({ ok: true });
    const applyChanges = vi.fn().mockResolvedValue({ rows: [] });

    await saveUnifiedAssignment({
      mst: "0101234567",
      agency: "Đại lý Hoàng Long, Đại lý Sao Mai",
      skipPersons: true,
      saveAgency,
      applyChanges,
    });

    expect(saveAgency).toHaveBeenCalledWith(
      expect.objectContaining({ agents: ["Đại lý Hoàng Long", "Đại lý Sao Mai"] }),
      expect.anything(),
    );
  });
});
