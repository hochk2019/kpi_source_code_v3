import React from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach } from "vitest";
import { describe, expect, it, vi } from "vitest";

const mstProps = vi.fn();
const hqProps = vi.fn();

vi.mock("@/components/mst-periods/MstPeriodsTab.jsx", () => ({
  default: (props) => {
    mstProps(props);
    return <div data-testid="mst-periods-tab-stub" />;
  },
}));

vi.mock("@/components/hq-agency-catalog/HqAgencyCatalogTab.jsx", () => ({
  default: (props) => {
    hqProps(props);
    return <div data-testid="hq-agency-stub" />;
  },
}));

vi.mock("@/components/designSystem/PageHeader", () => ({
  PageHeader: () => <div />,
}));

vi.mock("@/components/layout/PageLayout", () => ({
  PageLayout: ({ children }) => <div>{children}</div>,
}));

vi.mock("@/components/designSystem/primitives", () => ({
  PermissionBanner: ({ title }) => <div data-testid="permission-banner">{title}</div>,
}));

import MstHqContainer from "@/components/MstHqContainer";

beforeEach(() => {
  window.history.replaceState({}, "", "/?tab=mst-hq");
});

afterEach(cleanup);

describe("MstHqContainer chế độ chỉ-đọc (khách)", () => {
  it("truyền canEdit=false xuống MstPeriodsTab khi canManageMst=false", () => {
    mstProps.mockClear();
    render(<MstHqContainer currentUser={null} canManageMst={false} canManageHq={false} />);
    expect(screen.getByTestId("mst-periods-tab-stub")).toBeTruthy();
    expect(mstProps).toHaveBeenCalled();
    expect(mstProps.mock.calls.at(-1)[0].canEdit).toBe(false);
  });

  it("truyền canEdit=false xuống HqAgencyCatalogTab khi canManageHq=false", async () => {
    hqProps.mockClear();
    render(<MstHqContainer currentUser={null} canManageMst={true} canManageHq={false} />);
    const tabBtn = screen.getByRole("tab", { name: /Đối tác dịch vụ/ });
    await userEvent.click(tabBtn);
    expect(screen.getByTestId("hq-agency-stub")).toBeTruthy();
    expect(hqProps).toHaveBeenCalled();
    expect(hqProps.mock.calls.at(-1)[0].canEdit).toBe(false);
  });

  it("bấm tab Đối tác dịch vụ ghi mstTab=hq vào URL và ngược lại", async () => {
    render(<MstHqContainer currentUser={null} canManageMst canManageHq />);
    await userEvent.click(screen.getByRole("tab", { name: /Đối tác dịch vụ/ }));
    expect(new URLSearchParams(window.location.search).get("mstTab")).toBe("hq");
    await userEvent.click(screen.getByRole("tab", { name: /Gán MST/ }));
    // mst là mặc định nên không xuất hiện trong URL (design 6.3)
    expect(new URLSearchParams(window.location.search).get("mstTab")).toBeNull();
  });

  it("dùng phím mũi tên để chuyển tab và mở nội dung Đối tác dịch vụ", async () => {
    render(<MstHqContainer currentUser={null} canManageMst={false} canManageHq={false} />);
    screen.getByRole("tab", { name: "Gán MST" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    const partners = screen.getByRole("tab", { name: "Đối tác dịch vụ" });
    await waitFor(() => expect(partners).toHaveFocus());
    expect(partners).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel", { name: "Đối tác dịch vụ" })).toContainElement(screen.getByTestId("hq-agency-stub"));
    expect(new URLSearchParams(window.location.search).get("mstTab")).toBe("hq");
  });
  it("khách không có quyền sửa cả hai tab vẫn xem được: báo chế độ chỉ xem theo tab, không báo 'Không có quyền truy cập'", async () => {
    render(<MstHqContainer currentUser={null} canManageMst={false} canManageHq={false} />);
    expect(screen.getByTestId("permission-banner").textContent).toBe("Chế độ xem MST");
    await userEvent.click(screen.getByRole("tab", { name: /Đối tác dịch vụ/ }));
    expect(screen.getByTestId("permission-banner").textContent).toBe("Chế độ xem Đại lý HQ");
    expect(screen.queryByText("Không có quyền truy cập")).toBeNull();
  });
});
