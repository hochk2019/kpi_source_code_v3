import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import ReconcileStateBadge from '../src/components/dataImporter/reconcile/ReconcileStateBadge.jsx';

afterEach(() => {
  cleanup();
});

const activeRule = {
  id: 'rule-v2',
  updatedAt: '2026-01-01T00:00:00.000Z',
  applyFrom: '2026-01-01',
};

function rowWithState(state) {
  return { licenseReconcileState: state };
}

describe('ReconcileStateBadge', () => {
  it('stale -> Can doi chieu lai (warning)', () => {
    render(<ReconcileStateBadge row={rowWithState('stale')} activeRule={activeRule} />);
    expect(screen.getByText('Cần đối chiếu lại')).toBeInTheDocument();
  });

  it('current -> Da doi chieu', () => {
    render(<ReconcileStateBadge row={rowWithState('current')} activeRule={activeRule} />);
    expect(screen.getByText('Đã đối chiếu')).toBeInTheDocument();
  });

  it('frozen -> Da doi chieu voi title giai thich giu theo quy tac truoc', () => {
    render(<ReconcileStateBadge row={rowWithState('frozen')} activeRule={activeRule} />);
    const badge = screen.getByText('Đã đối chiếu');
    expect(badge).toBeInTheDocument();
    expect(badge.closest('[title]')?.getAttribute('title')).toBe(
      'Giữ theo quy tắc trước (đã rà soát hoặc trước ngày áp dụng)',
    );
  });

  it('manual -> Da doi chieu + nhan Sua tay + title', () => {
    render(<ReconcileStateBadge row={rowWithState('manual')} activeRule={activeRule} />);
    expect(screen.getByText('Đã đối chiếu')).toBeInTheDocument();
    expect(screen.getByText('Sửa tay')).toBeInTheDocument();
    const titled = screen.getByText('Đã đối chiếu').closest('[title]');
    expect(titled?.getAttribute('title')).toBe('Giấy phép đã sửa tay; không tự đối chiếu lại');
  });

  it('none -> gach ngang voi aria-label Khong co giay phep', () => {
    render(<ReconcileStateBadge row={rowWithState('none')} activeRule={activeRule} />);
    expect(screen.getByLabelText('Không có giấy phép')).toHaveTextContent('—');
  });

  it('row khong co truong trang thai va khong co dau -> khong render gi', () => {
    const { container } = render(
      <ReconcileStateBadge row={{ so_tk: '123' }} activeRule={activeRule} />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('cache row co the tinh trang thai tu dau (stale)', () => {
    const row = { licenseSourceCodes: ['A1'], licenseRuleStamp: '', date: '15/01/2026' };
    render(<ReconcileStateBadge row={row} activeRule={activeRule} />);
    expect(screen.getByText('Cần đối chiếu lại')).toBeInTheDocument();
  });
});
