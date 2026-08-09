/**
 * SSEConnectionManager — PRD Fitur 05 §3/§4.2.
 *
 * ============================================================================
 * TECHNICAL DEBT (INTENTIONAL, per PRD §9 / CLAUDE.md §5):
 *
 *   This is an IN-MEMORY, SINGLE-INSTANCE connection registry. All open SSE
 *   `res` objects live only in this process's heap (two `Map`s below). If the
 *   backend ever runs as more than one instance (horizontal scaling, PM2
 *   cluster mode, multiple containers behind a load balancer, ...), a client
 *   connected to instance A will NEVER receive an event emitted by an action
 *   that happened to be handled by instance B — broadcasts only reach
 *   connections held by the SAME process that calls broadcastToProject/
 *   broadcastToUser.
 *
 *   This is an explicit, documented MVP decision (consistent with the
 *   cache/session strategy elsewhere in this codebase: single-instance first,
 *   Redis only when actually needed at scale). If/when this needs to scale
 *   horizontally, the fix is to swap the internal fan-out of
 *   broadcastToProject/broadcastToUser for a Redis Pub/Sub publish, with
 *   every instance subscribing to the relevant channels and re-emitting to
 *   its OWN local connections — the public API of this module (subscribe-,
 *   unsubscribe- and broadcast- methods) is designed to stay the same
 *   across that migration so callers (services/tasks.service.js etc.)
 *   never need to change.
 * ============================================================================
 *
 * Two independent registries:
 *   - projectConnections: Map<projectId(string), Set<{ res, userId }>>
 *     — one Set per project, used by the per-project stream
 *     (GET /api/projects/:projectId/stream). A single user can have MULTIPLE
 *     entries in the same project's Set (PRD §6.2 — same project open in two
 *     browser tabs = two independent connections, both must receive events).
 *   - userConnections: Map<userId(string), Set<res>>
 *     — one Set per user, used by the per-user notification stream
 *     (GET /api/notifications/stream).
 */

/**
 * Writes one SSE event frame to a single response stream. Swallows/logs
 * write errors instead of throwing — a broadcast fans out to potentially
 * many connections and one dead/half-closed socket must never abort
 * delivery to the rest (the actual cleanup for a dead connection happens
 * via `req.on('close', ...)` in controllers/stream.controller.js, not here).
 *
 * @param {import('http').ServerResponse} res
 * @param {string} eventName
 * @param {object} payload — MUST include `eventId` per CLAUDE.md §5 / PRD §5
 */
