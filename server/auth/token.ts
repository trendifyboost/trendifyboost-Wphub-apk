import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export interface DeviceTokenPayload {
  v: 1;
  sub: string;
  did: string;
  jti: string;
  iat: number;
  exp: number;
}

export type TokenVerifyResult =
  | { ok: true; payload: DeviceTokenPayload }
  | { ok: false; reason: 'malformed' | 'bad_signature' | 'expired' };

export interface TokenService {
  sign(input: { childId: string; deviceUid: string }): { token: string; payload: DeviceTokenPayload };
  verify(token: string): TokenVerifyResult;
}

const b64url = (input: Buffer | string): string =>
  Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

const fromB64url = (input: string): Buffer => Buffer.from(input.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

export function createTokenService({
  secret,
  ttlSeconds,
  now = Date.now,
}: {
  secret: string;
  ttlSeconds: number;
  now?: () => number;
}): TokenService {
  const signature = (payloadPart: string): Buffer =>
    createHmac('sha256', secret).update(payloadPart).digest();

  function sign({ childId, deviceUid }: { childId: string; deviceUid: string }) {
    const issuedAt = Math.floor(now() / 1000);
    const payload: DeviceTokenPayload = {
      v: 1,
      sub: childId,
      did: deviceUid,
      jti: randomUUID(),
      iat: issuedAt,
      exp: issuedAt + ttlSeconds,
    };
    const payloadPart = b64url(JSON.stringify(payload));
    const token = `${payloadPart}.${b64url(signature(payloadPart))}`;
    return { token, payload };
  }

  function verify(token: string): TokenVerifyResult {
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
    const expected = signature(payloadPart);
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      return { ok: false, reason: 'bad_signature' };
    }

    let payload: DeviceTokenPayload;
    try {
      payload = JSON.parse(fromB64url(payloadPart).toString('utf8')) as DeviceTokenPayload;
    } catch {
      return { ok: false, reason: 'malformed' };
    }
    if (payload?.v !== 1 || typeof payload.sub !== 'string' || typeof payload.jti !== 'string') {
      return { ok: false, reason: 'malformed' };
    }
    if (typeof payload.exp !== 'number' || payload.exp * 1000 <= now()) {
      return { ok: false, reason: 'expired' };
    }
    return { ok: true, payload };
  }

  return { sign, verify };
}
