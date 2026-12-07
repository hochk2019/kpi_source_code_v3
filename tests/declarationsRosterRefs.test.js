import { describe, expect, it } from "vitest";

import { catalogAgencyLabels, rosterRefs } from "@/components/declarations/model/rosterRefs.js";

// Danh mục cho ô chọn Nhân viên / Đại lý của trang Tờ khai. Payload mẫu chép đúng shape thật của
// GET /api/v4/teams/overview và GET /api/v4/hq-agencies/catalog trên hệ thống thử (D2): mock shape
// bịa trước đây đã che lỗi hai ô chọn rỗng.

describe("rosterRefs", () => {
  it("lấy nhân viên đang làm từ roster.teams[].members, không lấy người đã nghỉ, bỏ trùng", () => {
    const payload = {
      roster: {
        teams: [
          { id: "t1", name: "Tổ 1", members: [{ id: "m1", name: "Lê Thị Mai" }, { id: "m2", name: "Đặng Thu Hà" }] },
          { id: "t2", name: "Tổ 2", members: [{ id: "m1", name: "Lê Thị Mai" }] },
        ],
        departed: [{ id: "m9", name: "Người Đã Nghỉ" }],
      },
    };
    expect(rosterRefs(payload)).toEqual({ staffNames: ["Lê Thị Mai", "Đặng Thu Hà"], teams: ["Tổ 1", "Tổ 2"] });
  });

  it("payload lạ hoặc rỗng trả danh sách rỗng", () => {
    expect(rosterRefs(null)).toEqual({ staffNames: [], teams: [] });
    expect(rosterRefs({ staff: [{ name: "X" }] })).toEqual({ staffNames: [], teams: [] });
  });
});

describe("catalogAgencyLabels", () => {
  it("tên đại lý dùng trên tờ khai là label của danh mục, bỏ trùng và bỏ rỗng", () => {
    const payload = {
      items: [
        { id: "a1", taxCode: "0301", fullName: "Chi cục A", shortName: "A", label: "HQ Sài Gòn" },
        { id: "a2", taxCode: "0302", fullName: "Chi cục B", shortName: "B", label: "HQ Bắc Ninh" },
        { id: "a3", taxCode: "0303", fullName: "Chi cục C", shortName: "C", label: "HQ Sài Gòn" },
        { id: "a4", taxCode: "0304", fullName: "Chi cục D", shortName: "D", label: "" },
      ],
    };
    expect(catalogAgencyLabels(payload)).toEqual(["HQ Sài Gòn", "HQ Bắc Ninh"]);
  });

  it("payload lạ trả mảng rỗng", () => {
    expect(catalogAgencyLabels(undefined)).toEqual([]);
    expect(catalogAgencyLabels({ items: "x" })).toEqual([]);
  });
});
