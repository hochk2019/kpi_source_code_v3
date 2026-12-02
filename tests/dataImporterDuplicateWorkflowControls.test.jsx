import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import DataImporterDuplicateWorkflowControls from "@/components/dataImporter/DataImporterDuplicateWorkflowControls.jsx";

const mocks = vi.hoisted(() => ({
  previewReconcile: vi.fn(),
  applyReconcile: vi.fn(),
}));

vi.mock("@/components/dataImporter/reconcile/licenseReconcileApi.js", () => ({
  createLicenseReconcileApi: () => ({
    previewReconcile: mocks.previewReconcile,
    applyReconcile: mocks.applyReconcile,
  }),
}));

vi.mock("@/shared/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

function idlePreview() {
  return {
    ok: true,
    willChange: 0,
    sample: [],
    summary: {
      checked: 0,
      changed: 0,
      stamped: 0,
      skippedNoSource: 0,
      skippedReviewed: 0,
      skippedManual: 0,
      skippedBeforeApplyFrom: 0,
      alreadyCurrent: 0,
      ruleStamp: null,
      ruleSetName: null,
      failed: null,
    },
  };
}

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  mocks.previewReconcile.mockReset();
  mocks.applyReconcile.mockReset();
  mocks.previewReconcile.mockResolvedValue(idlePreview());
});

function createProps(overrides = {}) {
  return {
    canResolveDuplicates11: true,
    duplicate11GroupCount: 4,
    duplicate11PlannedRemovalCount: 7,
    duplicate11PlannedReviewGroups: 2,
    duplicate11TotalRows: 11,
    canEdit: true,
    mode: "saved",
    canAutoReconcile: true,
    onDeleteDuplicates11: vi.fn(),
    reconcileFrom: "2026-11-01",
    reconcileTo: "2026-11-30",
    onReconcileApplied: vi.fn(),
    ...overrides,
  };
}

async function openMenu(user) {
  await user.click(screen.getByRole("button", { name: "Công cụ danh sách tờ khai" }));
}

describe("DataImporterDuplicateWorkflowControls", () => {
  it("renders tools menu, duplicate summary, and opens reconcile dialog with the current scope", async () => {
    const user = userEvent.setup();
    const props = createProps();

    render(<DataImporterDuplicateWorkflowControls {...props} />);
    await openMenu(user);

    expect(
      screen.getByRole("button", { name: "Xử lý tờ khai trùng 11 số đầu" }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: /Đối chiếu lại kỳ này/ })).toBeEnabled();
    expect(screen.getByText(/4 nhóm trùng/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Xử lý tờ khai trùng 11 số đầu" }));
    expect(props.onDeleteDuplicates11).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Đối chiếu lại kỳ này/ }));
    await waitFor(() => {
      expect(mocks.previewReconcile).toHaveBeenCalledWith(
        expect.objectContaining({ from: "2026-11-01", to: "2026-11-30" }),
      );
    });
  });

  it("hides duplicate action and summary when duplicate rows are unavailable", async () => {
    const user = userEvent.setup();
    render(
      <DataImporterDuplicateWorkflowControls
        {...createProps({
          canResolveDuplicates11: false,
          duplicate11GroupCount: 0,
          duplicate11TotalRows: 0,
        })}
      />,
    );
    await openMenu(user);

    expect(screen.queryByRole("button", { name: /tờ khai trùng 11 số đầu/ })).toBeNull();
    expect(screen.queryByText(/nhóm trùng/)).toBeNull();
  });

  it("hides reconcile item when the current user or result set cannot run it", async () => {
    const user = userEvent.setup();
    render(
      <DataImporterDuplicateWorkflowControls
        {...createProps({ canAutoReconcile: false })}
      />,
    );
    await openMenu(user);

    expect(screen.queryByRole("button", { name: /Đối chiếu lại kỳ này/ })).toBeNull();
  });

  it("hides reconcile item for read-only users even when the tool exists (F: khách xem)", async () => {
    const user = userEvent.setup();
    render(
      <DataImporterDuplicateWorkflowControls
        {...createProps({ canEdit: false, canResolveDuplicates11: true })}
      />,
    );
    await openMenu(user);

    expect(screen.queryByRole("button", { name: /Đối chiếu lại kỳ này/ })).toBeNull();
    // Mục xử lý trùng vẫn hiện vì không phụ thuộc quyền sửa.
    expect(screen.getByRole("button", { name: /tờ khai trùng 11 số đầu/ })).toBeEnabled();
  });

  it("hides reconcile item outside saved mode", async () => {
    const user = userEvent.setup();
    render(
      <DataImporterDuplicateWorkflowControls
        {...createProps({ mode: "preview" })}
      />,
    );
    await openMenu(user);

    expect(screen.queryByRole("button", { name: /Đối chiếu lại kỳ này/ })).toBeNull();
  });

  it("renders nothing when there is no tool to show", () => {
    const { container } = render(
      <DataImporterDuplicateWorkflowControls
        {...createProps({
          canResolveDuplicates11: false,
          canAutoReconcile: false,
          duplicate11GroupCount: 0,
        })}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
