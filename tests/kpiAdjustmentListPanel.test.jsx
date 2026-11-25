import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const { emitCommand } = vi.hoisted(() => ({
  emitCommand: vi.fn(),
}));

vi.mock("@/lib/commandBus.js", () => ({
  emitCommand,
}));

import KpiAdjustmentListPanel from "@/components/kpi-adjustments/panels/KpiAdjustmentListPanel.jsx";

afterEach(() => {
  emitCommand.mockReset();
  cleanup();
});

describe("kpi adjustment list panel", () => {
  it("renders filters and forwards filter interactions", async () => {
    const onFilterMonthChange = vi.fn();
    const onFilterStatusChange = vi.fn();
    const onMineToggle = vi.fn();
    const onStaffFilterChange = vi.fn();

    render(
      <KpiAdjustmentListPanel
        formFieldIds={{
          filterMonth: "filter-month",
          filterStatus: "filter-status",
          filterMine: "filter-mine",
          filterStaff: "filter-staff",
        }}
        selectFieldClass="select"
        filterMonth="2026-03"
        onFilterMonthChange={onFilterMonthChange}
        filterStatus="pending"
        onFilterStatusChange={onFilterStatusChange}
        showMineToggle
        showMineOnly={false}
        currentStaffKey="lan"
        onMineToggle={onMineToggle}
        canApprove
        staffFilter="all"
        onStaffFilterChange={onStaffFilterChange}
        staffFilterOptions={[{ value: "lan", label: "Lan - Team 1" }]}
        filteredAdjustments={[]}
        currentPageItems={[]}
        page={1}
        pageSize={15}
        pageCount={1}
        totalItems={0}
        pageSizeOptions={[15, 30, 50]}
        onPageSizeChange={vi.fn()}
        onNextPage={vi.fn()}
        onPreviousPage={vi.fn()}
        PageSizeControlComponent={({ value, onChange }) => (
          <button type="button" onClick={() => onChange(30)}>
            Page size {value}
          </button>
        )}
        categoryConfig={{}}
        statusLabels={{}}
        formatDecimal={(value) => String(value)}
        formatDateTime={(value) => String(value)}
        selectedAdjustmentIds={[]}
        allVisibleAdjustmentsSelected={false}
        selectedAdjustmentCount={0}
        bulkApproveCount={0}
        bulkRejectCount={0}
        onToggleAdjustmentSelection={vi.fn()}
        onToggleVisibleAdjustmentsSelection={vi.fn()}
        onClearSelection={vi.fn()}
        onBulkApprove={vi.fn()}
        onBulkReject={vi.fn()}
        onEdit={vi.fn()}
        onViewDetail={vi.fn()}
        onApprove={vi.fn()}
        onReject={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    await userEvent.clear(screen.getByLabelText("Lọc theo tháng"));
    await userEvent.type(screen.getByLabelText("Lọc theo tháng"), "2026-04");
    expect(onFilterMonthChange).toHaveBeenCalled();

    await userEvent.selectOptions(screen.getByLabelText("Trạng thái"), "approved");
    expect(onFilterStatusChange).toHaveBeenCalledWith("approved");

    await userEvent.click(screen.getByRole("switch"));
    expect(onMineToggle).toHaveBeenCalled();

    await userEvent.selectOptions(screen.getByLabelText("Lọc theo nhân viên"), "lan");
    expect(onStaffFilterChange).toHaveBeenCalledWith("lan");

    expect(screen.getByText(/Không có điểm KPI bổ sung nào phù hợp với bộ lọc hiện tại\./i)).toBeInTheDocument();
  });

  it("renders row badges and forwards action callbacks", async () => {
    const onEdit = vi.fn();
    const onViewDetail = vi.fn();
    const onApprove = vi.fn();
    const onReject = vi.fn();
    const onDelete = vi.fn();
    const item = {
      id: "adj-1",
      month: "2026-03",
      category: "support_misc",
      companyName: "Công ty A",
      taxCode: "0101234567",
      staffName: "Lan",
      teamName: "Team 1",
      totalPoints: 1.5,
      status: "pending",
      updatedAt: "2026-03-26T10:00:00.000Z",
      mode: "fixed",
      licenseCode: "ZB03",
      references: ["TK001"],
      extraQuantity: 2,
      extraUnitPoints: 0.5,
    };

    render(
      <KpiAdjustmentListPanel
        formFieldIds={{
          filterMonth: "filter-month",
          filterStatus: "filter-status",
          filterMine: "filter-mine",
          filterStaff: "filter-staff",
        }}
        selectFieldClass="select"
        filterMonth="all"
        onFilterMonthChange={vi.fn()}
        filterStatus="all"
        onFilterStatusChange={vi.fn()}
        showMineToggle={false}
        showMineOnly={false}
        currentStaffKey=""
        onMineToggle={vi.fn()}
        canApprove
        staffFilter="all"
        onStaffFilterChange={vi.fn()}
        staffFilterOptions={[]}
        filteredAdjustments={[item]}
        currentPageItems={[item]}
        page={1}
        pageSize={15}
        pageCount={1}
        totalItems={1}
        pageSizeOptions={[15, 30, 50]}
        onPageSizeChange={vi.fn()}
        onNextPage={vi.fn()}
        onPreviousPage={vi.fn()}
        PageSizeControlComponent={({ value }) => <span>Page size {value}</span>}
        categoryConfig={{
          support_misc: {
            label: "Hỗ trợ khác",
            groupLabel: "Nhóm hỗ trợ",
            extraPointConfig: { defaultUnit: 0.2 },
          },
        }}
        statusLabels={{ pending: "Chờ duyệt" }}
        formatDecimal={(value) => Number(value || 0).toFixed(1)}
        formatDateTime={(value) => `fmt:${value}`}
        selectedAdjustmentIds={[]}
        allVisibleAdjustmentsSelected={false}
        selectedAdjustmentCount={0}
        bulkApproveCount={0}
        bulkRejectCount={0}
        onToggleAdjustmentSelection={vi.fn()}
        onToggleVisibleAdjustmentsSelection={vi.fn()}
        onClearSelection={vi.fn()}
        onBulkApprove={vi.fn()}
        onBulkReject={vi.fn()}
        onEdit={onEdit}
        onViewDetail={onViewDetail}
        onApprove={onApprove}
        onReject={onReject}
        onDelete={onDelete}
      />
    );

    const row = screen.getByText(/Hỗ trợ khác/i).closest("tr");
    const queries = within(row);

    expect(queries.getByText(/Chế độ: Cố định/i)).toBeInTheDocument();
    expect(queries.getByText("GP: ZB03")).toBeInTheDocument();
    expect(queries.getByText(/Nhóm hỗ trợ/i)).toBeInTheDocument();
    expect(queries.getByText(/Chờ duyệt/i)).toBeInTheDocument();
    expect(queries.getByText("fmt:2026-03-26T10:00:00.000Z")).toBeInTheDocument();

    await userEvent.click(queries.getByRole("button", { name: "Sửa" }));
    await userEvent.click(queries.getByRole("button", { name: "Chi tiết" }));
    await userEvent.click(queries.getByRole("button", { name: "Mở MST" }));
    await userEvent.click(queries.getByRole("button", { name: "Mở tờ khai TK001" }));
    await userEvent.click(queries.getByRole("button", { name: "Duyệt" }));
    await userEvent.click(queries.getByRole("button", { name: "Từ chối" }));
    await userEvent.click(queries.getByRole("button", { name: "Xóa" }));

    expect(onEdit).toHaveBeenCalledWith(item);
    expect(onViewDetail).toHaveBeenCalledWith(item);
    expect(onApprove).toHaveBeenCalledWith(item);
    expect(onReject).toHaveBeenCalledWith(item);
    expect(onDelete).toHaveBeenCalledWith(item);
    expect(emitCommand).toHaveBeenNthCalledWith(1, "navigate:tab", { tab: "mst", focus: "review" });
    expect(emitCommand).toHaveBeenNthCalledWith(2, "navigate:tab", { tab: "import", focus: "review" });
  });

  it("renders pagination controls and forwards paging events", async () => {
    const onPreviousPage = vi.fn();
    const onNextPage = vi.fn();
    const onPageSizeChange = vi.fn();
    const onToggleAdjustmentSelection = vi.fn();
    const onToggleVisibleAdjustmentsSelection = vi.fn();
    const onClearSelection = vi.fn();
    const onBulkApprove = vi.fn();
    const onBulkReject = vi.fn();

    render(
      <KpiAdjustmentListPanel
        formFieldIds={{
          filterMonth: "filter-month",
          filterStatus: "filter-status",
          filterMine: "filter-mine",
          filterStaff: "filter-staff",
        }}
        selectFieldClass="select"
        filterMonth="all"
        onFilterMonthChange={vi.fn()}
        filterStatus="all"
        onFilterStatusChange={vi.fn()}
        showMineToggle={false}
        showMineOnly={false}
        currentStaffKey=""
        onMineToggle={vi.fn()}
        canApprove
        staffFilter="all"
        onStaffFilterChange={vi.fn()}
        staffFilterOptions={[]}
        filteredAdjustments={[
          { id: "adj-1", category: "support_misc", totalPoints: 1, status: "pending" },
          { id: "adj-2", category: "support_misc", totalPoints: 2, status: "pending" },
          { id: "adj-3", category: "support_misc", totalPoints: 3, status: "pending" },
        ]}
        currentPageItems={[
          { id: "adj-3", category: "support_misc", totalPoints: 3, status: "pending" },
        ]}
        page={2}
        pageSize={2}
        pageCount={2}
        totalItems={3}
        pageSizeOptions={[15, 30, 50]}
        onPageSizeChange={onPageSizeChange}
        onNextPage={onNextPage}
        onPreviousPage={onPreviousPage}
        PageSizeControlComponent={({ value, onChange }) => (
          <button type="button" onClick={() => onChange(30)}>
            Page size {value}
          </button>
        )}
        categoryConfig={{ support_misc: { label: "Hỗ trợ khác" } }}
        statusLabels={{ pending: "Chờ duyệt" }}
        formatDecimal={(value) => String(value)}
        formatDateTime={() => "fmt"}
        selectedAdjustmentIds={["adj-3"]}
        allVisibleAdjustmentsSelected={true}
        selectedAdjustmentCount={1}
        bulkApproveCount={1}
        bulkRejectCount={1}
        onToggleAdjustmentSelection={onToggleAdjustmentSelection}
        onToggleVisibleAdjustmentsSelection={onToggleVisibleAdjustmentsSelection}
        onClearSelection={onClearSelection}
        onBulkApprove={onBulkApprove}
        onBulkReject={onBulkReject}
        onEdit={vi.fn()}
        onViewDetail={vi.fn()}
        onApprove={vi.fn()}
        onReject={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.getByText(/Hiển thị 3-3 \/ 3 mục/i)).toBeInTheDocument();
    expect(screen.getByText("Trang 2 / 2")).toBeInTheDocument();
    expect(screen.getByText("Page size 2")).toBeInTheDocument();
    expect(screen.getByText(/Đã chọn 1 mục trên trang hiện tại/i)).toBeInTheDocument();
    expect(screen.getAllByText("Hỗ trợ khác").length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("checkbox", { name: "Chọn tất cả mục trên trang" }));
    await userEvent.click(screen.getByRole("button", { name: "Duyệt đã chọn (1)" }));
    await userEvent.click(screen.getByRole("button", { name: "Từ chối đã chọn (1)" }));
    await userEvent.click(screen.getByRole("button", { name: "Bỏ chọn" }));
    await userEvent.click(screen.getByRole("button", { name: "Trang trước" }));
    await userEvent.click(screen.getByRole("button", { name: "Page size 2" }));

    expect(onToggleVisibleAdjustmentsSelection).toHaveBeenCalledWith(false);
    expect(onBulkApprove).toHaveBeenCalledTimes(1);
    expect(onBulkReject).toHaveBeenCalledTimes(1);
    expect(onClearSelection).toHaveBeenCalledTimes(1);
    expect(onPreviousPage).toHaveBeenCalledTimes(1);
    expect(onPageSizeChange).toHaveBeenCalledWith(30);
    expect(screen.getByRole("button", { name: "Trang sau" })).toBeDisabled();
  });
});

describe("kpi adjustment list panel: nút theo quyền (v4-save-paths 5.15)", () => {
  const SELF_APPROVAL = "Bạn không thể tự duyệt điểm KPI do mình tạo.";

  function renderRow(item, { canApprove = false, canSubmit = false, currentUsername = "" } = {}) {
    const handlers = { onApprove: vi.fn(), onReject: vi.fn(), onDelete: vi.fn() };
    render(
      <KpiAdjustmentListPanel
        formFieldIds={{ filterMonth: "filter-month", filterStatus: "filter-status", filterMine: "filter-mine", filterStaff: "filter-staff" }}
        selectFieldClass="select"
        filterMonth="all"
        onFilterMonthChange={vi.fn()}
        filterStatus="all"
        onFilterStatusChange={vi.fn()}
        showMineToggle={false}
        showMineOnly={false}
        currentStaffKey=""
        onMineToggle={vi.fn()}
        canApprove={canApprove}
        canSubmit={canSubmit}
        currentUsername={currentUsername}
        staffFilter="all"
        onStaffFilterChange={vi.fn()}
        staffFilterOptions={[]}
        filteredAdjustments={[item]}
        currentPageItems={[item]}
        page={1}
        pageSize={15}
        pageCount={1}
        totalItems={1}
        pageSizeOptions={[15, 30, 50]}
        onPageSizeChange={vi.fn()}
        onNextPage={vi.fn()}
        onPreviousPage={vi.fn()}
        PageSizeControlComponent={() => null}
        categoryConfig={{ support_misc: { label: "Hỗ trợ khác", groupLabel: "Nhóm hỗ trợ" } }}
        statusLabels={{ pending: "Chờ duyệt", approved: "Đã duyệt" }}
        formatDecimal={(value) => String(value)}
        formatDateTime={(value) => String(value)}
        selectedAdjustmentIds={[]}
        allVisibleAdjustmentsSelected={false}
        selectedAdjustmentCount={0}
        bulkApproveCount={0}
        bulkRejectCount={0}
        onToggleAdjustmentSelection={vi.fn()}
        onToggleVisibleAdjustmentsSelection={vi.fn()}
        onClearSelection={vi.fn()}
        onBulkApprove={vi.fn()}
        onBulkReject={vi.fn()}
        onEdit={vi.fn()}
        onViewDetail={vi.fn()}
        {...handlers}
      />
    );
    return { handlers, row: within(screen.getByText(/Hỗ trợ khác/i).closest("tr")) };
  }
  const entry = (overrides = {}) => ({
    id: "adj-1", month: "2026-11", category: "support_misc", staffName: "Lan", teamName: "Team 1",
    totalPoints: 2, status: "pending", createdBy: "nv.lan", ...overrides,
  });

  it("người duyệt xem phiếu của người khác: nút Duyệt, Từ chối bật", async () => {
    const { handlers, row } = renderRow(entry(), { canApprove: true, canSubmit: true, currentUsername: "tp.minh" });
    expect(row.getByRole("button", { name: "Duyệt" })).toBeEnabled();
    expect(row.getByRole("button", { name: "Từ chối" })).toBeEnabled();
    await userEvent.click(row.getByRole("button", { name: "Duyệt" }));
    expect(handlers.onApprove).toHaveBeenCalledTimes(1);
    expect(row.getByRole("button", { name: "Xóa" })).toBeInTheDocument();
  });

  it("người duyệt xem phiếu của mình: nút khóa kèm lý do", async () => {
    const { handlers, row } = renderRow(entry({ createdBy: "TP.Minh" }), { canApprove: true, canSubmit: true, currentUsername: "tp.minh" });
    for (const name of ["Duyệt", "Từ chối"]) {
      const button = row.getByRole("button", { name });
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute("title", SELF_APPROVAL);
    }
    await userEvent.click(row.getByRole("button", { name: "Duyệt" }));
    expect(handlers.onApprove).not.toHaveBeenCalled();
  });

  it("nhân viên xem phiếu của mình còn chờ duyệt: có nút Xóa, không có nút Duyệt", async () => {
    const { handlers, row } = renderRow(entry(), { canSubmit: true, currentUsername: "nv.lan" });
    expect(row.queryByRole("button", { name: "Duyệt" })).toBeNull();
    await userEvent.click(row.getByRole("button", { name: "Xóa" }));
    expect(handlers.onDelete).toHaveBeenCalledTimes(1);
  });

  it("nhân viên xem phiếu của mình đã duyệt, hoặc phiếu của người khác: không có nút Xóa", () => {
    const own = renderRow(entry({ status: "approved" }), { canSubmit: true, currentUsername: "nv.lan" });
    expect(own.row.queryByRole("button", { name: "Xóa" })).toBeNull();
    cleanup();
    const other = renderRow(entry({ createdBy: "nv.hoa" }), { canSubmit: true, currentUsername: "nv.lan" });
    expect(other.row.queryByRole("button", { name: "Xóa" })).toBeNull();
  });
});
