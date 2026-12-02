import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

import RulesHistoryPanel from "@/components/rules-editor/RulesHistoryPanel.jsx";

function snapshot(name, base) {
  return {
    id: "rule-v2",
    name,
    version: 3,
    groups: {
      group1: { key: "group1", title: "Nhóm 1", codes: ["A11"], base, perItem: 0.1, tiers: [] },
    },
    license: { defaultPoints: 0.3, codePoints: [], exclude: { codes: [], agencies: [] } },
    bonuses: { co: { enabled: false, points: 0, perLine: 0 } },
  };
}

// Danh sách mới nhất lên đầu như máy chủ trả: bản mới (v4) trước, bản cũ nhất cuối.
const ENTRIES = [
  {
    id: "h-2",
    name: "Bộ A mới",
    updatedAt: "2026-12-02T10:00:00.000Z",
    applyFrom: "",
    snapshot: snapshot("Bộ A mới", 1.5),
  },
  {
    id: "h-1",
    name: "Bộ A",
    updatedAt: "2026-12-01T10:00:00.000Z",
    applyFrom: "",
    snapshot: snapshot("Bộ A", 1),
  },
];

function renderPanel(overrides = {}) {
  const props = {
    entries: ENTRIES,
    loading: false,
    error: "",
    collapsed: false,
    expandedId: null,
    isReadOnly: false,
    restoringId: "",
    onToggleCollapsed: vi.fn(),
    onRefresh: vi.fn(),
    onToggleExpanded: vi.fn(),
    onRestoreEntry: vi.fn(),
    formatTimestamp: (value) => value || "—",
    ...overrides,
  };
  render(<RulesHistoryPanel {...props} />);
  return props;
}

describe("RulesHistoryPanel", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('mỗi bản có nút "So với bản trước", bản cũ nhất thì không có', () => {
    renderPanel();
    const buttons = screen.getAllByRole("button", { name: "So với bản trước" });
    // Hai bản: bản mới có nút, bản cũ nhất (cuối danh sách) không có.
    expect(buttons).toHaveLength(1);
  });

  it("bấm So với bản trước mở hộp thoại liệt kê khác biệt giữa hai bản", () => {
    renderPanel();
    fireEvent.click(screen.getByRole("button", { name: "So với bản trước" }));

    const dialog = screen.getByRole("dialog");
    // diffRuleSets(bản cũ, bản mới): đổi tên và điểm cơ bản Nhóm 1.
    const nameRow = within(dialog).getByText("Tên").closest("tr");
    expect(nameRow).toHaveTextContent("Bộ A");
    expect(nameRow).toHaveTextContent("Bộ A mới");
    const baseRow = within(dialog).getByText("Nhóm 1 · Điểm cơ bản").closest("tr");
    expect(baseRow).toHaveTextContent("1");
    expect(baseRow).toHaveTextContent("1,5");
  });

  it("danh sách chỉ một bản thì không có nút So với bản trước", () => {
    renderPanel({ entries: ENTRIES.slice(0, 1) });
    expect(screen.queryByRole("button", { name: "So với bản trước" })).not.toBeInTheDocument();
  });

  it("khách chỉ đọc vẫn so sánh được với bản trước", () => {
    renderPanel({ isReadOnly: true });
    fireEvent.click(screen.getByRole("button", { name: "So với bản trước" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
