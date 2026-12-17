import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ImportApiError } from '@/components/importWorkspace/importApiErrors';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';
import type { CoCodeCatalog, CoCodeConfig } from '@/components/importWorkspace/importWorkspaceTypes';
import { CoCodeConfigForm } from '@/components/importWorkspace/settings/CoCodeConfigForm';

vi.mock('@/shared/toast', () => ({ toast: { success: vi.fn() } }));

const baseConfig: CoCodeConfig = {
  version: 1,
  whitelist: [],
  blacklist: ['B01', 'B02', 'B03', 'B30'],
  updatedAt: null,
  updatedBy: null,
};

const baseCatalog: CoCodeCatalog = {
  range: { from: '2026-01-01', to: '2026-12-17' },
  codes: [
    { code: 'B01', lineCount: 74644, declarationCount: 8135 },
    { code: 'B30', lineCount: 65481, declarationCount: 6372 },
    { code: 'B05', lineCount: 11374, declarationCount: 1563 },
  ],
  noCodeLineCount: 141501,
  totalLineCount: 293000,
  fetchedAt: '2026-12-17T10:00:00.000Z',
};

function setup(options: {
  config?: CoCodeConfig;
  catalog?: CoCodeCatalog | Error;
  save?: ReturnType<typeof vi.fn>;
  onDirtyChange?: (dirty: boolean) => void;
} = {}) {
  const config = options.config ?? baseConfig;
  const save =
    options.save ??
    vi.fn(async (c: { whitelist: string[]; blacklist: string[] }) => ({ ...config, ...c }));
  const readCoCodeCatalog = vi.fn(async () => {
    if (options.catalog instanceof Error) throw options.catalog;
    return options.catalog ?? baseCatalog;
  });
  const api = {
    readCoCodes: vi.fn().mockResolvedValue(config),
    saveCoCodes: save,
    readCoCodeCatalog,
  };
  const view = render(<CoCodeConfigForm api={api} onDirtyChange={options.onDirtyChange} />);
  return { api, save, readCoCodeCatalog, ...view };
}

