import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { toastMock } = vi.hoisted(() => ({ toastMock: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/shared/toast.js", () => ({ toast: toastMock }));

import { ReportCopyLinkButton } from "@/components/reporting/ReportCopyLinkButton.jsx";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  toastMock.success.mockReset();
  toastMock.error.mockReset();
});

describe("ReportCopyLinkButton (design mục 11)", () => {
  it("sao chép đúng địa chỉ và báo 'Đã sao chép liên kết' không có tiền tố", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<ReportCopyLinkButton getHref={() => "http://x/?tab=reports&range=last_month"} />);
    fireEvent.click(screen.getByRole("button", { name: "Sao chép liên kết" }));
    await waitFor(() => expect(toastMock.success).toHaveBeenCalled());
    expect(writeText).toHaveBeenCalledWith("http://x/?tab=reports&range=last_month");
    expect(toastMock.success).toHaveBeenCalledWith("Đã sao chép liên kết", { prefix: false });
  });

  it("không có clipboard thì báo lỗi hướng dẫn chép tay", async () => {
    vi.stubGlobal("navigator", {});
    render(<ReportCopyLinkButton getHref={() => "http://x/"} />);
    fireEvent.click(screen.getByRole("button", { name: "Sao chép liên kết" }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalled());
    expect(toastMock.error).toHaveBeenCalledWith(
      "Không sao chép được. Hãy chép địa chỉ trên thanh trình duyệt.",
      { prefix: false },
    );
  });

  it("clipboard từ chối thì cũng báo lỗi", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
    render(<ReportCopyLinkButton getHref={() => "http://x/"} />);
    fireEvent.click(screen.getByRole("button", { name: "Sao chép liên kết" }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalled());
    expect(toastMock.success).not.toHaveBeenCalled();
  });
});
