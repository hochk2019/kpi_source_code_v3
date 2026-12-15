import { describe, expect, it } from 'vitest';
import { canShowNotifications } from '../src/lib/notificationAccess.js';

describe('canShowNotifications', () => {
  it.each([
    ['null', null, false],
    ['undefined', undefined, false],
    ['empty object', {}, false],
    ['user without permissions', { username: 'an' }, true],
    ['user with empty permissions', { username: 'an', permissions: {} }, true],
    ['user with notificationView false (P9: quyen nay khong con tac dung)', { username: 'an', permissions: { notificationView: false } }, true],
    ['user with notificationView true', { username: 'an', permissions: { notificationView: true } }, true],
  ])('%s -> %s', (_label, auth, expected) => {
    expect(canShowNotifications(auth)).toBe(expected);
  });
});
