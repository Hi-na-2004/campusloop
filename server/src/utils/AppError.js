/** Operational error that the central handler turns into a JSON response. */
export class AppError extends Error {
  constructor(statusCode, message, extra = {}) {
    super(message);
    this.statusCode = statusCode;
    this.extra = extra; // e.g. { code: 'BANNED' }
    this.isOperational = true;
  }
}
