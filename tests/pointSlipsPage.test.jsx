import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import PointSlipsPage from "@/components/point-slips/PointSlipsPage.jsx";

// Mock đúng ranh giới mạng: client điểm cộng trừ (mẫu tests/teamRosterPage.test.jsx).
const { getPage } = vi.hoisted(() => ({ getPage: vi.fn() }));

vi.mock("../src/components/point-slips/pointSlipsApi.js", () => ({
  createPointSlipsApi: () => ({
    getPage,
    getInbox: vi.fn(),
    lookupDeclarations: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    changeStatus: vi.fn(),
    remove: vi.fn(),
    saveGrades: vi.fn(),
    previewImport: vi.fn(),
    commitImport: vi.fn(),
    saveSettings: vi.fn(),
  }),
}));

// Fixture theo shape thật của GET /page (server buildSlipPage).
const slip = (over) => ({
  id: "slip-1",
  month: "2026-11",
  optionKey: "support_fixed",
  fullLabel: "Hỗ trợ (thông quan luồng xanh)",
  kind: "quantity",
  staffName: "Trần Văn Minh",
  teamName: "Tổ 1",
  totalPoints: 2,
  references: [],
  companyName: "",
  note: "",
  status: "approved",
  createdBy: "admin",
  createdAt: "2026-11-10T08:00:00.000Z",
  updatedAt: "2026-11-10T08:00:00.000Z",
  version: 1,
  history: [],
  can: { decide: false, edit: false, delete: false },
  ...over,
});

const makePage = (overrides = {}) => ({
  month: "2026-11",
  today: "2026-11-20",
  items: [
    slip({ id: "s1", totalPoints: 2 }),
    slip({ id: "s2", staffName: "Phạm Thị Lan", teamName: "Tổ 1", optionKey: "cancel_staff", fullLabel: "Huỷ tờ khai — Do lỗi nhân viên", totalPoints: -1.5, note: "khai sai" }),
    slip({ id: "s3", staffName: "Đặng Thu Hà", teamName: "Tổ 2", status: "pending", totalPoints: 5, updatedAt: "2026-11-12T08:00:00.000Z" }),
  ],
  monthCounts: { "2026-10": 4, "2026-11": 3 },
  viewer: { kind: "approver", username: "admin", staffName: "", canOverridePoints: true },
  autoApprove: { enabled: false, updatedBy: null, updatedAt: null },
  people: [
    { name: "Trần Văn Minh", team: "Tổ 1", active: true },
    { name: "Đặng Thu Hà", team: "Tổ 2", active: true },
    { name: "Phạm Thị Lan", team: "Tổ 1", active: true },
  ],
  teams: ["Tổ 1", "Tổ 2"],
  types: [],
  ...overrides,
});

const renderPage = async (props = {}) => {
  const view = render(<PointSlipsPage {...props} />);
  await screen.findByText("Phiếu trong tháng");
  return view;
};

beforeEach(() => {
  getPage.mockReset();
  getPage.mockImplementation(() => Promise.resolve(makePage()));
  window.history.replaceState(null, "", "/?tab=adjustments");
});

afterEach(() => {
  cleanup();
});