describe('CoCodeConfigForm (Lô F)', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it('D4 + §6.2: câu gợi ý bỏ phần nhập từng dòng và giữ nguyên phần áp dụng', async () => {
    setup();
    const hint = await screen.findByText(
      'Thay đổi áp dụng cho tờ khai lấy về từ lúc lưu. Với tờ khai đã có, đồng bộ lại khoảng ngày đó sẽ cập nhật số dòng C/O mới, nhưng tờ đang có C/O sẽ không bị đưa về 0.',
    );
    expect(hint).toBeTruthy();
    expect(hint.textContent).not.toContain('Mỗi dòng một mã');
    expect(IMPORT_COPY.settings.coCodes.hint).toBe(
      'Thay đổi áp dụng cho tờ khai lấy về từ lúc lưu. Với tờ khai đã có, đồng bộ lại khoảng ngày đó sẽ cập nhật số dòng C/O mới, nhưng tờ đang có C/O sẽ không bị đưa về 0.',
    );
  });

  it('F1 & F10: chế độ loại trừ hiện 3 hàng theo thứ tự catalog, hàng không có mã, caption ẩn và aria-label công tắc', async () => {
    setup();
    const table = await screen.findByRole('table', { name: 'Mã biểu thuế và cách tính C/O' });
    expect(screen.getByText('Chế độ loại trừ: mã bắt đầu bằng B mới xuất hiện sau này sẽ tự được tính là C/O.')).toBeTruthy();
    expect(screen.getByText(/Số liệu lấy từ ECUS 12 tháng gần nhất \(01\/01\/2026 – 17\/12\/2026\)\./)).toBeTruthy();

    const rows = within(table).getAllByRole('row');
    // header + 3 mã catalog + 1 mã B02 không có trong catalog + 1 mã B03 không có trong catalog + 1 hàng cuối không có mã
    expect(rows[1]).toHaveTextContent('B01');
    expect(rows[1]).toHaveTextContent('74.644');
    expect(rows[1]).toHaveTextContent('8.135');
    expect(rows[2]).toHaveTextContent('B30');
    expect(rows[3]).toHaveTextContent('B05');

    const swB01 = screen.getByRole('switch', { name: 'Tính mã B01 là C/O' });
    const swB30 = screen.getByRole('switch', { name: 'Tính mã B30 là C/O' });
    const swB05 = screen.getByRole('switch', { name: 'Tính mã B05 là C/O' });
    expect(swB01).toHaveAttribute('aria-checked', 'false');
    expect(swB30).toHaveAttribute('aria-checked', 'false');
    expect(swB05).toHaveAttribute('aria-checked', 'true');

    const lastRow = rows[rows.length - 1];
    expect(lastRow).toHaveTextContent('Dòng không có mã biểu thuế');
    expect(lastRow).toHaveTextContent('141.501');
    expect(lastRow).toHaveTextContent('Không tính');
  });

  it('F2: dòng tổng live hiển thị đúng số dòng đang tính C/O', async () => {
    setup();
    await screen.findByRole('table', { name: 'Mã biểu thuế và cách tính C/O' });
    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('Theo lựa chọn hiện tại: 11.374 / 293.000 dòng hàng được tính là C/O.');
  });

  it('F3: bật B30 cập nhật dòng tổng thành 76.855 / 293.000 và đánh dấu form bẩn', async () => {
    const user = userEvent.setup();
    const onDirtyChange = vi.fn();
    setup({ onDirtyChange });
    const swB30 = await screen.findByRole('switch', { name: 'Tính mã B30 là C/O' });
    const saveBtn = screen.getByRole('button', { name: 'Lưu cấu hình' });
    expect(saveBtn).toBeDisabled();

    await user.click(swB30);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Theo lựa chọn hiện tại: 76.855 / 293.000 dòng hàng được tính là C/O.',
    );
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    expect(saveBtn).toBeEnabled();
  });

  it('F4: tắt B05 rồi lưu giữ cả B02/B03 không có trong catalog và sắp tăng dần', async () => {
    const user = userEvent.setup();
    const onDirtyChange = vi.fn();
    const { save } = setup({ onDirtyChange });
    const swB05 = await screen.findByRole('switch', { name: 'Tính mã B05 là C/O' });
    await user.click(swB05);
    await user.click(screen.getByRole('button', { name: 'Lưu cấu hình' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenCalledWith({
      whitelist: [],
      blacklist: ['B01', 'B02', 'B03', 'B05', 'B30'],
    });
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(false));
  });

  it('F5: mã B02 trong blacklist không có trong catalog hiện dấu gạch ngang và ghi chú 12 tháng', async () => {
    setup();
    const swB02 = await screen.findByRole('switch', { name: 'Tính mã B02 là C/O' });
    const row = swB02.closest('tr')!;
    expect(row).toHaveTextContent('B02');
    expect(row).toHaveTextContent('Không thấy trong 12 tháng gần nhất');
    expect(row).toHaveTextContent('—');
  });

  it('F6: mã C12 không bắt đầu bằng B ở chế độ loại trừ bị tắt, vô hiệu và có ghi chú', async () => {
    setup({
      catalog: {
        ...baseCatalog,
        codes: [...baseCatalog.codes, { code: 'C12', lineCount: 100, declarationCount: 10 }],
      },
    });
    const swC12 = await screen.findByRole('switch', { name: 'Tính mã C12 là C/O' });
    expect(swC12).toBeDisabled();
    expect(swC12).toHaveAttribute('aria-checked', 'false');
    expect(swC12.closest('tr')).toHaveTextContent('Chỉ mã bắt đầu bằng B mới được tính ở chế độ loại trừ');
  });

  it('F7: chế độ chỉ định chỉ bật mã trong whitelist, bật thêm B18 rồi lưu giữ nguyên blacklist', async () => {
    const user = userEvent.setup();
    const { save } = setup({
      config: { ...baseConfig, whitelist: ['B05'], blacklist: ['B01'] },
      catalog: {
        ...baseCatalog,
        codes: [
          ...baseCatalog.codes,
          { code: 'B18', lineCount: 3602, declarationCount: 400 },
        ],
      },
    });
    expect(
      await screen.findByText('Chế độ chỉ định: chỉ các mã đang bật được tính là C/O; mã mới xuất hiện sẽ không được tính.'),
    ).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Tính mã B05 là C/O' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: 'Tính mã B01 là C/O' })).toHaveAttribute('aria-checked', 'false');
    const swB18 = screen.getByRole('switch', { name: 'Tính mã B18 là C/O' });
    expect(swB18).toHaveAttribute('aria-checked', 'false');

    await user.click(swB18);
    await user.click(screen.getByRole('button', { name: 'Lưu cấu hình' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save).toHaveBeenCalledWith({
      whitelist: ['B05', 'B18'],
      blacklist: ['B01'],
    });
  });

  it('F8: catalog lỗi ecus_unavailable hiện cảnh báo đúng câu §6.2 mục 7, bảng hiện mã từ cấu hình và vẫn lưu được', async () => {
    const user = userEvent.setup();
    const { save } = setup({
      config: { ...baseConfig, whitelist: [], blacklist: ['B01', 'B02'] },
      catalog: new ImportApiError(502, 'ecus_unavailable', 'Login failed'),
    });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Không lấy được số liệu từ ECUS: Login failed. Vẫn có thể bật/tắt các mã đã lưu.');

    const swB01 = screen.getByRole('switch', { name: 'Tính mã B01 là C/O' });
    expect(swB01.closest('tr')).toHaveTextContent('—');
    await user.click(swB01);
    await user.click(screen.getByRole('button', { name: 'Lưu cấu hình' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ whitelist: [], blacklist: ['B02'] }));
  });

  it('F9: bấm Tải lại số liệu gọi readCoCodeCatalog({ months: 12, refresh: true })', async () => {
    const user = userEvent.setup();
    const { readCoCodeCatalog } = setup();
    const btn = await screen.findByRole('button', { name: 'Tải lại số liệu' });
    expect(readCoCodeCatalog).toHaveBeenCalledWith({ months: 12 });

    await user.click(btn);
    await waitFor(() => expect(readCoCodeCatalog).toHaveBeenCalledWith({ months: 12, refresh: true }));
  });

  it('đang tải catalog hiện dòng Đang tải số liệu từ ECUS… và Hoàn tác thay đổi khôi phục trạng thái', async () => {
    const user = userEvent.setup();
    let resolveCatalog!: (v: CoCodeCatalog) => void;
    const api = {
      readCoCodes: vi.fn().mockResolvedValue(baseConfig),
      saveCoCodes: vi.fn(),
      readCoCodeCatalog: vi.fn(
        () =>
          new Promise<CoCodeCatalog>((resolve) => {
            resolveCatalog = resolve;
          }),
      ),
    };
    render(<CoCodeConfigForm api={api} />);
    expect(await screen.findByText('Đang tải số liệu từ ECUS…')).toBeTruthy();

    resolveCatalog(baseCatalog);
    const swB30 = await screen.findByRole('switch', { name: 'Tính mã B30 là C/O' });
    expect(swB30).toHaveAttribute('aria-checked', 'false');

    await user.click(swB30);
    expect(swB30).toHaveAttribute('aria-checked', 'true');

    await user.click(screen.getByRole('button', { name: 'Hoàn tác thay đổi' }));
    expect(swB30).toHaveAttribute('aria-checked', 'false');
  });
});
