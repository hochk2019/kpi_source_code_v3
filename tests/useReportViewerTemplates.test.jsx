import React from "react";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import useReportViewerTemplates from "@/components/reporting/useReportViewerTemplates.js";

const { appDialogAlertMock, appDialogConfirmMock, appDialogPromptMock } = vi.hoisted(() => ({
  appDialogAlertMock: vi.fn().mockResolvedValue(undefined),
  appDialogConfirmMock: vi.fn().mockResolvedValue(true),
  appDialogPromptMock: vi.fn().mockResolvedValue("Mẫu tuần này"),
}));

vi.mock("@/hooks/useAppDialog.tsx", () => ({
  useAppDialog: () => ({
    alert: appDialogAlertMock,
    confirm: appDialogConfirmMock,
    prompt: appDialogPromptMock,
  }),
  AppDialogProvider: ({ children }) => children,
}));

describe("useReportViewerTemplates", () => {
  beforeEach(() => {
    window.localStorage.clear();
    appDialogAlertMock.mockClear().mockResolvedValue(undefined);
    appDialogConfirmMock.mockClear().mockResolvedValue(true);
    appDialogPromptMock.mockReset().mockResolvedValue("Mẫu tuần này");
    // cng-cd7p: không còn hộp prompt của trình duyệt.
    vi.spyOn(window, "prompt").mockImplementation(() => {
      throw new Error("window.prompt không được dùng nữa");
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("saves, applies, overwrites, and deletes local report templates", async () => {
    const applyTemplateSpy = vi.fn();
    const initialPayload = {
      quickRange: "custom",
      from: "2024-09-01",
      to: "2024-09-30",
      selectedTeam: "team-7",
      staffSortKey: "decls",
      teamSortKey: "licenses",
      topStaffMetric: "decls",
      topStaffVisibleCount: 20,
      columns: { items: false },
      ruleId: "rule-9",
      detailPageSize: 180,
    };

    const { result, rerender } = renderHook(
      ({ templatePayload }) =>
        useReportViewerTemplates({
          templatePayload,
          onApplyTemplateFilters: applyTemplateSpy,
        }),
      {
        initialProps: { templatePayload: initialPayload },
      },
    );

    await act(async () => {
      await result.current.handleSaveTemplateAsNew();
    });

    expect(result.current.templates).toHaveLength(1);
    expect(result.current.selectedTemplateId).toBe(result.current.templates[0].id);
    expect(result.current.appliedTemplate?.name).toBe("Mẫu tuần này");

    await act(async () => {
      await result.current.handleApplySelectedTemplate();
    });

    expect(applyTemplateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        quickRange: "custom",
        selectedTeam: "team-7",
        ruleId: "rule-9",
      }),
    );

    rerender({
      templatePayload: {
        ...initialPayload,
        selectedTeam: "team-9",
        ruleId: "rule-10",
      },
    });

    await act(async () => {
      await result.current.handleOverwriteSelectedTemplate();
    });

    expect(result.current.templates[0].filters).toMatchObject({
      selectedTeam: "team-9",
      ruleId: "rule-10",
    });
    expect(appDialogConfirmMock).toHaveBeenCalledWith(
      expect.stringContaining("Ghi đè mẫu báo cáo"),
      expect.objectContaining({ variant: "destructive", confirmLabel: "Ghi đè" }),
    );

    await act(async () => {
      await result.current.handleDeleteSelectedTemplate();
    });

    expect(result.current.templates).toHaveLength(0);
    expect(result.current.selectedTemplateId).toBe("");
    expect(result.current.appliedTemplate).toBeNull();
    expect(appDialogConfirmMock).toHaveBeenCalledWith(
      expect.stringContaining("Xoá mẫu báo cáo"),
      expect.objectContaining({ variant: "destructive", confirmLabel: "Xóa" }),
    );
  });

  it("renames a saved template client-side and row-level actions target that template", async () => {
    const applyTemplateSpy = vi.fn();
    appDialogPromptMock
      .mockReset()
      .mockResolvedValueOnce("Mẫu gốc")
      .mockResolvedValueOnce("Mẫu đã đổi tên");

    const templatePayload = {
      quickRange: "custom",
      from: "2024-09-01",
      to: "2024-09-30",
      selectedTeam: "team-7",
      staffSortKey: "decls",
      teamSortKey: "licenses",
      topStaffMetric: "decls",
      topStaffVisibleCount: 20,
      columns: { items: false },
      ruleId: "rule-9",
      detailPageSize: 180,
    };

    const { result } = renderHook(() =>
      useReportViewerTemplates({
        templatePayload,
        onApplyTemplateFilters: applyTemplateSpy,
      }),
    );

    await act(async () => {
      await result.current.handleSaveTemplateAsNew();
    });

    const savedTemplate = result.current.templates[0];
    expect(savedTemplate.name).toBe("Mẫu gốc");

    await act(async () => {
      await result.current.handleRenameTemplate(savedTemplate);
    });

    const renamedTemplate = result.current.templates[0];
    expect(renamedTemplate.id).toBe(savedTemplate.id);
    expect(renamedTemplate.name).toBe("Mẫu đã đổi tên");
    expect(renamedTemplate.filters).toEqual(savedTemplate.filters);
    expect(JSON.parse(window.localStorage.getItem("kpi_report_viewer_templates_v1") || "[]")[0]?.name).toBe("Mẫu đã đổi tên");
    expect(appDialogAlertMock).toHaveBeenCalledWith(
      'Đã đổi tên mẫu báo cáo thành "Mẫu đã đổi tên".',
    );

    await act(async () => {
      await result.current.handleApplyTemplate(renamedTemplate);
    });
    expect(applyTemplateSpy).toHaveBeenCalledWith(renamedTemplate.filters);
    expect(result.current.selectedTemplateId).toBe(renamedTemplate.id);

    await act(async () => {
      await result.current.handleDeleteTemplate(renamedTemplate);
    });
    expect(result.current.templates).toHaveLength(0);
  });
});

