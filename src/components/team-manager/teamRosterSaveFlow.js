const MST_KEYS = ['mst_rows_v2', 'mst_history_v1'];

/**
 * Lưu Tổ đội từ trang Tổ đội. Máy chủ lưu roster và đồng bộ gán MST trong cùng một thao tác (nhân viên đổi tên hoặc
 * chuyển tổ thì dòng gán MST đổi theo), nên giao diện không tự lưu lại bảng gán MST nữa: chỉ nạp lại gán MST và lịch
 * sử rồi chọn câu thông báo. Lỗi lưu ném lên để nơi gọi hiện câu của máy chủ và giữ roster đang sửa.
 */
export async function runTeamRosterSave({ roster, actor, detail, saveTeamRoster, refreshSharedKeys, getMSTMap, t }) {
  const { roster: saved, mstSync } = await saveTeamRoster(roster, { actor, detail });

  let message;
  if (mstSync?.status === 'unsupported') {
    message = 'Đã lưu Tổ đội. Chế độ lưu dự phòng chưa đồng bộ gán MST.';
  } else {
    message = (mstSync?.updatedRows ?? 0) > 0 ? t('team.saveSyncSuccess') : t('team.saveSuccess');
  }

  try {
    await refreshSharedKeys(MST_KEYS);
  } catch (error) {
    console.error(error);
    message = 'Đã lưu Tổ đội và gán MST nhưng chưa tải lại được danh sách gán MST. Vui lòng tải lại trang.';
  }

  return { roster: saved, message, mstRows: getMSTMap() };
}