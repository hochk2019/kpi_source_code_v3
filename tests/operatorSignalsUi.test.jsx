import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { requestV4Json } from "@/lib/v4WriteRequest.js";
import OperatorSignalsTab from "@/components/mst-periods/OperatorSignalsTab.jsx";
import NotificationCenter from "@/components/NotificationCenter.tsx";
import MstHqContainer from "@/components/MstHqContainer.tsx";

const auth = vi.hoisted(() => ({ user: null }));
vi.mock("@/auth/localAuth.js", async (getActual) => ({ ...await getActual(), getAuth: () => auth.user }));
vi.mock("@/lib/v4WriteRequest.js", () => ({ requestV4Json: vi.fn() }));
vi.mock("@/components/point-slips/usePointSlipInbox.js", () => ({ usePointSlipInbox: () => ({ count: 0 }) }));
vi.mock("@/components/declarations/useSyncInbox.js", async (actual) => ({
  ...await actual(), useSyncInbox: () => ({ count: 0 }),
}));
vi.mock("@/lib/useUnknownTypeCodes.js", () => ({ useUnknownTypeCodes: () => ({ items: [] }) }));
vi.mock("@/components/admin/useAdminInbox.js", () => ({ useAdminInbox: () => ({ count: 0, refetch: vi.fn() }) }));
vi.mock("@/shared/toast", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/components/layout/PageLayout", () => ({ PageLayout: ({ children }) => <main>{children}</main> }));
vi.mock("@/components/mst-periods/MstPeriodsTab.jsx", () => ({ default: () => <p>Danh sách MST</p> }));

const url = "/api/v4/ecus-operators/signals";
const row = {
  id: "group", token: "v1", mst: "0012345678", company: "Đông An", isExport: true, assignee: "Ngọc", person: "Bình",
  kind: "handover", stage: "full", total: 12, hits: 5, days: 3, firstDay: "2026-12-11", lastDay: "2026-12-16",
  rows: [{ key: "t_1", no: "12345678901", day: "2026-12-16", draft: "Bình", provisional: "Bình", official: "Bình" }],
};
const manager = { username: "phutrach", permissions: { mstEdit: true } };

beforeEach(() => {
  window.history.replaceState({}, "", "/?section=operations&tab=mst-hq");
  auth.user = null;
  requestV4Json.mockReset().mockResolvedValue({ items: [row], count: 1 });
});
afterEach(cleanup);

describe("Xem lại phân công", () => {
  it("chỉ hiển thị cho người có quyền, không gọi API khi truy cập đường dẫn trực tiếp mà thiếu quyền", async () => {
    window.history.replaceState({}, "", "/?tab=mst-hq&mstTab=signals");
    const { rerender } = render(<MstHqContainer currentUser={{ username: "A", permissions: {} }} />);
    expect(screen.queryByRole("tab", { name: "Cần xem phân công" })).toBeNull();
    expect(requestV4Json).not.toHaveBeenCalled();
    rerender(<MstHqContainer currentUser={manager} />);
    expect(await screen.findByText("Đông An")).toBeTruthy();
    expect(requestV4Json).toHaveBeenCalledWith("GET", url + "?days=90");
  });

  it("xem từng công đoạn, link đúng doanh nghiệp không chuyển sẵn cả hai chiều, hoãn với phiên bản đã xem", async () => {
    render(<OperatorSignalsTab />);
    fireEvent.click(await screen.findByRole("button", { name: /Xem tờ khai/ }));
    expect(screen.getByRole("link", { name: "12345678901" }).getAttribute("href")).toContain("q=12345678901");
    const link = screen.getByRole("link", { name: /Mở Gán MST/ }).getAttribute("href");
    expect(link).toContain("mst=0012345678");
    expect(link).not.toContain("handoverTo");
    expect(screen.getByText(/chiều xuất/)).toBeTruthy();
    requestV4Json.mockResolvedValueOnce({}).mockResolvedValueOnce({ items: [], count: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Nhắc lại sau 7 ngày" }));
    await waitFor(() => expect(requestV4Json).toHaveBeenCalledWith("POST", url + "/ack", { id: row.id, token: row.token, action: "later", days: 90 }));
    await waitFor(() => expect(screen.queryByText("Đông An")).toBeNull());
  });

  it("xác nhận hỗ trợ cho đúng khoảng, báo khi bằng chứng đã đổi", async () => {
    render(<OperatorSignalsTab />);
    await screen.findByText("Đông An");
    requestV4Json.mockResolvedValueOnce({ items: [{ ...row, kind: "assist", stage: "draft" }], count: 1 });
    fireEvent.change(screen.getByLabelText("Khoảng xem"), { target: { value: "30" } });
    await screen.findByText("Hỗ trợ lặp lại");
    expect(requestV4Json).toHaveBeenCalledWith("GET", url + "?days=30");
    fireEvent.click(screen.getByRole("button", { name: /Xem tờ khai/ }));
    requestV4Json.mockRejectedValueOnce(new Error("Bằng chứng đã đổi, hãy tải lại."));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận hỗ trợ" }));
    await screen.findByText("Bằng chứng đã đổi, hãy tải lại.");
    expect(requestV4Json).toHaveBeenCalledWith("POST", url + "/ack", { id: row.id, token: row.token, action: "support", days: 30 });
    expect(screen.getByRole("link", { name: "12345678901" })).toBeTruthy();
  });

  it("chuông chỉ đếm khi có quyền, không tải chi tiết hay gọi lại mỗi khi shell vẽ lại", async () => {
    const { rerender } = render(<NotificationCenter />);
    expect(requestV4Json).not.toHaveBeenCalled();
    auth.user = { username: "admin", permissions: { accountManage: true } };
    requestV4Json.mockResolvedValue({ count: 3 });
    rerender(<NotificationCenter />);
    expect((await screen.findByTestId("bell-badge")).textContent).toBe("3");
    expect(requestV4Json).toHaveBeenCalledWith("GET", url + "?days=90&countOnly=1");
    rerender(<NotificationCenter />);
    fireEvent.click(screen.getByRole("button", { name: /Việc cần bạn xử lý/ }));
    expect(screen.getByRole("link", { name: /Cần xem phân công/ }).getAttribute("href")).toContain("mstTab=signals");
    expect(requestV4Json).toHaveBeenCalledTimes(1);
    await act(() => window.dispatchEvent(new CustomEvent("kpi:operator-signals-changed", { detail: { count: 0 } })));
    expect(screen.queryByTestId("bell-badge")).toBeNull();
    expect(requestV4Json).toHaveBeenCalledTimes(1);
  });
});
