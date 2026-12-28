import { describe, expect, it } from 'vitest';

import { reportAnswerCheck } from '../../server-v4/src/modules/ai-assistant/aiReportVerification.js';

const period = { from: '2026-12-01', to: '2026-12-31' };
const source = '/?tab=reports&view=overview&range=custom&from=2026-12-01&to=2026-12-31';
const reports = [{ ky: period, to_khai: 2195, diem_kpi: 4468.4, ky_truoc: { from: '2026-11-01', to: '2026-11-30' } }];
const check = (answer: string) => reportAnswerCheck(answer, reports, new Set([source]), period);

describe('reportAnswerCheck', () => {
  it.each([
    '2.195 tờ, 4.468,4 điểm KPI.',
    '2,195 tờ, 4,468.4 điểm KPI.',
    '2\u202f195 tờ, 4468,4 điểm KPI.',
  ])('đối chiếu số đã định dạng và nguồn hợp lệ %s', (answer) => {
    expect(check(`1. [Mã\u202f8] có ${answer} Kỳ 1/12/2026–31/12/2026. [Nguồn](${source})`)).toEqual({ ok: true, hasNumbers: true });
  });

  it('từ chối số, ngày hoặc liên kết không tìm được trong nguồn', () => {
    expect(check('Có 2.196 tờ.').ok).toBe(false);
    expect(check('Có 2.195 tờ đến 30/12/2026.').ok).toBe(false);
    expect(check('Có 2.195 tờ. [Nguồn](/?tab=reports&view=hq)').ok).toBe(false);
  });

  it('cho nhắc đến kỳ trước khi nguồn có kỳ trước, nhưng từ chối khi công cụ đọc sai kỳ chính', () => {
    expect(check('Kỳ so sánh từ 2026\u201111\u201101 đến 30/11/2026.').ok).toBe(true);
    expect(reportAnswerCheck('2.195 tờ', reports, new Set([source]), { ...period, from: '2026-12-02' }).ok).toBe(false);
  });
});
