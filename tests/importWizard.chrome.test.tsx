import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ListChecks } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImportWizardStepper } from '@/components/importWorkspace/importWizard/ImportWizardStepper';
import { ImportWizardFooter } from '@/components/importWorkspace/importWizard/ImportWizardFooter';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';

afterEach(cleanup);

describe('ImportWizardStepper', () => {
  it.each([1, 2, 3, 4] as const)('chỉ bước %s có aria-current="step"', (step) => {
    const { container } = render(<ImportWizardStepper currentStep={step} />);
    const items = container.querySelectorAll('ol > li');
    expect(items).toHaveLength(4);
    items.forEach((li, i) => {
      if (i + 1 === step) expect(li.getAttribute('aria-current')).toBe('step');
      else expect(li.hasAttribute('aria-current')).toBe(false);
    });
  });

  it('hiện nhãn bước, danh sách có aria-label và ẩn dưới sm', () => {
    render(<ImportWizardStepper currentStep={2} />);
    expect(screen.getByText('Bước 2/4 · Kiểm tra')).toBeTruthy();
    const list = screen.getByLabelText(IMPORT_COPY.wizard.stepperAriaLabel, { selector: 'ol' });
    expect(list.className).toContain('hidden');
    expect(list.className).toContain('sm:flex');
  });

  it('progressbar mobile có aria-valuenow/min/max và chỉ hiện dưới sm', () => {
    render(<ImportWizardStepper currentStep={3} />);
    const bar = screen.getByRole('progressbar');
    expect(bar.getAttribute('aria-valuenow')).toBe('3');
    expect(bar.getAttribute('aria-valuemin')).toBe('1');
    expect(bar.getAttribute('aria-valuemax')).toBe('4');
    expect(bar.className).toContain('sm:hidden');
    expect((bar.firstElementChild as HTMLElement).style.width).toBe('75%');
  });

  it('bước đã qua có icon Check, stepper không có phần tử bấm được', () => {
    const { container } = render(<ImportWizardStepper currentStep={3} />);
    expect(container.querySelectorAll('ol svg')).toHaveLength(2);
    expect(container.querySelectorAll('button, a')).toHaveLength(0);
  });
});

describe('ImportWizardFooter', () => {
  it('gọi onBack và onPrimary, nút có chiều cao h-11 sm:h-9', () => {
    const onBack = vi.fn();
    const onPrimary = vi.fn();
    render(
      <ImportWizardFooter
        backLabel="Quay lại"
        onBack={onBack}
        primaryLabel="Tiếp tục"
        primaryIcon={ListChecks}
        onPrimary={onPrimary}
      />,
    );
    const primary = screen.getByRole('button', { name: 'Tiếp tục' });
    expect(primary.className).toContain('h-11');
    expect(primary.className).toContain('sm:h-9');
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    fireEvent.click(primary);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onPrimary).toHaveBeenCalledTimes(1);
  });

  it('primaryDisabled vô hiệu nút và gắn aria-describedby', () => {
    const onPrimary = vi.fn();
    render(
      <>
        <p id="why">Chưa chọn file</p>
        <ImportWizardFooter primaryLabel="Kiểm tra dữ liệu" onPrimary={onPrimary} primaryDisabled primaryDescribedBy="why" />
      </>,
    );
    const primary = screen.getByRole('button', { name: 'Kiểm tra dữ liệu' }) as HTMLButtonElement;
    expect(primary.disabled).toBe(true);
    expect(primary.getAttribute('aria-describedby')).toBe('why');
    fireEvent.click(primary);
    expect(onPrimary).not.toHaveBeenCalled();
  });

  it('primaryBusy: disabled, aria-busy và spinner motion-safe:animate-spin', () => {
    const { container } = render(<ImportWizardFooter primaryLabel="Đang kiểm tra…" primaryBusy primaryIcon={ListChecks} />);
    const primary = screen.getByRole('button', { name: 'Đang kiểm tra…' }) as HTMLButtonElement;
    expect(primary.disabled).toBe(true);
    expect(primary.getAttribute('aria-busy')).toBe('true');
    const svgs = container.querySelectorAll('svg');
    expect(svgs).toHaveLength(1);
    expect(svgs[0].getAttribute('class')).toContain('motion-safe:animate-spin');
    expect(svgs[0].getAttribute('aria-hidden')).toBe('true');
  });

  it('không có back/primary label thì không render nút; container sticky trên mobile', () => {
    const { container } = render(<ImportWizardFooter />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toContain('sticky');
    expect(root.className).toContain('sm:static');
  });

  it('backDisabled vô hiệu nút quay lại', () => {
    render(<ImportWizardFooter backLabel="Quay lại" backDisabled />);
    expect((screen.getByRole('button', { name: 'Quay lại' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
