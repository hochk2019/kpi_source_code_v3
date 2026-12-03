import React, { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const toastMock = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock("@/shared/toast", () => ({ toast: toastMock }));
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import useRulesConfigState from "@/components/rules-editor/hooks/useRulesConfigState.js";

function UseRulesConfigStateHarness() {
  const [rule, setRule] = useState({
    groups: {
      business: {
        title: "Nhập kinh doanh",
        codes: ["a11"],
        base: 1.5,
        perItem: 0.2,
      },
    },
    license: {
      defaultPoints: 1.5,
      codePoints: [{ code: "zb02", points: 2 }],
      exclude: { codes: ["zb03"], agencies: [] },
    },
  });

  const state = useRulesConfigState({
    data: [
      {
        loai_hinh: "A11",
        licenseCodes: ["ZB02"],
        agency: "G&B",
        cong_ty: "Công ty A",
      },
      {
        loai_hinh: "B11",
        licenseSourceCodes: "ZB04",
        dai_ly: "Alpha",
        company: "Công ty B",
      },
    ],
    rule,
    hqAgencies: [{ agent: "HQ", company: "Tổng công ty", agents: ["G&B"] }],
    agencyCatalogItems: [{ label: "FCL" }],
    updateRule: (updater) =>
      setRule((prev) => (typeof updater === "function" ? updater(prev) : updater)),
  });

  return (
    <>
      <button type="button" onClick={() => state.handleCodesChange("business", ["b11", "B11"])}>
        update-codes
      </button>
      <button type="button" onClick={() => state.handleGroupNumber("business", "base", 3.2)}>
        update-base
      </button>
      <button type="button" onClick={() => state.handleGroupNumber("business", "perItem", 0)}>
        zero-peritem
      </button>
      <button
        type="button"
        onClick={() => state.handleGroupNumber("business", "tiers", [{ from: 1, to: 5, add: 0.5 }])}
      >
        update-tiers
      </button>
      <button
        type="button"
        onClick={() =>
          state.handleLicenseChange((license) => ({
            ...license,
            defaultPoints: 4.5,
          }))
        }
      >
        update-license
      </button>
      <button
        type="button"
        onClick={() => state.handleAgencyChange([{ agency: "G&B", codes: ["ZB02"] }])}
      >
        update-agencies
      </button>
      <pre data-testid="groups-state">{JSON.stringify(state.groups)}</pre>
      <pre data-testid="type-options">{JSON.stringify(state.typeOptions)}</pre>
      <pre data-testid="license-config">{JSON.stringify(state.licenseConfig)}</pre>
      <pre data-testid="license-options">{JSON.stringify(state.licenseOptions)}</pre>
      <pre data-testid="agency-options">{JSON.stringify(state.agencyOptions)}</pre>
    </>
  );
}

function MoveCodeHarness() {
  const [rule, setRule] = useState({
    groups: {
      group2: { key: "group2", title: "Nhóm 2", codes: ["B13"] },
      group3: { key: "group3", title: "Nhóm 3", codes: ["H11", "G12"] },
    },
    license: { defaultPoints: 0, codePoints: [], exclude: { codes: [], agencies: [] } },
  });
  const state = useRulesConfigState({
    data: [],
    rule,
    hqAgencies: [],
    updateRule: (updater) => setRule((prev) => (typeof updater === "function" ? updater(prev) : updater)),
  });
  return (
    <>
      <button type="button" onClick={() => state.handleCodesChange("group2", ["B13", "g12"])}>
        move-g12
      </button>
      <button type="button" onClick={() => state.handleAddGroup()}>
        add-group
      </button>
      <pre data-testid="groups-state">{JSON.stringify(state.groups)}</pre>
    </>
  );
}

describe("useRulesConfigState", () => {
  afterEach(() => {
    cleanup();
    toastMock.success.mockClear();
  });

  it("D8b: chọn G12 ở Nhóm 2 thì G12 rời Nhóm 3 và báo đã chuyển", () => {
    render(<MoveCodeHarness />);
    fireEvent.click(screen.getByRole("button", { name: "move-g12" }));
    const groups = JSON.parse(screen.getByTestId("groups-state").textContent);
    expect(groups.group2.codes).toEqual(["B13", "G12"]);
    expect(groups.group3.codes).toEqual(["H11"]);
    expect(toastMock.success).toHaveBeenCalledTimes(1);
    expect(toastMock.success).toHaveBeenCalledWith("Đã chuyển G12 từ Nhóm 3 sang Nhóm 2.", { prefix: false });
  });

  it("D8b: đổi mã không chuyển nhóm nào thì không báo", () => {
    render(<UseRulesConfigStateHarness />);
    fireEvent.click(screen.getByRole("button", { name: "update-codes" }));
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it("tong hop options tu data va rule hien tai", () => {
    render(<UseRulesConfigStateHarness />);

    expect(screen.getByTestId("type-options").textContent).toContain('"value":"A11"');
    expect(screen.getByTestId("type-options").textContent).toContain('"value":"B11"');
    expect(screen.getByTestId("license-options").textContent).toContain('"value":"ZB02"');
    expect(screen.getByTestId("license-options").textContent).toContain('"value":"ZB04"');
    expect(screen.getByTestId("agency-options").textContent).toContain('"value":"G&B"');
    expect(screen.getByTestId("agency-options").textContent).toContain('"value":"HQ"');
    expect(screen.getByTestId("agency-options").textContent).toContain('"value":"FCL"');
    expect(screen.getByTestId("agency-options").textContent).toContain('"hint":"Danh mục đại lý"');
  });

  it("cap nhat groups va license thong qua cac handler da tach", () => {
    render(<UseRulesConfigStateHarness />);

    fireEvent.click(screen.getByRole("button", { name: "update-codes" }));
    fireEvent.click(screen.getByRole("button", { name: "update-base" }));
    fireEvent.click(screen.getByRole("button", { name: "update-license" }));
    fireEvent.click(screen.getByRole("button", { name: "update-agencies" }));

    expect(screen.getByTestId("groups-state").textContent).toContain('"codes":["B11"]');
    expect(screen.getByTestId("groups-state").textContent).toContain('"base":3.2');
    expect(screen.getByTestId("license-config").textContent).toContain('"defaultPoints":4.5');
    expect(screen.getByTestId("license-config").textContent).toContain('"agency":"G&B"');
  });

  it("D8d: thêm bậc khi Mỗi mục hàng khác 0 thì tự về 0 và thông báo", () => {
    render(<UseRulesConfigStateHarness />);
    fireEvent.click(screen.getByRole("button", { name: "update-tiers" }));
    const groups = JSON.parse(screen.getByTestId("groups-state").textContent);
    expect(groups.business.tiers).toHaveLength(1);
    expect(groups.business.perItem).toBe(0);
    expect(toastMock.success).toHaveBeenCalledTimes(1);
    expect(toastMock.success).toHaveBeenCalledWith(
      'Đã đưa điểm "Mỗi mục hàng" của Nhập kinh doanh về 0 để tính theo bậc.',
      { prefix: false }
    );
  });

  it("D8d: thêm bậc khi Mỗi mục hàng đã là 0 thì không thông báo", () => {
    render(<UseRulesConfigStateHarness />);
    fireEvent.click(screen.getByRole("button", { name: "zero-peritem" }));
    toastMock.success.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "update-tiers" }));
    const groups = JSON.parse(screen.getByTestId("groups-state").textContent);
    expect(groups.business.tiers).toHaveLength(1);
    expect(groups.business.perItem).toBe(0);
    expect(toastMock.success).not.toHaveBeenCalled();
  });


  it("them nhom moi: handleAddGroup tao group tiep theo voi khung rong", () => {
    render(<MoveCodeHarness />);
    fireEvent.click(screen.getByRole("button", { name: "add-group" }));
    const groups = JSON.parse(screen.getByTestId("groups-state").textContent);
    expect(groups.group4).toBeDefined();
    expect(groups.group4.title).toBe("Nhóm 4");
    expect(groups.group4.codes).toEqual([]);
    expect(groups.group4.base).toBe(0);
    expect(groups.group4.perItem).toBe(0);
    expect(groups.group2).toBeDefined();
  });
});
