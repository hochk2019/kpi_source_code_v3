import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import RulesHistoryPanel from "@/components/rules-editor/RulesHistoryPanel.jsx";

function snapshot(id, name, base) {
  return {
    id,
    name,
    version: 1,
    applyFrom: "",
    groups: {
      group1: { key: "group1", title: "Nhóm 1", codes: ["A11"], base, perItem: 0.1, tiers: [] },
    },
    license: { defaultPoints: 0.3, codePoints: [], exclude: { codes: [], agencies: [] } },
    bonuses: { co: { enabled: false, points: 0, perLine: 0 } },
  };
}

function entry(id, ruleId, version, name, base, extras = {}) {
  return {
    id,
    ruleId,
    version,
    name,
    updatedAt: "2026-12-01T10:00:00.000Z",
    applyFrom: "",
    actor: "lan",
    action: "save",
    snapshot: snapshot(ruleId, name, base),
    ...extras,
  };
}

// Moi nhat len dau: A v3 (khac ten + diem co ban so voi A v2), B v1, A v2, A v1.
const ENTRIES = [
  entry("h4", "A", 3, "Bộ A tên mới", 2),
  entry("h3", "B", 1, "Bộ B", 1),
  entry("h2", "A", 2, "Bộ A", 1),
  entry("h1", "A", 1, "Bộ A", 1),
];

const RULE_SETS = [
  { id: "A", name: "Bộ A" },
  { id: "B", name: "Bộ B" },
];

function renderPanel(overrides = {}) {
  const props = {
    entries: ENTRIES,
    loading: false,
    error: "",
    isReadOnly: false,
    restoringId: "",
    ruleSets: RULE_SETS,
    activeRuleId: "A",
    onRefresh: vi.fn(),
    onRestoreEntry: vi.fn(),
    formatTimestamp: (value) => value || "—",
    ...overrides,
  };
  render(<RulesHistoryPanel {...props} />);
  return props;
}

describe("RulesHistoryPanel (design 7.6)", () => {
  afterEach(() => {
    cleanup();
  });

  it("mac dinh loc theo bo dang mo: chi thay rows cua bo A, bo B bi an", () => {
    renderPanel();
    const table = screen.getByRole("table");
    expect(within(table).getAllByText("Bộ A tên mới").length).toBeGreaterThan(0);
    expect(within(table).queryByText("Bộ B")).not.toBeInTheDocument();
    // Bo A co 3 ban trong lich su
    expect(within(table).getByText("Bản đầu tiên")).toBeInTheDocument();
  });

  it("chon Tat ca hien ca rows cua bo B", () => {
    renderPanel();
    fireEvent.change(screen.getByRole("combobox", { name: /lọc theo bộ quy tắc/i }), { target: { value: "" } });
    expect(within(screen.getByRole("table")).getByText("Bộ B")).toBeInTheDocument();
  });

  it("row co 2 thay doi: o '2 thay đổi'; Xem thay doi mo hang duoi voi before/after", () => {
    renderPanel();
    expect(screen.getByText("2 thay đổi")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Xem thay đổi" })[0]);
    // Hai dong: ten bo quy tac va diem co ban cua nhom 1, ca truoc lan sau
    expect(screen.getByText("Tên")).toBeInTheDocument();
    expect(screen.getByText(/Điểm cơ bản/)).toBeInTheDocument();
    const table = screen.getAllByRole("table")[0];
    expect(within(table).getAllByText("Bộ A").length).toBeGreaterThan(0);
    expect(within(table).getAllByText("Bộ A tên mới").length).toBeGreaterThan(1);
  });

  it("ban dau tien cua bo: o 'Bản đầu tiên' va khong co nut Xem thay doi o row do", () => {
    renderPanel();
    const rows = screen.getAllByRole("row");
    const firstVersionRow = rows.find((row) => within(row).queryByText("Bản đầu tiên"));
    expect(firstVersionRow).toBeTruthy();
    expect(within(firstVersionRow).queryByRole("button", { name: "Xem thay đổi" })).toBeNull();
  });

  it("entry khong co actor/action (ban luu cuc bo): Nguoi luu va Thao tac hien —", () => {
    const localEntries = [
      { id: "l1", name: "Bộ cục bộ", updatedAt: "2026-12-01T10:00:00.000Z", applyFrom: "", snapshot: snapshot("A", "Bộ cục bộ", 1) },
    ];
    renderPanel({ entries: localEntries, activeRuleId: "A" });
    const cells = screen.getAllByText("—");
    expect(cells.length).toBeGreaterThanOrEqual(2);
  });

  it("khach chi doc: khong co nut Khoi phuc nhung van xem duoc thay doi", () => {
    renderPanel({ isReadOnly: true });
    expect(screen.queryByRole("button", { name: "Khôi phục" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Xem thay đổi" }).length).toBeGreaterThan(0);
  });

  it("nguoi viet thuong: bam Khoi phuc goi onRestoreEntry voi entry", () => {
    const onRestoreEntry = vi.fn();
    renderPanel({ onRestoreEntry });
    fireEvent.click(screen.getAllByRole("button", { name: "Khôi phục" })[0]);
    expect(onRestoreEntry).toHaveBeenCalledWith(ENTRIES[0]);
  });

  it("bam Lam moi goi onRefresh", () => {
    const onRefresh = vi.fn();
    renderPanel({ onRefresh });
    fireEvent.click(screen.getByRole("button", { name: "Làm mới" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
