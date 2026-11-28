/** Помилка з HTTP-статусом, яку перехоплює загальний обробник помилок. */
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Обгортка для асинхронних маршрутів: передає помилки в next(). */
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
