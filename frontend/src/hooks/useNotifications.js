import { useCallback, useEffect, useRef, useState } from 'react';
import * as notificationService from '../services/notificationService';
import useNotificationStream from './useNotificationStream';

/**
 * Notification center state (PRD-Fitur-03 §4.3): latest 20 + unread count,
 * with optimistic mark-as-read / mark-all-read. Realtime push is now wired
 * via `useNotificationStream` (PRD-Fitur-05 §4.5): a `notification.created`
 * event triggers a silent re-fetch (its payload is just `{ notificationId,
 * userId, eventId }` — no body, and there's no "get one notification"
 * endpoint — so a full re-fetch of the list + unread count is the only way
 * to get the actual content, and it's naturally idempotent against
 * duplicate/echoed events).
 */
export default function useNotifications() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const hasLoadedRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const data = await notificationService.listNotifications({ limit: 20 });
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount ?? 0);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
      hasLoadedRef.current = true;
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleStreamEvent = useCallback(
    (type) => {
      if (type !== 'notification.created') return;
      // Only re-fetch once the initial load has landed, so a stream event
      // that races the first GET can't clobber it with a second isLoading flash.
      if (!hasLoadedRef.current) return;
      refresh();
    },
    [refresh]
  );

  const { status: streamStatus } = useNotificationStream(handleStreamEvent);

  const markAsRead = useCallback(
    async (id) => {
      const target = notifications.find((n) => n._id === id);
      if (!target || target.isRead) return;
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        await notificationService.markNotificationRead(id);
      } catch {
        refresh();
      }
    },
    [notifications, refresh]
  );

  const markAllAsRead = useCallback(async () => {
    const previousNotifications = notifications;
    const previousUnread = unreadCount;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await notificationService.markAllNotificationsRead();
    } catch {
      setNotifications(previousNotifications);
      setUnreadCount(previousUnread);
    }
  }, [notifications, unreadCount]);

  return { notifications, unreadCount, isLoading, error, refresh, markAsRead, markAllAsRead, streamStatus };
}
