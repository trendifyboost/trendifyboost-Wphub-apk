import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

export interface ServerConfig {
  production: boolean;
  port: number;
  host: string;
  tokenSecret: string;
  tokenTtlSeconds: number;
  pairingTtlMinutes: number;
  offlineAfterSeconds: number;
  pairRateLimitPerMin: number;
  syncIntervalSeconds: number;
  allowedOrigins: string[];
  stateFile: string;
  version: string;
}

const DEV_SECRET = 'familyguard-dev-insecure-secret';
let ephemeralProdSecret: string | null = null;

function getEphemeralProdSecret(): string {
  if (!ephemeralProdSecret) {
    ephemeralProdSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralProdSecret;
}

function int(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function loadConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const env = process.env;
  const isDevApi = env.FAMILYGUARD_DEV_API === '1';
  const isTest = env.NODE_ENV === 'test';
  const production =
    overrides.production ??
    (!isDevApi && !isTest && (env.NODE_ENV === 'production' || Boolean(env.K_SERVICE)));

  const origins = (
    env.ALLOWED_ORIGINS ??
    'http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const tokenSecret =
    env.DEVICE_TOKEN_SECRET || (production ? getEphemeralProdSecret() : DEV_SECRET);

  const defaultStateFile = production
    ? path.join(os.tmpdir(), 'familyguard-state.json')
    : path.resolve(process.cwd(), 'server/data/state.json');

  const devHost =
    env.BIND_HOST || (env.HOST && !env.HOST.includes(':') ? env.HOST.trim() : '127.0.0.1');

  return {
    production,
    port: production ? int(env.PORT, int(env.API_PORT, 8080)) : int(env.API_PORT, 3001),
    host: production ? env.BIND_HOST || '0.0.0.0' : devHost,
    tokenSecret,
    tokenTtlSeconds: int(env.DEVICE_TOKEN_TTL_SECONDS, 31_536_000),
    pairingTtlMinutes: int(env.PAIRING_CODE_TTL_MINUTES, 1440),
    offlineAfterSeconds: int(env.DEVICE_OFFLINE_AFTER_SECONDS, 120),
    pairRateLimitPerMin: int(env.PAIR_RATE_LIMIT_PER_MIN, 20),
    syncIntervalSeconds: int(env.SYNC_INTERVAL_SECONDS, 300),
    allowedOrigins: origins,
    stateFile: env.STATE_FILE || defaultStateFile,
    version: '0.1.0',
    ...overrides,
  };
}

export function isUsingDevSecret(config: ServerConfig): boolean {
  return config.tokenSecret === DEV_SECRET;
}

export function isUsingEphemeralSecret(config: ServerConfig): boolean {
  return ephemeralProdSecret !== null && config.tokenSecret === ephemeralProdSecret;
}
