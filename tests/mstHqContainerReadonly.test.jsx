import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach } from "vitest";
import { describe, expect, it, vi } from "vitest";

const mstProps = vi.fn();
const hqProps = vi.fn();

vi.mock("@/components/MSTAssignment", () => ({
  default: (props) => {
    mstProps(props);
    return <div data-testid="mst-assignment-stub" />;
  },
}));

vi.mock("@/components/HQAgencyManager", () => ({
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

afterEach(cleanup);

describe("MstHqContainer chế độ chỉ-đọc (khách)", () => {
  it("truyền canEdit=false xuống MSTAssignment khi canManageMst=false", () => {
    mstProps.mockClear();
    render(<MstHqContainer currentUser={null} canManageMst={false} canManageHq={false} />);
    expect(screen.getByTestId("mst-assignment-stub")).toBeTruthy();
    expect(mstProps).toHaveBeenCalled();
    expect(mstProps.mock.calls.at(-1)[0].canEdit).toBe(false);
  });

  it("truyền canEdit=false xuống HQAgencyManager khi canManageHq=false", () => {
    hqProps.mockClear();
    render(<MstHqContainer currentUser={null} canManageMst={true} canManageHq={false} />);
    // chuyển sang tab Đại lý HQ
    const tabBtn = screen.getByRole("button", { name: /Đại Lý HQ/ });
    fireEvent.click(tabBtn);
    expect(screen.getByTestId("hq-agency-stub")).toBeTruthy();
    expect(hqProps).toHaveBeenCalled();
    expect(hqProps.mock.calls.at(-1)[0].canEdit).toBe(false);
  });
});
