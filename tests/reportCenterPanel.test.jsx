import { describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach } from 'vitest';

const mockReportViewerProps = vi.hoisted(() => []);

vi.mock('@/components/ReportViewer', () => ({
  default: function MockReportViewer(props) {
    mockReportViewerProps.push(props);
    return <div>Mock Report Viewer</div>;
  },
}));

import ReportCenterPanel from '@/components/workflows/ReportCenterPanel.jsx';

afterEach(cleanup);

describe('ReportCenterPanel', () => {
  it('nhúng report viewer, không còn dòng mô tả hay nút tắt trên đầu trang', async () => {
    const onNavigate = vi.fn();
    render(
      <ReportCenterPanel
        canExport
        currentUser={{ username: 'analyst', role: 'viewer', permissions: {} }}
        onNavigate={onNavigate}
      />,
    );

    expect(await screen.findByText('Mock Report Viewer')).toBeInTheDocument();
    expect(mockReportViewerProps.at(-1)?.onNavigate).toBe(onNavigate);
    expect(screen.queryByText(/Xem chi tiết KPI theo nhân viên và tổ đội/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Xét duyệt điểm cộng trừ/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Lịch sử xuất/i })).toBeNull();
  });

  it('nội dung báo cáo bắt đầu ngay, không còn hàng trống phía trên', async () => {
    const { container } = render(
      <ReportCenterPanel
        canExport
        currentUser={{ username: 'analyst', role: 'viewer', permissions: {} }}
        onNavigate={vi.fn()}
      />,
    );

    expect(await screen.findByText('Mock Report Viewer')).toBeInTheDocument();
    const content = container.querySelector('.page-layout__content');
    expect(content).not.toBeNull();
    expect(content.firstElementChild?.textContent).toContain('Mock Report Viewer');
    expect(document.getElementById('app-workflow-reports-scope')).toBeNull();
    expect(document.getElementById('app-workflow-reports-export')).toBeNull();
  });
});
