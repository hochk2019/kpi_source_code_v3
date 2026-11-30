import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';

import userEvent from '@testing-library/user-event';



vi.mock('xlsx', () => {

  const row = {

    'Số tờ khai': 'TK-E2E-001',

    'Ngày': '15/08/2025',

    'MST': '0101234567',

    'Công ty': 'Công ty E2E',

    'Loại hình': 'A11',

    'Mục hàng': '5',

  };

  const read = vi.fn(() => ({ SheetNames: ['Sheet1'], Sheets: { Sheet1: {} } }));

  const sheet_to_json = vi.fn(() => [row]);

  return {

    __esModule: true,

    read,

    // Parser đọc `xlsx.SSF` (normalizeWorkbookCellText); mock vitest ném lỗi khi truy cập export không khai báo.
    SSF: {},

    utils: { sheet_to_json },

  };

});



import * as XLSX from 'xlsx';



import App from '@/App.tsx';
import { AppDialogProvider } from '@/hooks/useAppDialog.tsx';
import { logout } from '@/auth/localAuth.js';

import { installMockApi } from './helpers/mockApi.js';

import { clearStorageCache, setItem } from '@/lib/storageClient.js';



function createWorkbookFile() {

  return new File(['dummy'], 'import-e2e.xlsx', {

    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',

  });

}



class MockFileReader {

  constructor() {

    this.result = null;

    this.onload = null;

  }



  async readAsArrayBuffer() {

    this.result = new ArrayBuffer(8);

    if (typeof this.onload === 'function') {

      this.onload({ target: this });

    }

  }

}



function ensureTestGlobals() {

  if (!globalThis.ResizeObserver) {

    vi.stubGlobal('ResizeObserver', class {

      observe() {}

      unobserve() {}

      disconnect() {}

    });

  }

}



