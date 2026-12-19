/**
 * Error terkontrol yang membawa HTTP status code.
 * Dilempar dari controller/middleware lalu diformat oleh errorHandler.
 */
class AppError extends Error {
  constructor(statusCode, message, errors = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

module.exports = AppError;
