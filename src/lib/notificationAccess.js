// admin-area-upgrade E2 (design 3.3 P9): chuong hien cho moi nguoi da dang nhap;
// quyen notificationView khong con tac dung (xoa khoi P9 permissions).
export function canShowNotifications(auth) {
  return Boolean(auth && auth.username);
}
