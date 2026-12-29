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
  it("mở Cần xử lý, sau khi giữ người thì tải lại đúng hàng chờ và hiện kỳ xem",async()=>{
    api.read.mockResolvedValueOnce({items:[row],total:1,from:"2026-10-01",to:"2026-12-29"})
      .mockResolvedValue({items:[],total:0});
    render(<OperatorReviewDialog open api={api} />);
    expect(screen.getByLabelText("Trạng thái").value).toBe("pending");
    expect(api.read).toHaveBeenCalledWith(expect.objectContaining({source:"pending"}));
    fireEvent.click(await screen.findByText(/12345678901/));
    expect(screen.getByText(/01\/10\/2026.*29\/12\/2026/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button",{name:"Giữ người phụ trách"}));
    await screen.findByText(/Không còn tờ cần xử lý/);
    expect(api.read).toHaveBeenLastCalledWith(expect.objectContaining({source:"pending"}));
    expect(screen.queryByText(/12345678901/)).toBeNull();
  });

  it("lọc lịch sử và hiển thị quyết định cũ theo giờ Việt Nam thay cho đề xuất hiện tại",async()=>{
    api.read.mockResolvedValueOnce({items:[],total:0}).mockResolvedValue({
      items:[{...row,source:"settled",kind:"review",decision:"actual",beforeStaff:"An",afterStaff:"Bình",staff:"Bình",
        decidedAt:"2026-12-25 18:05:00+00",decidedBy:"người chốt",canDecide:false,protected:true}],total:1});
    render(<OperatorReviewDialog open api={api} />);
    await screen.findByText(/Không còn tờ cần xử lý/);
    fireEvent.change(screen.getByLabelText("Trạng thái"),{target:{value:"settled"}});
    fireEvent.click(screen.getByRole("button",{name:"Lọc tờ khai"}));
    const history=await screen.findByRole("button",{name:/12345678901.*Đã chốt thủ công/});
    expect(history.textContent).not.toMatch(/Cần xác minh|Đề xuất/);
    fireEvent.click(history);
    expect(api.read).toHaveBeenLastCalledWith(expect.objectContaining({source:"settled"}));
    expect(screen.getByText(/người chốt.*26\/12\/2026/)).toBeTruthy();
    expect(screen.getByText(/Tính cho Bình/)).toBeTruthy();
    expect(screen.queryByRole("button",{name:"Giữ người phụ trách"})).toBeNull();
    expect(screen.queryByRole("button",{name:"Hoàn tác"})).toBeNull();
  });

  it("cảnh báo ngay trên dòng lịch sử nếu người đang nhận điểm khác người đã chốt",async()=>{
    api.read.mockResolvedValue({items:[{...row,source:"settled",decision:"actual",afterStaff:"Bình",
      canDecide:false,protected:true}],total:1});
    render(<OperatorReviewDialog open focusKey={row.key} api={api} />);
    await screen.findByRole("button",{name:/Đã chốt thủ công.*Đã đổi người/});
    expect(screen.getByText(/Khi chốt.*Bình/)).toBeTruthy();
    expect(screen.getByText(/Đang tính cho An/)).toBeTruthy();
  });

  it("chỉ rõ nơi xử lý tờ chỉ đếm và giữ tra cứu theo số tờ ngoài hàng chờ",async()=>{
    api.read.mockResolvedValue({items:[{...row,source:"list",target:"",canDecide:false,kind:"review",
      evidence:{...proof,official:{person:"",pc:"MAY01"}}}],total:1});
    render(<OperatorReviewDialog open focusKey={row.key} api={api} />);
    await screen.findByText(/chọn tờ.*Xử lý lệch/i);
    expect(screen.getByText("Máy MAY01")).toBeTruthy();
    expect(api.read).toHaveBeenCalledWith(expect.objectContaining({key:row.key,source:""}));
    expect(screen.queryByRole("button",{name:"Xác minh người làm"})).toBeNull();
  });

  it("không áp hàng chờ khi bật xem trước và bỏ xem trước khi xóa MST",async()=>{
    render(<OperatorReviewDialog open api={api} />);
    const mst=screen.getByLabelText("Mã số thuế");
    fireEvent.change(mst,{target:{value:row.mst}});
    fireEvent.click(screen.getByLabelText("Xem trước MST đang chia"));
    fireEvent.click(screen.getByRole("button",{name:"Lọc tờ khai"}));
    expect(api.read).toHaveBeenLastCalledWith(expect.objectContaining({source:"",previewSplit:"1"}));
    fireEvent.change(mst,{target:{value:""}});
    fireEvent.click(screen.getByRole("button",{name:"Lọc tờ khai"}));
    expect(api.read).toHaveBeenLastCalledWith(expect.objectContaining({source:"pending",previewSplit:""}));
    await screen.findByText(/12345678901/);
  });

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
