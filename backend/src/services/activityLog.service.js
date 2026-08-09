import ActivityLog from '../models/ActivityLog.js';

/**
 * Thin wrapper around ActivityLog.create — PRD Fitur 02 §3/§9 ("Semua
 * perubahan task (create/move/update/archive) tercatat di ActivityLog").
 * Never throws into the caller's happy path: logging failures are logged
 * to console but must not block the primary action from succeeding.
 *
 * @param {{ projectId: string, taskId?: string|null, actorId: string, action: string, meta?: object }} params
 */
export async function logActivity({ projectId, taskId = null, actorId, action, meta = {} }) {
  try {
    await ActivityLog.create({ projectId, taskId, actorId, action, meta });
  } catch (err) {
    console.error('[activityLog.service] Failed to write activity log:', err);
  }
}

export default { logActivity };