function writeEvent(res, eventName, payload) {
  try {
    if (payload && payload.eventId) {
      res.write(`id: ${payload.eventId}\n`);
    }
    res.write(`event: ${eventName}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  } catch (err) {
    console.error(`[sseConnectionManager] Failed to write "${eventName}" to a connection:`, err.message);
  }
}

class SSEConnectionManager {
  constructor() {
    /** @type {Map<string, Set<{ res: import('http').ServerResponse, userId: string }>>} */
    this.projectConnections = new Map();
    /** @type {Map<string, Set<import('http').ServerResponse>>} */
    this.userConnections = new Map();
  }

  // ---------------------------------------------------------------------
  // Project stream (per-project broadcast channel)
  // ---------------------------------------------------------------------

  /**
   * Registers a new project-stream connection. Returns the connection
   * handle (`{ res, userId }`) — the caller (controllers/stream.controller.js)
   * MUST hold onto this exact object and pass it back to
   * `unsubscribeFromProject` on disconnect (identity-based Set.delete, not a
   * re-constructed object).
   *
   * @param {string} projectId
   * @param {string} userId
   * @param {import('http').ServerResponse} res
   * @returns {{ res: import('http').ServerResponse, userId: string }}
   */
  subscribeToProject(projectId, userId, res) {
    const key = projectId.toString();
    if (!this.projectConnections.has(key)) {
      this.projectConnections.set(key, new Set());
    }
    const connection = { res, userId: userId.toString() };
    this.projectConnections.get(key).add(connection);
    return connection;
  }

  /**
   * @param {string} projectId
   * @param {{ res: import('http').ServerResponse, userId: string }} connection — the exact handle returned by subscribeToProject
   */
  unsubscribeFromProject(projectId, connection) {
    const key = projectId.toString();
    const set = this.projectConnections.get(key);
    if (!set) return;
    set.delete(connection);
    if (set.size === 0) {
      this.projectConnections.delete(key);
    }
  }

  /**
   * Broadcasts an event to every connection currently subscribed to
   * `projectId`, EXCEPT any connection belonging to `excludeUserId` (PRD §5 /
   * CLAUDE.md §5: "the user who performed the action never receives their
   * own event back — their client already did an optimistic update").
   *
   * @param {string} projectId
   * @param {string} eventName — `<fitur>.<aksi>`, e.g. 'task.moved'
   * @param {object} payload — MUST include `eventId` (UUID v4)
   * @param {string|null} [excludeUserId]
   */
  broadcastToProject(projectId, eventName, payload, excludeUserId = null) {
    const key = projectId.toString();
    const set = this.projectConnections.get(key);
    if (!set || set.size === 0) return;

    const excludeKey = excludeUserId ? excludeUserId.toString() : null;
    for (const connection of set) {
      if (excludeKey && connection.userId === excludeKey) continue;
      writeEvent(connection.res, eventName, payload);
    }
  }

  /**
   * PRD §6.4 — force-disconnect every connection a specific user has open to
   * a specific project's stream (used when that user is removed from the
   * project/org and must not keep receiving/appearing to have live access).
   * Ends the underlying response (closing the HTTP connection), which also
   * triggers the controller's own `req.on('close', ...)` cleanup.
   *
   * @param {string} projectId
   * @param {string} userId
   * @returns {number} how many connections were closed
   */
  closeUserProjectConnections(projectId, userId) {
    const key = projectId.toString();
    const set = this.projectConnections.get(key);
    if (!set || set.size === 0) return 0;

    const userKey = userId.toString();
    let closed = 0;
    for (const connection of Array.from(set)) {
      if (connection.userId === userKey) {
        set.delete(connection);
        try {
          connection.res.end();
        } catch (err) {
          console.error('[sseConnectionManager] Error force-closing project connection:', err.message);
        }
        closed += 1;
      }
    }
    if (set.size === 0) {
      this.projectConnections.delete(key);
    }
    return closed;
  }

  /**
   * Like closeUserProjectConnections, but across EVERY project this user is
   * currently subscribed to (used for org-wide removal, where the user loses
   * access to all of the org's projects at once).
   *
   * @param {string} userId
   * @returns {number} how many connections were closed
   */
  closeAllProjectConnectionsForUser(userId) {
    let closed = 0;
    for (const projectId of Array.from(this.projectConnections.keys())) {
      closed += this.closeUserProjectConnections(projectId, userId);
    }
    return closed;
  }

  getProjectConnectionCount(projectId) {
    return this.projectConnections.get(projectId.toString())?.size || 0;
  }

  // ---------------------------------------------------------------------
  // Notification stream (per-user broadcast channel)
  // ---------------------------------------------------------------------

  /**
   * @param {string} userId
   * @param {import('http').ServerResponse} res
   */
  subscribeToUser(userId, res) {
    const key = userId.toString();
    if (!this.userConnections.has(key)) {
      this.userConnections.set(key, new Set());
    }
    this.userConnections.get(key).add(res);
  }

  /**
   * @param {string} userId
   * @param {import('http').ServerResponse} res
   */
  unsubscribeFromUser(userId, res) {
    const key = userId.toString();
    const set = this.userConnections.get(key);
    if (!set) return;
    set.delete(res);
    if (set.size === 0) {
      this.userConnections.delete(key);
    }
  }

  /**
   * Broadcasts an event to every notification-stream connection a user has
   * open (e.g. 'notification.created'). No `excludeUserId` param here —
   * unlike project broadcasts, this channel IS the target user, there's no
   * "actor" to exclude from their own notification feed.
   *
   * @param {string} userId
   * @param {string} eventName
   * @param {object} payload — MUST include `eventId` (UUID v4)
   */
  broadcastToUser(userId, eventName, payload) {
    const key = userId.toString();
    const set = this.userConnections.get(key);
    if (!set || set.size === 0) return;

    for (const res of set) {
      writeEvent(res, eventName, payload);
    }
  }

  /** PRD §6.4-adjacent: force-close a user's notification-stream connections. */
  closeUserNotificationConnections(userId) {
    const key = userId.toString();
    const set = this.userConnections.get(key);
    if (!set || set.size === 0) return 0;

    let closed = 0;
    for (const res of Array.from(set)) {
      try {
        res.end();
      } catch (err) {
        console.error('[sseConnectionManager] Error force-closing notification connection:', err.message);
      }
      closed += 1;
    }
    this.userConnections.delete(key);
    return closed;
  }

  getUserConnectionCount(userId) {
    return this.userConnections.get(userId.toString())?.size || 0;
  }

  // ---------------------------------------------------------------------
  // Monitoring (PRD §9 — "log jumlah koneksi aktif secara periodik")
  // ---------------------------------------------------------------------

  /**
   * Snapshot of current in-memory connection counts — used for debug
   * logging (controllers/stream.controller.js logs on connect/disconnect)
   * and can be polled by an ops/monitoring script if needed later.
   */
  getStats() {
    let totalProjectConnections = 0;
    for (const set of this.projectConnections.values()) {
      totalProjectConnections += set.size;
    }
    let totalUserConnections = 0;
    for (const set of this.userConnections.values()) {
      totalUserConnections += set.size;
    }
    return {
      projects: this.projectConnections.size,
      totalProjectConnections,
      users: this.userConnections.size,
      totalUserConnections,
    };
  }
}

// Singleton — every service/controller imports this same instance so they
// all share one registry (that's the entire point of "in-memory, single
// process" — see the technical-debt note at the top of this file).
const sseConnectionManager = new SSEConnectionManager();

export default sseConnectionManager;
