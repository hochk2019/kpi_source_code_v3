import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import SlipTable from "@/components/point-slips/SlipTable.jsx";

// Bảng phiếu điểm render trực tiếp (không qua trang) để kiểm lớp responsive của từng cột.
// R10.2: ở 390px trang không tràn ngang — cột không vừa phải ẨN, không phải cuộn ngang.
// jsdom không đo được layout nên test khẳng định lớp Tailwind trên từng cột; xác nhận bằng mắt
// ở 390/768/1024/1440 thật thuộc lượt trình duyệt của phiên chính.

const row = (over = {}) => ({
  id: "s1",
  month: "2026-11",
  optionKey: "support_fixed",
  fullLabel: "Hỗ trợ (thông quan luồng xanh)",
  kind: "quantity",
  staffName: "Trần Văn Minh",
  teamName: "Tổ 1",
  quantity: 1,
  totalPoints: 2,
  references: ["106712345670"],
  companyName: "Công ty TNHH ABC",
  note: "",
  status: "pending",
  createdBy: "admin",
  createdAt: "2026-11-10T08:00:00.000Z",
  updatedAt: "2026-11-10T08:00:00.000Z",
  version: 1,
  history: [],
  can: { decide: true, edit: false, delete: false },
  ...over,
});

const renderTable = ({ rows = [row()], isApprover = true, ...rest } = {}) => {
  const view = render(
    <SlipTable rows={rows} monthCount={rows.length} types={[]} isApprover={isApprover} {...rest} />,
  );
  return view;
};

const headerCells = (container) => [...container.querySelectorAll("thead tr th")];
const bodyCells = (container) => [...container.querySelectorAll("tbody tr")][0]
  ? [...container.querySelectorAll("tbody tr")[0].children]
  : [];
const cols = (container) => [...container.querySelectorAll("colgroup col")];

afterEach(() => cleanup());

describe("SlipTable — cột ẩn theo breakpoint (R10.2)", () => {
  it("cột Người tạo ẩn dưới lg (1024px): th, td và col đều hidden lg:table-*", () => {
    const { container } = renderTable();
    const heads = headerCells(container);
    const creatorHead = heads.find((th) => th.textContent === "Người tạo");
    expect(creatorHead.className).toContain("hidden");
    expect(creatorHead.className).toContain("lg:table-cell");

    const cells = bodyCells(container);
    const creatorCell = cells[cells.length - 1];
    expect(creatorCell.textContent).toContain("admin");
    expect(creatorCell.className).toContain("hidden");
    expect(creatorCell.className).toContain("lg:table-cell");

    const colList = cols(container);
    const creatorCol = colList[colList.length - 1];
    expect(creatorCol.className).toContain("hidden");
    expect(creatorCol.className).toContain("lg:table-column");
  });

  it("cột Tờ khai, công ty ẩn dưới md (768px): th, td và col đều hidden md:table-*", () => {
    const { container } = renderTable();
    const heads = headerCells(container);
    const declHead = heads.find((th) => th.textContent === "Tờ khai, công ty");
    expect(declHead.className).toContain("hidden");
    expect(declHead.className).toContain("md:table-cell");

    const declCol = cols(container)[3]; // checkbox, nhân viên, loại phiếu, rồi tờ khai
    expect(declCol.className).toContain("hidden");
    expect(declCol.className).toContain("md:table-column");

    const cells = bodyCells(container);
    const declCell = cells[3];
    expect(declCell.textContent).toContain("106712345670");
    expect(declCell.className).toContain("hidden");
    expect(declCell.className).toContain("md:table-cell");
  });

  it("các cột lõi ở 390px (checkbox, nhân viên, loại phiếu, điểm, trạng thái) không có lớp hidden", () => {
    const { container } = renderTable();
    const heads = headerCells(container);
    for (const label of ["Nhân viên", "Loại phiếu", "Điểm", "Trạng thái"]) {
      const th = heads.find((cell) => cell.textContent === label);
      expect(th, `cột ${label}`).toBeTruthy();
      expect(th.className).not.toContain("hidden");
    }
    // Cột checkbox (ô đầu, không chữ) cũng luôn hiện cho người duyệt.
    expect(heads[0].className).not.toContain("hidden");

    const cells = bodyCells(container);
    // checkbox, nhân viên, loại phiếu: index 0..2; điểm index 4; trạng thái index 5.
    for (const index of [0, 1, 2, 4, 5]) {
      expect(cells[index].className).not.toContain("hidden");
    }
  });

  it("bề rộng ≥1024 giữ nguyên như thiết kế 5.4: col nhân viên 190, loại 230, điểm 90, trạng thái 110, người tạo 170", () => {
    const { container } = renderTable();
    const colList = cols(container);
    expect(colList[0].className).toContain("w-10"); // checkbox 40px
    expect(colList[1].className).toContain("lg:w-[190px]");
    expect(colList[2].className).toContain("lg:w-[230px]");
    expect(colList[4].className).toContain("lg:w-[90px]");
    expect(colList[5].className).toContain("lg:w-[110px]");
    expect(colList[6].className).toContain("lg:w-[170px]");
  });

  it("cấu trúc bảng giữ nguyên: table-fixed, hover dòng, hàng 38px và checkbox chọn vẫn hoạt động", async () => {
    const user = userEvent.setup();
    const onOpenSlip = vi.fn();
    const { container } = renderTable({ onOpenSlip });
    const table = container.querySelector("table");
    expect(table.className).toContain("table-fixed");
    expect(table.className).toContain("w-full");

    const firstRow = container.querySelectorAll("tbody tr")[0];
    expect(firstRow.className).toContain("hover:bg-ds-surface-muted/60");
    expect(firstRow.className).toContain("h-[38px]");

    // Checkbox chọn dòng và nút tên nhân viên vẫn như cũ.
    const checkbox = within(firstRow).getByRole("checkbox", { name: "Chọn phiếu của Trần Văn Minh" });
    await user.click(checkbox);
    expect(checkbox).toBeChecked();
    await user.click(within(firstRow).getByRole("button", { name: "Trần Văn Minh" }));
    expect(onOpenSlip).toHaveBeenCalledWith(expect.objectContaining({ id: "s1" }));
  });

  it("không phải người duyệt: không có cột checkbox, các cột ẩn vẫn đúng breakpoint", () => {
    const { container } = renderTable({ isApprover: false });
    const colList = cols(container);
    expect(colList).toHaveLength(6);
    // Không cột checkbox nên tờ khai ở index 2, người tạo index 5.
    expect(colList[2].className).toContain("md:table-column");
    expect(colList[5].className).toContain("lg:table-column");
    const heads = headerCells(container);
    expect(screen.queryByLabelText("Chọn tất cả phiếu chờ duyệt đang hiện")).toBeNull();
    expect(heads.find((th) => th.textContent === "Người tạo").className).toContain("lg:table-cell");
  });
});
