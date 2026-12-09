import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';

const SCRYPT_KEYLEN = 64;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS);
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

const DUMMY_HASH = hashPassword('familyguard-constant-time-dummy-password');

export function dummyVerifyPassword(password: string): void {
  verifyPassword(password, DUMMY_HASH);
}

export interface ParentTokenPayload {
  v: 1;
  typ: 'parent';
  sub: string;
  usr: string;
  jti: string;
  iat: number;
  exp: number;
}

export type ParentTokenVerifyResult =
  | { ok: true; payload: ParentTokenPayload }
  | { ok: false; reason: 'malformed' | 'bad_signature' | 'expired' };

export interface ParentTokenService {
  sign(input: { parentId: string; username: string }): { token: string; payload: ParentTokenPayload };
  verify(token: string): ParentTokenVerifyResult;
}

const b64url = (input: Buffer | string): string =>
  Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

const fromB64url = (input: string): Buffer =>
  Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

export function createParentTokenService({
  secret,
  ttlSeconds = 7 * 86_400,
  now = Date.now,
}: {
  secret: string;
  ttlSeconds?: number;
  now?: () => number;
}): ParentTokenService {
  const signPart = (part: string): Buffer =>
    createHmac('sha256', `parent:${secret}`).update(part).digest();

  function sign({ parentId, username }: { parentId: string; username: string }) {
    const iat = Math.floor(now() / 1000);
    const payload: ParentTokenPayload = {
      v: 1,
      typ: 'parent',
      sub: parentId,
      usr: username,
      jti: randomUUID(),
      iat,
      exp: iat + ttlSeconds,
    };
    const payloadPart = b64url(JSON.stringify(payload));
    const token = `${payloadPart}.${b64url(signPart(payloadPart))}`;
    return { token, payload };
  }

  function verify(token: string): ParentTokenVerifyResult {
    const [payloadPart, signaturePart, ...rest] = token.split('.');
    if (!payloadPart || !signaturePart || rest.length > 0) {
      return { ok: false, reason: 'malformed' };
    }

    let provided: Buffer;
    try {
      provided = fromB64url(signaturePart);
    } catch {
      return { ok: false, reason: 'malformed' };
    }
    const expected = signPart(payloadPart);
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      return { ok: false, reason: 'bad_signature' };
    }

    let payload: ParentTokenPayload;
    try {
      payload = JSON.parse(fromB64url(payloadPart).toString('utf8')) as ParentTokenPayload;
    } catch {
      return { ok: false, reason: 'malformed' };
    }
    if (
      payload?.v !== 1 ||
      payload.typ !== 'parent' ||
      typeof payload.sub !== 'string' ||
      typeof payload.jti !== 'string'
    ) {
      return { ok: false, reason: 'malformed' };
    }
    if (typeof payload.exp !== 'number' || payload.exp * 1000 <= now()) {
      return { ok: false, reason: 'expired' };
    }
    return { ok: true, payload };
  }

  return { sign, verify };
}
