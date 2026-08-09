import { useCallback, useEffect, useRef, useState } from 'react';
import { getAccessToken, setAccessToken } from './apiClient';
import * as authService from '../services/authService';

/**
 * Shared core of `useProjectStream`/`useNotificationStream`
 * (docs/PRD-Fitur-05-Realtime-SSE.md §4.4/§4.5): a native `EventSource`
 * subscription with `eventId` dedup, bounded reconnect/backoff, and a
 * connection-status flag the UI can render.
 *
 * Design notes (documented trade-offs, since the browser `EventSource` API
 * gives us very little to work with):
 * - `EventSource` can't read the HTTP status of a failed connection (no
 *   `response.status` on the error event) — so we can't tell a 401 (expired
 *   access token, PRD §6.1) apart from a transient network blip or a backend
 *   restart (PRD §6.3) from `onerror` alone. Pragmatic mitigation: we manage
 *   reconnection ourselves (closing the native EventSource and recreating it
 *   with a fresh URL) rather than relying on the browser's built-in retry,
 *   and we proactively refresh the access token before every retry after the
 *   first one — cheap (short-lived token, single POST) and it transparently
 *   covers the expired-token case without needing to guess the failure
 *   reason.
 * - Bounded exponential backoff (1s -> 2s -> 4s ... capped at 30s) with a
 *   max attempt count prevents an infinite reconnect loop against a server
 *   that keeps rejecting us (e.g. the user was removed from the project,
 *   PRD §6.4) or a session that's truly gone (refresh fails).
 */

const MAX_SEEN_EVENT_IDS = 500;
const MAX_RECONNECT_ATTEMPTS = 6;
const BASE_RECONNECT_DELAY_MS = 1000;
const MAX_RECONNECT_DELAY_MS = 30000;
// Refresh the access token before every retry EXCEPT the very first one, so
// a one-off network blip that resolves on the first retry doesn't pay for an
// extra round-trip.
const REFRESH_BEFORE_ATTEMPT = 1;

/**
 * @param {object} options
 * @param {boolean} options.enabled - subscribe only while true (e.g. a valid id is known).
 * @param {(token: string) => string} options.buildUrl - builds the full stream URL for the current access token.
 * @param {string[]} options.eventTypes - SSE `event:` names to listen for (fitur event contract, PRD §5).
 * @param {(type: string, payload: object) => void} [options.onEvent] - called once per de-duplicated event.
 * @returns {{ status: 'connecting' | 'open' | 'reconnecting' | 'failed' }}
 */
export function useEventStream({ enabled, buildUrl, eventTypes, onEvent }) {
  const [status, setStatus] = useState('connecting');

  const seenEventIdsRef = useRef(new Set());
  const seenOrderRef = useRef([]);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef(null);
  const esRef = useRef(null);
  const closedRef = useRef(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  // Dedup on `eventId` (mandatory per PRD §5's event contract). Bounded via
  // FIFO eviction so a long-lived connection can't leak memory.
  const isDuplicate = useCallback((eventId) => {
    if (!eventId) return false; // can't dedup without an id — let it through
    if (seenEventIdsRef.current.has(eventId)) return true;
    seenEventIdsRef.current.add(eventId);
    seenOrderRef.current.push(eventId);
    if (seenOrderRef.current.length > MAX_SEEN_EVENT_IDS) {
      const oldest = seenOrderRef.current.shift();
      seenEventIdsRef.current.delete(oldest);
    }
    return false;
  }, []);

  useEffect(() => {
    if (!enabled) {
      setStatus('connecting');
      return undefined;
    }

    closedRef.current = false;
    reconnectAttemptsRef.current = 0;

    function scheduleReconnect() {
      if (closedRef.current) return;
      reconnectAttemptsRef.current += 1;
      if (reconnectAttemptsRef.current > MAX_RECONNECT_ATTEMPTS) {
        setStatus('failed');
        return;
      }
      setStatus('reconnecting');
      const attempt = reconnectAttemptsRef.current;
      const delay = Math.min(BASE_RECONNECT_DELAY_MS * 2 ** (attempt - 1), MAX_RECONNECT_DELAY_MS);
      reconnectTimerRef.current = setTimeout(async () => {
        if (closedRef.current) return;
        if (attempt >= REFRESH_BEFORE_ATTEMPT) {
          try {
            const data = await authService.refreshAccessToken();
            setAccessToken(data.accessToken);
          } catch {
            // Refresh genuinely failed (session gone) — stop retrying instead
            // of hammering the server with connections that will never work.
            if (!closedRef.current) setStatus('failed');
            return;
          }
        }
        if (!closedRef.current) connect();
      }, delay);
    }

    function connect() {
      const token = getAccessToken();
      if (!token) {
        // No session yet (auth still initializing) — wait and retry instead
        // of opening a connection guaranteed to be rejected.
        scheduleReconnect();
        return;
      }

      setStatus((prev) => (prev === 'open' ? 'open' : 'connecting'));
      const es = new EventSource(buildUrl(token));
      esRef.current = es;

      es.onopen = () => {
        if (closedRef.current || esRef.current !== es) return;
        reconnectAttemptsRef.current = 0;
        setStatus('open');
      };

      eventTypes.forEach((type) => {
        es.addEventListener(type, (event) => {
          let data;
          try {
            data = event.data ? JSON.parse(event.data) : {};
          } catch {
            return; // malformed payload — ignore rather than crash the stream
          }
          if (isDuplicate(data.eventId)) return;
          onEventRef.current?.(type, data);
        });
      });

      es.onerror = () => {
        if (esRef.current === es) esRef.current = null;
        es.close();
        if (closedRef.current) return;
        scheduleReconnect();
      };
    }

    connect();

    return () => {
      closedRef.current = true;
      clearTimeout(reconnectTimerRef.current);
      esRef.current?.close();
      esRef.current = null;
    };
    // eventTypes is expected to be a stable (module-level) array reference;
    // buildUrl should be memoized by the caller against whatever identifies
    // the stream (projectId, etc).
  }, [enabled, buildUrl, eventTypes, isDuplicate]);

  return { status };
}
