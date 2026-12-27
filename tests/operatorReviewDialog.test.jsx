import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import OperatorReviewDialog from "@/components/declarations/operator/OperatorReviewDialog.jsx";
import OperatorStateBadge from "@/components/declarations/operator/OperatorStateBadge.jsx";

const proof = { assignee: "An", draft:{person:"An",pc:"A",at:"2026-12-16 09:00:00"},
  provisional:{person:"Bình",pc:"B",at:"2026-12-16 10:00:00"},official:{person:"Bình",pc:"B",at:"2026-12-16 11:00:00"} };
const row = { no:"12345678901", key:"12345678901_", day:"2026-12-16", company:"Mẫu", mst:"0123456789", token:"v1",
  kind:"transmit", source:"suggestion", target:"An", assignee:"An", staff:"An", evidence:proof, canDecide:true,
  choices:["An","Bình"], reason:"An nhập nháp và Bình truyền hộ." };
const api = { read: vi.fn(), settings:vi.fn(), saveSettings:vi.fn(), decide:vi.fn() };
beforeEach(()=> {
  vi.resetAllMocks();
  api.read.mockResolvedValue({items:[row],total:1,page:1,size:30});
  api.settings.mockResolvedValue({settings:{mode:"suggest",scope:"selected",from:"2026-12-01",taxCodes:[]},canManage:true});
  api.saveSettings.mockImplementation(async (settings)=>({ settings:{ ...settings },canManage:true }));
  api.decide.mockResolvedValue({ok:true});
});
afterEach(cleanup);

describe("Xử lý lệch",()=>{
  it("hiện nhãn tự động trên tờ đã được xử lý",()=>{
    render(<OperatorStateBadge row={{operator:{state:"settled_keep",review:{source:"auto",kind:"transmit"}}}} />);
    expect(screen.getByText("Tự động · truyền hộ")).toBeTruthy();
  });
  it("chọn người có bằng chứng, yêu cầu lý do và gửi phiên bản đang xem",async()=>{
    render(<OperatorReviewDialog open focusKey={row.key} api={api} />);
    await screen.findByText(row.reason);
    fireEvent.click(screen.getByRole("button",{name:"Xác minh người làm"}));
    fireEvent.change(screen.getByLabelText("Người được tính KPI"),{target:{value:"Bình"}});
    expect(screen.getByRole("button",{name:"Lưu quyết định"}).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Lý do"),{target:{value:"Kiểm tra tờ"}});
    fireEvent.click(screen.getByRole("button",{name:"Lưu quyết định"}));
    await waitFor(()=>expect(api.decide).toHaveBeenCalledWith({action:"assign",key:row.key,token:"v1",staff:"Bình",reason:"Kiểm tra tờ"}));
  });
  it("khóa tùy chọn ghi với tờ lịch sử",async()=>{
    api.read.mockResolvedValue({items:[{...row,legacy:true,canDecide:false}],total:1});
    render(<OperatorReviewDialog open focusKey={row.key} api={api} />);
    await screen.findByText(/Trước 01\/12\/2026/);
    expect(screen.queryByRole("button",{name:"Xác minh người làm"})).toBeNull();
  });
  it("quản trị chọn phạm vi MST, mặc định lấy từ 01/12/2026",async()=>{
    render(<OperatorReviewDialog open api={api} />);
    fireEvent.change(await screen.findByLabelText("Chế độ"),{target:{value:"auto"}});
    fireEvent.change(screen.getByLabelText("MST tự xử lý"),{target:{value:row.mst}});
    fireEvent.click(screen.getByRole("button",{name:"Lưu chế độ"}));
    await waitFor(()=>expect(api.saveSettings).toHaveBeenCalledWith({mode:"auto",scope:"selected",from:"2026-12-01",taxCodes:[row.mst]}));
  });
  it("xem trước MST đang chia từ chi tiết doanh nghiệp",async()=>{
    render(<OperatorReviewDialog open previewMst={row.mst} api={api} />);
    await screen.findByRole("dialog",{name:"Xem trước cách tính theo công đoạn"});
    expect(api.read).toHaveBeenCalledWith(expect.objectContaining({mst:row.mst,previewSplit:"1"}));
    expect(api.settings).not.toHaveBeenCalled();
  });
});
