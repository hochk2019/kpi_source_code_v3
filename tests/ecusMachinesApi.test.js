import { describe, expect, it, vi } from "vitest";

import { createEcusMachinesApi, ECUS_OPERATORS_ROUTES } from "../src/components/ecus-machines/ecusMachinesApi.js";

describe("ecusMachinesApi (design 5.3)", () => {
  it("listMachines: GET /machines, trả mảng machines", async () => {
    const request = vi.fn(async () => ({ ok: true, machines: [{ pcName: "MRHOC" }] }));
    const api = createEcusMachinesApi({ request });
    expect(await api.listMachines()).toEqual([{ pcName: "MRHOC" }]);
    expect(request).toHaveBeenCalledWith("GET", ECUS_OPERATORS_ROUTES.machines);
  });

  it("updateMachine: PUT /machines/:pcName (mã hoá tên) với kind, note, owners; trả machine", async () => {
    const request = vi.fn(async () => ({ ok: true, machine: { pcName: "PG3 PC", kind: "external" } }));
    const api = createEcusMachinesApi({ request });
    const machine = await api.updateMachine("PG3 PC", { kind: "external" });
    expect(machine).toEqual({ pcName: "PG3 PC", kind: "external" });
    expect(request).toHaveBeenCalledWith("PUT", "/api/v4/ecus-operators/machines/PG3%20PC", { kind: "external", note: "", owners: [] });
  });

  it("markExternal: một POST với danh sách tên, trả updated", async () => {
    const request = vi.fn(async () => ({ ok: true, updated: 2 }));
    const api = createEcusMachinesApi({ request });
    expect(await api.markExternal(["A", "B"])).toBe(2);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("POST", ECUS_OPERATORS_ROUTES.markExternal, { pcNames: ["A", "B"] });
  });

  it("lỗi của máy chủ đi thẳng ra ngoài (câu hiện cho người dùng)", async () => {
    const error = Object.assign(new Error("Máy MRHOC có hai người phụ trách trùng ngày."), { status: 409, code: "machine_owner_overlap" });
    const api = createEcusMachinesApi({ request: vi.fn(async () => { throw error; }) });
    await expect(api.updateMachine("MRHOC", { kind: "staff", owners: [] })).rejects.toBe(error);
  });

  it("refetch: POST from/to, trả operators", async () => {
    const request = vi.fn(async () => ({ ok: true, operators: { fetched: 3, stored: 3, machinesAdded: 1, failed: "" } }));
    const api = createEcusMachinesApi({ request });
    expect(await api.refetch({ from: "2026-12-01", to: "2026-12-07" })).toEqual({ fetched: 3, stored: 3, machinesAdded: 1, failed: "" });
    expect(request).toHaveBeenCalledWith("POST", ECUS_OPERATORS_ROUTES.refetch, { from: "2026-12-01", to: "2026-12-07" });
  });
});
