/**
 * Kyra — HTTP helpers: typed errors, async route wrapper, Zod validation.
 */
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (msg, details) => new HttpError(400, msg, details);
export const unauthorized = (msg = 'Unauthorized') => new HttpError(401, msg);
export const forbidden = (msg = 'Forbidden: insufficient project permissions') => new HttpError(403, msg);
export const notFound = (msg = 'Not found') => new HttpError(404, msg);
export const conflict = (msg, details) => new HttpError(409, msg, details);

/** Wrap an async handler so rejections reach the central error handler. */
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/**
 * Validate and replace req[source] with the parsed (stripped, coerced) value.
 * @param {import('zod').ZodTypeAny} schema
 * @param {'body'|'query'|'params'} source
 */
export const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    return next(badRequest('Validation failed', result.error.flatten()));
  }
  if (source === 'query') {
    // Express 4 allows reassigning req.query; keep a parsed copy regardless.
    req.validatedQuery = result.data;
  }
  req[source] = result.data;
  next();
};

/** Central error handler — never leaks stack traces or Prisma internals in production. */
export function errorHandler(isProduction) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    if (err instanceof ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: err.flatten() });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Payload too large' });
    }
    // Prisma "record not found" on update/delete
    if (err?.code === 'P2025') {
      return res.status(404).json({ error: 'Resource not found' });
    }
    if (err?.code === 'P2002') {
      return res.status(409).json({ error: 'A record with these unique values already exists' });
    }
    const status = err.status || 500;
    if (status >= 500) console.error('[Kyra Error]', err);
    res.status(status).json({
      error: status >= 500 && isProduction ? 'Internal server error' : err.message || 'Internal server error',
      ...(err.details ? { details: err.details } : {})
    });
  };
}
