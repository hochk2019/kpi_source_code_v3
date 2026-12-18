import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TabsContent } from '@/components/ui/tabs';
import AppShellFrame from '@/components/appShell/AppShellFrame.tsx';
import { PageHeader } from '@/components/designSystem/PageHeader';
import { PageLayout } from '@/components/layout/PageLayout';

const sections = [
  {
    id: 'operations',
    label: 'Van hanh',
    description: 'Nhap lieu va gan MST.',
    tabs: [
      {
        id: 'import',
        label: 'Import Data',
        railLabel: 'To khai',
        tooltip: 'Nhap va dong bo du lieu to khai tu ECUS',
        commandDescription: 'Xu ly file XLSX va preview sync.',
      },
    ],
  },
  {
    id: 'performance',
    label: 'Hieu suat',
    description: 'Dashboard va dieu chinh KPI.',
    tabs: [
      {
        id: 'reports',
        label: 'Bao cao KPI',
        tooltip: 'Xem va xuat bao cao KPI tong hop',
        commandDescription: 'Dashboard tong hop va xuat bao cao theo ky.',
      },
      {
        id: 'adjustments',
        label: 'Diem KPI +/- Them',
        tooltip: 'Cong tru diem KPI bo sung theo thang',
        commandDescription: 'Dieu chinh diem KPI thu cong theo ky.',
      },
    ],
  },
];

function stubMatchMedia(matches) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

