import { describe, expect, it } from 'vitest';

import {
  agencyLabelProblem,
  computeAgencyLabel,
  normalizeAgencyLabel,
  shortenAgencyName,
  splitAgencyList,
} from '../../packages/domain/src/agencyLabel.js';
import { normalizeAgentName } from '../../server-v4/src/modules/hq-agencies/postgresHqAgenciesStore.ts';

describe('agencyLabel', () => {
  it('tách danh sách đại lý theo dấu phẩy, chấm phẩy, gạch đứng và xuống dòng', () => {
    expect(splitAgencyList('FC LOGISTICS, G&B;ABC|XYZ\nFC LOGISTICS')).toEqual([
      'FC LOGISTICS',
      'G&B',
      'ABC',
      'XYZ',
    ]);
  });

  it.each([
    ['Công ty TNHH FC LOGISTICS Việt Nam', '', 'FC LOGISTICS'],
    ['CÔNG TY TNHH FC LOGISTICS (VIETNAM)', '', 'FC LOGISTICS'],
    ['Công ty TNHH FC LOGISTICS Việt Nam', 'FCL', 'FCL'],
    ['Công ty Cổ phần Giao nhận G&B', '', 'Giao nhận G&B'],
    ['CTY CP ABC', '', 'ABC'],
    ['Công ty TNHH Việt Nam', '', 'Công ty TNHH Việt Nam'],
    ['', 'FCL', 'FCL'],
  ])('tính nhãn từ tên đầy đủ %s và tên ngắn %s', (fullName, shortName, expected) => {
    expect(computeAgencyLabel({ fullName, shortName })).toBe(expected);
  });

  it('báo lỗi empty khi cả tên ngắn và tên đầy đủ đều trống', () => {
    expect(agencyLabelProblem(computeAgencyLabel({ fullName: '', shortName: '' }))).toBe('empty');
  });

  it('báo lỗi separator khi nhãn có dấu phẩy, chấm phẩy hoặc gạch đứng', () => {
    expect(agencyLabelProblem(computeAgencyLabel({ fullName: '', shortName: 'A, B' }))).toBe('separator');
    expect(agencyLabelProblem('A;B')).toBe('separator');
    expect(agencyLabelProblem('A|B')).toBe('separator');
  });

  it('rút gọn tên theo dạng pháp lý dài nhất và hậu tố quốc gia', () => {
    expect(shortenAgencyName('Công ty trách nhiệm hữu hạn một thành viên ABC Việt Nam')).toBe('ABC');
    expect(shortenAgencyName('Chi nhánh Công ty ABC (vn)')).toBe('Công ty ABC');
  });

  it.each(['FCL', ' G&B ', 'Đại Lý Á Châu', 'FC LOGISTICS'])('normalize khớp normalizeAgentName: %s', (sample) => {
    expect(normalizeAgencyLabel(sample)).toBe(normalizeAgentName(sample));
  });
});
