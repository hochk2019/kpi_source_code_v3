import { ACCESS as copy } from "../adminCopy.js";

// admin-area-upgrade D4 (design 10.5): quy tac ten may hien thi — tach rieng de ca view va
// dialog dung chung ma khong can export ham thuan tu file component (react-refresh).

/** Ten hien thi dong mot cua o may: label, roi ten mang, roi `Chua co ten` (design 10.5). */
export function machinePrimaryName(machine) {
  if (machine.label) return machine.label;
  if (machine.machineName) return machine.machineName;
  return copy.machines.unnamed;
}
