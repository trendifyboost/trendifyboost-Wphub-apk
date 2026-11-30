import express from 'express';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.BRIDGE_PORT || 8787);
const HOST = '127.0.0.1';
const POLL_CACHE_MS = 2000;
const SHOT_REUSE_MS = 1500;

let adbPath;
function resolveAdb() {
  if (adbPath) return adbPath;
  const fromEnv = process.env.ADB_PATH;
  if (fromEnv && fs.existsSync(fromEnv)) {
    adbPath = fromEnv;
    return adbPath;
  }
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  const localSdk = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', exe);
  const candidates = [localSdk, `C:\\Android\\platform-tools\\${exe}`, `/opt/android-sdk/platform-tools/${exe}`].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      adbPath = candidate;
      return adbPath;
    }
  }
  adbPath = 'adb';
  return adbPath;
}

let adbQueue = Promise.resolve();
function enqueue(task) {
  const run = adbQueue.then(task, task);
  adbQueue = run.catch(() => {});
  return run;
}

function runAdb(args, options = {}) {
  const { encoding = 'utf8', maxBuffer = 8 * 1024 * 1024, timeout = 12000 } = options;
  return execFileAsync(resolveAdb(), args, { encoding, maxBuffer, timeout, windowsHide: true });
}

async function listDevices() {
  const { stdout } = await runAdb(['devices'], { timeout: 15000 });
  const devices = [];
  let unauthorized = 0;
  for (const line of stdout.split(/\r?\n/).slice(1)) {
    const [serial, state] = line.trim().split(/\s+/);
    if (!serial || !state) continue;
    if (state === 'device') devices.push(serial);
    if (state === 'unauthorized') unauthorized += 1;
  }
  return { devices, unauthorized };
}

async function pickSerial() {
  if (process.env.ADB_SERIAL) return { serial: process.env.ADB_SERIAL };
  const { devices, unauthorized } = await listDevices();
  if (devices.length === 1) return { serial: devices[0] };
  if (devices.length > 1) return { error: 'multiple', serials: devices };
  if (unauthorized > 0) return { error: 'unauthorized' };
  return { error: 'none' };
}

const TELEMETRY_CMD = [
  'echo @@P@@',
  'getprop ro.product.model',
  'getprop ro.product.manufacturer',
  'getprop ro.build.version.release',
  'getprop ro.miui.ui.version.name',
  'getprop ro.mi.os.version.name',
  'getprop ro.product.marketname',
  'echo @@B@@',
  'dumpsys battery',
  'echo @@W@@',
  "dumpsys power | grep -E 'mWakefulness|mInteractive'",
  'echo @@A@@',
  "dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity' | head -n 4",
  'echo @@K@@',
  'pm list packages -3 | wc -l',
].join('; ');

function splitSections(output) {
  const sections = {};
  let current = null;
  for (const raw of output.split(/\r?\n/)) {
    const marker = raw.trim().match(/^@@([A-Z])@@$/);
    if (marker) {
      current = marker[1];
      sections[current] = [];
      continue;
    }
    if (current) sections[current].push(raw);
  }
  return sections;
}

function parseBattery(lines = []) {
  const value = (key) => {
    const line = lines.find((l) => l.trim().startsWith(`${key}:`));
    return line ? line.split(':').slice(1).join(':').trim() : null;
  };
  const level = Number(value('level'));
  const scale = Number(value('scale')) || 100;
  const status = Number(value('status'));
  const powered = /true/i.test(value('USB powered') || '') || /true/i.test(value('AC powered') || '');
  return {
    batteryLevel: Number.isFinite(level) ? Math.max(0, Math.min(100, Math.round((level / scale) * 100))) : null,
    charging: status === 2 || status === 5 || powered,
  };
}

function parseScreen(lines = []) {
  const text = lines.join('\n');
  const wake = text.match(/mWakefulness=(\w+)/);
  if (wake) return wake[1] === 'Awake';
  return /mInteractive=true/.test(text);
}

function parseForeground(lines = []) {
  const text = lines.join('\n');
  const match = text.match(/(?:topResumedActivity|mResumedActivity)[^\n]*?\bu\d+\s+([A-Za-z0-9_.$]+)\/([A-Za-z0-9_.$]+)/);
  if (!match) return { package: null, activity: null };
  const [, pkg, act] = match;
  return { package: pkg, activity: act.startsWith('.') ? `${pkg}${act}` : act };
}

let statusCache = { at: 0, data: null };

function invalidateStatus() {
  statusCache = { at: 0, data: null };
}

