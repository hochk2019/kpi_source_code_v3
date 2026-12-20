import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import TeamNumbersStrip from "@/components/team-roster/TeamNumbersStrip.jsx";

afterEach(cleanup);

const totals = {
  memberCount: 3,
  managerCount: 0,
  mst: 2,
  decls: 10,
  kpi: 12.5,
  prevDecls: 70,
  prevKpi: 87.5,
};

describe("TeamNumbersStrip", () => {
  it("không còn ô riêng tháng trước; tháng này có mũi tên so với tháng trước", () => {
    render(
      <TeamNumbersStrip
        teamCount={2}
        totals={totals}
        months={{ prev: 11, cur: 12 }}
      />,
    );
    const strip = screen.getByTestId("team-numbers-strip");
    expect(within(strip).queryByText("Tờ khai tháng 11")).toBeNull();
    expect(within(strip).queryByText("Điểm tháng 11")).toBeNull();
    expect(within(strip).getByText("Tờ khai tháng 12")).toBeTruthy();
    expect(within(strip).getByText("Điểm tháng 12")).toBeTruthy();
    expect(within(strip).getByLabelText("Giảm 60 tờ")).toBeTruthy();
    expect(within(strip).getByLabelText("Giảm 75,0 điểm")).toBeTruthy();
  });

  it("rê chuột vào tờ khai tháng này thấy tháng này, tháng trước và mức giảm", () => {
    render(
      <TeamNumbersStrip
        teamCount={2}
        totals={totals}
        months={{ prev: 11, cur: 12 }}
      />,
    );
    const strip = screen.getByTestId("team-numbers-strip");
    const cell = within(strip).getByText("Tờ khai tháng 12").closest("[title]");
    expect(cell.getAttribute("title")).toBe("Tháng 12: 10 tờ khai\nTháng 11: 70 tờ khai\nGiảm 60 tờ so với tháng 11");
  });

  it("tháng trước lỗi: tháng này vẫn số thật, không mũi tên", () => {
    render(
      <TeamNumbersStrip
        teamCount={2}
        totals={{ ...totals, prevDecls: null, prevKpi: null }}
        months={{ prev: 11, cur: 12 }}
      />,
    );
    const strip = screen.getByTestId("team-numbers-strip");
    expect(within(strip).getByRole("link", { name: "10" })).toBeTruthy();
    expect(within(strip).queryByLabelText(/^(Tăng|Giảm) .+ (tờ|điểm)$|^Không đổi số (tờ|điểm)$/)).toBeNull();
  });
});
