import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Store } from '../state/store';
import type { DbState } from '../types';
import type { TokenService } from './token';
import { tokenExpired, tokenRevoked, unauthorized } from '../lib/errors';

declare module 'express-serve-static-core' {
  interface Request {
    device?: { childId: string; deviceUid: string; tokenId: string };
  }
}

export function createBearerAuth({
  tokens,
  store,
}: {
  tokens: TokenService;
  store: Store<DbState>;
}): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      next(unauthorized('Authorization: Bearer <deviceToken> is required'));
      return;
    }

    const result = tokens.verify(header.slice('Bearer '.length).trim());
    if (!result.ok) {
      next(result.reason === 'expired' ? tokenExpired() : unauthorized('Device token is invalid'));
      return;
    }

    const child = store.read().children[result.payload.sub];
    if (!child) {
      next(unauthorized('Device token does not match a known child'));
      return;
    }
    if (!child.tokenId || child.tokenId !== result.payload.jti) {
      next(tokenRevoked());
      return;
    }

    req.device = {
      childId: child.childId,
      deviceUid: result.payload.did,
      tokenId: result.payload.jti,
    };
    next();
  };
}
