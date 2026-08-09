import { useCallback } from 'react';
import { useEventStream } from '../lib/sseStream';
import { API_BASE_URL } from '../lib/apiClient';

/** Per-user notification stream carries only this one event (PRD-Fitur-05 §5/§4.5). */
const NOTIFICATION_EVENT_TYPES = ['notification.created'];

/**
 * Subscribes to `GET /api/notifications/stream?token=<accessToken>`
 * (PRD-Fitur-05 §4.5): a per-user stream, separate from any project stream,
 * meant to be opened once per session (independent of which project — if
 * any — is currently being viewed) so the notification badge stays live.
 *
 * The `notification.created` payload only carries `{ notificationId,
 * userId, eventId }` (PRD-Fitur-03 §5) — no notification body — and there's
 * no "get one notification" endpoint in the API contract, so callers are
 * expected to react by re-fetching the notification list/unread count
 * rather than trying to patch state from the payload alone.
 *
 * @param {(type: string, payload: object) => void} onEvent
 * @param {{ enabled?: boolean }} [options]
 * @returns {{ status: 'connecting' | 'open' | 'reconnecting' | 'failed' }}
 */
export default function useNotificationStream(onEvent, { enabled = true } = {}) {
  const buildUrl = useCallback((token) => `${API_BASE_URL}/api/notifications/stream?token=${encodeURIComponent(token)}`, []);

  return useEventStream({
    enabled,
    buildUrl,
    eventTypes: NOTIFICATION_EVENT_TYPES,
    onEvent,
  });
}
