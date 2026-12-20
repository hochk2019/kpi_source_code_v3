import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/components/ReportViewer.tsx', () => ({
  default: () => <div>Report dashboard body</div>,
}));

import ReportCenterPanel from '@/components/workflows/ReportCenterPanel.jsx';

describe('operator workflow panels', () => {
  it('renders report center viewer with audit navigation; export surface lives in the schedule view', async () => {
    render(
      <ReportCenterPanel
        canExport
        currentUser={{ username: 'admin', permissions: { accountManage: true } }}
        onNavigate={vi.fn()}
      />,
    );

    expect(screen.getAllByRole('heading', { name: /Báo cáo KPI/i }).length).toBeGreaterThan(0);
    expect(await screen.findByText('Report dashboard body')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xét duyệt điểm cộng trừ/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Lịch sử xuất/i })).toBeNull();
    // Khong con sot copy tieng Anh cua theme Lumina cu.
    expect(screen.queryByText(/Audit Trail/i)).toBeNull();
    expect(screen.queryByText(/Drill-down/i)).toBeNull();
    // Export/audit da chuyen vao view "Lich gui bao cao" cua ReportViewer (ui-refresh-2026 task 2.2),
    // khong con nhung o cap panel — kiem chung trong tests/reportViewer.views.test.jsx.
    expect(screen.queryByText('Export audit widget')).toBeNull();
  });
});
