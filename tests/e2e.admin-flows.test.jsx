import { describe, it, beforeEach, afterEach, expect, vi } from 'vitest';

import { cleanup, render, screen, waitFor, within, fireEvent } from '@testing-library/react';

import userEvent from '@testing-library/user-event';

import React from 'react';



import MstPeriodsTab from '@/components/mst-periods/MstPeriodsTab.jsx';

import HQAgencyManager from '@/components/HQAgencyManager.tsx';

import ReportViewer from '@/components/ReportViewer.tsx';

import AccountManager from '@/components/AccountManager.tsx';
import { AppDialogProvider } from '@/hooks/useAppDialog.tsx';

import { clearStorageCache, getItem as sharedGetItem, setItem as sharedSetItem, updateCachedItem } from '@/lib/storageClient.js';

import { MST_KEY, MST_HISTORY_KEY, HQ_KEY, HQ_HISTORY_KEY, DECL_KEY, getMSTMap, getHQAgencies } from '@/lib/store.js';

import { seedSampleDeclarations } from '../packages/domain/src/sampleDeclarations.js';

import { installMockApi } from './helpers/mockApi.js';
import { createMstAssignmentsFakeServer } from './helpers/mstAssignmentsFakeServer.js';



vi.mock('@/lib/hqHistoryClient.js', () => ({

  fetchHQHistoryEntries: vi.fn(async () => ({ entries: [], total: 0, limit: 0 })),

  refreshHQHistoryCache: vi.fn(async () => []),

}));

// Mock Radix-based UI components to avoid composeRefs/Slot infinite loop in React 19 + JSDOM
// These mocks MUST be in the test file (not setupFiles) because vi.mock() is hoisted only in test files.

vi.mock('@/components/ui/button.tsx', () => ({
  Button: function MockButton({ children, onClick, onPointerDown, disabled, type, className, role, 'aria-label': ariaLabel, 'aria-expanded': ariaExpanded }) {
    return React.createElement('button', {
      onClick,
      onPointerDown,
      disabled,
      type: type || 'button',
      className,
      role,
      'aria-label': ariaLabel,
      'aria-expanded': ariaExpanded,
    }, children);
  },
  buttonVariants: () => '',
}));

vi.mock('@/components/ui/popover.tsx', () => ({
  Popover: function MockPopover({ children }) {
    return React.createElement('div', { 'data-testid': 'mock-popover' }, children);
  },
  PopoverTrigger: function MockPopoverTrigger({ children, asChild, onClick, onPointerDown }) {
    if (asChild && React.isValidElement(children)) {
      return React.cloneElement(children, {
        onClick: children.props.onClick || onClick,
        onPointerDown: children.props.onPointerDown || onPointerDown,
      });
    }
    return React.createElement('div', { 'data-testid': 'mock-popover-trigger', onClick, onPointerDown }, children);
  },
  PopoverContent: function MockPopoverContent({ children }) {
    return React.createElement('div', { 'data-testid': 'mock-popover-content' }, children);
  },
  PopoverAnchor: function MockPopoverAnchor({ children }) {
    return React.createElement('div', null, children);
  },
}));

vi.mock('@/components/ui/command.tsx', () => ({
  Command: ({ children }) => React.createElement('div', { 'data-testid': 'mock-command' }, children),
  CommandInput: function MockCommandInput({ value, onValueChange, placeholder }) {
    return React.createElement('input', {
      'data-testid': 'mock-command-input',
      value: value || '',
      placeholder,
      onChange: (e) => onValueChange && onValueChange(e.target.value),
    });
  },
  CommandList: ({ children }) => React.createElement('div', { 'data-testid': 'mock-command-list' }, children),
  CommandEmpty: ({ children }) => React.createElement('div', { 'data-testid': 'mock-command-empty' }, children),
  CommandGroup: ({ children }) => React.createElement('div', { 'data-testid': 'mock-command-group' }, children),
  CommandItem: function MockCommandItem({ children, onSelect, value }) {
    return React.createElement('div', {
      'data-testid': 'mock-command-item',
      'data-value': value,
      onClick: () => onSelect && onSelect(value),
    }, children);
  },
  CommandSeparator: () => React.createElement('hr', null),
  CommandShortcut: ({ children }) => React.createElement('span', null, children),
  CommandDialog: ({ children, open }) => open ? React.createElement('div', null, children) : null,
}));

