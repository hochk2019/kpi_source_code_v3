// Nhóm phiếu động (loại phiếu tự tạo qua danh mục) phải xuất hiện trong báo cáo
// theo thứ tự xác định, bất kể chúng được đăng ký vào registry theo thứ tự nào.
// Trước fix: order = GROUP_REGISTRY.size lúc đăng ký → phụ thuộc thứ tự request
// đầu tiên chạm tới loại phiếu đó trong tiến trình → hai lần khởi động lại máy chủ
// có thể ra hai thứ tự khác nhau cho cùng một dữ liệu.
import { describe, expect, it } from 'vitest';
import {
  addAdjustmentTotals,
  createAdjustmentTotals,
  resolveAdjustmentGroup,
  toAdjustmentTotalsArray,
} from '../packages/domain/src/kpiAdjustments.js';

// Khóa riêng cho file này — registry là global trong tiến trình, không được trùng
// với bất kỳ loại phiếu nào test khác dùng.
const KEY_ZETA = 'customzzordzeta';
const KEY_ALPHA = 'customzzordalpha';

describe('thứ tự nhóm phiếu động', () => {
  it('không phụ thuộc thứ tự đăng ký trong tiến trình', () => {
    // Đăng ký zeta TRƯỚC alpha — trường hợp xấu nhất: nếu order theo thứ tự
    // đăng ký thì zeta đứng trước dù tên đứng sau.
    resolveAdjustmentGroup(KEY_ZETA);
    resolveAdjustmentGroup(KEY_ALPHA);

    const totals = createAdjustmentTotals();
    addAdjustmentTotals(totals, KEY_ZETA, 2, 1);
    addAdjustmentTotals(totals, KEY_ALPHA, 1, 1);

    const arr = toAdjustmentTotalsArray(totals);
    const dynamicKeys = arr
      .filter((entry) => entry.key === KEY_ALPHA || entry.key === KEY_ZETA)
      .map((entry) => entry.key);
    expect(dynamicKeys).toEqual([KEY_ALPHA, KEY_ZETA]);
  });

  it('order của các nhóm động là một hằng số giống nhau', () => {
    resolveAdjustmentGroup(KEY_ZETA);
    resolveAdjustmentGroup(KEY_ALPHA);

    const totals = createAdjustmentTotals();
    addAdjustmentTotals(totals, KEY_ZETA, 2, 1);
    addAdjustmentTotals(totals, KEY_ALPHA, 1, 1);

    const arr = toAdjustmentTotalsArray(totals);
    const dynamicOrders = arr
      .filter((entry) => entry.key === KEY_ALPHA || entry.key === KEY_ZETA)
      .map((entry) => entry.order);
    expect(dynamicOrders).toHaveLength(2);
    expect(dynamicOrders[0]).toBe(dynamicOrders[1]);
    // Nhóm động luôn đứng sau mọi nhóm tĩnh (order tĩnh nhỏ hơn).
    const staticOrders = arr
      .filter((entry) => entry.key !== KEY_ALPHA && entry.key !== KEY_ZETA)
      .map((entry) => entry.order);
    for (const order of staticOrders) {
      expect(dynamicOrders[0]).toBeGreaterThanOrEqual(order);
    }
  });
});
