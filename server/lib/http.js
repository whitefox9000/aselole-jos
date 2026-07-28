/** Error carrying an HTTP status code. */
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (message, details) =>
  new HttpError(400, message, details);
export const unauthorized = (message = 'Not authenticated') =>
  new HttpError(401, message);
export const forbidden = (message = 'Not allowed') => new HttpError(403, message);
export const notFound = (message = 'Not found') => new HttpError(404, message);
export const conflict = (message) => new HttpError(409, message);

/** Wraps an async route handler so rejections reach the error middleware. */
export const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

/** Normalises an empty string / undefined to null so MySQL stores NULL. */
export const nullable = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  return value;
};

/** Casts to a positive integer or null. */
export const toId = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};

export const toBool = (value) =>
  value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0;

/** Requires a non-empty string. */
export const required = (value, field) => {
  const v = typeof value === 'string' ? value.trim() : value;
  if (v === undefined || v === null || v === '') {
    throw badRequest(`${field} is required`);
  }
  return v;
};

/** Translates MySQL driver errors into readable API errors. */
export function translateDbError(error) {
  if (error?.code === 'ER_DUP_ENTRY') {
    return conflict('That value already exists. Use a different one.');
  }
  if (error?.code === 'ER_ROW_IS_REFERENCED_2') {
    return conflict(
      'This record is still used by other data and cannot be deleted.',
    );
  }
  if (error?.code === 'ER_NO_REFERENCED_ROW_2') {
    return badRequest('A referenced record does not exist.');
  }
  return error;
}
