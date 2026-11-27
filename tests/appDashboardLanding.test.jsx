import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);

vi.mock('@/hooks/useDashboardKpiOverview.js', () => ({
  useDashboardKpiOverview: () => ({
    loading: false,
    error: '',
    reload: vi.fn(),
    summary: {},
    trendSeries: [],
    trendComparison: null,
    adjustmentsReport: {},
    teamPieData: [],
    teamDeclPieData: [],
    topStaffByKpi: [],
    topStaffByDecls: [],
    dateRange: { from: '2026-04-01', to: '2026-04-27' },
  }),
}));

import AppDashboardLanding from '@/components/appShell/AppDashboardLanding.tsx';

const sections = [
  {
    id: 'overview',
    label: 'Tổng quan',
    description: 'Điểm vào mặc định.',
    tabs: [{ id: 'dashboard', label: 'Tổng quan KPI' }],
  },
  {
    id: 'operations',
    label: 'Vận hành',
    description: 'Nhập liệu và gán MST.',
    tabs: [
      { id: 'mst', label: 'Gán MST' },
      { id: 'import', label: 'Import Data' },
    ],
  },
  {
    id: 'performance',
    label: 'Hiệu suất',
    description: 'Báo cáo và điều chỉnh KPI.',
    tabs: [{ id: 'reports', label: 'Báo cáo KPI' }],
  },
];

describe('AppDashboardLanding', () => {
  it('hiển thị tổng quan KPI và kỳ hiện tại ở vùng meta', () => {
    render(
      <AppDashboardLanding
        currentUser={{ username: 'ops.lead', name: 'Trưởng nhóm Ops', role: 'manager' }}
        sections={sections}
        canUseAi
        canViewAudit
        canViewDataHealth
      />,
    );

    expect(screen.getAllByText(/Tổng quan KPI/i).length).toBeGreaterThan(0);
    // Tên người dùng hiện ở menu tài khoản của shell (task 1.2a), trang không lặp lại.
    expect(screen.getByText(/Kỳ hiện tại/i)).toBeInTheDocument();
    expect(screen.getByText(/Tổng tờ khai/i)).toBeInTheDocument();
    expect(screen.getByText(/Tổng điểm KPI/i)).toBeInTheDocument();
  });

  it('hiển thị hành động nhanh bao gồm báo cáo KPI', () => {
    const onNavigate = vi.fn();

    render(
      <AppDashboardLanding
        currentUser={{ username: 'ops.lead', name: 'Trưởng nhóm Ops', role: 'manager' }}
        sections={sections}
        onNavigate={onNavigate}
        canViewDataHealth
      />,
    );

    expect(screen.getAllByText(/Hành động nhanh/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Mở báo cáo KPI/i).length).toBeGreaterThan(0);
  });

  // `.ds-card + .ds-card { margin-top }` (App.css) làm 3 thẻ sau lệch xuống so với thẻ đầu trong lưới.
  it('lưới thẻ tổng hợp bỏ margin-top của .ds-card để các thẻ thẳng hàng', () => {
    render(
      <AppDashboardLanding
        currentUser={{ username: 'ops.lead', name: 'Trưởng nhóm Ops', role: 'manager' }}
        sections={sections}
      />,
    );

    const grid = screen.getByText(/Tổng tờ khai/i).closest('.ds-card').parentElement;
    expect(grid.className).toContain('[&>.ds-card]:mt-0');
    expect(grid.querySelectorAll(':scope > .ds-card')).toHaveLength(4);
  });

  it('hiển thị chế độ khách cho guest user', () => {
    render(
      <AppDashboardLanding
        currentUser={{ username: 'guest', role: 'viewer' }}
        sections={[sections[0]]}
      />,
    );

    expect(screen.getByText(/Chế độ khách/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Tổng quan KPI/i).length).toBeGreaterThan(0);
  });
});
