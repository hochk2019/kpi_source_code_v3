import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import React from 'react';

import { PageHeader } from '@/components/designSystem/PageHeader';
import { ShellPageTitleContext } from '../packages/ui/src/pageTitleContext';

afterEach(() => {
  cleanup();
});

describe('PageHeader', () => {
  it('renders title', () => {
    render(<PageHeader title="Test Page" />);
    expect(screen.getByText('Test Page')).toBeInTheDocument();
  });

  it('renders eyebrow above title', () => {
    render(<PageHeader title="Test Page" eyebrow="SECTION" />);
    expect(screen.getByText('SECTION')).toBeInTheDocument();
    // Eyebrow should be before title in DOM order
    const eyebrow = screen.getByText('SECTION');
    const title = screen.getByText('Test Page');
    expect(eyebrow.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renders subtitle below title', () => {
    render(<PageHeader title="Test Page" subtitle="This is a subtitle" />);
    expect(screen.getByText('This is a subtitle')).toBeInTheDocument();
  });

  it('renders meta items', () => {
    render(
      <PageHeader
        title="Test Page"
        meta={[<span key="1">Item 1</span>, <span key="2">Item 2</span>]}
      />
    );
    expect(screen.getByText('Item 1')).toBeInTheDocument();
    expect(screen.getByText('Item 2')).toBeInTheDocument();
  });

  it('renders actions', () => {
    render(
      <PageHeader
        title="Test Page"
        actions={<button>Action</button>}
      />
    );
    expect(screen.getByRole('button', { name: 'Action' })).toBeInTheDocument();
  });

  it('back link triggers callback', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();
    render(
      <PageHeader
        title="Test Page"
        back={{ label: 'Go Back', onClick: onBack }}
      />
    );
    const backLink = screen.getByText('Go Back');
    await user.click(backLink);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('info tooltip button is rendered when info prop provided', () => {
    render(<PageHeader title="Test Page" info="Tooltip content" />);
    // InfoTooltip renders a button with aria-label "Thông tin"
    expect(screen.getByLabelText('Thông tin')).toBeInTheDocument();
  });

  it('sticky mode applies sticky class', () => {
    const { container } = render(<PageHeader title="Test Page" sticky />);
    const header = container.querySelector('header');
    expect(header?.className).toContain('sticky');
  });
});

// cng-6u2: trong app shell, thanh trên đã có h1 = nhãn menu; PageHeader của trang không render tiêu đề thứ hai.
describe('PageHeader trong app shell (ShellPageTitleContext)', () => {
  const inShell = (ui: React.ReactElement) =>
    render(<ShellPageTitleContext.Provider value>{ui}</ShellPageTitleContext.Provider>);

  it('ngoài shell: tiêu đề là h1 duy nhất', () => {
    render(<PageHeader title="Quản lý Tổ đội" eyebrow="CẤU HÌNH" />);
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent('Quản lý Tổ đội');
  });

  it('variant page trong shell: không heading, không eyebrow/info, giữ meta + actions + back', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();
    const { container } = inShell(
      <PageHeader
        title="Quản lý Tổ đội"
        eyebrow="CẤU HÌNH"
        info="Giải thích"
        back={{ label: 'Quay lại', onClick: onBack }}
        meta={['3 tổ đội', '16 thành viên']}
        actions={<button>Xuất báo cáo</button>}
      />
    );
    expect(screen.queryAllByRole('heading')).toHaveLength(0);
    expect(screen.queryByText('CẤU HÌNH')).toBeNull();
    expect(screen.queryByLabelText('Thông tin')).toBeNull();
    expect(screen.getByText('3 tổ đội')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xuất báo cáo' })).toBeInTheDocument();
    await user.click(screen.getByText('Quay lại'));
    expect(onBack).toHaveBeenCalledTimes(1);
    // Tên trang chỉ còn cho bản in (PDF báo cáo không có thanh trên của shell).
    const printTitle = container.querySelector('header[data-page-header="toolbar"] p.print\\:block');
    expect(printTitle).toHaveTextContent('Quản lý Tổ đội');
    expect(printTitle).toHaveClass('hidden');
  });

  it('variant page trong shell không có back/meta/actions thì không render gì', () => {
    const { container } = inShell(<PageHeader title="AI Assistant" eyebrow="TRỢ LÝ" meta={[]} />);
    expect(container.innerHTML).toBe('');
  });

  it('variant section luôn là h2 (cả trong shell) và giữ eyebrow', () => {
    inShell(<PageHeader variant="section" title="Lịch sử xuất dữ liệu" eyebrow="BÁO CÁO" />);
    expect(screen.queryAllByRole('heading', { level: 1 })).toHaveLength(0);
    expect(screen.getByRole('heading', { level: 2, name: 'Lịch sử xuất dữ liệu' })).toBeInTheDocument();
    expect(screen.getByText('BÁO CÁO')).toBeInTheDocument();
  });
});
