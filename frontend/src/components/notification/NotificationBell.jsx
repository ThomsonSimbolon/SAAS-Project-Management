import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useNotifications from '../../hooks/useNotifications';
import NotificationPanel from './NotificationPanel';

/**
 * Bell icon + unread badge in the top bar (PRD-Fitur-03 §4.3). Replaces the
 * disabled placeholder from Fitur 02/04 — clicking it now opens a dropdown
 * with the latest 20 notifications.
 */
export default function NotificationBell() {
  const { notifications, unreadCount, isLoading, markAsRead, markAllAsRead } = useNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) setIsOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  async function handleSelect(notification) {
    setIsOpen(false);
    await markAsRead(notification._id);
    const { projectId, taskId, commentId } = notification.payload || {};
    if (projectId && taskId) {
      navigate(`/projects/${projectId}?taskId=${taskId}${commentId ? `&commentId=${commentId}` : ''}`);
    }
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={unreadCount > 0 ? `Notifikasi, ${unreadCount} belum dibaca` : 'Notifikasi'}
        aria-expanded={isOpen}
        className="relative rounded-md p-2 text-text-muted hover:bg-bg-subtle"
      >
        🔔
        {unreadCount > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-status-danger px-1 text-[10px] font-semibold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <NotificationPanel
          notifications={notifications}
          isLoading={isLoading}
          unreadCount={unreadCount}
          onSelect={handleSelect}
          onMarkAllRead={markAllAsRead}
        />
      )}
    </div>
  );
}
