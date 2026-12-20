import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  ReportViewerExportMenu,
  type ReportViewerExportDeps,
} from '@/components/reporting/ReportViewerExportMenu';

afterEach(() => {
  cleanup();
});

// Read model rows:1 tối thiểu cho export (design 18.1).
const ROWS_MODEL = {
  range: { from: '2026-03-01', to: '2026-03-31' },
  rules: { name: 'Bộ quy tắc 2026' },
  summary: { decls: 3, kpi: 6.5, import: 2, export: 1 },
  adjustments: { totalPoints: 0, applied: [] },
  companyInsights: { newCompanyCount: 0 },
  previous: { summary: { decls: 2, kpi: 5 } },
  daily: [],
  trend: { series: [] },
  staff: {
    list: [
      {
        key: 'lan',
        name: 'Lan',
        teamLabel: 'Tổ Xanh',
        stats: { decls: 2, kpi: 5.5 },
        rows: [{ date: '2026-03-05', so_tk: '10234567890', kpi: 3.5, nhan_vien: 'Lan' }],
      },
    ],
  },
  teams: { list: [{ key: 'xanh', name: 'Tổ Xanh', stats: { decls: 2, kpi: 5.5 } }] },
};
const REPORT = { range: { from: '2026-03-01', to: '2026-03-31' }, summary: { decls: 3 }, rules: { name: 'Bộ quy tắc 2026' } };
const XLSX_BASE = 'bao-cao-kpi-01-03-2026-31-03-2026';
const CSV_STAFF = 'bao-cao-kpi-nhan-vien-01-03-2026-31-03-2026';

function createDeps(overrides: Partial<Record<keyof ReportViewerExportDeps, unknown>> = {}) {
  return {
    downloadXlsx: vi.fn(async () => {}),
    downloadCsv: vi.fn(async () => {}),
    print: vi.fn(),
    toast: { success: vi.fn(), error: vi.fn() },
    ...overrides,
  };
}

function renderMenu(props: Record<string, unknown> = {}, deps = createDeps()) {
  const fetchExportReport = vi.fn(async () => ROWS_MODEL);
  render(
    <ReportViewerExportMenu
      report={REPORT}
      view="staff"
      fetchExportReport={fetchExportReport}
      deps={deps as unknown as Partial<ReportViewerExportDeps>}
      {...props}
    />,
  );
  return { deps, fetchExportReport };
}

async function choose(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(screen.getByRole('button', { name: /xuất báo cáo|đang chuẩn bị/i }));
  await user.click(await screen.findByRole('menuitem', { name }));
}

