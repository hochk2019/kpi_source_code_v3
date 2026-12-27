import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { AssistantAccess, AskAbout } from "../src/components/ai-assistant/AskAbout.jsx";
afterEach(cleanup);
it("không hiện cho khách, hỏi đúng hồ sơ và xóa câu trả lời khi đổi MST", async () => {
  const api = {
    evidence: vi.fn(async () => ({
      source: "Kho thử",
      lines: ["Phụ trách nhập"],
      agencies: [{ name: "FCL", taxCode: "123" }],
    })),
  };
  const ui = (id, can = true) => (
    <AssistantAccess account={{ username: "u", permissions: { aiUse: can }, role: "admin" }}>
      <AskAbout kind="mst" id={id} api={api} />
    </AssistantAccess>
  );
  const { rerender } = render(ui("1", false));
  expect(screen.queryByRole("button")).toBeNull();
  rerender(ui("1"));
  fireEvent.click(screen.getByText("Hỏi trợ lý"));
  expect(await screen.findByText("Phụ trách nhập")).toBeTruthy();
  fireEvent.click(screen.getByText(/Nếu chọn FCL/));
  expect(api.evidence).toHaveBeenLastCalledWith({ kind: "mst", id: "1", agency: "123" });
  rerender(ui("2"));
  expect(screen.queryByText("Phụ trách nhập")).toBeNull();
});
it("cho phép xem lại khi lỗi, không tự gửi lần hai", async () => {
  const api = {
    evidence: vi.fn(async () => {
      throw Error("Chưa có dữ liệu");
    }),
  };
  render(
    <AssistantAccess account={{ permissions: { aiUse: true } }}>
      <AskAbout kind="slip" id="p" api={api} />
    </AssistantAccess>,
  );
  fireEvent.click(screen.getByText("Hỏi trợ lý"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(api.evidence).toHaveBeenCalledTimes(1);
});
