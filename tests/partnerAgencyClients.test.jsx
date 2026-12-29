import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import MstAgencyClients from "@/components/mst-roles/MstAgencyClients.jsx";
import { requestV4Json } from "@/lib/v4WriteRequest.js";

vi.mock("@/lib/v4WriteRequest.js", () => ({ requestV4Json: vi.fn() }));

const today = "2026-12-29";
const first = {
  name: "Công ty Đông Hà", taxCode: "0900000001", effectiveFrom: "2026-12-01",
  personImport: "Nguyễn Hà", personExport: "Nguyễn Hà", source: "confirmed", d90: 0,
};
const second = {
  name: "Khách cũ", taxCode: "0900000002001", personImport: "Lan", personExport: "An",
  hasProfile: false, source: "conflict", reviewedBy: "Quản trị", d90: 125,
};

function setup() {
  const onOpenProfile = vi.fn();
  const onCountChange = vi.fn();
  render(<MstAgencyClients profileLayout mst="0900000000" today={today}
    onOpenProfile={onOpenProfile} onCountChange={onCountChange} />);
  return { onOpenProfile, onCountChange };
}

beforeEach(() => {
  requestV4Json.mockReset().mockResolvedValueOnce({ items: [first, second], includesLegacy: true });
});
afterEach(cleanup);

it("tìm theo tên không dấu hoặc MST chi nhánh, giữ tổng số khách và mở đúng hồ sơ", async () => {
  const { onCountChange, onOpenProfile } = setup();
  await screen.findByText(first.name);
  const search = screen.getByRole("searchbox", { name: "Tìm khách theo tên hoặc MST" });
  expect(screen.getAllByText("Nguyễn Hà")).toHaveLength(1);
  expect(screen.getByText("Nhập và xuất")).toBeTruthy();
  expect(screen.getByText("0")).toBeTruthy();
  expect(screen.getByText("Nhập · Lan")).toBeTruthy();
  expect(screen.getByText("Xuất · An")).toBeTruthy();
  expect(screen.getByText("Cần đối chiếu")).toBeTruthy();
  expect(screen.getByText("Đối chiếu bởi Quản trị")).toBeTruthy();
  expect(screen.getByText(/Chưa có hồ sơ/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: second.name })).toBeNull();
  fireEvent.change(search, { target: { value: "dong ha" } });
  expect(screen.queryByText(second.name)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: first.name }));
  expect(onOpenProfile).toHaveBeenCalledWith(first);
  fireEvent.change(search, { target: { value: "0900000002-001" } });
  expect(screen.getByText(second.name)).toBeTruthy();
  expect(screen.queryByText(first.name)).toBeNull();
  fireEvent.change(search, { target: { value: "zzz" } });
  expect(screen.getByText(/Không tìm thấy khách/)).toBeTruthy();
  expect(onCountChange).toHaveBeenLastCalledWith(2);
  expect(requestV4Json).toHaveBeenCalledTimes(1);
});

it("xóa số lượng cũ khi đổi ngày, ẩn thông tin hiện tại khi tra quá khứ và cho tải lại khi lỗi", async () => {
  requestV4Json.mockRejectedValueOnce(new Error("Thử lại sau"))
    .mockResolvedValueOnce({ items: [first] })
    .mockResolvedValueOnce({ items: [] });
  const { onCountChange } = setup();
  await waitFor(() => expect(onCountChange).toHaveBeenLastCalledWith(2));
  const date = screen.getByLabelText("Xem khách vào ngày");
  fireEvent.change(date, { target: { value: "27/12/2026" } });
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(onCountChange).toHaveBeenLastCalledWith(null);
  fireEvent.click(screen.getByRole("button", { name: "Tải lại danh sách khách" }));
  await waitFor(() => expect(onCountChange).toHaveBeenLastCalledWith(1));
  expect(screen.getByText("01/12/2026")).toBeTruthy();
  expect(screen.queryByText("Nguyễn Hà")).toBeNull();
  expect(screen.queryByText("Phụ trách")).toBeNull();
  fireEvent.change(date, { target: { value: "26/12/2026" } });
  await waitFor(() => expect(onCountChange).toHaveBeenLastCalledWith(0));
  expect(screen.getByText("Chưa có khách qua đại lý vào ngày đã chọn.")).toBeTruthy();
});
