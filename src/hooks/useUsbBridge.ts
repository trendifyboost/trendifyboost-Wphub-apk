import { useCallback, useEffect, useRef, useState } from 'react';

export type UsbState = 'ok' | 'unauthorized' | 'none' | 'multiple' | 'error';

export interface UsbDeviceStatus {
  bridgeOnline: boolean;
  state: UsbState;
  serial?: string;
  serials?: string[];
  model?: string | null;
  manufacturer?: string | null;
  androidVersion?: string | null;
  miuiVersion?: string | null;
  marketName?: string | null;
  batteryLevel: number | null;
  charging: boolean;
  screenOn: boolean;
  foregroundPackage?: string | null;
  foregroundActivity?: string | null;
  packageCount: number | null;
  error?: string;
  updatedAt?: string;
}

export type UsbAction = 'lock' | 'home' | 'stop-app';

const POLL_MS = 5000;
const RETRY_MS = 10000;

export function useUsbBridge(activePolling = false) {
  const [status, setStatus] = useState<UsbDeviceStatus | null>(null);
  const [offline, setOffline] = useState(true);
  const [busy, setBusy] = useState<UsbAction | null>(null);
  const tickRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    let controller: AbortController | null = null;
    let running = false;

    const tick = async () => {
      if (running || stopped) return;
      running = true;
      controller = new AbortController();
      const abortTimer = window.setTimeout(() => controller?.abort(), 8000);
      let isBridgeOnline = false;
      try {
        const res = await fetch('/usb-api/device', { signal: controller.signal, cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as UsbDeviceStatus;
        isBridgeOnline = Boolean(data.bridgeOnline);
        if (!stopped) {
          setStatus(data);
          setOffline(!isBridgeOnline);
        }
      } catch {
        if (!stopped) setOffline(true);
      } finally {
        window.clearTimeout(abortTimer);
        running = false;
        if (!stopped && (activePolling || isBridgeOnline)) {
          timer = window.setTimeout(tick, isBridgeOnline ? POLL_MS : RETRY_MS);
        }
      }
    };

    tickRef.current = tick;
    tick();

    const wake = () => {
      if (stopped || !activePolling) return;
      if (timer) window.clearTimeout(timer);
      tick();
    };
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);

    return () => {
      stopped = true;
      tickRef.current = null;
      controller?.abort();
      if (timer) window.clearTimeout(timer);
      window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [activePolling]);

  const refresh = useCallback(() => {
    tickRef.current?.();
  }, []);

  const runAction = useCallback(async (action: UsbAction, packageName?: string) => {
    setBusy(action);
    try {
      const res = await fetch('/usb-api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, package: packageName }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || `Action failed (${res.status})`);
      window.setTimeout(() => tickRef.current?.(), 600);
    } finally {
      setBusy(null);
    }
  }, []);

  return { status, offline, busy, refresh, runAction };
}
