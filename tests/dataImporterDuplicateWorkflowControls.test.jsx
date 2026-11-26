import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import DataImporterDuplicateWorkflowControls from "@/components/dataImporter/DataImporterDuplicateWorkflowControls.jsx";

afterEach(() => {
  cleanup();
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
    filteredKeyCount: 8,
    canAutoReconcile: true,
    onDeleteDuplicates11: vi.fn(),
    onAutoApplyLicenseExclusion: vi.fn(),
    ...overrides,
  };
}

async function openMenu(user) {
  await user.click(screen.getByRole("button", { name: "Công cụ danh sách tờ khai" }));
}

describe("DataImporterDuplicateWorkflowControls", () => {
  it("renders tools menu, duplicate summary, and forwards interactions", async () => {
    const user = userEvent.setup();
    const props = createProps();

    render(<DataImporterDuplicateWorkflowControls {...props} />);
    await openMenu(user);

    expect(
      screen.getByRole("button", { name: "Xử lý tờ khai trùng 11 số đầu" }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: /Đối chiếu KPI tự động/ })).toBeEnabled();
    expect(screen.getByText(/4 nhóm trùng/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Xử lý tờ khai trùng 11 số đầu" }));
    fireEvent.click(screen.getByRole("button", { name: /Đối chiếu KPI tự động/ }));

    expect(props.onDeleteDuplicates11).toHaveBeenCalledTimes(1);
    expect(props.onAutoApplyLicenseExclusion).toHaveBeenCalledTimes(1);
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

  it("hides auto reconcile when the current user or result set cannot run it", async () => {
    const user = userEvent.setup();
    render(
      <DataImporterDuplicateWorkflowControls
        {...createProps({ canAutoReconcile: false })}
      />,
    );
    await openMenu(user);

    expect(screen.queryByRole("button", { name: /Đối chiếu KPI tự động/ })).toBeNull();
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
