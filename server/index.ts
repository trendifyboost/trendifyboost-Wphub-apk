import 'dotenv/config';
import process from 'node:process';
import { createApp } from './app';
import { isUsingDevSecret, isUsingEphemeralSecret } from './env';

const handle = await createApp();
const { port } = await handle.start();

console.log(`[familyguard] pairing API listening on http://${handle.config.host}:${port}`);
if (isUsingDevSecret(handle.config)) {
  console.warn('[familyguard] DEVICE_TOKEN_SECRET is unset — using an insecure development secret.');
} else if (isUsingEphemeralSecret(handle.config)) {
  console.warn('[familyguard] DEVICE_TOKEN_SECRET is unset — generated an ephemeral per-instance signing secret.');
}

let stopping = false;
async function shutdown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  console.log(`[familyguard] ${signal} received, shutting down`);
  try {
    await handle.stop();
    process.exit(0);
  } catch (error) {
    console.error('[familyguard] shutdown failed:', error);
    process.exit(1);
  }
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