describe('ReportViewerExportMenu', () => {
  it('hiển thị đúng mô tả ba định dạng theo design 18.1', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole('button', { name: /xuất báo cáo/i }));
    expect(await screen.findByText('Cả báo cáo của kỳ, mỗi tab một trang tính')).toBeInTheDocument();
    expect(screen.getByText('Bảng của tab đang xem, mở đúng tiếng Việt trong Excel')).toBeInTheDocument();
    expect(screen.getByText('In tab đang xem, chọn “Lưu dưới dạng PDF”')).toBeInTheDocument();
  });

  it('Excel: fetch read model rows:1 đúng một lần, dataset có sheets, tên file không slug', async () => {
    const user = userEvent.setup();
    const { deps, fetchExportReport } = renderMenu();

    await choose(user, /Excel \(\.xlsx\)/);

    await waitFor(() => expect(deps.downloadXlsx).toHaveBeenCalledTimes(1));
    expect(fetchExportReport).toHaveBeenCalledTimes(1);
    const [dataset, fileName] = deps.downloadXlsx.mock.calls[0] as unknown as [
      { sheets: Array<{ name: string }>; csv: { slug: string } },
      string,
    ];
    expect(fileName).toBe(`${XLSX_BASE}.xlsx`);
    expect(dataset.sheets.map((sheet) => sheet.name)).toContain('Tổng quan');
    expect(deps.toast.success).toHaveBeenCalledWith('Đã xuất báo cáo Excel.', {
      prefix: false,
      description: expect.anything(),
    });
  });

  it('CSV: tên file có slug của view đang xem', async () => {
    const user = userEvent.setup();
    const { deps } = renderMenu();

    await choose(user, /CSV \(\.csv, UTF-8\)/);

    await waitFor(() => expect(deps.downloadCsv).toHaveBeenCalledTimes(1));
    const [dataset, fileName] = deps.downloadCsv.mock.calls[0] as unknown as [{ csv: { slug: string } }, string];
    expect(fileName).toBe(`${CSV_STAFF}.csv`);
    expect(dataset.csv.slug).toBe('nhan-vien');
  });

  it('PDF: tiêu đề in có slug và dòng head line đúng định dạng design', async () => {
    const user = userEvent.setup();
    const { deps } = renderMenu();

    await choose(user, /PDF \/ In/);

    await waitFor(() => expect(deps.print).toHaveBeenCalledWith(CSV_STAFF));
    const headLine = document.querySelector('p.print\\:block');
    expect(headLine?.textContent).toMatch(
      /^Báo cáo KPI · Theo nhân viên · Kỳ báo cáo: 01\/03\/2026 – 31\/03\/2026 · Bộ quy tắc: Bộ quy tắc 2026 · In lúc \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/,
    );
  });

  it('fetch lỗi: toast đúng câu design, không gọi hàm xuất nào', async () => {
    const user = userEvent.setup();
    const deps = createDeps();
    const fetchExportReport = vi.fn(async () => {
      throw new Error('mất mạng');
    });
    render(
      <ReportViewerExportMenu
        report={REPORT}
        view="staff"
        fetchExportReport={fetchExportReport}
        deps={deps as unknown as Partial<ReportViewerExportDeps>}
      />,
    );

    await choose(user, /Excel \(\.xlsx\)/);

    await waitFor(() =>
      expect(deps.toast.error).toHaveBeenCalledWith('Không xuất được vì không tải được dữ liệu. Thử lại sau.', {
        prefix: false,
      }),
    );
    expect(deps.downloadXlsx).not.toHaveBeenCalled();
    expect(deps.toast.success).not.toHaveBeenCalled();
  });

  it('trong lúc chuẩn bị: nút hiển thị "Đang chuẩn bị…"', async () => {
    const user = userEvent.setup();
    let release: (value: unknown) => void = () => {};
    const fetchExportReport = vi.fn(
      () =>
        new Promise((done) => {
          release = done;
        }),
    );
    const deps = createDeps();
    render(
      <ReportViewerExportMenu
        report={REPORT}
        view="staff"
        fetchExportReport={fetchExportReport}
        deps={deps as unknown as Partial<ReportViewerExportDeps>}
      />,
    );

    await choose(user, /Excel \(\.xlsx\)/);

    expect(await screen.findByRole('button', { name: /đang chuẩn bị/i })).toBeInTheDocument();
    release(ROWS_MODEL);
    await waitFor(() => expect(deps.downloadXlsx).toHaveBeenCalledTimes(1));
  });

  it('khóa cả 3 mục kèm mô tả khi không có dữ liệu', async () => {
    const user = userEvent.setup();
    const { deps, fetchExportReport } = renderMenu({ report: { ...REPORT, summary: { decls: 0 } } });

    await user.click(screen.getByRole('button', { name: /xuất báo cáo/i }));
    const items = await screen.findAllByRole('menuitem');
    expect(items).toHaveLength(3);
    for (const item of items) {
      expect(item).toHaveAttribute('aria-disabled', 'true');
      expect(item).toHaveTextContent('Không có dữ liệu để xuất');
    }
    await user.click(items[0]);
    expect(fetchExportReport).not.toHaveBeenCalled();
    expect(deps.downloadXlsx).not.toHaveBeenCalled();
  });

  it('lỗi ghi file sau khi tải được: toast lỗi xuất theo định dạng', async () => {
    const user = userEvent.setup();
    const deps = createDeps({ downloadXlsx: vi.fn(async () => { throw new Error('Hết dung lượng'); }) });
    renderMenu({}, deps);

    await choose(user, /Excel \(\.xlsx\)/);

    await waitFor(() =>
      expect(deps.toast.error).toHaveBeenCalledWith('Không thể xuất file Excel. Vui lòng thử lại.', {
        prefix: false,
        description: 'Hết dung lượng',
      }),
    );
  });

  it('ẩn nút khi tài khoản không có quyền xuất', () => {
    renderMenu({ canExport: false });
    expect(screen.queryByRole('button', { name: /xuất báo cáo/i })).toBeNull();
  });

  it('đưa Lịch sử xuất vào menu Xuất báo cáo và gọi điều hướng, không tải read model', async () => {
    const user = userEvent.setup();
    const onOpenExportHistory = vi.fn();
    const { fetchExportReport } = renderMenu({ canViewExportHistory: true, onOpenExportHistory });

    await user.click(screen.getByRole('button', { name: /xuất báo cáo/i }));
    await user.click(await screen.findByRole('menuitem', { name: /Lịch sử xuất/ }));

    expect(onOpenExportHistory).toHaveBeenCalledTimes(1);
    expect(fetchExportReport).not.toHaveBeenCalled();
  });

  it('không có quyền nhật ký thì menu không có Lịch sử xuất', async () => {
    const user = userEvent.setup();
    renderMenu();

    await user.click(screen.getByRole('button', { name: /xuất báo cáo/i }));
    expect(await screen.findByRole('menuitem', { name: /Excel \(\.xlsx\)/ })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Lịch sử xuất/ })).toBeNull();
  });
});
