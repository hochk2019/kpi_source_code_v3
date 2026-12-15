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
        currentUser={{ username: 'analyst', role: 'viewer', permissions: {} }}
        onNavigate={onNavigate}
      />,
    );

    expect(await screen.findByText('Mock Report Viewer')).toBeInTheDocument();
    expect(mockReportViewerProps.at(-1)?.onNavigate).toBe(onNavigate);
    expect(screen.queryByRole('button', { name: /Lịch sử xuất/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Xét duyệt điểm cộng trừ/i }));
    expect(onNavigate).toHaveBeenCalledWith('adjustments', 'publish');
  });

  it('hiển thị nút Lịch sử xuất khi adminViews có log, điều hướng export-audit (design 2.2)', () => {
    const onNavigate = vi.fn();
    render(
      <ReportCenterPanel
        canExport
        currentUser={{ username: 'nk', role: 'staff', permissions: { auditView: true } }}
        onNavigate={onNavigate}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Lịch sử xuất/i }));
    expect(onNavigate).toHaveBeenCalledWith('export-audit');
  });

  it('ẩn nút Lịch sử xuất khi adminViews không có log', () => {
    render(
      <ReportCenterPanel
        canExport
        currentUser={{ username: 'nv', role: 'staff', permissions: { dataHealthView: true } }}
        onNavigate={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: /Lịch sử xuất/i })).toBeNull();
  });
});
