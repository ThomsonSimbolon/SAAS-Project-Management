import apiClient from '../lib/apiClient';

/**
 * Notification API calls — docs/PRD-Fitur-03-Comment-Collaboration.md
 * §4.3/§8.
 */

/** GET /api/notifications?isRead=&limit=20  200: { notifications: [...], unreadCount } */
export async function listNotifications({ isRead, limit = 20 } = {}) {
  const params = { limit };
  if (typeof isRead === 'boolean') params.isRead = isRead;
  const { data } = await apiClient.get('/api/notifications', { params });
  return data;
}

/** PATCH /api/notifications/:id/read  200: { success: true } */
export async function markNotificationRead(id) {
  const { data } = await apiClient.patch(`/api/notifications/${id}/read`);
  return data;
}

/** PATCH /api/notifications/mark-all-read  200: { success: true, count } */
export async function markAllNotificationsRead() {
  const { data } = await apiClient.patch('/api/notifications/mark-all-read');
  return data;
}
