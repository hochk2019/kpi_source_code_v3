import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import MstNumbersStrip from "@/components/mst-periods/MstNumbersStrip.jsx";

const counts = { all: 5, pending: 2, partial: 1, expired: 0, conflict: 0 };

describe("MstNumbersStrip - link sang trang Tờ khai", () => {
  it("link 'chưa có nhân viên' trỏ tới danh sách tờ khai kèm tham số noStaff=1", () => {
    render(
      <MstNumbersStrip
        counts={counts}
        unassignedDeclarations={7}
        activeState=""
        onSelectState={() => {}}
      />,
    );

    const link = screen.getByRole("link", { name: /7/ });
    const href = link.getAttribute("href");
    expect(href).toContain("tab=import");
    expect(href).toContain("importTab=list");
    expect(href).toContain("noStaff=1");
  });
});
