import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { toHaveNoViolations } from 'vitest-axe/matchers';
import { ImportReviewStep } from '@/components/importWorkspace/importWizard/ImportReviewStep';
import { ImportPreviewTable } from '@/components/importWorkspace/importWizard/ImportPreviewTable';
import { buildIssuesFileName } from '@/components/importWorkspace/importWizard/importIssuesFileName';
import type { ReviewFilter } from '@/components/importWorkspace/importWizard/importWizardMachine';
import { buildIssuesCsv } from '@/components/importWorkspace/importWorkspaceFormat';
import type {
  ImportPreview,
  ImportPreviewRow,
  ImportRowAction,
} from '@/components/importWorkspace/importWorkspaceTypes';

expect.extend({ toHaveNoViolations });
afterEach(cleanup);

function makeRow(i: number, action: ImportRowAction): ImportPreviewRow {
  return {
    key: `k${i}`,
    so_tk: `${1000 + i}`,
    nhanh: '1',
    date: '2026-05-01',
    mst: '0100000000',
    cong_ty: `Cty ${i}`,
    status: action === 'insert' ? 'new' : 'existing',
    locked: action === 'locked',
    changedFields: action === 'update' ? ['nhan_vien', 'team', 'agency', 'licenses'] : [],
    action,
  };
}

function makePreview(over: Partial<ImportPreview> = {}): ImportPreview {
  const rows = [makeRow(1, 'insert'), makeRow(2, 'update'), makeRow(3, 'unchanged'), makeRow(4, 'locked')];
  return {
    source: 'file',
    summary: { received: 4, toInsert: 1, toUpdate: 1, unchanged: 1, reviewLocked: 1, invalid: 0, filteredByTaxCode: 0, unassigned: 0, newTaxCodes: 0 },
    rows,
    rowsTruncated: false,
    limited: false,
    issues: [],
    issuesTruncated: false,
    fetched: 4,
    range: { from: '2026-05-01', to: '2026-05-31' },
    previewHash: 'h',
    ...over,
  };
}

function Harness({ preview, onContinue }: { preview: ImportPreview; onContinue?: () => void }) {
  const [filter, setFilter] = useState<ReviewFilter>('all');
  return (
    <ImportReviewStep
      preview={preview}
      filter={filter}
      onFilterChange={setFilter}
      headingRef={createRef<HTMLHeadingElement>()}
      onContinue={onContinue}
    />
  );
}

