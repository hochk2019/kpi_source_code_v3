import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';

vi.mock('@/components/KPIAdjustments.tsx', () => ({
  default: () => <div>Adjustment workspace body</div>,
}));

vi.mock('@/components/ReportViewer.tsx', () => ({
  default: () => <div>Report dashboard body</div>,
}));

vi.mock('@/components/ExportAuditReport.tsx', () => ({
  default: () => <div>Export audit widget</div>,
}));

import KPIAdjustmentsWorkflowPanel from '@/components/workflows/KPIAdjustmentsWorkflowPanel.jsx';
import ReportCenterPanel from '@/components/workflows/ReportCenterPanel.jsx';

describe('operator workflow panels', () => {
  it('renders KPI adjustment workflow shell with dedicated review stage', () => {
    const { container } = render(<KPIAdjustmentsWorkflowPanel currentUser={{ username: 'admin' }} onNavigate={vi.fn()} />);

    // id root của tab do TabPanel (KPICalculator) gắn; panel không được lặp lại id đó.
    expect(container.querySelector('#app-tab-root-adjustments')).toBeNull();

    // Tên trang là h1 ở thanh trên của shell (cng-6u2): khối này không có heading riêng, chỉ mô tả + lối tắt.
    const panel = within(container);
    expect(panel.queryAllByRole('heading')).toHaveLength(0);
    expect(panel.getByText(/xét duyệt KPIs cộng trừ/i)).toBeInTheDocument();
    expect(panel.getByRole('button', { name: 'Mở Báo cáo KPI' })).toBeInTheDocument();
    expect(screen.getByText('Adjustment workspace body')).toBeInTheDocument();
  });

  it('renders report center viewer with audit navigation; export surface lives in the schedule view', async () => {
    render(
      <ReportCenterPanel
        canExport
        canViewAudit
        currentUser={{ username: 'admin' }}
        onNavigate={vi.fn()}
      />,
    );

    expect(screen.getAllByRole('heading', { name: /Báo cáo KPI/i }).length).toBeGreaterThan(0);
    expect(await screen.findByText('Report dashboard body')).toBeInTheDocument();
    // Copy tieng Viet theo tu vung dung chung (cng-s0fn): nut dieu huong dung ten giong rail/nav.
    expect(screen.getByRole('button', { name: /Xét duyệt điểm cộng trừ/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lịch sử xuất/i })).toBeInTheDocument();
    // Khong con sot copy tieng Anh cua theme Lumina cu.
    expect(screen.queryByText(/Audit Trail/i)).toBeNull();
    expect(screen.queryByText(/Drill-down/i)).toBeNull();
    // Export/audit da chuyen vao view "Lich gui bao cao" cua ReportViewer (ui-refresh-2026 task 2.2),
    // khong con nhung o cap panel — kiem chung trong tests/reportViewer.views.test.jsx.
    expect(screen.queryByText('Export audit widget')).toBeNull();
  });
});
