import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PayerDialog from "@/components/declarations/PayerDialog.jsx";
import { declRowView } from "@/components/declarations/model/rowView.js";
import { requestV4Json } from "@/lib/v4WriteRequest.js";
vi.mock("@/lib/v4WriteRequest.js", () => ({ requestV4Json: vi.fn() }));
afterEach(() => { cleanup(); requestV4Json.mockReset(); });
const decision = { candidates: [{ name: "FCL", taxCode: "0110161401" }, { name: "JNB", taxCode: "0110161402" }], direct: true };
const items = ["a", "b"].map(id => ({ id, number: id, decision, day: "2026-12-27", mst: "0999000021", company: "Khách mẫu" }));

it("mở đúng số tờ từ kinh nghiệm, không tự chọn đại lý đầu tiên", async () => {
  window.history.replaceState(null,"","/?payers=1&payerNo=100000000123");
  try {
    requestV4Json.mockResolvedValue({items,total:2});
    render(<PayerDialog onClose={vi.fn()} onChanged={vi.fn()} />);
    fireEvent.click(await screen.findByLabelText("Chọn trang này"));
    expect(screen.getByLabelText("Tìm tờ chờ xác nhận").value).toBe("100000000123");
    expect(screen.getByLabelText("Bên thuê").value).toBe("");
    expect(requestV4Json).toHaveBeenCalledWith("GET",expect.stringContaining("q=100000000123"));
  } finally { window.history.replaceState(null,"","/"); }
});

it("separates suggestions from actual agencies", () => {
  expect(declRowView({ payerState: "pending", payerSuggestion: "FCL" })).toMatchObject({ agency: "", agencyLabel: "Chờ xác nhận" });
  expect(declRowView({ payerState: "direct" }).agencyLabel).toBe("Trực tiếp");
});
it("confirms only on click, with one explicit choice for both rows", async () => {
  const changed = vi.fn();
  requestV4Json.mockResolvedValueOnce({ items, total: 2 }).mockResolvedValueOnce({ changed: 2 }).mockResolvedValue({ items: [], total: 0 });
  render(<PayerDialog onClose={vi.fn()} onChanged={changed} />);
  fireEvent.click(await screen.findByLabelText("Chọn trang này"));
  const select = screen.getByLabelText("Bên thuê");
  expect(select.value).toBe("0110161401");
  fireEvent.change(select, { target: { value: "direct" } });
  expect(requestV4Json).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Xác nhận 2 tờ" }));
  await waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
  expect(requestV4Json).toHaveBeenCalledWith("POST", "/api/v4/mst-roles/confirm-payers", { ids: ["a", "b"], payerTaxCode: null });
  expect(await screen.findByText("Không có tờ khai chờ xác nhận.")).toBeTruthy();
});
it("does not guess when selection has different defaults, and handles stale data", async () => {
  requestV4Json.mockResolvedValueOnce({ items: [items[0], { ...items[1], decision: { ...decision, candidates: [...decision.candidates].reverse() } }], total: 2 })
    .mockRejectedValueOnce(new Error("Tờ đã thay đổi"));
  render(<PayerDialog onClose={vi.fn()} onChanged={vi.fn()} />);
  fireEvent.click(await screen.findByLabelText("Chọn trang này"));
  const submit = screen.getByRole("button", { name: "Xác nhận 2 tờ" });
  expect(submit.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Bên thuê"), { target: { value: "0110161402" } });
  fireEvent.click(submit);
  expect((await screen.findByRole("alert")).textContent).toContain("Tờ đã thay đổi");
});
