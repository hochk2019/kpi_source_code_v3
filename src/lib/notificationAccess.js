export function canShowNotifications(auth) {
  if (!auth || !auth.username) {
    return false;
  }
  if (auth.permissions?.notificationView === false) {
    return false;
  }
  return true;
}
