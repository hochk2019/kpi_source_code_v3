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
const preview = { token: "fresh", before: 6, after: 4, delta: -2,
  items: items.map(r => ({ id: r.id, before: 3, after: 2, beforeAgency: "", afterAgency: "Trực tiếp",
    ...(r.id === "a" && { includedCodes: ["CZ02"], excludedCodes: ["ZK02"] }),
  })) };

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
  requestV4Json.mockResolvedValueOnce({ items, total: 2 }).mockResolvedValueOnce(preview)
    .mockResolvedValueOnce({ changed: 2 }).mockResolvedValue({ items: [], total: 0 });
  render(<PayerDialog onClose={vi.fn()} onChanged={changed} />);
  fireEvent.click(await screen.findByLabelText("Chọn trang này"));
  const select = screen.getByLabelText("Bên thuê");
  expect(select.value).toBe("");
  fireEvent.change(select, { target: { value: "direct" } });
  expect(requestV4Json).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button", { name: "Xác nhận 2 tờ" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Xem trước KPI" }));
  expect(await screen.findByText(/6 → 4 điểm/)).toBeTruthy();
  expect(screen.getByText("Loại trừ · ZK02")).toBeTruthy();
  expect(requestV4Json).toHaveBeenLastCalledWith("POST", "/api/v4/mst-roles/preview-payers", { ids: ["a", "b"], payerTaxCode: null, mode: "pending" });
  expect(changed).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Xác nhận 2 tờ" }));
  await waitFor(() => expect(changed).toHaveBeenCalledTimes(1));
  expect(requestV4Json).toHaveBeenCalledWith("POST", "/api/v4/mst-roles/confirm-payers", { ids: ["a", "b"], payerTaxCode: null, mode: "pending", token: "fresh" });
  expect(await screen.findByText("Không có tờ khai chờ xác nhận.")).toBeTruthy();
});
it("does not guess when selection has different defaults, and handles stale data", async () => {
  requestV4Json.mockResolvedValueOnce({ items: [items[0], { ...items[1], decision: { ...decision, candidates: [...decision.candidates].reverse() } }], total: 2 })
    .mockRejectedValueOnce(new Error("Tờ đã thay đổi"));
  render(<PayerDialog onClose={vi.fn()} onChanged={vi.fn()} />);
  fireEvent.click(await screen.findByLabelText("Chọn trang này"));
  const submit = screen.getByRole("button", { name: "Xem trước KPI" });
  expect(submit.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Bên thuê"), { target: { value: "0110161402" } });
  fireEvent.click(submit);
  expect((await screen.findByRole("alert")).textContent).toContain("Tờ đã thay đổi");
});

it("rà soát từ hồ sơ, phân biệt nhãn HQ cũ chưa có MST và bỏ bản xem trước đã cũ", async () => {
  window.history.replaceState(null, "", "/?payers=1&payerMst=0999000021");
  try {
    const legacy = { source: "legacy", state: "agency", candidates: [{ name: "HQ cũ", legacyKey: "hq:one", taxCode: "" }], payerLegacyKey: "hq:one" };
    requestV4Json.mockResolvedValueOnce({ items: items.map(r => ({ ...r, agency: "FCL", decision: legacy })), total: 2 })
      .mockResolvedValueOnce({ ...preview, items: preview.items.map(r => ({ ...r, beforeAgency: "FCL", afterAgency: "HQ cũ" })) })
      .mockRejectedValueOnce(Object.assign(new Error("Dữ liệu đã thay đổi"), {status:409}));
    render(<PayerDialog onClose={vi.fn()} onChanged={vi.fn()} />);
    fireEvent.click(await screen.findByLabelText("Chọn trang này"));
    expect(requestV4Json.mock.calls[0][1]).toContain("mode=review");
    expect(requestV4Json.mock.calls[0][1]).toContain("q=0999000021");
    expect(requestV4Json.mock.calls[0][1]).toContain("exactMst=0999000021");
    expect(screen.getAllByText("Liên kết HQ cũ")).toHaveLength(2);
    expect(screen.getByLabelText("Bên thuê").value).toBe("hq:one");
    fireEvent.click(screen.getByRole("button", {name:"Xem trước KPI"}));
    fireEvent.click(await screen.findByRole("button", {name:"Xác nhận 2 tờ"}));
    expect((await screen.findByRole("alert")).textContent).toContain("Dữ liệu đã thay đổi");
    expect(screen.queryByRole("button", {name:"Xác nhận 2 tờ"})).toBeNull();
    expect(requestV4Json).toHaveBeenLastCalledWith("POST", "/api/v4/mst-roles/confirm-payers",
      {ids:["a","b"],payerTaxCode:"hq:one",mode:"review",token:"fresh"});
  } finally { window.history.replaceState(null, "", "/"); }
});

it("cảnh báo xung đột, không tự chọn và xóa lựa chọn khi chuyển danh sách", async () => {
  requestV4Json.mockResolvedValue({ items: [{ ...items[0], decision: { source: "role", state: "pending", rawAgency: "JNB",
    candidates: [decision.candidates[0]] } }], total: 1 });
  render(<PayerDialog onClose={vi.fn()} onChanged={vi.fn()} />);
  fireEvent.click(await screen.findByLabelText("Chọn trang này"));
  expect(screen.getByText(/Nguồn nhập.*JNB/)).toBeTruthy();
  expect(screen.getByLabelText("Bên thuê").value).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "Rà soát đại lý" }));
  expect((await screen.findByLabelText("Chọn trang này")).checked).toBe(false);
  expect(requestV4Json).toHaveBeenLastCalledWith("GET", expect.stringContaining("mode=review"));
});

it("giữ đúng MST 12 số khi chuyển nhóm và nhắc kiểm tra vai trò nếu hết bên thuê", async () => {
  window.history.replaceState(null, "", "/?payers=1&payerMst=099900002123");
  try {
    requestV4Json.mockResolvedValue({items:[{...items[0],decision:{state:"pending",candidates:[],direct:false}}], total:1});
    render(<PayerDialog onClose={vi.fn()} onChanged={vi.fn()} />);
    await screen.findByLabelText("Tìm tờ cần rà soát");
    fireEvent.click(screen.getByRole("button", {name:"Chờ xác nhận"}));
    fireEvent.click(await screen.findByLabelText("Chọn trang này"));
    expect(requestV4Json).toHaveBeenLastCalledWith("GET",expect.stringContaining("exactMst=099900002123"));
    expect(screen.getByText(/Kiểm tra vai trò MST/)).toBeTruthy();
  } finally { window.history.replaceState(null, "", "/"); }
});
