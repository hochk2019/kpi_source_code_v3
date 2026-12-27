import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/shared/toast.js", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import AdminEmailAccountsView from "@/components/admin/email-accounts/AdminEmailAccountsView.jsx";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function createApi(overrides = {}) {
  return {
    listSenderAccounts: vi.fn(async () => ({
      items: [{
        id: "acc-1",
        name: "Gmail KPI",
        provider: "gmail",
        host: "smtp.gmail.com",
        port: 465,
        tls: "implicit",
        from: "kpi@gmail.com",
        user: "kpi@gmail.com",
        hasPassword: true,
        isDefault: true,
      }],
      defaultId: "acc-1",
      fallback: { source: "default", smtpConfigured: true },
    })),
    createSenderAccount: vi.fn(async () => ({ id: "acc-2" })),
    updateSenderAccount: vi.fn(async () => ({ id: "acc-1" })),
    verifySenderAccount: vi.fn(async () => ({ ok: true })),
    setDefaultSenderAccount: vi.fn(async () => ({ items: [], defaultId: "acc-1" })),
    ...overrides,
  };
}

describe("AdminEmailAccountsView", () => {
  it("hiện danh sách, không tự kiểm tra kết nối, sửa thì ô mật khẩu trống", async () => {
    const api = createApi();
    render(<AdminEmailAccountsView api={api} />);
    expect(await screen.findByText("Gmail KPI")).toBeTruthy();
    expect(screen.getByText("Mặc định")).toBeTruthy();
    expect(api.verifySenderAccount).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sửa" }));
    const form = screen.getByRole("form");
    expect(within(form).getByLabelText("Mật khẩu ứng dụng").value).toBe("");
    expect(within(form).getByText("Để trống để giữ mật khẩu đã lưu.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lưu tài khoản" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Đóng" })).toBeTruthy();
  });

  it("thêm Gmail hỏi địa chỉ và mật khẩu ứng dụng; kiểm tra kết nối chỉ khi bấm nút", async () => {
    const api = createApi({
      listSenderAccounts: vi.fn(async () => ({ items: [], defaultId: null, fallback: { source: "environment", smtpConfigured: true } })),
    });
    render(<AdminEmailAccountsView api={api} />);
    expect(await screen.findByText("Chưa chọn mặc định; đang dùng cấu hình SMTP trên máy chủ.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thêm tài khoản" }));
    expect(screen.getByLabelText("Địa chỉ Gmail")).toBeTruthy();
    expect(screen.getByText("Dùng mật khẩu ứng dụng của Google, không dùng mật khẩu đăng nhập thường.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Tên tài khoản"), { target: { value: "Gmail mới" } });
    fireEvent.change(screen.getByLabelText("Địa chỉ Gmail"), { target: { value: "kpi@gmail.com" } });
    fireEvent.change(screen.getByLabelText("Mật khẩu ứng dụng"), { target: { value: "app-pass" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu tài khoản" }));
    await waitFor(() => expect(api.createSenderAccount).toHaveBeenCalled());
    expect(api.createSenderAccount.mock.calls[0][0]).toMatchObject({
      provider: "gmail",
      gmailAddress: "kpi@gmail.com",
      appPassword: "app-pass",
    });
    expect(api.verifySenderAccount).not.toHaveBeenCalled();
  });

  it("xóa mật khẩu đã nhập nếu người dùng đổi loại tài khoản hoặc đích SMTP", async () => {
    render(<AdminEmailAccountsView api={createApi()} />);
    await screen.findByText("Gmail KPI");
    fireEvent.click(screen.getByRole("button", { name: "Thêm tài khoản" }));
    fireEvent.change(screen.getByLabelText("Mật khẩu ứng dụng"), { target: { value: "fixture-only" } });
    fireEvent.click(screen.getByRole("radio", { name: "Email công ty" }));
    const password = screen.getByLabelText("Mật khẩu SMTP");
    expect(password.value).toBe("");

    fireEvent.change(screen.getByLabelText("Máy chủ SMTP"), { target: { value: "relay.example.test" } });
    fireEvent.change(password, { target: { value: "fixture-only" } });
    fireEvent.change(screen.getByLabelText("Máy chủ SMTP"), { target: { value: "other.example.test" } });
    expect(password.value).toBe("");
  });
});
