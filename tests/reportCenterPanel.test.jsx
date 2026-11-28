import { describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
  it('nhúng report viewer và lối tắt điều hướng trong master header', async () => {
    const onNavigate = vi.fn();
    render(
      <ReportCenterPanel
        canExport
        canViewAudit={false}
        currentUser={{ username: 'analyst', role: 'viewer' }}
        onNavigate={onNavigate}
      />,
    );

    expect(await screen.findByText('Mock Report Viewer')).toBeInTheDocument();
    expect(mockReportViewerProps.at(-1)?.onNavigate).toBe(onNavigate);
    expect(screen.queryByRole('button', { name: /Audit Trail/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Đối chiếu Điều chỉnh/i }));
    expect(onNavigate).toHaveBeenCalledWith('adjustments', 'publish');
  });

  it('hiển thị nút Audit Trail khi có quyền audit', () => {
    const onNavigate = vi.fn();
    render(
      <ReportCenterPanel
        canExport
        canViewAudit
        currentUser={{ username: 'admin', role: 'admin' }}
        onNavigate={onNavigate}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Audit Trail/i }));
    expect(onNavigate).toHaveBeenCalledWith('audit');
  });
});
