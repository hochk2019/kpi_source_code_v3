// @vitest-environment jsdom
import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import {
  buildCalendarMonthGrid,
  isValidIsoDate,
  isoToDisplayDate,
  parseDateTextToIso,
  evaluateDateInputText,
  describeIsoRangeViolation,
} from "@/components/ui/date-input.utils.ts";
import { DateInput } from "@/components/ui/date-input.tsx";

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-12-21T09:00:00Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("date-input.utils", () => {
  it("kiểm tra ngày ISO hợp lệ kể cả năm nhuận", () => {
    expect(isValidIsoDate("2026-12-01")).toBe(true);
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("")).toBe(false);
  });

  it("đổi ISO YYYY-MM-DD sang hiển thị dd/mm/yyyy", () => {
    expect(isoToDisplayDate("2026-12-01")).toBe("01/12/2026");
    expect(isoToDisplayDate("2026-01-31")).toBe("31/01/2026");
    expect(isoToDisplayDate("")).toBe("");
    expect(isoToDisplayDate("khong-hop-le")).toBe("");
  });

  it("đánh giá ngày ngoài min/max và ngày nhuận", () => {
    expect(describeIsoRangeViolation("2026-12-09", "2026-12-10", "2026-12-20")).toMatch(
      /từ 10\/12\/2026/,
    );
    expect(describeIsoRangeViolation("2026-12-21", "2026-12-10", "2026-12-20")).toMatch(
      /đến 20\/12\/2026/,
    );
    expect(evaluateDateInputText("29/02/2024").valid).toBe(true);
    expect(evaluateDateInputText("29/02/2026").valid).toBe(false);
  });

  it("phân tích nhiều kiểu nhập ngày về chuẩn ISO YYYY-MM-DD", () => {
    expect(parseDateTextToIso("01/12/2026")).toBe("2026-12-01");
    expect(parseDateTextToIso("1/5/2026")).toBe("2026-05-01");
    expect(parseDateTextToIso("31-12-2026")).toBe("2026-12-31");
    expect(parseDateTextToIso("05.08.2026")).toBe("2026-08-05");
    expect(parseDateTextToIso("01122026")).toBe("2026-12-01");
    expect(parseDateTextToIso("2026-12-01")).toBe("2026-12-01");
    expect(parseDateTextToIso("")).toBe("");
    expect(parseDateTextToIso("   ")).toBe("");
    expect(parseDateTextToIso("31/02/2026")).toBeNull();
    expect(parseDateTextToIso("12/31/2026")).toBeNull();
    expect(parseDateTextToIso("01/12")).toBeNull();
  });

  it("tạo lưới lịch 42 ô bắt đầu từ Thứ 2 (T2 → CN)", () => {
    // 01/12/2026 là Thứ 3 → ô đầu tiên của lưới là Thứ 2 ngày 30/11/2026
    const cells = buildCalendarMonthGrid(2026, 11);
    expect(cells).toHaveLength(42);
    expect(cells[0]).toEqual({ iso: "2026-11-30", day: 30, inCurrentMonth: false });
    expect(cells[1]).toEqual({ iso: "2026-12-01", day: 1, inCurrentMonth: true });
    expect(cells[31]).toEqual({ iso: "2026-12-31", day: 31, inCurrentMonth: true });
  });
});

function ControlledHarness({ initial = "2026-12-01", ...props }) {
  const [value, setValue] = useState(initial);
  return (
    <div>
      <label htmlFor="demo-date">Từ ngày</label>
      <DateInput
        id="demo-date"
        name="from"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        {...props}
      />
      <output data-testid="iso-out">{value}</output>
    </div>
  );
}

