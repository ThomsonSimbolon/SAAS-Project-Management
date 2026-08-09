import { useCallback } from 'react';
import { useEventStream } from '../lib/sseStream';
import { API_BASE_URL } from '../lib/apiClient';

/**
 * SSE event names this project stream carries — union of every fitur that
 * broadcasts to `Map<projectId, Set<res>>` (docs/PRD-Fitur-05 §5): tasks
 * (Fitur 02), comments/attachments (Fitur 03), and org membership changes
 * relevant to this project (Fitur 04).
 */
const PROJECT_EVENT_TYPES = [
  'task.created',
  'task.updated',
  'task.moved',
  'task.archived',
  'comment.created',
  'comment.updated',
  'comment.deleted',
  'attachment.added',
  'attachment.removed',
  'member.joined',
];

/**
 * Subscribes to `GET /api/projects/:projectId/stream?token=<accessToken>`
 * (PRD-Fitur-05 §4.1/§4.4) for as long as the caller is mounted with a given
 * `projectId`. Closes and reopens automatically when `projectId` changes,
 * and always closes on unmount (no dangling connections).
 *
 * `onEvent(type, payload)` fires once per de-duplicated event (dedup is by
 * `eventId`, handled in `useEventStream`). The backend never echoes an
 * actor's own action back to them, but callers should still apply updates in
 * an idempotent way (e.g. replace-by-id, or a silent re-fetch for events
 * whose payload is too thin to patch state directly) so an unexpected echo
 * or a reconnect-driven duplicate can never cause a double-update or a
 * visible flicker.
 *
 * @param {string | undefined | null} projectId
 * @param {(type: string, payload: object) => void} onEvent
 * @returns {{ status: 'connecting' | 'open' | 'reconnecting' | 'failed' }}
 */
export default function useProjectStream(projectId, onEvent) {
  const buildUrl = useCallback(
    (token) => `${API_BASE_URL}/api/projects/${projectId}/stream?token=${encodeURIComponent(token)}`,
    [projectId]
  );

  return useEventStream({
    enabled: Boolean(projectId),
    buildUrl,
    eventTypes: PROJECT_EVENT_TYPES,
    onEvent,
  });
}
