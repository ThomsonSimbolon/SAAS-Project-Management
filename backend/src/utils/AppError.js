/**
 * Typed application error used across services.
 * Services throw these instead of touching req/res directly; the centralized
 * error handler in app.js turns them into the HTTP response shape defined by
 * the API contracts in docs/PRD-Fitur-*.md §6.
 */
export class AppError extends Error {
  /**
   * @param {number} status - HTTP status code
   * @param {string} code - machine-readable error code (matches API contract, e.g. "EMAIL_TAKEN")
   * @param {string} message - human-readable message
   * @param {object} [extra] - additional fields merged into the JSON response (e.g. { retryAfter })
   */
  constructor(status, code, message, extra = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export default AppError;