describe("DateInput", () => {
  it("luôn hiển thị dạng dd/mm/yyyy dù giá trị bên trong là ISO", () => {
    render(<ControlledHarness initial="2026-12-01" />);
    const input = screen.getByLabelText("Từ ngày");
    expect(input.type).toBe("text");
    expect(input.value).toBe("01/12/2026");
  });

  it("gõ ngày dd/mm/yyyy cập nhật giá trị ISO cho component cha", () => {
    render(<ControlledHarness initial="2026-12-01" />);
    const input = screen.getByLabelText("Từ ngày");
    fireEvent.change(input, { target: { value: "15/11/2026" } });
    expect(screen.getByTestId("iso-out").textContent).toBe("2026-11-15");
    expect(input.value).toBe("15/11/2026");
  });

  it("dán chuỗi ISO YYYY-MM-DD vẫn nhận đúng và chuẩn hoá về dd/mm/yyyy khi rời ô", () => {
    render(<ControlledHarness initial="2026-12-01" />);
    const input = screen.getByLabelText("Từ ngày");
    fireEvent.change(input, { target: { value: "2026-11-05" } });
    expect(screen.getByTestId("iso-out").textContent).toBe("2026-11-05");
    fireEvent.blur(input);
    expect(input.value).toBe("05/11/2026");
  });

  it("gõ sai định dạng: giữ chữ trong ô, báo lỗi khi rời ô và không đổi ISO", () => {
    render(<ControlledHarness initial="2026-12-01" />);
    const input = screen.getByLabelText("Từ ngày");
    fireEvent.change(input, { target: { value: "99/99/2026" } });
    expect(screen.getByTestId("iso-out").textContent).toBe("2026-12-01");
    fireEvent.blur(input);
    expect(input.value).toBe("99/99/2026");
    expect(screen.getByRole("alert")).toHaveTextContent(/định dạng/i);
  });

  it("gõ ngày hợp lệ nhưng ngoài giới hạn max thì không phát ISO mới", () => {
    render(<ControlledHarness initial="2026-12-15" min="2026-12-10" max="2026-12-20" />);
    const input = screen.getByLabelText("Từ ngày");
    fireEvent.change(input, { target: { value: "25/12/2026" } });
    expect(screen.getByTestId("iso-out").textContent).toBe("2026-12-15");
    expect(screen.getByRole("alert")).toHaveTextContent(/đến 20\/12\/2026/);
  });

  it("dán chuỗi ISO ngoài max vẫn giữ ISO cũ và báo lỗi", () => {
    render(<ControlledHarness initial="2026-12-15" max="2026-12-20" />);
    const input = screen.getByLabelText("Từ ngày");
    fireEvent.change(input, { target: { value: "2026-12-25" } });
    expect(screen.getByTestId("iso-out").textContent).toBe("2026-12-15");
    expect(screen.getByRole("alert")).toHaveTextContent(/đến 20\/12\/2026/);
  });

  it("xóa trắng ô sẽ phát ra chuỗi rỗng ngay lập tức", () => {
    render(<ControlledHarness initial="2026-12-01" />);
    const input = screen.getByLabelText("Từ ngày");
    fireEvent.change(input, { target: { value: "" } });
    expect(screen.getByTestId("iso-out").textContent).toBe("");
  });

  it("mở bảng lịch tiếng Việt và bấm chọn ngày cập nhật đúng dd/mm/yyyy + ISO", () => {
    render(<ControlledHarness initial="2026-12-01" />);
    fireEvent.click(screen.getByRole("button", { name: "Chọn ngày từ lịch" }));
    expect(screen.getByText("T2")).toBeTruthy();
    expect(screen.getByText("CN")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "25/12/2026" }));
    expect(screen.getByTestId("iso-out").textContent).toBe("2026-12-25");
    expect(screen.getByLabelText("Từ ngày").value).toBe("25/12/2026");
    // Chọn xong tự đóng lịch
    expect(screen.queryByRole("button", { name: "25/12/2026" })).toBeNull();
  });

  it("khóa ngày ngoài giới hạn min/max trong bảng lịch", () => {
    render(<ControlledHarness initial="2026-12-15" min="2026-12-10" max="2026-12-20" />);
    fireEvent.click(screen.getByRole("button", { name: "Chọn ngày từ lịch" }));
    expect(screen.getByRole("button", { name: "09/12/2026" }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "10/12/2026" }).disabled).toBe(false);
    expect(screen.getByRole("button", { name: "21/12/2026" }).disabled).toBe(true);
  });

  it("nút Hôm nay chọn đúng ngày hiện tại và nút Xóa ẩn khi required", () => {
    const { rerender } = render(<ControlledHarness initial="2026-12-01" required />);
    fireEvent.click(screen.getByRole("button", { name: "Chọn ngày từ lịch" }));
    expect(screen.queryByRole("button", { name: "Xóa" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Hôm nay" }));
    expect(screen.getByTestId("iso-out").textContent).toBe("2026-12-21");

    rerender(<ControlledHarness initial="2026-12-01" required={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Chọn ngày từ lịch" }));
    fireEvent.click(screen.getByRole("button", { name: "Xóa" }));
    expect(screen.getByTestId("iso-out").textContent).toBe("");
  });

  it("chặn gửi biểu mẫu khi ô ngày đang không hợp lệ", () => {
    const onSubmit = vi.fn((event) => event.preventDefault());
  function FormHarness() {
    const [value, setValue] = useState("2026-12-01");
    const [dateValid, setDateValid] = useState(true);
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!dateValid) return;
          onSubmit(event);
        }}
      >
        <label htmlFor="form-date">Ngày</label>
        <DateInput
          id="form-date"
          value={value}
          max="2026-12-20"
          onChange={(event) => setValue(event.target.value)}
          onValidityChange={setDateValid}
        />
        <button type="submit">Lưu</button>
      </form>
    );
  }

    render(<FormHarness />);
    const input = screen.getByLabelText("Ngày");
    fireEvent.change(input, { target: { value: "25/12/2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "10/12/2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("giữ nguyên aria-invalid, aria-describedby và disabled trên thẻ input", () => {
    render(
      <ControlledHarness
        initial="2026-12-01"
        disabled
        aria-invalid={true}
        aria-describedby="err-1"
      />,
    );
    const input = screen.getByLabelText("Từ ngày");
    expect(input.disabled).toBe(true);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe("err-1");
    expect(screen.getByRole("button", { name: "Chọn ngày từ lịch" }).disabled).toBe(true);
  });
});
