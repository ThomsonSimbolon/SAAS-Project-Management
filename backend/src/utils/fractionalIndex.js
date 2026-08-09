/**
 * Fractional indexing helpers for Task.order — PRD Fitur 02 §6.2/§6.3.
 *
 * Why fractional index: when a task is dragged to a new position we only
 * want to touch the ONE task that moved, never re-write every other task's
 * `order` in the column. We do this by picking a number that sits strictly
 * between the order of the task before the drop point and the order of the
 * task after it (basic binary search / bisection over the real number line).
 *
 * - Appending to an empty column: order = 1000 (ORDER_STEP).
 * - Appending after the last task (order 1000): order = 1000 + 1000 = 2000.
 * - Inserting between task A (1000) and task B (2000): order = 1500.
 * - Inserting between 1500 and 2000 again: order = 1750, then 1875, ...
 *   Each insert halves the remaining gap, so after enough repeated inserts
 *   at the exact same spot the gap eventually becomes too small to represent
 *   reliably as a float -> that's when `needsRebalance()` says "re-index".
 */

export const ORDER_STEP = 1000;

/** Below this gap between neighbours, floating point precision gets risky
 * and we trigger a rebalance (re-index the whole column to clean multiples
 * of ORDER_STEP) instead of continuing to bisect forever. */
export const MIN_GAP = 0.001;

/**
 * Computes an order value strictly between `lowOrder` (exclusive, the
 * neighbour immediately before the new position) and `highOrder`
 * (exclusive, the neighbour immediately after). Either bound may be `null`
 * meaning "no neighbour on that side" (start/end of the column).
 *
 * @param {number|null} lowOrder
 * @param {number|null} highOrder
 * @returns {{ order: number, gap: number }} the computed order, and the gap
 *   that was bisected (used by callers to decide if a rebalance is needed)
 */
export function computeOrderBetween(lowOrder, highOrder) {
  const effectiveLow = lowOrder == null ? 0 : lowOrder;
  const effectiveHigh = highOrder == null ? effectiveLow + ORDER_STEP * 2 : highOrder;
  const gap = effectiveHigh - effectiveLow;
  const order = effectiveLow + gap / 2;
  return { order, gap };
}

/**
 * @param {number} gap - the gap returned by computeOrderBetween
 * @returns {boolean} true if the column should be rebalanced (re-indexed)
 */
export function needsRebalance(gap) {
  return gap < MIN_GAP * 2;
}