describe('ImportReviewStep', () => {
  it('hiện 6 thẻ số liệu đúng số và meta lọc MST', () => {
    const preview = makePreview({
      summary: { received: 10, toInsert: 3, toUpdate: 2, unchanged: 1, reviewLocked: 1, invalid: 3, filteredByTaxCode: 7, unassigned: 0, newTaxCodes: 0 },
    });
    const { container } = render(<Harness preview={preview} />);
    const values = Array.from(container.querySelectorAll('dd')).map((n) => n.textContent);
    expect(values).toEqual(['10', '3', '2', '1', '1', '3']);
    expect(screen.getByText('7 dòng bị lọc theo danh sách MST.')).toBeTruthy();
    expect(container.querySelector('dl')?.className).toContain('lg:grid-cols-6');
  });

  it('lọc đổi bảng và bảng rỗng sau lọc hiện filterEmpty', () => {
    const preview = makePreview({
      rows: [makeRow(1, 'insert')],
      summary: { received: 1, toInsert: 1, toUpdate: 0, unchanged: 0, reviewLocked: 0, invalid: 0, filteredByTaxCode: 0, unassigned: 0, newTaxCodes: 0 },
    });
    render(<Harness preview={preview} />);
    expect(screen.getAllByRole('row')).toHaveLength(2);
    fireEvent.click(screen.getByRole('radio', { name: /^Cập nhật/ }));
    expect(screen.getByText('Không có dòng nào ở trạng thái này.')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /^Thêm mới/ }));
    expect(screen.getAllByRole('row')).toHaveLength(2);
  });

  it('bảng có caption, th scope=col, cột Loại hình ẩn dưới xl, trường thay đổi tối đa 3 + n', () => {
    const { container } = render(<Harness preview={makePreview()} />);
    expect(container.querySelector('caption')?.className).toContain('sr-only');
    const heads = container.querySelectorAll('th');
    heads.forEach((th) => expect(th.getAttribute('scope')).toBe('col'));
    expect(screen.getByText('Loại hình').className).toContain('xl:table-cell');
    expect(container.querySelector('.overflow-x-auto')).toBeTruthy();
    expect(screen.getByText('Nhân viên, Tổ đội, Đại lý HQ, +1')).toBeTruthy();
  });

  it('hiển thị bên thuê sẽ lưu, phân biệt tờ chờ xác nhận với tờ trực tiếp', () => {
    render(<ImportPreviewTable filter="all" rows={[
      { ...makeRow(1, 'insert'), agency: 'FCL', payerState: 'agency' },
      { ...makeRow(2, 'insert'), agency: '', payerState: 'pending' },
      { ...makeRow(3, 'insert'), agency: '', payerState: 'direct' },
    ]} />);
    expect(screen.getByRole('columnheader', { name: 'Bên thuê' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'FCL' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'Chờ xác nhận' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'Trực tiếp' })).toBeTruthy();
  });

  it('cảnh báo rowsTruncated và limited', () => {
    render(<Harness preview={makePreview({ rowsTruncated: true, limited: true })} />);
    expect(
      screen.getByText('Đang hiển thị 4/4 dòng, chia đều theo trạng thái. Số liệu tổng tính trên toàn bộ dữ liệu.'),
    ).toBeTruthy();
    expect(screen.getByText(/ECUS trả về kết quả bị giới hạn/)).toBeTruthy();
  });

  it('H1: lọc Không đổi đủ 56/56 dòng (chia đều) → hiện 56 dòng phân trang và không hiện dòng cắt bớt theo trạng thái', () => {
    const unchangedRows = Array.from({ length: 56 }, (_, i) => makeRow(i + 1, 'unchanged'));
    const preview = makePreview({
      rows: [makeRow(999, 'insert'), ...unchangedRows],
      rowsTruncated: true,
      rowsByAction: { insert: 1, update: 0, unchanged: 56, locked: 0 },
      summary: {
        received: 2500,
        toInsert: 2444,
        toUpdate: 0,
        unchanged: 56,
        reviewLocked: 0,
        invalid: 0,
        filteredByTaxCode: 0,
        unassigned: 0,
        newTaxCodes: 0,
      },
    });
    render(<Harness preview={preview} />);
    fireEvent.click(screen.getByRole('radio', { name: /^Không đổi/ }));
    expect(screen.getAllByRole('row')).toHaveLength(51);
    expect(screen.getByText('Trang 1/2')).toBeTruthy();
    expect(screen.queryByText(/dòng ở trạng thái này/)).toBeNull();
  });

  it('H2: lọc Thêm mới có 1.577/2.165 dòng → hiện dòng thông báo số lượng ở trạng thái này', () => {
    const insertRows = Array.from({ length: 1577 }, (_, i) => makeRow(i + 1, 'insert'));
    const preview = makePreview({
      rows: insertRows,
      rowsTruncated: true,
      rowsByAction: { insert: 1577, update: 0, unchanged: 0, locked: 0 },
      summary: {
        received: 2165,
        toInsert: 2165,
        toUpdate: 0,
        unchanged: 0,
        reviewLocked: 0,
        invalid: 0,
        filteredByTaxCode: 0,
        unassigned: 0,
        newTaxCodes: 0,
      },
    });
    render(<Harness preview={preview} />);
    expect(screen.queryByText(/dòng ở trạng thái này/)).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /^Thêm mới/ }));
    const note = screen.getByText(
      'Đang hiển thị 1.577/2.165 dòng ở trạng thái này. Số liệu tổng tính trên toàn bộ dữ liệu.',
    );
    expect(note.tagName).toBe('P');
    expect(note.className).toContain('text-ds-text-secondary');
  });

  it('không cắt bớt (rowsTruncated false) nhưng số đếm lớn hơn số dòng (bản cũ bị thay thế trong cùng lô) → không hiện dòng thông báo', () => {
    const preview = makePreview({
      rows: Array.from({ length: 128 }, (_, i) => makeRow(i + 1, 'unchanged')),
      rowsTruncated: false,
      rowsByAction: { insert: 0, update: 0, unchanged: 128, locked: 0 },
      summary: {
        received: 130,
        toInsert: 0,
        toUpdate: 0,
        unchanged: 130,
        reviewLocked: 0,
        invalid: 0,
        filteredByTaxCode: 0,
        unassigned: 0,
        newTaxCodes: 0,
      },
    });
    render(<Harness preview={preview} />);
    fireEvent.click(screen.getByRole('radio', { name: /^Không đổi/ }));
    expect(screen.queryByText(/dòng ở trạng thái này/)).toBeNull();
  });

  it('không có cảnh báo khi dữ liệu đầy đủ', () => {
    render(<Harness preview={makePreview()} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('0 hàng thêm/cập nhật: nút Tiếp tục disabled và aria-describedby trỏ tới đoạn giải thích', () => {
    const onContinue = vi.fn();
    const preview = makePreview({
      summary: { received: 1, toInsert: 0, toUpdate: 0, unchanged: 1, reviewLocked: 0, invalid: 0, filteredByTaxCode: 0, unassigned: 0, newTaxCodes: 0 },
    });
    render(<Harness preview={preview} onContinue={onContinue} />);
    const btn = screen.getByRole('button', { name: 'Tiếp tục' }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    const target = document.getElementById(btn.getAttribute('aria-describedby') ?? '');
    expect(target?.textContent).toContain('Không có tờ khai nào cần thêm mới');
    fireEvent.click(btn);
    expect(onContinue).not.toHaveBeenCalled();
  });

  it('có việc để làm: nút Tiếp tục bật và gọi onContinue', () => {
    const onContinue = vi.fn();
    render(<Harness preview={makePreview()} onContinue={onContinue} />);
    const btn = screen.getByRole('button', { name: 'Tiếp tục' }) as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    expect(btn.hasAttribute('aria-describedby')).toBe(false);
    fireEvent.click(btn);
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});

describe('ImportIssuesList', () => {
  const issues = Array.from({ length: 7 }, (_, i) => ({
    rowNumber: i + 2,
    code: 'invalid_date' as const,
    message: `Lỗi, số "${i}"`,
  }));

  it('liệt kê tối đa 5 lỗi, báo cắt bớt và tải CSV có BOM', () => {
    const createObjectURL = vi.fn(() => 'blob:x');
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const summary = { received: 9, toInsert: 2, toUpdate: 0, unchanged: 0, reviewLocked: 0, invalid: 7, filteredByTaxCode: 0, unassigned: 0, newTaxCodes: 0 };
    render(<Harness preview={makePreview({ issues, issuesTruncated: true, summary })} />);
    expect(screen.getByText('7 dòng lỗi sẽ bị bỏ qua')).toBeTruthy();
    const alert = screen.getByRole('alert');
    expect(within(alert).getAllByRole('listitem')).toHaveLength(6);
    expect(screen.getByText('Chỉ liệt kê 5 lỗi đầu tiên.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Tải danh sách dòng lỗi' }));
    expect(click).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it('CSV có BOM, đúng cột và escape dấu phẩy/ngoặc kép', () => {
    const csv = buildIssuesCsv(issues.slice(0, 1));
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('Dòng,Mã lỗi,Mô tả');
    expect(csv).toContain('2,invalid_date,"Lỗi, số ""0"""');
  });

  it('tên file theo mẫu loi-nhap-yyyyMMdd-HHmm.csv', () => {
    expect(buildIssuesFileName(new Date(2026, 4, 9, 7, 5))).toBe('loi-nhap-20260509-0705.csv');
  });
});

describe('ImportIssuesList tách Dòng lỗi và Cảnh báo (Req 9.4, 9.5, 9.7)', () => {
  const NORMALIZED = 'Số tờ khai "105 123 456 780" đã được chuyển thành 105123456780.';
  const WARNINGS_TITLE = '3 dòng có cảnh báo, vẫn được nhập';
  // Không có `severity` → coi là lỗi dòng (job cũ).
  const errors = [2, 3].map((rowNumber) => ({
    rowNumber, code: 'invalid_so_tk' as const, message: `Số tờ khai dòng ${rowNumber} không hợp lệ.`,
  }));
  const warnings = [4, 5, 6].map((rowNumber) => ({
    rowNumber, code: 'so_tk_normalized' as const, severity: 'warning' as const, message: NORMALIZED,
  }));
  const summary = (over: Partial<ImportPreview['summary']> = {}) => ({
    received: 6, toInsert: 4, toUpdate: 0, unchanged: 0, reviewLocked: 0, invalid: 2, filteredByTaxCode: 0, unassigned: 0, newTaxCodes: 0, warnings: 3, ...over,
  });

  it('hai mục có heading riêng; chỉ mục lỗi là alert; axe không vi phạm', async () => {
    const { container } = render(<Harness preview={makePreview({ issues: [...errors, ...warnings], summary: summary() })} />);
    expect(screen.getByRole('heading', { name: '2 dòng lỗi sẽ bị bỏ qua' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: WARNINGS_TITLE })).toBeTruthy();
    const alerts = screen.getAllByRole('alert');
    expect(alerts).toHaveLength(1);
    expect(within(alerts[0]).getAllByRole('listitem')).toHaveLength(2);
    expect(alerts[0].textContent).not.toContain('đã được chuyển thành');
    expect(alerts[0].className).toContain('text-ds-destructive');
    const region = screen.getByRole('region', { name: WARNINGS_TITLE });
    expect(within(region).getAllByRole('listitem')).toHaveLength(3);
    expect(within(region).getByText(`Dòng 4: ${NORMALIZED}`)).toBeTruthy();
    expect(region.className).toContain('text-ds-warning-text');
    const off = { enabled: false };
    const results = await axe(container, {
      rules: { region: off, 'page-has-heading-one': off, 'landmark-one-main': off, 'color-contrast': off },
    });
    expect(results).toHaveNoViolations();
  });

  it('chỉ có cảnh báo: không hiện mục lỗi và không chặn nút Tiếp tục', () => {
    render(<Harness preview={makePreview({ issues: warnings, summary: summary({ invalid: 0, toInsert: 1 }) })} />);
    expect(screen.queryByText(/dòng lỗi sẽ bị bỏ qua/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(WARNINGS_TITLE)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Tiếp tục' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('nút "Tải danh sách cảnh báo" tải file canh-bao-nhap-*.csv', () => {
    const createObjectURL = vi.fn(() => 'blob:w');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const names: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    render(<Harness preview={makePreview({ issues: [...errors, ...warnings], summary: summary() })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tải danh sách cảnh báo' }));
    expect(names).toHaveLength(1);
    expect(names[0].startsWith('canh-bao-nhap-')).toBe(true);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it('tên file cảnh báo theo mẫu canh-bao-nhap-yyyyMMdd-HHmm.csv', () => {
    expect(buildIssuesFileName(new Date(2026, 4, 9, 7, 5), 'canh-bao-nhap')).toBe('canh-bao-nhap-20260509-0705.csv');
  });
});

describe('ImportPreviewTable phân trang', () => {
  it('50 dòng/trang và chuyển trang', () => {
    const rows = Array.from({ length: 120 }, (_, i) => makeRow(i, 'insert'));
    render(<ImportPreviewTable rows={rows} filter="all" />);
    expect(screen.getAllByRole('row')).toHaveLength(51);
    expect(screen.getByText('Trang 1/3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Trang sau/ }));
    expect(screen.getByText('Trang 2/3')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Trang sau/ }));
    expect(screen.getAllByRole('row')).toHaveLength(21);
    expect((screen.getByRole('button', { name: /Trang sau/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('không cảnh báo trùng key khi file có hai dòng cùng khóa', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const dup = makeRow(1, 'insert');
    render(<ImportPreviewTable rows={[dup, { ...dup }]} filter="all" />);
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(spy.mock.calls.some((c) => String(c[0]).includes('same key'))).toBe(false);
    spy.mockRestore();
  });
});

describe('ImportPreviewTable cột Trường thay đổi', () => {
  const SERVER_KEYS = [
    'declaration_id', 'id', 'key', 'so_tk', 'so_tk_full', 'nhanh', 'date', 'mst', 'cong_ty', 'loai_hinh',
    'num_items', 'licenses', 'nhan_vien', 'team', 'agency', 'licenseCodes', 'co_codes', 'co_line_count',
  ];

  it('hàng Thêm mới hiện "Tờ khai mới" thay vì liệt kê trường', () => {
    const row = { ...makeRow(1, 'insert'), changedFields: SERVER_KEYS };
    render(<ImportPreviewTable rows={[row]} filter="all" />);
    expect(screen.getByText('Tờ khai mới')).toBeTruthy();
    expect(screen.queryByText(/Trường khác/)).toBeNull();
  });

  it('hàng Cập nhật dùng nhãn tiếng Việt cho key thật của server, không rơi về "Trường khác"', () => {
    const row = { ...makeRow(2, 'update'), changedFields: ['staff_name_snapshot', 'nhan_vien', 'license_count', 'licenses', 'dai_ly'] };
    render(<ImportPreviewTable rows={[row]} filter="all" />);
    expect(screen.getByText('Nhân viên, Số GP, Đại lý HQ')).toBeTruthy();
  });
});
