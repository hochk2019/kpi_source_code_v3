import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import useDataImporterOverview from "@/components/dataImporter/useDataImporterOverview.js";
import { RECONCILE_COPY } from "@/components/dataImporter/reconcile/reconcileCopy.js";

function makeProps(overrides = {}) {
  return {
    rawRows: [],
    mode: "saved",
    showDeletedRows: false,
    alertSummary: null,
    alertEntries: [],
    syncConfig: null,
    formatDateRangeLabel: (value) => value,
    formatDisplayDate: (value) => value,
    activeRule: null,
    ...overrides,
  };
}

function reconcileCard(cards) {
  return cards.find((card) => card.label === RECONCILE_COPY.cardLabel);
}

describe("useDataImporterOverview - the Can doi chieu lai (C1)", () => {
  it("an the khi khong co to khai nao can doi chieu lai", () => {
    const { result } = renderHook(() =>
      useDataImporterOverview(
        makeProps({
          rawRows: [{ so_tk: "TK1", licenseReconcileState: "current" }],
        }),
      ),
    );

    expect(reconcileCard(result.current.summaryCards)).toBeUndefined();
  });

  it("hien the voi so dem dung khi co to khai stale", () => {
    const { result } = renderHook(() =>
      useDataImporterOverview(
        makeProps({
          rawRows: [
            { so_tk: "TK1", licenseReconcileState: "stale" },
            { so_tk: "TK2", licenseReconcileState: "current" },
            { so_tk: "TK3", licenseReconcileState: "stale" },
          ],
        }),
      ),
    );

    const card = reconcileCard(result.current.summaryCards);
    expect(card).toBeDefined();
    expect(card.value).toBe(2);
    expect(card.actionKey).toBe("needsReconcile");
  });

  it("khong dem to khai da xoa mem khi dang khong xem hang xoa", () => {
    const { result } = renderHook(() =>
      useDataImporterOverview(
        makeProps({
          rawRows: [
            { so_tk: "TK1", licenseReconcileState: "stale", deleted_at: "2025-06-01T00:00:00Z" },
            { so_tk: "TK2", licenseReconcileState: "stale" },
          ],
        }),
      ),
    );

    expect(reconcileCard(result.current.summaryCards)?.value).toBe(1);
  });
});
