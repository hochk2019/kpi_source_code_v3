import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import React from 'react';
import { PageLayout } from '@/components/layout/PageLayout';
import { ShellPageTitleContext } from '../packages/ui/src/pageTitleContext';

afterEach(cleanup);

describe('PageLayout', () => {
  it('renders the title in the header', () => {
    render(<PageLayout title="Test Page">Content</PageLayout>);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Test Page');
  });

  it('renders children in the content area', () => {
    render(
      <PageLayout title="Page">
        <p>Main content here</p>
      </PageLayout>
    );
    expect(screen.getByText('Main content here')).toBeInTheDocument();
  });

  it('renders actions in the header when provided', () => {
    render(
      <PageLayout title="Page" actions={<button>Export</button>}>
        Content
      </PageLayout>
    );
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
  });

  it('does not render an actions container when actions is not provided', () => {
    const { container } = render(<PageLayout title="Page">Content</PageLayout>);
    expect(container.querySelector('.page-layout__actions')).toBeNull();
  });

  it('renders the sidebar when provided', () => {
    render(
      <PageLayout title="Page" sidebar={<nav>Sidebar nav</nav>}>
        Content
      </PageLayout>
    );
    expect(screen.getByText('Sidebar nav')).toBeInTheDocument();
    expect(document.querySelector('.page-layout__sidebar')).not.toBeNull();
  });

  it('does not render a sidebar element when sidebar is not provided', () => {
    const { container } = render(<PageLayout title="Page">Content</PageLayout>);
    expect(container.querySelector('.page-layout__sidebar')).toBeNull();
  });

  it('applies custom className to the root container', () => {
    const { container } = render(
      <PageLayout title="Page" className="custom-class">
        Content
      </PageLayout>
    );
    expect(container.firstElementChild).toHaveClass('custom-class');
  });

  it('renders header, content area, and sidebar together correctly', () => {
    const { container } = render(
      <PageLayout
        title="Full Layout"
        actions={<button>Save</button>}
        sidebar={<div>Filters</div>}
      >
        <div>Dashboard content</div>
      </PageLayout>
    );

    const root = within(container);

    // Header with title and actions
    expect(root.getByRole('heading', { level: 1 })).toHaveTextContent('Full Layout');
    expect(root.getByRole('button', { name: 'Save' })).toBeInTheDocument();

    // Sidebar
    expect(root.getByText('Filters')).toBeInTheDocument();
    expect(container.querySelector('.page-layout__sidebar')).not.toBeNull();

    // Main content
    expect(root.getByText('Dashboard content')).toBeInTheDocument();
    expect(container.querySelector('.page-layout__content')).not.toBeNull();
  });
});

// cng-6u2: trong app shell, h1 = nhãn menu ở thanh trên; PageLayout không lặp tên trang.
describe('PageLayout trong app shell (ShellPageTitleContext)', () => {
  it('không render h1 và bỏ header khi không có actions/breadcrumb', () => {
    const { container } = render(
      <ShellPageTitleContext.Provider value>
        <PageLayout title="Nhập liệu tờ khai">
          <p>Nội dung</p>
        </PageLayout>
      </ShellPageTitleContext.Provider>
    );
    expect(screen.queryAllByRole('heading')).toHaveLength(0);
    expect(container.querySelector('.page-layout__header')).toBeNull();
    expect(screen.getByText('Nội dung')).toBeInTheDocument();
  });

  it('vẫn giữ actions (không có h1) khi được truyền', () => {
    render(
      <ShellPageTitleContext.Provider value>
        <PageLayout title="Báo cáo KPI" actions={<button>Export</button>}>
          Content
        </PageLayout>
      </ShellPageTitleContext.Provider>
    );
    expect(screen.queryAllByRole('heading', { level: 1 })).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
  });
});


// task 1.3: khung trang phang — trong shell khong con <header>, actions o hang subhead, main khong padding
describe('PageLayout trong shell — khung phang (task 1.3)', () => {
  it('khong render the header nao ca khi co actions', () => {
    const { container } = render(
      <ShellPageTitleContext.Provider value>
        <PageLayout title="Bao cao KPI" actions={<button>Xuat Excel</button>}>
          Noi dung
        </PageLayout>
      </ShellPageTitleContext.Provider>
    );
    expect(container.querySelector('header')).toBeNull();
    expect(screen.getByRole('button', { name: 'Xuat Excel' })).toBeInTheDocument();
  });

  it('actions nam trong hang page-layout__subhead', () => {
    const { container } = render(
      <ShellPageTitleContext.Provider value>
        <PageLayout title="Bao cao KPI" actions={<button>Lam moi</button>}>
          Noi dung
        </PageLayout>
      </ShellPageTitleContext.Provider>
    );
    const subhead = container.querySelector('.page-layout__subhead');
    expect(subhead).not.toBeNull();
    expect(within(subhead).getByRole('button', { name: 'Lam moi' })).toBeInTheDocument();
  });

  it('khong co subhead khi khong co actions lan meta', () => {
    const { container } = render(
      <ShellPageTitleContext.Provider value>
        <PageLayout title="Trang">Noi dung</PageLayout>
      </ShellPageTitleContext.Provider>
    );
    expect(container.querySelector('.page-layout__subhead')).toBeNull();
  });

  it('meta hien thi dang text thuan trong subhead', () => {
    const { container } = render(
      <ShellPageTitleContext.Provider value>
        <PageLayout title="Trang" meta={<span>Ky hien tai: 01/11/2026 - 27/11/2026</span>}>
          Noi dung
        </PageLayout>
      </ShellPageTitleContext.Provider>
    );
    const subhead = container.querySelector('.page-layout__subhead');
    expect(subhead).not.toBeNull();
    expect(within(subhead).getByText(/Ky hien tai/)).toBeInTheDocument();
  });

  it('vung main khong con lop dem p-6 trong shell', () => {
    const { container } = render(
      <ShellPageTitleContext.Provider value>
        <PageLayout title="Trang">Noi dung</PageLayout>
      </ShellPageTitleContext.Provider>
    );
    const main = container.querySelector('.page-layout__content');
    expect(main).not.toBeNull();
    expect(main.className).not.toMatch(/\bp-6\b/);
  });
});