describe('AppShellFrame', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('render sidebar groups and hero section', () => {
    const onOpenCommandCenter = vi.fn();

    render(
      <AppShellFrame
        sections={sections}
        value="reports"
        onValueChange={vi.fn()}
        currentTab={sections[1].tabs[0]}
        currentSection={sections[1]}
        accountAuth={{ username: 'admin', role: 'admin', name: 'Admin' }}
        onOpenCommandCenter={onOpenCommandCenter}
      >
        <TabsContent value="reports">Dashboard KPI</TabsContent>
      </AppShellFrame>,
    );

    expect(screen.getAllByText('Bao cao KPI').length).toBeGreaterThan(0);
    expect(screen.getByRole('tab', { name: /Bao cao KPI/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Admin/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Tìm tờ khai, doanh nghiệp, nhân viên (Ctrl K)' }).length).toBeGreaterThan(0);
    // admin-area-upgrade E3 (copy 10.7): nut tim kiem hien dung cau thiet ke, dau … mot ky tu.
    expect(screen.getAllByText('Tìm tờ khai, doanh nghiệp, nhân viên…').length).toBeGreaterThan(0);
  });

  // cng-6u2: một h1 mỗi trang = nhãn menu của tab (thanh trên); brand và primitive của trang không thêm h1.
  it('chỉ có một h1 = nhãn menu của tab, kể cả khi trang dùng PageLayout + PageHeader', () => {
    render(
      <AppShellFrame
        sections={sections}
        value="reports"
        onValueChange={vi.fn()}
        currentTab={sections[1].tabs[0]}
        currentSection={sections[1]}
        accountAuth={{ username: 'admin', role: 'admin', name: 'Admin' }}
      >
        <TabsContent value="reports">
          <PageLayout title="Report Center">
            <PageHeader eyebrow="HIEU SUAT" title="Bao cao KPI" meta={['Ky 11/2026']} />
            <PageHeader variant="section" title="Lich su xuat du lieu" />
          </PageLayout>
        </TabsContent>
      </AppShellFrame>,
    );

    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('Bao cao KPI');
    expect(h1s[0].textContent).toBe('Bao cao KPI');
    expect(screen.getByRole('img', { name: 'Golden Logistics' })).toBeInTheDocument();
    expect(screen.queryByText('Report Center')).toBeNull();
    expect(screen.getByText('Ky 11/2026')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Lich su xuat du lieu' })).toBeInTheDocument();
  });

  it('forwards tab selection through sidebar triggers', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    render(
      <AppShellFrame
        sections={sections}
        value="reports"
        onValueChange={onValueChange}
        currentTab={sections[1].tabs[0]}
        currentSection={sections[1]}
        accountAuth={{ username: 'admin', role: 'admin', name: 'Admin' }}
      >
        <TabsContent value="reports">Dashboard KPI</TabsContent>
        <TabsContent value="adjustments">Adjustment Panel</TabsContent>
      </AppShellFrame>,
    );

    const [adjustmentsTab] = screen.getAllByRole('tab', { name: /Diem KPI \+\/- Them/i });

    await user.click(adjustmentsTab);

    expect(onValueChange).toHaveBeenCalledWith('adjustments');
  });

  // cng-nmdd: Radix mặc định kích hoạt tab ngay khi được focus — bấm Tab đi qua rail làm shell tự
  // chuyển trang (tải module, mất focus khi module tải xong). Focus chỉ di chuyển; Enter mới chuyển trang.
  it('bấm Tab đi qua rail không tự chuyển trang; Enter trên mục đang focus mới chuyển', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    render(
      <AppShellFrame
        sections={sections}
        value="import"
        onValueChange={onValueChange}
        currentTab={sections[0].tabs[0]}
        currentSection={sections[0]}
        accountAuth={{ username: 'admin', role: 'admin', name: 'Admin' }}
      >
        <TabsContent value="import">Import Panel</TabsContent>
        <TabsContent value="adjustments">Adjustment Panel</TabsContent>
      </AppShellFrame>,
    );

    const [adjustmentsTab] = screen.getAllByRole('tab', { name: /Diem KPI \+\/- Them/i });
    const importTab = screen.getByRole('tab', { name: 'Import Data' });
    importTab.focus();
    await user.keyboard('{ArrowDown}');

    expect(adjustmentsTab).toHaveFocus();
    expect(onValueChange).not.toHaveBeenCalled();

    await user.keyboard('{Enter}');

    expect(onValueChange).toHaveBeenCalledWith('adjustments');
  });

  // Radix Tabs khong ban onValueChange khi click lai tab dang active; shell can su kien rieng de
  // dua tab ve trang goc (xoa tham so loc).
  it('click lai tab dang active goi onTabReselect; click tab khac thi khong', async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const onTabReselect = vi.fn();

    render(
      <AppShellFrame
        sections={sections}
        value="reports"
        onValueChange={onValueChange}
        onTabReselect={onTabReselect}
        currentTab={sections[1].tabs[0]}
        currentSection={sections[1]}
        accountAuth={{ username: 'admin', role: 'admin', name: 'Admin' }}
      >
        <TabsContent value="reports">Dashboard KPI</TabsContent>
        <TabsContent value="adjustments">Adjustment Panel</TabsContent>
      </AppShellFrame>,
    );

    const [adjustmentsTab] = screen.getAllByRole('tab', { name: /Diem KPI \+\/- Them/i });
    await user.click(adjustmentsTab);
    expect(onValueChange).toHaveBeenCalledWith('adjustments');
    expect(onTabReselect).not.toHaveBeenCalled();

    const [reportsTab] = screen.getAllByRole('tab', { name: /Bao cao KPI/i });
    await user.click(reportsTab);
    expect(onTabReselect).toHaveBeenCalledTimes(1);
    expect(onTabReselect).toHaveBeenCalledWith('reports');
  });

  // ui-refresh-2026 task 1.2c: drawer navigation thay accordion compact duoi 1024px.
  it('compact mode co nut Mo menu voi aria-expanded, khong con accordion', () => {
    stubMatchMedia(true);

    render(
      <AppShellFrame
        sections={sections}
        value="reports"
        onValueChange={vi.fn()}
        currentTab={sections[1].tabs[0]}
        currentSection={sections[1]}
        accountAuth={{ username: 'admin', role: 'admin', name: 'Admin' }}
      >
        <TabsContent value="reports">Dashboard KPI</TabsContent>
      </AppShellFrame>,
    );

    const shell = document.querySelector('.ds-app-shell__layout');
    expect(shell).toHaveAttribute('data-shell-layout', 'compact');

    const menuButton = screen.getByRole('button', { name: 'Mở menu' });
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    expect(document.querySelector('.ds-app-shell__group-toggle')).toBeNull();
    expect(screen.queryByText((content) => /\d+ module/.test(content))).toBeNull();
  });

  it('mo drawer bang nut menu, chon muc dieu huong goi onValueChange va dong drawer', async () => {
    const user = userEvent.setup();
    stubMatchMedia(true);
    const onValueChange = vi.fn();

    render(
      <AppShellFrame
        sections={sections}
        value="reports"
        onValueChange={onValueChange}
        currentTab={sections[1].tabs[0]}
        currentSection={sections[1]}
        accountAuth={{ username: 'admin', role: 'admin', name: 'Admin' }}
      >
        <TabsContent value="reports">Dashboard KPI</TabsContent>
      </AppShellFrame>,
    );

    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Mở menu' }));

    expect(screen.getByRole('button', { name: 'Mở menu' })).toHaveAttribute('aria-expanded', 'true');
    const drawer = await screen.findByRole('dialog');
    expect(drawer).toBeInTheDocument();

    const navItem = await within(drawer).findByRole('tab', { name: /Diem KPI \+\/- Them/i });
    await user.click(navItem);

    expect(onValueChange).toHaveBeenCalledWith('adjustments');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('full mode khong hien nut Mo menu', () => {
    stubMatchMedia(false);

    render(
      <AppShellFrame
        sections={sections}
        value="reports"
        onValueChange={vi.fn()}
        currentTab={sections[1].tabs[0]}
        currentSection={sections[1]}
        accountAuth={{ username: 'admin', role: 'admin', name: 'Admin' }}
      >
        <TabsContent value="reports">Dashboard KPI</TabsContent>
      </AppShellFrame>,
    );

    expect(screen.queryByRole('button', { name: 'Mở menu' })).toBeNull();
  });
  // ui-refresh-2026 task 1.2b: navigation rail 76px.
  it('render rail voi nhan ngan nhung ten day du lam accessible name', () => {
    render(
      <AppShellFrame
        sections={sections}
        value="reports"
        onValueChange={vi.fn()}
        currentTab={sections[1].tabs[0]}
        currentSection={sections[1]}
        accountAuth={{ username: 'admin', role: 'admin', name: 'Admin' }}
      >
        <TabsContent value="reports">Dashboard KPI</TabsContent>
      </AppShellFrame>,
    );

    // nhan ngan hien thi trong rail, nhung accessible name la nhan day du
    expect(screen.getByText('To khai')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Import Data' })).toBeInTheDocument();
  });

  it('render logo Golden Logistics dau cot va item co hook style rail', () => {
    render(
      <AppShellFrame
        sections={sections}
        value="reports"
        onValueChange={vi.fn()}
        currentTab={sections[1].tabs[0]}
        currentSection={sections[1]}
        accountAuth={{ username: 'admin', role: 'admin', name: 'Admin' }}
      >
        <TabsContent value="reports">Dashboard KPI</TabsContent>
      </AppShellFrame>,
    );

    expect(screen.getByRole('img', { name: 'Golden Logistics' })).toBeInTheDocument();
    const activeTab = screen.getByRole('tab', { name: /Bao cao KPI/i });
    expect(activeTab).toHaveAttribute('aria-selected', 'true');
    expect(activeTab.className).toContain('ds-app-shell__rail-trigger');
  });
});
