import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DeclarationAlertConfigForm } from '@/components/importWorkspace/settings/DeclarationAlertConfigForm';

function alertApi(channel: string) {
  return {
    readAlertConfig: vi.fn().mockResolvedValue({
      enabled: true, thresholdDays: 2, autoResolveReviewed: true, channel,
    }),
    saveAlertConfig: vi.fn(),
  } as never;
}

describe('kênh gửi cảnh báo hiển thị tiếng Việt', () => {
  it('không hiển thị "audit" thô', async () => {
    render(<DeclarationAlertConfigForm api={alertApi('audit')} />);
    await waitFor(() => expect(screen.getByLabelText('Kênh gửi')).toBeTruthy());
    const input = screen.getByLabelText('Kênh gửi') as HTMLInputElement;
    expect(input.value).not.toBe('audit');
    expect(input.value).toMatch(/nhật ký/i);
  });
});