vi.mock('@/components/shared/StaffCombobox.tsx', () => ({
  default: function MockStaffCombobox({ value, onSelect, ariaLabel, searchPlaceholder, disabled, teams }) {
    const [open, setOpen] = React.useState(false);
    const [search, setSearch] = React.useState('');
    const displayValue = value || 'Chọn nhân viên';
    const searchTrimmed = search.trim();

    const allMembers = React.useMemo(() => {
      if (!teams || !Array.isArray(teams)) return [];
      const result = [];
      teams.forEach((team) => {
        const members = team.members || team.persons || [];
        members.forEach((m) => {
          result.push({ name: m.name || m, teamName: team.name || team });
        });
      });
      return result;
    }, [teams]);

    const filteredMembers = searchTrimmed
      ? allMembers.filter((m) => m.name.toLowerCase().includes(searchTrimmed.toLowerCase()))
      : allMembers;

    const showCustom = searchTrimmed && !allMembers.some((m) => m.name.toLowerCase() === searchTrimmed.toLowerCase());

    function handleToggle() {
      if (disabled) return;
      setOpen((v) => !v);
      setSearch('');
    }

    function handleSelectMember(name, teamName) {
      onSelect && onSelect({ staffName: name, teamName: teamName || '' });
      setOpen(false);
      setSearch('');
    }

    function handleCustom() {
      onSelect && onSelect({ staffName: searchTrimmed, teamName: '', isCustom: true });
      setOpen(false);
      setSearch('');
    }

    return React.createElement('div', { 'data-testid': 'mock-staff-combobox' },
      React.createElement('button', {
        type: 'button',
        role: 'combobox',
        'aria-label': ariaLabel || displayValue,
        'aria-expanded': open,
        disabled: !!disabled,
        // Only use onClick (not onPointerDown) to avoid double-toggle:
        // Test uses both fireEvent.pointerDown + fireEvent.click, both would call handleToggle
        // which would toggle open→closed→open, leaving closed. Use click only.
        onClick: handleToggle,
      }, displayValue),
      open ? React.createElement('div', { 'data-testid': 'mock-staff-combobox-popover' },
        React.createElement('input', {
          type: 'text',
          placeholder: searchPlaceholder || 'Tìm nhân viên',
          value: search,
          autoFocus: true,
          onChange: (e) => setSearch(e.target.value),
        }),
        showCustom ? React.createElement('div', {
          role: 'option',
          'data-testid': 'mock-custom-option',
          onClick: handleCustom,
        }, `Dùng giá trị "${searchTrimmed}"`) : null,
        ...filteredMembers.map((m, i) => React.createElement('div', {
          key: i,
          role: 'option',
          'data-testid': 'mock-member-option',
          onClick: () => handleSelectMember(m.name, m.teamName),
        }, m.name))
      ) : null
    );
  },
}));

const { mockAlert, mockConfirm, mstPeriodsApiMock } = vi.hoisted(() => ({
  mockAlert: vi.fn().mockResolvedValue(undefined),
  mockConfirm: vi.fn().mockResolvedValue(true),
  mstPeriodsApiMock: {
    getOverview: vi.fn(),
    getDetail: vi.fn(),
    previewReapply: vi.fn(),
    applyReapply: vi.fn(),
  },
}));

vi.mock('@/components/mst-periods/mstPeriodsApi.js', () => ({
  createMstPeriodsApi: () => mstPeriodsApiMock,
}));

vi.mock('@/hooks/useAppDialog', () => ({
  useAppDialog: () => ({
    alert: mockAlert,
    confirm: mockConfirm
  }),
  AppDialogProvider: ({ children }) => <>{children}</>
}));