async function getStatus() {
  const now = Date.now();
  if (statusCache.data && now - statusCache.at < POLL_CACHE_MS) return statusCache.data;

  let data;
  try {
    const pick = await pickSerial();
    if (pick.error) {
      data = {
        bridgeOnline: true,
        state: pick.error,
        serials: pick.serials,
        batteryLevel: null,
        charging: false,
        screenOn: false,
        foregroundPackage: null,
        foregroundActivity: null,
        packageCount: null,
      };
    } else {
      const { stdout } = await enqueue(() => runAdb(['-s', pick.serial, 'shell', TELEMETRY_CMD], { timeout: 15000 }));
      const sections = splitSections(stdout);
      const props = sections.P || [];
      const battery = parseBattery(sections.B);
      let foreground = parseForeground(sections.A);
      if (!foreground.package) {
        try {
          const { stdout: focusOut } = await enqueue(() =>
            runAdb(['-s', pick.serial, 'shell', "dumpsys window | grep -m1 'mCurrentFocus'"], { timeout: 8000 })
          );
          const focus = focusOut.match(/mCurrentFocus=Window\{[^}]*?\s([A-Za-z0-9_.$]+)\/([A-Za-z0-9_.$]+)/);
          if (focus) {
            foreground = { package: focus[1], activity: focus[2].startsWith('.') ? `${focus[1]}${focus[2]}` : focus[2] };
          }
        } catch {}
      }
      const packageLines = (sections.K || []).map((l) => l.trim()).filter(Boolean);
      const packageCount = Number(packageLines[packageLines.length - 1]);
      data = {
        bridgeOnline: true,
        state: 'ok',
        serial: pick.serial,
        model: props[0] || null,
        manufacturer: props[1] || null,
        androidVersion: props[2] || null,
        miuiVersion: props[3] || props[4] || null,
        marketName: props[5] || null,
        batteryLevel: battery.batteryLevel,
        charging: battery.charging,
        screenOn: parseScreen(sections.W),
        foregroundPackage: foreground.package,
        foregroundActivity: foreground.activity,
        packageCount: Number.isFinite(packageCount) ? packageCount : null,
      };
    }
  } catch (error) {
    data = {
      bridgeOnline: true,
      state: 'error',
      error: error?.message?.split('\n')[0] || 'adb failed',
      batteryLevel: null,
      charging: false,
      screenOn: false,
      foregroundPackage: null,
      foregroundActivity: null,
      packageCount: null,
    };
  }

  data.updatedAt = new Date().toISOString();
  statusCache = { at: Date.now(), data };
  return data;
}

const app = express();
app.disable('x-powered-by');

app.use((req, res, next) => {
  const host = (req.headers.host || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
  if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
    return res.status(403).json({ error: 'forbidden host' });
  }
  next();
});

app.use(express.json({ limit: '8kb' }));

app.get('/usb-api/device', async (_req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json(await getStatus());
  } catch {
    res.status(500).json({ bridgeOnline: true, state: 'error', error: 'status failed' });
  }
});

let shotInFlight = false;
let lastShot = { at: 0, buffer: null };

app.get('/usb-api/screenshot', async (_req, res) => {
  if (shotInFlight) return res.status(429).json({ error: 'capture in progress' });
  if (lastShot.buffer && Date.now() - lastShot.at < SHOT_REUSE_MS) {
    res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
    return res.send(lastShot.buffer);
  }

  shotInFlight = true;
  try {
    const pick = await pickSerial();
    if (pick.error) return res.status(503).json({ error: pick.error });
    const { stdout } = await enqueue(() =>
      runAdb(['-s', pick.serial, 'exec-out', 'screencap', '-p'], {
        encoding: 'buffer',
        maxBuffer: 64 * 1024 * 1024,
        timeout: 20000,
      })
    );
    const buffer = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout);
    const isPng = buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    if (!isPng) throw new Error('invalid png');
    lastShot = { at: Date.now(), buffer };
    res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
    res.send(buffer);
  } catch {
    invalidateStatus();
    res.status(503).json({ error: 'screenshot failed' });
  } finally {
    shotInFlight = false;
  }
});

const PROTECTED_PACKAGES = new Set(['android', 'com.android.systemui', 'com.miui.home']);

app.post('/usb-api/action', async (req, res) => {
  const { action, package: pkg } = req.body || {};
  const pick = await pickSerial().catch(() => ({ error: 'error' }));
  if (pick.error) return res.status(503).json({ ok: false, error: pick.error });

  let args;
  if (action === 'lock') {
    args = ['input', 'keyevent', '223'];
  } else if (action === 'home') {
    args = ['input', 'keyevent', '3'];
  } else if (action === 'stop-app') {
    if (!/^[a-zA-Z][\w]*(\.[\w]+)+$/.test(pkg || '')) {
      return res.status(400).json({ ok: false, error: 'invalid package name' });
    }
    if (PROTECTED_PACKAGES.has(pkg)) {
      return res.status(400).json({ ok: false, error: 'protected package' });
    }
    args = ['am', 'force-stop', pkg];
  } else {
    return res.status(400).json({ ok: false, error: 'unknown action' });
  }

  try {
    await enqueue(() => runAdb(['-s', pick.serial, 'shell', ...args], { timeout: 8000 }));
    invalidateStatus();
    res.json({ ok: true, action });
  } catch {
    res.status(500).json({ ok: false, error: 'adb action failed' });
  }
});

app.listen(PORT, HOST, () => {
  console.log(`[bridge] listening on http://${HOST}:${PORT}`);
  console.log(`[bridge] adb: ${resolveAdb()}`);
  pickSerial()
    .then((pick) => {
      if (pick.serial) console.log(`[bridge] device: ${pick.serial}`);
      else console.log(`[bridge] device: ${pick.error || 'not found'} (plug in phone / allow USB debugging)`);
    })
    .catch(() => console.log('[bridge] device: adb unavailable'));
});
