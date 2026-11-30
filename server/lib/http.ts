import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ApiError, badRequest } from './errors';

export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function requireJsonBody(req: Request, _res: Response, next: NextFunction): void {
  if (!['POST', 'PUT', 'PATCH'].includes(req.method)) {
    next();
    return;
  }
  const length = Number(req.headers['content-length'] ?? 0);
  if (length > 0 && !req.is('application/json')) {
    next(badRequest('Content-Type must be application/json'));
    return;
  }
  next();
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ error: { code: 'not_found', message: `No route for ${req.method} ${req.path}` } });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ApiError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    res.status(400).json({ error: { code: 'invalid_payload', message: 'Malformed JSON body' } });
    return;
  }
  console.error('[familyguard] unhandled server error:', err);
  res.status(500).json({ error: { code: 'internal_error', message: 'Unexpected server error' } });
}