function ensureTestGlobals() {

  if (!globalThis.ResizeObserver) {

    vi.stubGlobal('ResizeObserver', class {

      observe() {}

      unobserve() {}

      disconnect() {}

    });

  }

  if (typeof HTMLElement !== 'undefined' && !HTMLElement.prototype.scrollIntoView) {

    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {

      configurable: true,

      value() {},

    });

  }

  if (typeof Element !== 'undefined' && !Element.prototype.hasPointerCapture) {

    Object.defineProperty(Element.prototype, 'hasPointerCapture', {

      configurable: true,

      value() {
        return false;
      },

    });

  }

  if (typeof Element !== 'undefined' && !Element.prototype.setPointerCapture) {

    Object.defineProperty(Element.prototype, 'setPointerCapture', {

      configurable: true,

      value() {},

    });

  }

  if (typeof Element !== 'undefined' && !Element.prototype.releasePointerCapture) {

    Object.defineProperty(Element.prototype, 'releasePointerCapture', {

      configurable: true,

      value() {},

    });

  }

}



describe('Luồng quản trị – Gán MST', () => {

  const assignedPeriod = {
    effective_from: '2026-01-01',
    effective_to: '',
    person_import: 'Phương',
    person_export: 'Hạnh',
    team: 'Team 1',
  };
  const pendingPeriod = { effective_from: '', effective_to: '', person_import: '', person_export: '', team: '' };
  const makeItem = (mst, company, state, period, overrides = {}) => ({
    mst,
    company,
    state,
    missing: null,
    current: period,
    latest: period,
    periodCount: 1,
    origin: 'manual',
    lastChangedAt: null,
    lastChangedBy: null,
    agency: null,
    declarations: { total: 0, unassigned: 0, firstDate: null, lastDate: null },
    ...overrides,
  });
  const ASSIGNED_ITEM = makeItem('0101234567', 'Công ty Đã Gán', 'assigned', assignedPeriod);
  const PENDING_ITEM = makeItem('0202020202', 'Công ty Chờ Gán', 'pending', pendingPeriod, { origin: 'import' });
  const rowOf = (item) => ({
    mst: item.mst,
    company: item.company,
    person_import: item.current.person_import,
    person_export: item.current.person_export,
    team: item.current.team,
    effective_from: item.current.effective_from,
    effective_to: item.current.effective_to,
    status: item.state === 'assigned' ? 'Đã gán nhân viên' : 'Chưa gán nhân viên',
  });
  const makeOverview = (items) => ({
    items,
    counts: {
      total: items.length,
      assigned: items.filter((item) => item.state === 'assigned').length,
      partial: items.filter((item) => item.state === 'partial').length,
      pending: items.filter((item) => item.state === 'pending').length,
      expired: 0,
      conflict: 0,
    },
    unassignedDeclarations: 0,
    unknownTaxCodes: 0,
    today: '2026-11-28',
  });
  const NO_REAPPLY_PREVIEW = {
    total: 0,
    willChange: 0,
    unchanged: 0,
    skippedNoAssignee: 0,
    skippedReviewed: 0,
    skippedManual: 0,
    samples: [],
  };
  const renderTab = (props = {}) =>
    render(<AppDialogProvider><MstPeriodsTab canEdit currentUser={{ username: 'admin' }} {...props} /></AppDialogProvider>);
  const chooseStaff = async (user, dialog, label, name) => {
    await user.click(within(dialog).getByRole('combobox', { name: label }));
    await user.click(await within(dialog).findByRole('option', { name: new RegExp(name) }));
  };

  let alertMock;
  // đổi có chủ đích: v4-save-paths 8.22. Lưu gán MST đi qua API /api/v4/mst-assignments (máy chủ giả, lấy dữ liệu đang
  // lưu theo cache như khi chỉ có một trình duyệt làm việc), không còn PUT shared-sync.
  const mstServer = createMstAssignmentsFakeServer();
  let fetchSpy;



  beforeEach(() => {

    ensureTestGlobals();

    clearStorageCache();

    mstServer.reset([rowOf(ASSIGNED_ITEM)]);
    updateCachedItem(MST_KEY, mstServer.state.rows);

    updateCachedItem(MST_HISTORY_KEY, []);

    alertMock = vi.fn();

    vi.stubGlobal('alert', alertMock);
    mstPeriodsApiMock.getOverview.mockReset().mockResolvedValue(makeOverview([ASSIGNED_ITEM]));
    mstPeriodsApiMock.getDetail.mockReset().mockRejectedValue(new Error('Không có chi tiết trong test này'));
    mstPeriodsApiMock.previewReapply.mockReset().mockResolvedValue(structuredClone(NO_REAPPLY_PREVIEW));
    mstPeriodsApiMock.applyReapply.mockReset().mockResolvedValue({ changed: 0 });
    window.history.replaceState({}, '', '/?tab=mst-hq');
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init = {}) => {
      if (/\/api\/v4\/mst-assignments\//.test(String(url))) mstServer.setRows(JSON.parse(sharedGetItem(MST_KEY) || '[]'));
      return mstServer.respond(url, init) ?? { ok: true, status: 200, json: async () => ({}), text: async () => '' };
    });

  });



  afterEach(() => {
    fetchSpy?.mockRestore();

    vi.unstubAllGlobals();
    cleanup();

  });



  it('thêm MST mới qua dialog của tab mới và lưu qua API batch', async () => {
    const user = userEvent.setup();
    renderTab();

    await screen.findByRole('row', { name: new RegExp(ASSIGNED_ITEM.mst) });
    await user.click(screen.getByRole('button', { name: 'Thêm MST' }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm MST' });

    await user.type(within(dialog).getByLabelText('MST'), '0312345678');
    await user.type(within(dialog).getByLabelText('Tên công ty'), 'Công ty Kim Liên');
    await chooseStaff(user, dialog, 'Phụ trách nhập', 'Phương');
    await chooseStaff(user, dialog, 'Phụ trách xuất', 'Hạnh');
    await user.click(within(dialog).getByRole('radio', { name: 'Chọn ngày' }));
    fireEvent.change(within(dialog).getByLabelText('Ngày áp dụng'), { target: { value: '2025-01-01' } });
    await user.click(within(dialog).getByRole('button', { name: 'Thêm MST' }));

    await waitFor(() => {
      expect(getMSTMap()).toEqual(expect.arrayContaining([
        expect.objectContaining({
          mst: '0312345678',
          company: 'Công ty Kim Liên',
          person_import: 'Phương',
          person_export: 'Hạnh',
          team: 'Team 1',
          effective_from: '2025-01-01',
        }),
      ]));
    });

    const batchCalls = mstServer.state.calls.filter((call) => call.path === '/api/v4/mst-assignments/batch');
    expect(batchCalls).toHaveLength(1);
    expect(batchCalls[0].body.changes).toEqual([
      {
        op: 'create',
        row: {
          mst: '0312345678',
          company: 'Công ty Kim Liên',
          person_import: 'Phương',
          person_export: 'Hạnh',
          team: 'Team 1',
          effective_from: '2025-01-01',
          effective_to: '',
          status: '',
        },
      },
    ]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Thêm MST' })).toBeNull());
  }, 30000);
  it('lọc danh sách theo trạng thái bằng strip số liệu của tab mới', async () => {
    const user = userEvent.setup();
    mstServer.reset([rowOf(ASSIGNED_ITEM), rowOf(PENDING_ITEM)]);
    updateCachedItem(MST_KEY, mstServer.state.rows);
    mstPeriodsApiMock.getOverview.mockResolvedValue(makeOverview([ASSIGNED_ITEM, PENDING_ITEM]));

    renderTab();

    await waitFor(() => {
      expect(screen.getByText('Công ty Đã Gán')).toBeInTheDocument();
      expect(screen.getByText('Công ty Chờ Gán')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Lọc: Chờ gán/ }));

    await waitFor(() => {
      expect(screen.getByText('Công ty Chờ Gán')).toBeInTheDocument();
      expect(screen.queryByText('Công ty Đã Gán')).not.toBeInTheDocument();
    });
    expect(new URLSearchParams(window.location.search).get('state')).toBe('pending');

    await user.click(screen.getByRole('button', { name: /Lọc: Tất cả/ }));

    await waitFor(() => {
      expect(screen.getByText('Công ty Đã Gán')).toBeInTheDocument();
      expect(screen.getByText('Công ty Chờ Gán')).toBeInTheDocument();
    });
  });

});



describe('Luồng quản trị – Đại Lý HQ', () => {

  beforeEach(() => {

    ensureTestGlobals();

    clearStorageCache();

    sharedSetItem(HQ_KEY, JSON.stringify([]));

    sharedSetItem(HQ_HISTORY_KEY, JSON.stringify([]));

    sharedSetItem(DECL_KEY, JSON.stringify([]));
    
    mockAlert.mockClear();

  });



  afterEach(() => {

    vi.unstubAllGlobals();
    cleanup();

  });



  it('thêm dòng đại lý và lưu cấu hình', async () => {

    const user = userEvent.setup();

    render(<AppDialogProvider><HQAgencyManager canEdit currentUser={{ username: 'admin' }} /></AppDialogProvider>);

    await user.click(screen.getByRole('button', { name: /\+ thêm dòng/i }));

    const hqSection = screen.getByText('Danh sách Đại lý Hải quan').closest('section');
    const resolveDraftRowControls = () => {
      const agentInput = within(hqSection ?? document.body).queryByPlaceholderText('Ví dụ: Đại lý A, Đại lý B');
      const draftRow = agentInput?.closest('tr');
      if (!agentInput || !draftRow) {
        throw new Error('Không tìm thấy dòng đại lý có thể chỉnh sửa');
      }

      const textboxes = within(draftRow).queryAllByRole('textbox');
      if (textboxes.length < 2) {
        throw new Error('Không tìm thấy đầy đủ ô nhập MST và công ty');
      }

      const [mstInput, companyInput] = textboxes;
      return { mstInput, companyInput, agentInput };
    };

    await waitFor(() => {
      expect(resolveDraftRowControls().agentInput).toBeInTheDocument();
    });

    let { mstInput } = resolveDraftRowControls();

    fireEvent.change(mstInput, { target: { value: '0312345678' } });

    await waitFor(() => {
      ({ mstInput } = resolveDraftRowControls());
      expect(mstInput).toHaveValue('0312345678');
    });

    let { companyInput } = resolveDraftRowControls();

    fireEvent.change(companyInput, { target: { value: 'Công ty Hợp Tác' } });

    await waitFor(() => {
      ({ companyInput } = resolveDraftRowControls());
      expect(companyInput).toHaveValue('Công ty Hợp Tác');
    });

    let { agentInput } = resolveDraftRowControls();

    fireEvent.change(agentInput, { target: { value: 'AnExpress, BLogistics' } });

    await waitFor(() => {
      ({ agentInput } = resolveDraftRowControls());
      expect(agentInput).toHaveValue('AnExpress, BLogistics');
    });

    const saveBtn = screen.getByRole('button', { name: /lưu cấu hình/i });
    await user.click(saveBtn);

    await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('Đã lưu cấu hình Đại lý HQ.'));



    await waitFor(() =>

      expect(getHQAgencies()).toEqual(

        expect.arrayContaining([

          expect.objectContaining({

            mst: '0312345678',

            company: 'Công ty Hợp Tác',

            agent: 'AnExpress, BLogistics',

          }),

        ]),

      ),

    );

  }, 30000);

});



describe('Luồng quản trị – Báo Cáo KPI', () => {

  beforeEach(() => {

    ensureTestGlobals();

    clearStorageCache();

    seedSampleDeclarations({ actor: 'vitest', count: 24 });

    installMockApi();

    window.localStorage.setItem(

      'kpi_report_viewer_prefs_v1',

      JSON.stringify({ quickRange: 'all_time' })

    );

  });



  afterEach(() => {

    vi.unstubAllGlobals();
    cleanup();

  });



  it('hiển thị bảng tổng hợp và cho phép đổi khoảng thời gian', async () => {

    const user = userEvent.setup();

    render(

      <AppDialogProvider><div role="tabpanel" style={{ minWidth: 1024, minHeight: 640 }}>

        <ReportViewer canExport />

      </div></AppDialogProvider>,

    );



    // Redesign hiện dùng nhãn "Kỳ" cho quick-range; đổi sang một kỳ cụ thể rồi
    // quay lại "Tất cả" để kiểm chứng control thật sự cập nhật khoảng ngày.
    const periodSelect = await screen.findByLabelText('Kỳ');

    await waitFor(() => expect(periodSelect.value).toBe('all_time'));

    await user.selectOptions(periodSelect, 'this_month');

    await waitFor(() => expect(screen.getByLabelText('Từ').value).not.toBe(''));

    await user.selectOptions(periodSelect, 'all_time');

    await waitFor(() => expect(screen.getByLabelText('Từ').value).toBe(''));



    // Bảng doanh nghiệp tổng hợp nằm ở view Theo nhân viên, chế độ Theo doanh nghiệp.
    await user.click(screen.getByRole('tab', { name: 'Theo nhân viên' }));

    await user.click(await screen.findByRole('button', { name: 'Theo doanh nghiệp' }));

    const companyTable = await screen.findByRole('table', { name: 'Bảng doanh nghiệp' });

    await waitFor(() => {

      const companyCells = within(companyTable).getAllByText('Công ty Ánh Dương');

      expect(companyCells.length).toBeGreaterThan(0);

    });



    // Tuỳ chọn "Cột báo cáo" nằm trong dialog chi tiết nhân viên, không còn nằm
    // trực tiếp trong view tổng quan sau redesign. Mở một dòng nhân viên thật để kiểm tra.
    await user.click(screen.getByRole('button', { name: 'Theo nhân viên' }));

    const staffTable = await screen.findByRole('table', { name: 'Bảng nhân viên' });

    const firstStaffRow = within(staffTable).getAllByRole('row')[1];

    expect(firstStaffRow).toBeTruthy();

    await user.click(firstStaffRow);

    const detailDialog = await screen.findByRole('dialog', { name: /Chi tiết nhân viên:/ });

    expect(within(detailDialog).getByText('Cột báo cáo')).toBeTruthy();

    expect(within(detailDialog).getByRole('checkbox', { name: 'Số giấy phép' }).checked).toBe(true);

    await user.click(within(detailDialog).getByRole('checkbox', { name: 'Số giấy phép' }));

    await waitFor(() => expect(within(detailDialog).getByRole('checkbox', { name: 'Số giấy phép' }).checked).toBe(false));

    await user.click(within(detailDialog).getByRole('checkbox', { name: 'Số giấy phép' }));

    await waitFor(() => expect(within(detailDialog).getByRole('checkbox', { name: 'Số giấy phép' }).checked).toBe(true));

  }, 30000);

});



describe('Luồng quản trị – Tài khoản', () => {

  let fetchMock;



  beforeEach(() => {

    ensureTestGlobals();

    clearStorageCache();

    fetchMock = installMockApi();

    mockAlert.mockClear();
    mockConfirm.mockClear();

    vi.stubGlobal('prompt', vi.fn(() => 'MatKhauMoi!'));

    vi.stubGlobal('confirm', vi.fn(() => true));

  });



  afterEach(() => {

    vi.unstubAllGlobals();
    cleanup();

  });



  it('tạo tài khoản mới từ giao diện quản trị', async () => {

    const user = userEvent.setup();

    render(<AppDialogProvider><AccountManager currentUser={{ username: 'admin' }} /></AppDialogProvider>);



    const createSection = screen.getByText('Tạo tài khoản mới').closest('section');

    await user.type(within(createSection ?? document.body).getByPlaceholderText('username'), 'tester');

    await user.type(within(createSection ?? document.body).getByPlaceholderText('Tên người dùng'), 'Tài khoản thử nghiệm');

    await user.type(within(createSection ?? document.body).getByPlaceholderText(/Ít nhất \d+ ký tự/), 'Tester@2025');

    const roleSelect = within(createSection ?? document.body).getAllByRole('combobox').at(-1);
    fireEvent.pointerDown(roleSelect);
    fireEvent.click(roleSelect);

    const staffOption = await screen.findByRole('option', { name: 'Quản lý' });
    fireEvent.click(staffOption);

    const createBtn = screen.getByRole('button', { name: /^tạo$/i });
    fireEvent.submit(createBtn.closest('form') || createBtn);

    await waitFor(() => expect(mockAlert).toHaveBeenCalledWith('Đã tạo tài khoản mới.'));

    await waitFor(() => expect(screen.getByText('tester')).toBeInTheDocument());

    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/v4/auth/accounts'), expect.anything());

  }, 30000);

});

