import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import useRulesTestWorkspace from "@/components/rules-editor/hooks/useRulesTestWorkspace.js";
import { DEFAULT_RULES } from "@/lib/rules.js";

const DATA = [
  {
    so_tk: "TK001",
    date: "2025-01-01",
    mst: "0101234567",
    cong_ty: "Công ty A",
    loai_hinh: "A11",
    num_items: 3,
    licenseCodes: [],
  },
  {
    so_tk: "TK002",
    date: "2025-01-02",
    mst: "0107654321",
    cong_ty: "Công ty B",
    loai_hinh: "B11",
    num_items: 2,
    licenseCodes: ["ZB02"],
  },
];

function Harness({ savedRule }) {
  const state = useRulesTestWorkspace({ data: DATA, rule: DEFAULT_RULES, savedRule });

  return (
    <>
      <button type="button" onClick={() => state.handlePickDeclaration("TK002")}>
        pick-tk002
      </button>
      <input
        aria-label="manual-type"
        value={state.manualType}
        onChange={(event) => state.setManualType(event.target.value.toUpperCase())}
      />
      <input
        aria-label="manual-items"
        value={state.manualItems}
        onChange={(event) => state.setManualItems(Number(event.target.value))}
      />
      <input
        aria-label="manual-licenses"
        value={state.manualLicenses}
        onChange={(event) => state.setManualLicenses(event.target.value)}
      />
      <input
        aria-label="manual-hasco"
        type="checkbox"
        checked={state.manualHasCO}
        onChange={(event) => state.setManualHasCO(event.target.checked)}
      />
      <pre data-testid="workspace-state">
        {JSON.stringify({
          optionCount: state.declarationOptions.length,
          firstOption: state.declarationOptions[0] || null,
          pickedRow: state.pickedRow?.so_tk || null,
          breakdownPicked: state.breakdownPicked,
          breakdownManual: state.breakdownManual,
          manualRow: state.manualRow,
        })}
      </pre>
    </>
  );
}

function readState() {
  return JSON.parse(screen.getByTestId("workspace-state").textContent);
}

describe("useRulesTestWorkspace", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("declarationOptions: co so tk, tim duoc theo cong ty, hien thi loai hinh trong hint", () => {
    render(<Harness />);
    const state = readState();
    expect(state.optionCount).toBe(2);
    expect(state.firstOption.value).toBe("TK001");
    expect(state.firstOption.keywords).toContain("Công ty A");
    expect(state.firstOption.keywords).toContain("A11");
    expect(state.firstOption.hint).toContain("Công ty A");
  });

  it("declarationOptions gioi han 50 muc dau tien", () => {
    const big = Array.from({ length: 60 }, (_, index) => ({
      so_tk: `TK${String(index).padStart(3, "0")}`,
      loai_hinh: "A11",
    }));
    function BigHarness() {
      const state = useRulesTestWorkspace({ data: big, rule: DEFAULT_RULES });
      return <pre data-testid="workspace-state">{JSON.stringify({ count: state.declarationOptions.length })}</pre>;
    }
    render(<BigHarness />);
    expect(readState().count).toBe(50);
  });

  it("chon to khai bang so: breakdownPicked co 2 cot saved/draft, moi cot 4 phan", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "pick-tk002" }));
    const state = readState();
    expect(state.pickedRow).toBe("TK002");
    for (const column of ["saved", "draft"]) {
      expect(state.breakdownPicked[column]).toHaveProperty("total");
      expect(state.breakdownPicked[column]).toHaveProperty("licenses");
      expect(state.breakdownPicked[column]).toHaveProperty("co");
      expect(state.breakdownPicked[column]).toHaveProperty("baseAndItems");
    }
    // TK002 co 1 ma ZB02: phan giay phep phai lon hon 0
    expect(state.breakdownPicked.draft.licenses).toBeGreaterThan(0);
  });

  it("giữ đúng tờ đã chọn khi danh sách đổi và phân biệt các bản cùng số hiển thị", () => {
    const first = { ...DATA[0], declaration_id: "first" };
    const second = { ...DATA[0], declaration_id: "second", date: "2025-01-02" };
    function SearchResults({ data }) {
      const workspace = useRulesTestWorkspace({ data, rule: DEFAULT_RULES });
      return <>
        {workspace.declarationOptions.map(option => (
          <button key={option.value} onClick={() => workspace.handlePickDeclaration(option.value)}>{option.value}</button>
        ))}
        <output>{workspace.pickedRow?.date}</output>
      </>;
    }
    const { rerender } = render(<SearchResults data={[first, second]} />);
    fireEvent.click(screen.getByRole("button", { name: "second" }));
    expect(screen.getByRole("status")).toHaveTextContent("2025-01-02");
    rerender(<SearchResults data={[]} />);
    expect(screen.getByRole("status")).toHaveTextContent("2025-01-02");
  });

  it("khong truyen savedRule: hai cot bang nhau", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "pick-tk002" }));
    const state = readState();
    expect(state.breakdownPicked.saved).toEqual(state.breakdownPicked.draft);
    expect(state.breakdownManual.saved).toEqual(state.breakdownManual.draft);
  });

  it("savedRule khac draft: cot saved tinh theo savedRule, cot draft theo rule hien tai", () => {
    const savedRule = {
      ...DEFAULT_RULES,
      groups: {
        ...DEFAULT_RULES.groups,
        group3: { ...DEFAULT_RULES.groups.group3, base: 99 },
      },
    };
    render(<Harness savedRule={savedRule} />);
    const state = readState();
    // manualType mac dinh A11 thuoc nhom 1: baseAndItems cua saved phai khac draft
    expect(state.breakdownManual.saved.baseAndItems).not.toBe(state.breakdownManual.draft.baseAndItems);
  });

  it("cap nhat manual scenario va tinh lai breakdown", () => {
    render(<Harness />);
    const before = readState();

    fireEvent.change(screen.getByLabelText("manual-type"), { target: { value: "b11" } });
    fireEvent.change(screen.getByLabelText("manual-items"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("manual-licenses"), { target: { value: "" } });
    fireEvent.click(screen.getByLabelText("manual-hasco"));

    const after = readState();
    expect(after.manualRow.loaiHinh).toBe("B11");
    expect(after.manualRow.num_items).toBe(2);
    expect(after.manualRow.licenseCodes).toEqual([]);
    expect(after.manualRow.has_co).toBe(false);
    expect(after.breakdownManual.draft.total).not.toBe(before.breakdownManual.draft.total);
    expect(after.breakdownManual.draft.licenses).toBe(0);
    expect(after.breakdownManual.draft.co).toBe(0);
  });
});
