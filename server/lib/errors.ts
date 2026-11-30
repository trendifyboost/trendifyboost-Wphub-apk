import type { ApiErrorCode } from '../../shared/api';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;

  constructor(status: number, code: ApiErrorCode, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (message = 'Invalid request payload') =>
  new ApiError(400, 'invalid_payload', message);

export const unauthorized = (message = 'Missing or invalid token') =>
  new ApiError(401, 'invalid_token', message);

export const tokenExpired = () => new ApiError(401, 'token_expired', 'Device token has expired');

export const tokenRevoked = () => new ApiError(403, 'token_revoked', 'Device token was revoked');

export const unknownChild = () => new ApiError(404, 'unknown_child', 'Child profile not found');

export const unknownCode = () =>
  new ApiError(404, 'unknown_code', 'Pairing code not found');

export const alreadyPaired = () =>
  new ApiError(409, 'already_paired', 'This child device is already paired');

export const codeExpired = () =>
  new ApiError(410, 'code_expired', 'Pairing code has expired; ask the parent to regenerate it');

export const rateLimited = (retryAfterSeconds: number) =>
  new ApiError(429, 'rate_limited', `Too many attempts; retry in ${retryAfterSeconds}s`);