describe("PointSlipsPage — vỏ trang (C2)", () => {
  it("tải getPage đúng một lần với tháng trên URL", async () => {
    window.history.replaceState(null, "", "/?tab=adjustments&month=2026-10");
    await renderPage();
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(1));
    expect(getPage).toHaveBeenCalledWith("2026-10");
  });

  it("hiện năm con số của tháng từ monthNumbers", async () => {
    await renderPage();
    expect(screen.getByText("Phiếu trong tháng")).toBeTruthy();
    expect(screen.getByText("Điểm cộng đã duyệt")).toBeTruthy();
    expect(screen.getByText("Điểm trừ đã duyệt")).toBeTruthy();
    expect(screen.getByText("Cộng trừ ròng")).toBeTruthy();
    const strip = screen.getByTestId("slip-numbers-strip");
    expect(within(strip).getByText("3")).toBeTruthy();
    expect(within(strip).getByText("+2,0")).toBeTruthy();
    expect(within(strip).getByText("−1,5")).toBeTruthy();
    expect(within(strip).getByText("+0,5")).toBeTruthy();
  });

  it("link Xem trong Báo cáo KPI trỏ tới view adjustments của báo cáo (design 5.10)", async () => {
    await renderPage();
    const strip = screen.getByTestId("slip-numbers-strip");
    const link = within(strip).getByRole("link", { name: "Xem trong Báo cáo KPI" });
    expect(link.getAttribute("href")).toBe("?tab=reports&view=adjustments");
  });

  it("bấm Chờ duyệt lọc còn phiếu chờ duyệt và ghi status lên URL", async () => {
    await renderPage();
    await userEvent.click(screen.getByRole("button", { name: /phiếu chờ duyệt/ }));
    await waitFor(() => expect(window.location.search).toContain("status=pending"));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Trần Văn Minh" })).toBeNull();
    });
    expect(screen.getByRole("button", { name: "Đặng Thu Hà" })).toBeTruthy();
  });

  it("nút Tháng sau khóa khi đang ở tháng hiện tại", async () => {
    await renderPage();
    expect(screen.getByRole("button", { name: "Tháng sau" }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Tháng trước" }).disabled).toBe(false);
  });

  it("tháng rỗng: câu thông báo và nút nhảy tới tháng gần nhất có phiếu", async () => {
    getPage.mockImplementation((month) =>
      Promise.resolve(makePage({ month: month || "2026-11", items: [], monthCounts: { "2026-10": 4 } })),
    );
    await renderPage();
    expect(await screen.findByText("Tháng 11/2026 chưa có phiếu điểm nào.")).toBeTruthy();
    const jump = screen.getByRole("button", { name: "Xem Tháng 10/2026 (4 phiếu)" });
    await userEvent.click(jump);
    await waitFor(() => expect(window.location.search).toContain("month=2026-10"));
  });

  it("lọc không khớp: trạng thái rỗng có nút Xoá bộ lọc", async () => {
    await renderPage();
    await userEvent.type(screen.getByRole("searchbox"), "zzz");
    expect(await screen.findByText("Không có phiếu nào khớp bộ lọc.")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Xoá bộ lọc" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Trần Văn Minh" })).toBeTruthy());
  });

  it("khách: thấy dòng chỉ đọc, không có nút Thêm phiếu", async () => {
    getPage.mockImplementation(() =>
      Promise.resolve(makePage({ viewer: { kind: "guest", username: "", staffName: "", canOverridePoints: false } })),
    );
    render(<PointSlipsPage />);
    expect(
      await screen.findByText("Bạn đang xem ở chế độ chỉ đọc. Đăng nhập để thêm hoặc duyệt phiếu điểm."),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Thêm phiếu" })).toBeNull();
  });

  it("submitter chưa gắn nhân viên: câu no_linked_member thay nút Thêm phiếu", async () => {
    getPage.mockImplementation(() =>
      Promise.resolve(makePage({ viewer: { kind: "submitter", username: "nv1", staffName: "", canOverridePoints: false } })),
    );
    render(<PointSlipsPage />);
    expect(
      await screen.findByText(/Tài khoản của bạn chưa gắn với nhân viên nào ở trang Tổ đội/),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Thêm phiếu" })).toBeNull();
  });

  it("submitter có nhân viên liên kết: vẫn thấy nút Thêm phiếu", async () => {
    getPage.mockImplementation(() =>
      Promise.resolve(makePage({ viewer: { kind: "submitter", username: "minh", staffName: "Trần Văn Minh", canOverridePoints: false } })),
    );
    render(<PointSlipsPage />);
    expect(await screen.findByRole("button", { name: "Thêm phiếu" })).toBeTruthy();
  });

  it("đổi tháng giữ nguyên dòng cũ tới khi dữ liệu mới về", async () => {
    let resolveNext;
    getPage.mockImplementation((month) => {
      if (month === "2026-10") {
        return new Promise((resolve) => {
          resolveNext = resolve;
        });
      }
      return Promise.resolve(makePage());
    });
    await renderPage();
    expect(screen.getByRole("button", { name: "Trần Văn Minh" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Tháng trước" }));
    await waitFor(() => expect(getPage).toHaveBeenCalledWith("2026-10"));
    // Dữ liệu tháng 10 chưa về: dòng cũ của tháng 11 vẫn hiện.
    expect(screen.getByRole("button", { name: "Trần Văn Minh" })).toBeTruthy();
    resolveNext(makePage({ month: "2026-10", items: [] }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Trần Văn Minh" })).toBeNull());
  });

  it("chip nhân viên hiện từ ?staff= và nút X xoá nó", async () => {
    window.history.replaceState(null, "", "/?tab=adjustments&staff=" + encodeURIComponent("Trần Văn Minh"));
    await renderPage();
    const chip = await screen.findByTestId("slip-staff-chip");
    expect(chip.textContent).toContain("Trần Văn Minh");
    // Chỉ còn phiếu của Minh (s1), phiếu của Hà bị lọc bỏ.
    expect(screen.queryByRole("button", { name: "Đặng Thu Hà" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Bỏ lọc nhân viên Trần Văn Minh" }));
    await waitFor(() => expect(screen.queryByTestId("slip-staff-chip")).toBeNull());
    expect(screen.getByRole("button", { name: "Đặng Thu Hà" })).toBeTruthy();
  });

  it("lỗi API: câu của máy chủ và nút Tải lại", async () => {
    getPage.mockImplementation(() => Promise.reject(new Error("Máy chủ đang bận, thử lại sau.")));
    render(<PointSlipsPage />);
    expect(await screen.findByText("Máy chủ đang bận, thử lại sau.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tải lại" })).toBeTruthy();
  });

  it("popstate đọc lại trạng thái URL: shell reset về trang sạch thì bộ lọc được gỡ (design 5.1)", async () => {
    window.history.replaceState(null, "", "/?tab=adjustments&status=pending");
    await renderPage();
    // Đang lọc chờ duyệt: chỉ còn phiếu của Hà.
    expect(screen.getByRole("button", { name: "Đặng Thu Hà" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Trần Văn Minh" })).toBeNull();

    // Shell bỏ tham số khỏi URL rồi bắn popstate (bấm lại mục điều hướng đang mở).
    window.history.replaceState(null, "", "/?tab=adjustments");
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    await waitFor(() => expect(screen.getByRole("button", { name: "Trần Văn Minh" })).toBeTruthy());
    expect(screen.getByRole("button", { name: "Đặng Thu Hà" })).toBeTruthy();
  });

  it("popstate với tháng mới trên URL tải lại đúng tháng đó", async () => {
    window.history.replaceState(null, "", "/?tab=adjustments&month=2026-11");
    await renderPage();
    await waitFor(() => expect(getPage).toHaveBeenCalledWith("2026-11"));

    window.history.replaceState(null, "", "/?tab=adjustments&month=2026-10");
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });

    await waitFor(() => expect(getPage).toHaveBeenCalledWith("2026-10"));
  });
});

// cng-c4cq: dang nhap xong trang van ket che do khach cho toi khi reload —
// du lieu trang phu thuoc viewer (quyen, phieu cua minh) nen doi tai khoan phai tai lai.
describe('PointSlipsPage — tai lai khi tai khoan thay doi (cng-c4cq)', () => {
  it('tu khach sang da dang nhap: goi lai getPage', async () => {
    const view = render(<PointSlipsPage currentUser={null} />);
    await screen.findByText('Phiếu trong tháng');
    expect(getPage).toHaveBeenCalledTimes(1);

    view.rerender(<PointSlipsPage currentUser={{ username: 'an.nguyen', role: 'staff' }} />);
    await waitFor(() => expect(getPage).toHaveBeenCalledTimes(2));
  });

  it('cung mot tai khoan render lai thi khong tai lai', async () => {
    const user = { username: 'an.nguyen', role: 'staff' };
    const view = render(<PointSlipsPage currentUser={user} />);
    await screen.findByText('Phiếu trong tháng');
    expect(getPage).toHaveBeenCalledTimes(1);

    view.rerender(<PointSlipsPage currentUser={user} />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(getPage).toHaveBeenCalledTimes(1);
  });
});
