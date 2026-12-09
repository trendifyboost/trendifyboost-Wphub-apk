import { randomUUID } from 'node:crypto';
import { Router, type Request } from 'express';
import type { ParentAccountDto, ParentAuthResponse } from '../../shared/api';
import type { Store } from '../state/store';
import type { DbState, StoredParentAccount } from '../types';
import type { RateLimiter } from '../services/rateLimit';
import {
  dummyVerifyPassword,
  hashPassword,
  verifyPassword,
  type ParentTokenService,
} from '../auth/parentAuth';
import { ApiError, badRequest, rateLimited, unauthorized } from '../lib/errors';
import { asObject, optionalString, requireString } from '../lib/validate';

export interface AuthRouteDeps {
  store: Store<DbState>;
  parentTokens: ParentTokenService;
  limiter: RateLimiter;
  now: () => number;
}

const USERNAME_RE = /^[a-zA-Z0-9._@-]{3,64}$/;

function toParentDto(account: StoredParentAccount): ParentAccountDto {
  return {
    id: account.id,
    username: account.username,
    displayName: account.displayName,
    email: account.username.includes('@') ? account.username : undefined,
    provider: 'password',
    createdAt: account.createdAt,
  };
}

function extractBearer(req: Request): string | null {
  const header = req.header('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function createAuthRoutes({ store, parentTokens, limiter, now }: AuthRouteDeps): Router {
  const router = Router();

  const findByUsername = (username: string): StoredParentAccount | undefined => {
    const normalized = username.trim().toLowerCase();
    const parents = store.read().parents ?? {};
    return Object.values(parents).find((p) => p.username === normalized);
  };

  router.post('/register', (req, res) => {
    const limited = limiter.check(`auth:register:${req.ip ?? 'unknown'}`);
    if (!limited.allowed) throw rateLimited(limited.retryAfterSeconds);

    const body = asObject(req.body);
    const rawUsername = requireString(body, 'username', { max: 64 });
    if (!USERNAME_RE.test(rawUsername)) {
      throw badRequest('Username must be 3–64 characters (letters, numbers, ., _, @, -)');
    }
    const password = requireString(body, 'password', { max: 128 });
    if (password.length < 8) {
      throw badRequest('Password must be at least 8 characters');
    }
    const normalized = rawUsername.toLowerCase();
    const displayName = optionalString(body, 'displayName', { max: 80 }) ?? rawUsername.split('@')[0];

    if (findByUsername(normalized)) {
      throw new ApiError(409, 'username_taken', 'A parent account with that username already exists.');
    }

    const account: StoredParentAccount = {
      id: `parent_${randomUUID().replace(/-/g, '').slice(0, 16)}`,
      username: normalized,
      displayName,
      passwordHash: hashPassword(password),
      createdAt: new Date(now()).toISOString(),
    };

    store.mutate((state) => {
      if (!state.parents) state.parents = {};
      state.parents[account.id] = account;
    });

    const { token, payload } = parentTokens.sign({ parentId: account.id, username: account.username });
    const response: ParentAuthResponse = {
      token,
      expiresAt: new Date(payload.exp * 1000).toISOString(),
      parent: toParentDto(account),
    };
    res.status(201).json(response);
  });

  router.post('/login', (req, res) => {
    const limited = limiter.check(`auth:login:${req.ip ?? 'unknown'}`);
    if (!limited.allowed) throw rateLimited(limited.retryAfterSeconds);

    const body = asObject(req.body);
    const rawUsername = requireString(body, 'username', { max: 64 });
    const password = requireString(body, 'password', { max: 128 });

    const account = findByUsername(rawUsername);
    if (!account) {
      dummyVerifyPassword(password);
      throw new ApiError(401, 'invalid_credentials', 'Invalid username or password.');
    }
    if (!verifyPassword(password, account.passwordHash)) {
      throw new ApiError(401, 'invalid_credentials', 'Invalid username or password.');
    }

    const { token, payload } = parentTokens.sign({ parentId: account.id, username: account.username });
    const response: ParentAuthResponse = {
      token,
      expiresAt: new Date(payload.exp * 1000).toISOString(),
      parent: toParentDto(account),
    };
    res.json(response);
  });

  router.get('/me', (req, res) => {
    const raw = extractBearer(req);
    if (!raw) throw unauthorized('Missing parent session token');
    const verified = parentTokens.verify(raw);
    if (!verified.ok) throw unauthorized('Invalid or expired parent session token');

    const state = store.read();
    if (state.revokedParentTokens?.includes(verified.payload.jti)) {
      throw unauthorized('Session has been signed out');
    }
    const account = state.parents?.[verified.payload.sub];
    if (!account) throw unauthorized('Parent account not found');

    res.json({ parent: toParentDto(account) });
  });

  router.post('/logout', (req, res) => {
    const raw = extractBearer(req);
    if (raw) {
      const verified = parentTokens.verify(raw);
      if (verified.ok) {
        store.mutate((state) => {
          if (!state.revokedParentTokens) state.revokedParentTokens = [];
          if (!state.revokedParentTokens.includes(verified.payload.jti)) {
            state.revokedParentTokens.push(verified.payload.jti);
            if (state.revokedParentTokens.length > 500) {
              state.revokedParentTokens = state.revokedParentTokens.slice(-500);
            }
          }
        });
      }
    }
    res.json({ ok: true });
  });

  return router;
}
