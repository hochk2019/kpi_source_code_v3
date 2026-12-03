import { describe, expect, it } from 'vitest';

import { eventText } from '@/components/team-roster/model/eventText.js';

// Mỗi dòng của bảng 6.5 là một test. Payload khớp shape server ghi trong team_events (mục 5.2).
describe('eventText (bảng 6.5)', () => {
  it('team_created', () => {
    expect(eventText({ type: 'team_created', payload: { name: 'Tổ 3' } })).toBe('Thêm tổ mới: Tổ 3.');
  });

  it('team_renamed không có dòng nào đổi: chỉ câu đổi tên', () => {
    expect(eventText({ type: 'team_renamed', payload: { from: 'Tổ 1', to: 'Tổ Một', declarations: 0, adjustments: 0 } }))
      .toBe('Đổi tên tổ: Tổ 1 thành Tổ Một.');
  });

  it('team_renamed có số dòng: thêm mệnh đề cập nhật', () => {
    expect(eventText({ type: 'team_renamed', payload: { from: 'Tổ 1', to: 'Tổ Một', declarations: 12, adjustments: 3 } }))
      .toBe('Đổi tên tổ: Tổ 1 thành Tổ Một. Cập nhật 12 tờ khai, 3 điểm cộng trừ.');
  });

  it('team_removed', () => {
    expect(eventText({ type: 'team_removed', payload: { name: 'Tổ 3' } })).toBe('Xóa tổ: Tổ 3.');
  });

  it('teams_reordered', () => {
    expect(eventText({ type: 'teams_reordered', payload: { order: ['Tổ 2', 'Tổ 1', 'Tổ 3'] } }))
      .toBe('Sắp lại thứ tự tổ: Tổ 2, Tổ 1, Tổ 3.');
  });

  it('lead_changed khi đặt', () => {
    expect(eventText({ type: 'lead_changed', payload: { teamName: 'Tổ 1', from: '', to: 'Trần Văn Minh' } }))
      .toBe('Trần Văn Minh làm trưởng tổ của Tổ 1.');
  });

  it('lead_changed khi gỡ', () => {
    expect(eventText({ type: 'lead_changed', payload: { teamName: 'Tổ 1', from: 'Trần Văn Minh', to: '' } }))
      .toBe('Tổ 1 không còn trưởng tổ (trước là Trần Văn Minh).');
  });

  it('member_added', () => {
    expect(eventText({ type: 'member_added', payload: { name: 'Lan', teamName: 'Tổ 2' } })).toBe('Thêm Lan vào Tổ 2.');
  });

  it('member_updated chỉ đổi ghi chú: mở đầu bằng tên', () => {
    const event = { type: 'member_updated', payload: { name: 'Lan', changes: [{ field: 'notes', from: '', to: 'Phụ trách xuất' }] } };
    expect(eventText(event)).toBe('Lan: Ghi chú: Phụ trách xuất.');
  });

  it('member_updated đổi tên: không mở đầu bằng tên; alias trống là "không có"', () => {
    const event = {
      type: 'member_updated',
      payload: {
        name: 'Nguyễn Thị Hương',
        changes: [
          { field: 'name', from: 'Hương', to: 'Nguyễn Thị Hương' },
          { field: 'aliases', from: 'Huong NT', to: '' },
        ],
      },
    };
    expect(eventText(event)).toBe('Đổi tên Hương thành Nguyễn Thị Hương; Tên gọi khác: không có.');
  });

  it('member_updated xóa ghi chú: "trống"', () => {
    const event = { type: 'member_updated', payload: { name: 'Lan', changes: [{ field: 'notes', from: 'abc', to: '' }] } };
    expect(eventText(event)).toBe('Lan: Ghi chú: trống.');
  });

  it('member_moved không restamp', () => {
    expect(eventText({ type: 'member_moved', payload: { name: 'Lê Thu Hằng', fromTeam: 'Tổ 1', toTeam: 'Tổ 2', from: '2026-11-01' } }))
      .toBe('Chuyển Lê Thu Hằng từ Tổ 1 sang Tổ 2 từ 01/11/2026.');
  });

  it('member_moved có restamp: thêm số tờ khai', () => {
    expect(eventText({ type: 'member_moved', payload: { name: 'Lê Thu Hằng', fromTeam: 'Tổ 1', toTeam: 'Tổ 2', from: '2026-11-01', declarations: 58 } }))
      .toBe('Chuyển Lê Thu Hằng từ Tổ 1 sang Tổ 2 từ 01/11/2026. Cập nhật tổ trên 58 tờ khai.');
  });

  it('member_left', () => {
    expect(eventText({ type: 'member_left', payload: { name: 'Vũ Bảo', teamName: 'Tổ 1', from: '2026-10-01' } }))
      .toBe('Vũ Bảo (Tổ 1) nghỉ từ 01/10/2026.');
  });

  it('member_returned', () => {
    expect(eventText({ type: 'member_returned', payload: { name: 'Vũ Bảo', teamName: 'Tổ 1', from: '2026-11-15' } }))
      .toBe('Vũ Bảo đi làm lại ở Tổ 1 từ 15/11/2026.');
  });

  it('member_removed', () => {
    expect(eventText({ type: 'member_removed', payload: { name: 'Lan', teamName: 'Tổ 2' } })).toBe('Xóa Lan khỏi Tổ 2.');
  });

  it('roster_replaced', () => {
    expect(eventText({ type: 'roster_replaced', payload: { teams: 3, members: 18 } }))
      .toBe('Lưu lại toàn bộ danh sách (3 tổ, 18 nhân viên).');
  });

  it('loại không biết: câu mặc định', () => {
    expect(eventText({ type: 'something_new', payload: {} })).toBe('Thay đổi khác.');
  });
});
