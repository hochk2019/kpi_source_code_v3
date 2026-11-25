import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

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

const LAN = {
  key: 'lan',
  name: 'Lan',
  teamLabel: 'Tổ Xanh',
  stats: { decls: 2, kpi: 5.5, import: 1, export: 1 },
  rows: [{ date: '2026-03-05', so_tk: '10234567890', kpi: 3.5 }],
};
const MINH = { key: 'minh', name: 'Minh', teamLabel: 'Tổ Đỏ', stats: { decls: 1, kpi: 1 }, rows: [] };
const REPORT = { range: { from: '2026-03-01', to: '2026-03-31' }, summary: { decls: 3 } };
const FILE_BASE = 'bao-cao-kpi-01-03-2026-31-03-2026';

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
  render(
    <ReportViewerExportMenu
      report={REPORT}
      scope="staff"
      staffList={[LAN, MINH]}
      deps={deps as unknown as Partial<ReportViewerExportDeps>}
      {...props}
    />,
  );
  return deps;
}

async function choose(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(screen.getByRole('button', { name: /xuất báo cáo/i }));
  await user.click(await screen.findByRole('menuitem', { name }));
}

describe('ReportViewerExportMenu', () => {
  it('Excel: xuất đúng nhân viên đang chọn, tên file theo kỳ, toast thành công không emoji', async () => {
    const user = userEvent.setup();
    const deps = renderMenu({ activeStaff: MINH });

    await choose(user, /Excel \(\.xlsx\)/);

    await waitFor(() => expect(deps.downloadXlsx).toHaveBeenCalledTimes(1));
    const [dataset, fileName] = deps.downloadXlsx.mock.calls[0] as unknown as [
      { summary: { rows: unknown[][] } },
      string,
    ];
    expect(fileName).toBe(`${FILE_BASE}.xlsx`);
    expect(dataset.summary.rows).toHaveLength(1);
    expect(dataset.summary.rows[0][0]).toBe('Minh');
    expect(deps.toast.success).toHaveBeenCalledWith('Đã xuất báo cáo Excel.', {
      prefix: false,
      description: expect.anything(),
    });
    const [, options] = deps.toast.success.mock.calls[0] as unknown as [string, { description: { props: { children: string } } }];
    const { description } = options;
    expect(description.props.children).toBe(`${FILE_BASE}.xlsx`);
  });

  it('CSV: gọi hàm xuất CSV với toàn bộ danh sách đang lọc', async () => {
    const user = userEvent.setup();
    const deps = renderMenu();

    await choose(user, /CSV \(\.csv, UTF-8\)/);

    await waitFor(() => expect(deps.downloadCsv).toHaveBeenCalledTimes(1));
    const [dataset, fileName] = deps.downloadCsv.mock.calls[0] as unknown as [
      { summary: { rows: unknown[][] } },
      string,
    ];
    expect(fileName).toBe(`${FILE_BASE}.csv`);
    expect(dataset.summary.rows.map((row) => row[0])).toEqual(['Lan', 'Minh']);
    expect(deps.downloadXlsx).not.toHaveBeenCalled();
  });

  it('PDF / In: mở hộp thoại in với tiêu đề là tên file', async () => {
    const user = userEvent.setup();
    const deps = renderMenu();

    await choose(user, /PDF \/ In/);

    await waitFor(() => expect(deps.print).toHaveBeenCalledWith(FILE_BASE));
    expect(deps.toast.success).not.toHaveBeenCalled();
  });

  it('khóa cả 3 mục kèm mô tả khi không có dữ liệu', async () => {
    const user = userEvent.setup();
    const deps = renderMenu({ report: { ...REPORT, summary: { decls: 0 } }, staffList: [] });

    await user.click(screen.getByRole('button', { name: /xuất báo cáo/i }));
    const items = await screen.findAllByRole('menuitem');
    expect(items).toHaveLength(3);
    for (const item of items) {
      expect(item).toHaveAttribute('aria-disabled', 'true');
      expect(item).toHaveTextContent('Không có dữ liệu để xuất');
    }
    await user.click(items[0]);
    expect(deps.downloadXlsx).not.toHaveBeenCalled();
  });

  it('lỗi khi xuất → toast lỗi tiếng Việt, nút mở lại được', async () => {
    const user = userEvent.setup();
    const deps = renderMenu({}, createDeps({ downloadXlsx: vi.fn(async () => { throw new Error('Hết dung lượng'); }) }));

    await choose(user, /Excel \(\.xlsx\)/);

    await waitFor(() =>
      expect(deps.toast.error).toHaveBeenCalledWith('Không thể xuất file Excel. Vui lòng thử lại.', {
        prefix: false,
        description: 'Hết dung lượng',
      }),
    );
    expect(deps.toast.success).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('button', { name: /xuất báo cáo/i })).not.toBeDisabled());
  });

  it('trong lúc xuất: nút bị khóa và có spinner motion-safe', async () => {
    const user = userEvent.setup();
    let finish: () => void = () => {};
    const deps = renderMenu({}, createDeps({ downloadXlsx: vi.fn(() => new Promise<void>((done) => { finish = done; })) }));

    await choose(user, /Excel \(\.xlsx\)/);

    const trigger = screen.getByRole('button', { name: /xuất báo cáo/i });
    await waitFor(() => expect(trigger).toBeDisabled());
    expect(trigger.querySelector('.motion-safe\\:animate-spin')).not.toBeNull();
    finish();
    await waitFor(() => expect(trigger).not.toBeDisabled());
    expect(deps.toast.success).toHaveBeenCalledTimes(1);
  });

  it('ẩn nút khi tài khoản không có quyền xuất', () => {
    renderMenu({ canExport: false });
    expect(screen.queryByRole('button', { name: /xuất báo cáo/i })).toBeNull();
  });

  it('ReportViewer không còn handler console.log cho nút xuất', () => {
    const source = readFileSync(resolve(__dirname, '../src/components/ReportViewer.tsx'), 'utf8');
    expect(source).not.toMatch(/console\.log/);
    expect(source).toContain('<ReportViewerExportMenu');
  });
});
