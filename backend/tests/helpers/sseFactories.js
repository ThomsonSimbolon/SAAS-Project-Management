/**
 * SSE helper factories — utilities for testing Server-Sent Events streams.
 *
 * SSE is a long-lived streaming connection that does not fit the request/response
 * pattern of typical HTTP testing. These utilities handle:
 * - Opening a connection and keeping it alive
 * - Parsing SSE frame format (event, id, data, comments)
 * - Collecting events until a condition is met or timeout
 * - Gracefully closing connections
 *
 * Each connection MUST be explicitly closed to prevent test hangs and resource leaks.
 */

import http from 'http';
import { URL } from 'url';

/**
 * Opens an SSE stream connection and collects events until a condition is met.
 *
 * @param {string} baseUrl — full URL (e.g. 'http://localhost:5000')
 * @param {string} endpoint — path (e.g. '/api/projects/proj123/stream')
 * @param {string} token — access token (will be passed as ?token query param)
 * @param {object} options
 *   @param {Function} collectUntil — callback(event) returning true to stop collecting
 *   @param {number} timeout — milliseconds to wait before rejecting (default 5000)
 *   @param {number} maxEvents — max events to collect before stopping (default 100)
 * @returns {Promise<{ events: Array, close: Function }>}
 */
export async function openStreamConnection(baseUrl, endpoint, token, options = {}) {
  const {
    collectUntil = () => false,
    timeout = 5000,
    maxEvents = 100,
  } = options;

  return new Promise((resolve, reject) => {
    let resolved = false;
    const events = [];
    let buffer = '';
    let currentEvent = {};

    // Build full URL with token query param
    const url = new URL(endpoint, baseUrl);
    url.searchParams.set('token', token);

    const timeoutId = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        httpReq.destroy();
        resolve({
          events,
          close: () => {
            try {
              httpReq.destroy();
            } catch {
              // Already destroyed
            }
          },
        });
      }
    }, timeout);

    /**
     * Parse a single SSE frame line.
     * Per RFC 7118, a complete event is delimited by an empty line.
     * Returns the event object if frame is complete, null otherwise.
     */
    const parseSSELine = (line) => {
      if (line === '') {
        // End of event frame
        if (currentEvent.event && currentEvent.data !== undefined) {
          const event = {
            type: currentEvent.event,
            data: currentEvent.data.startsWith('{')
              ? JSON.parse(currentEvent.data)
              : currentEvent.data,
          };
          if (currentEvent.id) {
            event.id = currentEvent.id;
          }
          currentEvent = {};
          return event;
        }
        currentEvent = {};
        return null;
      }

      // Comment (heartbeat) — skip
      if (line.startsWith(':')) {
        return null;
      }

      // Field parsing
      if (line.startsWith('event: ')) {
        currentEvent.event = line.slice(7);
      } else if (line.startsWith('data: ')) {
        currentEvent.data = line.slice(6);
      } else if (line.startsWith('id: ')) {
        currentEvent.id = line.slice(4);
      }

      return null;
    };

    const httpReq = http.get(url.href, (res) => {
      // Consume response data (SSE frames)
      res.on('data', (chunk) => {
        buffer += chunk.toString();
        const lines = buffer.split('\n');

        // Keep the last (possibly incomplete) line in buffer
        buffer = lines[lines.length - 1];

        // Process all complete lines
        for (let i = 0; i < lines.length - 1; i++) {
          const event = parseSSELine(lines[i]);
          if (event) {
            events.push(event);

            // Stop collecting if condition met or max reached
            if (collectUntil(event) || events.length >= maxEvents) {
              if (!resolved) {
                resolved = true;
                clearTimeout(timeoutId);
                httpReq.destroy();
                resolve({
                  events,
                  close: () => {
                    try {
                      httpReq.destroy();
                    } catch {
                      // Already closed
                    }
                  },
                });
              }
              return;
            }
          }
        }
      });

      res.on('error', (err) => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timeoutId);
          reject(err);
        }
      });

      res.on('end', () => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timeoutId);
          resolve({
            events,
            close: () => {
              // Already ended
            },
          });
        }
      });
    });

    httpReq.on('error', (err) => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeoutId);
        reject(err);
      }
    });
  });
}

/**
 * Convenience helper: wait for a specific event type to arrive.
 * Useful for the common pattern: "open stream, wait for X event, then close".
 *
 * @param {string} baseUrl
 * @param {string} endpoint
 * @param {string} token
 * @param {string} eventType — the event type to wait for (e.g. 'task.created')
 * @param {number} timeout — default 5000ms
 * @returns {Promise<{ event: object, close: Function }>}
 */
export async function waitForStreamEvent(baseUrl, endpoint, token, eventType, timeout = 5000) {
  const { events, close } = await openStreamConnection(
    baseUrl,
    endpoint,
    token,
    {
      collectUntil: (event) => event.type === eventType,
      timeout,
    }
  );

  const event = events.find((e) => e.type === eventType);
  if (!event) {
    close();
    throw new Error(`Expected event "${eventType}" not found in stream`);
  }

  return { event, close };
}

/**
 * Convenience helper: collect all events from stream until timeout.
 * Useful for scenarios like "verify both user A and user B receive the same event".
 *
 * @param {string} baseUrl
 * @param {string} endpoint
 * @param {string} token
 * @param {number} timeout — how long to listen (default 3000ms)
 * @returns {Promise<{ events: Array, close: Function }>}
 */
export async function collectStreamEvents(baseUrl, endpoint, token, timeout = 3000) {
  return openStreamConnection(baseUrl, endpoint, token, { timeout });
}

/**
 * Helper to fetch organization invitation token from DB (similar to getVerificationToken).
 * Used because email is a no-op in tests, so we can't parse tokens from email.
 *
 * @param {string} orgId
 * @param {string} email
 * @returns {Promise<string>} — invitation token
 */
export async function getInvitationToken(orgId, email) {
  const { default: OrganizationInvitation } = await import('../../src/models/OrganizationInvitation.js');

  const doc = await OrganizationInvitation.findOne({
    orgId,
    email: email.toLowerCase(),
    status: 'pending',
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  if (!doc) {
    throw new Error(`No valid invitation token found for ${email} in org ${orgId}`);
  }

  return doc.token;
}