describe('Luồng đăng nhập và import thực tế', () => {

  let alertMock;

  let confirmMock;

  let fetchMock;



  beforeEach(async () => {

    await logout();
    clearStorageCache();

    fetchMock = installMockApi();

    vi.stubGlobal('FileReader', MockFileReader);

    alertMock = vi.fn();

    confirmMock = vi.fn(() => true);

    vi.stubGlobal('alert', alertMock);

    vi.stubGlobal('confirm', confirmMock);

    ensureTestGlobals();

    XLSX.read.mockClear();

    XLSX.utils.sheet_to_json.mockClear();

  });



  afterEach(() => {

    cleanup();
    window.history.replaceState(null, '', '/');

    vi.unstubAllGlobals();

  });



  it('cho phép quản trị viên đăng nhập và chọn file Excel mẫu ở wizard nhập liệu', async () => {

    const user = userEvent.setup();

    render(<AppDialogProvider><App /></AppDialogProvider>);



    await user.click(await screen.findByRole('button', { name: /^đăng nhập$/i }));

    await user.type(await screen.findByPlaceholderText('admin'), 'admin');

    await user.type(await screen.findByPlaceholderText(/•/), 'admin123');

    await user.click(screen.getAllByRole('button', { name: /^đăng nhập$/i }).at(-1));



    await waitFor(() => expect(screen.queryByRole('button', { name: /^đăng nhập$/i })).not.toBeInTheDocument());



    const importTab = await screen.findByRole('tab', { name: /Tờ khai/i }, { timeout: 5000 });

    await user.click(importTab);

    await user.click(await screen.findByRole('tab', { name: /Tờ khai/i }));



    // Giao diện mới: tab "Nhập dữ liệu" có wizard; luồng kiểm tra/ghi được phủ ở tests/importWizard.flow.test.tsx.
    await user.click(await screen.findByRole('tab', { name: /^Nhập dữ liệu$/ }, { timeout: 15000 }));

    const file = createWorkbookFile();
    await waitFor(() => expect(document.querySelector('#import-file-input')).not.toBeNull(), { timeout: 15000 });
    const input = document.querySelector('#import-file-input');
    await user.upload(input, file);

    expect(await screen.findByText(/import-e2e\.xlsx/, undefined, { timeout: 15000 })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalled();
  }, 30000);

  it('khóa tờ khai đã rà soát đối với tài khoản nhân viên', async () => {

    // Seed vào mock server (PUT shared-sync); saveDeclRows đã bị chặn (W12).
    // Cờ reviewed vẫn còn trong dữ liệu lịch sử: hàng đã rà soát bị khóa với nhân viên,
    // hàng chưa rà soát vẫn sửa được. UI không còn nút đánh dấu/bỏ đánh dấu rà soát.
    await setItem('decl_rows_v1', JSON.stringify([
        {
          so_tk: '00000007001',
          so_tk_full: 'TK-LOCK-001',
          nhanh: '',
          date: '2025-08-15',
          raw_date: '15/08/2025',
          mst: '0107777333',
          cong_ty: 'Công ty Khoá Rà Soát',
          loai_hinh: 'A11',
          nhan_vien: 'Nhân viên',
          team: 'Team 1',
          reviewed: true,
          reviewed_by: 'truongnhom',
          reviewed_at: '2025-08-16T09:00:00.000Z',
        },
        {
          so_tk: '00000007002',
          so_tk_full: 'TK-OPEN-002',
          nhanh: '',
          date: '2025-08-15',
          raw_date: '15/08/2025',
          mst: '0107777333',
          cong_ty: 'Công ty Chưa Rà Soát',
          loai_hinh: 'A11',
          nhan_vien: 'Nhân viên',
          team: 'Team 1',
        },
      ]));

    const user = userEvent.setup();

    render(<AppDialogProvider><App /></AppDialogProvider>);

    await user.click(await screen.findByRole('button', { name: /^đăng nhập$/i }));
    await user.type(await screen.findByPlaceholderText('admin'), 'nhanvien');
    await user.type(await screen.findByPlaceholderText(/•/), '12345678');
    await user.click(screen.getAllByRole('button', { name: /^đăng nhập$/i }).at(-1));

    await waitFor(() => expect(screen.queryByRole('button', { name: /^đăng nhập$/i })).not.toBeInTheDocument());

    const importTabs = await screen.findAllByRole('tab', { name: /Tờ khai/i }, { timeout: 5000 });
    await user.click(importTabs[0]);

    await waitFor(() => expect(screen.getAllByText('TK-LOCK-001').length).toBeGreaterThan(0));

    // Hàng đã rà soát bị khóa ngay từ đầu: checkbox khoá, không có nút Đánh dấu xóa.
    const lockedRow = screen.getAllByText('TK-LOCK-001')[0].closest('tr');
    expect(lockedRow).not.toBeNull();
    const lockedScope = within(lockedRow);
    expect(lockedScope.getByText('Khóa rà soát')).toBeInTheDocument();
    expect(lockedScope.getByRole('checkbox')).toBeDisabled();
    expect(lockedScope.queryByRole('button', { name: 'Đánh dấu xóa' })).toBeNull();

    // Hàng chưa rà soát vẫn chỉnh sửa được như trước.
    const openRow = screen.getAllByText('TK-OPEN-002')[0].closest('tr');
    expect(openRow).not.toBeNull();
    const openScope = within(openRow);
    expect(openScope.getByRole('checkbox')).not.toBeDisabled();
    expect(openScope.getByRole('button', { name: 'Đánh dấu xóa' })).toBeEnabled();

    // Thanh thao tác hàng loạt không còn nút đánh dấu/bỏ đánh dấu rà soát.
    await user.click(openScope.getByRole('checkbox'));
    expect(screen.queryByRole('button', { name: 'Đánh dấu đã rà soát' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bỏ đánh dấu đã rà soát' })).not.toBeInTheDocument();
  });

});

