import React, { useEffect, useState } from 'react';
import {
  Usb,
  Battery,
  BatteryCharging,
  MonitorSmartphone,
  Power,
  Home,
  CircleStop,
  RefreshCw,
  Camera,
  AlertTriangle,
  CheckCircle2,
  Terminal,
  Loader2,
  Smartphone,
} from 'lucide-react';
import type { UsbAction, UsbDeviceStatus, UsbState } from '../hooks/useUsbBridge';

interface UsbDeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  status: UsbDeviceStatus | null;
  offline: boolean;
  busy: UsbAction | null;
  onRefresh: () => void;
  onAction: (action: UsbAction, packageName?: string) => Promise<void>;
}

const STATE_LABEL: Record<UsbState, string> = {
  ok: 'Connected',
  unauthorized: 'Authorization needed',
  none: 'No phone on USB',
  multiple: 'Multiple phones',
  error: 'Bridge error',
};

export const UsbDeviceModal: React.FC<UsbDeviceModalProps> = ({
  isOpen,
  onClose,
  status,
  offline,
  busy,
  onRefresh,
  onAction,
}) => {
  const [shotTs, setShotTs] = useState(0);
  const [shotError, setShotError] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);

  const [simulatedDemo, setSimulatedDemo] = useState(false);
  const effectiveOffline = offline && !simulatedDemo;
  const effectiveStatus = simulatedDemo
    ? {
        bridgeOnline: true,
        state: 'ok' as const,
        serial: 'DEMO-DEVICE-99',
        marketName: 'Galaxy S24 Ultra (Simulated Demo)',
        manufacturer: 'Samsung',
        androidVersion: '14',
        batteryLevel: 85,
        charging: true,
        screenOn: true,
        foregroundPackage: 'com.instagram.android',
        foregroundActivity: '.MainActivity',
        packageCount: 38,
      }
    : status;

  const connected = !effectiveOffline && effectiveStatus?.state === 'ok';

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setShotTs(Date.now());
    const id = window.setInterval(() => {
      if (connected && status?.screenOn) setShotTs(Date.now());
    }, 12000);
    return () => window.clearInterval(id);
  }, [isOpen, connected, status?.screenOn]);

  useEffect(() => {
    if (!isOpen || !shotError) return;
    const id = window.setTimeout(() => setShotTs(Date.now()), 6000);
    return () => window.clearTimeout(id);
  }, [isOpen, shotError, shotTs]);

  if (!isOpen) return null;

  const run = async (action: UsbAction, packageName?: string) => {
    setActionError(null);
    try {
      await onAction(action, packageName);
      setShotTs(Date.now());
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Action failed');
    }
  };

  const batteryLabel = effectiveStatus?.batteryLevel === null || effectiveStatus?.batteryLevel === undefined ? '—' : `${effectiveStatus.batteryLevel}%`;
  const foreground = effectiveStatus?.foregroundPackage || null;
  const canStop = Boolean(foreground) && !['android', 'com.android.systemui', 'com.miui.home'].includes(foreground || '');

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-3xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-900/90">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center text-teal-400 shrink-0">
              <Usb className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2 flex-wrap">
                USB Connected Phone
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    connected
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : effectiveOffline
                        ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                        : 'bg-slate-700/40 text-slate-300 border-slate-600'
                  }`}
                >
                  {simulatedDemo ? 'Demo Mode Active' : effectiveOffline ? 'Bridge offline' : effectiveStatus ? STATE_LABEL[effectiveStatus.state] : 'Checking…'}
                </span>
              </h2>
              <p className="text-xs text-slate-400 truncate">Live link over USB (adb) — alongside cloud remote policies</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-slate-300 text-xs sm:text-sm">
          {effectiveOffline && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 space-y-3">
              <div className="flex items-center gap-2 text-rose-300 font-bold">
                <AlertTriangle className="w-4 h-4" /> USB bridge is not running
              </div>
              <p className="text-slate-300">
                To link a physical phone over USB, start the local bridge in your terminal, or test instantly in demo mode:
              </p>
              <code className="block bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 font-mono text-emerald-300">
                npm run usb
              </code>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  onClick={onRefresh}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
                <button
                  onClick={() => setSimulatedDemo(true)}
                  className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-semibold flex items-center gap-1.5 shadow-lg shadow-teal-600/20"
                >
                  ✨ Try Simulated Demo Mode
                </button>
              </div>
            </div>
          )}

          {!effectiveOffline && effectiveStatus?.state === 'none' && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-amber-300 font-bold">
                <Smartphone className="w-4 h-4" /> No phone detected on USB
              </div>
              <ul className="list-disc pl-4 space-y-1 text-slate-300">
                <li>Plug the phone in with a data cable (not charge-only).</li>
                <li>Unlock the phone and accept the “Allow USB debugging” prompt.</li>
                <li>If it never appears: Settings → Developer options → USB debugging.</li>
              </ul>
              {simulatedDemo && (
                <button
                  onClick={() => setSimulatedDemo(false)}
                  className="mt-2 px-3 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold"
                >
                  Exit Demo Mode
                </button>
              )}
            </div>
          )}

          {!effectiveOffline && effectiveStatus?.state === 'unauthorized' && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-amber-300 font-bold">
                <AlertTriangle className="w-4 h-4" /> Phone found, waiting for permission
              </div>
              <p className="text-slate-300">Look at the phone screen and tap <strong>Allow</strong> on the USB debugging prompt, then retry.</p>
            </div>
          )}

          {!effectiveOffline && effectiveStatus?.state === 'multiple' && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-amber-300 font-bold">
                <AlertTriangle className="w-4 h-4" /> Multiple phones are plugged in
              </div>
              <p className="text-slate-300">
                Set <code className="font-mono text-emerald-300">ADB_SERIAL</code> to one of: {effectiveStatus.serials?.join(', ')}
              </p>
            </div>
          )}

          {!effectiveOffline && effectiveStatus?.state === 'error' && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 space-y-1">
              <div className="flex items-center gap-2 text-rose-300 font-bold">
                <AlertTriangle className="w-4 h-4" /> adb could not read the phone
              </div>
              <p className="text-slate-300 font-mono break-all">{effectiveStatus.error || 'unknown error'}</p>
            </div>
          )}

          {effectiveStatus && effectiveStatus.state !== 'none' && (
            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-base font-bold text-white flex items-center gap-2">
                  {effectiveStatus.marketName || effectiveStatus.model || 'Android phone'}
                  {simulatedDemo && <span className="text-[10px] bg-teal-500/20 text-teal-300 px-2 py-0.5 rounded-full border border-teal-500/30">Demo Mode</span>}
                </div>
                <div className="text-xs text-slate-400">
                  {effectiveStatus.manufacturer} · Android {effectiveStatus.androidVersion || '?'}
                  {effectiveStatus.miuiVersion ? ` · MIUI ${effectiveStatus.miuiVersion}` : ''}
                  {effectiveStatus.serial ? ` · ${effectiveStatus.serial}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {simulatedDemo && (
                  <button
                    onClick={() => setSimulatedDemo(false)}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                  >
                    Exit Demo
                  </button>
                )}
                <button
                  onClick={onRefresh}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </button>
              </div>
            </div>
          )}

          {connected && effectiveStatus && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-slate-800/50 border border-slate-700/60 p-3 space-y-1">
                  <div className="text-[11px] uppercase tracking-wide text-slate-400 flex items-center gap-1">
                    {effectiveStatus.charging ? <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" /> : <Battery className="w-3.5 h-3.5 text-slate-400" />}
                    Battery
                  </div>
                  <div className="text-lg font-bold text-white">{batteryLabel}</div>
                  <div className="text-[11px] text-slate-400">{effectiveStatus.charging ? 'Charging over USB' : 'On battery'}</div>
                </div>

                <div className="rounded-2xl bg-slate-800/50 border border-slate-700/60 p-3 space-y-1">
                  <div className="text-[11px] uppercase tracking-wide text-slate-400 flex items-center gap-1">
                    <MonitorSmartphone className="w-3.5 h-3.5" /> Screen
                  </div>
                  <div className={`text-lg font-bold ${effectiveStatus.screenOn ? 'text-emerald-400' : 'text-slate-300'}`}>
                    {effectiveStatus.screenOn ? 'On' : 'Off'}
                  </div>
                  <div className="text-[11px] text-slate-400">Lock state follows this</div>
                </div>

                <div className="rounded-2xl bg-slate-800/50 border border-slate-700/60 p-3 space-y-1">
                  <div className="text-[11px] uppercase tracking-wide text-slate-400">Current app</div>
                  <div className="text-sm font-bold text-white break-all">{foreground || 'Unknown'}</div>
                  <div className="text-[11px] text-slate-400">Foreground package</div>
                </div>

                <div className="rounded-2xl bg-slate-800/50 border border-slate-700/60 p-3 space-y-1">
                  <div className="text-[11px] uppercase tracking-wide text-slate-400">User apps</div>
                  <div className="text-lg font-bold text-white">{effectiveStatus.packageCount ?? '—'}</div>
                  <div className="text-[11px] text-slate-400">Installed, non-system</div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                <div className="lg:col-span-3 rounded-2xl border border-slate-800 bg-slate-950 overflow-hidden">
                  <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800">
                    <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-teal-400" /> Live phone screen
                    </span>
                    <button
                      onClick={() => setShotTs(Date.now())}
                      className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Capture now
                    </button>
                  </div>
                  <div className="h-64 flex items-center justify-center bg-black/60">
                    {simulatedDemo ? (
                      <div className="relative w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 text-center p-4">
                        <div className="w-12 h-12 rounded-2xl bg-teal-500/20 border border-teal-500/40 flex items-center justify-center text-teal-300 mb-2">
                          📱
                        </div>
                        <div className="text-sm font-bold text-white">Simulated Live Screen</div>
                        <div className="text-xs text-slate-400 mt-1">Instagram (com.instagram.android) is currently active</div>
                        <div className="absolute bottom-3 text-[10px] text-teal-400/80 bg-teal-950/60 border border-teal-800/40 px-2.5 py-1 rounded-full">
                          Demo Mode Active · Actions test successfully
                        </div>
                      </div>
                    ) : !effectiveStatus.screenOn ? (
                      <div className="text-xs text-slate-400 text-center px-4">
                        Screen is off.
                        <br />
                        Wake the phone to see the live preview.
                      </div>
                    ) : shotTs === 0 ? (
                      <div className="text-xs text-slate-400 text-center px-4">Capturing…</div>
                    ) : (
                      <div className="relative w-full h-full flex items-center justify-center">
                        <img
                          key={shotTs}
                          src={`/usb-api/screenshot?ts=${shotTs}`}
                          alt="Live phone screen"
                          className={`max-h-64 max-w-full object-contain ${shotError ? 'opacity-0' : ''}`}
                          onLoad={() => setShotError(false)}
                          onError={() => setShotError(true)}
                        />
                        {shotError && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-slate-400 text-center px-4">
                            <span>
                              Screen capture failed.
                              <br />
                              Retrying automatically…
                            </span>
                            <button
                              onClick={() => {
                                setShotError(false);
                                setShotTs(Date.now());
                              }}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                            >
                              Retry now
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="px-3 py-1.5 text-[11px] text-slate-500 border-t border-slate-800">
                    Refreshes every 12s while open. A locked/off screen captures black.
                  </div>
                </div>

                <div className="lg:col-span-2 space-y-2">
                  <div className="text-xs uppercase tracking-wide text-slate-400">Device controls</div>
                  <button
                    onClick={() => run('lock')}
                    disabled={Boolean(busy)}
                    className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-semibold flex items-center gap-2"
                  >
                    {busy === 'lock' ? <Loader2 className="w-4 h-4 animate-spin text-teal-400" /> : <Power className="w-4 h-4 text-teal-400" />}
                    Lock screen
                  </button>
                  <button
                    onClick={() => run('home')}
                    disabled={Boolean(busy)}
                    className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-semibold flex items-center gap-2"
                  >
                    {busy === 'home' ? <Loader2 className="w-4 h-4 animate-spin text-teal-400" /> : <Home className="w-4 h-4 text-teal-400" />}
                    Go home
                  </button>
                  <button
                    onClick={() => {
                      if (!foreground) return;
                      if (!confirmStop) {
                        setConfirmStop(true);
                        window.setTimeout(() => setConfirmStop(false), 4000);
                        return;
                      }
                      setConfirmStop(false);
                      void run('stop-app', foreground);
                    }}
                    disabled={Boolean(busy) || !canStop}
                    className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl border disabled:opacity-50 font-semibold flex items-center gap-2 transition-colors ${
                      confirmStop
                        ? 'bg-rose-500 text-slate-950 border-rose-400'
                        : 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/30 text-rose-300'
                    }`}
                  >
                    {busy === 'stop-app' ? <Loader2 className="w-4 h-4 animate-spin" /> : <CircleStop className="w-4 h-4" />}
                    {confirmStop ? `Tap again to stop ${foreground}` : 'Stop current app'}
                  </button>
                  <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
                    Commands are sent straight to the phone over USB (adb) alongside cloud companion policies.
                    {effectiveStatus?.updatedAt ? ` · Updated ${new Date(effectiveStatus.updatedAt).toLocaleTimeString()}` : ''}
                  </p>
                </div>
              </div>

              {actionError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" /> {actionError}
                </div>
              )}

              {!actionError && busy === null && (
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-emerald-300/80 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> Linked to the phone on USB. Status updates every 5s.
                </div>
              )}
            </>
          )}

          {!connected && !offline && status?.state !== 'none' && (
            <div className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-slate-400 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-teal-400" />
              Bridge reachable at 127.0.0.1:8787 — fix the phone state above to see live data.
            </div>
          )}
        </div>

        <div className="p-4 pb-safe border-t border-slate-800 bg-slate-950 flex justify-end">
          <button
            onClick={onClose}
            className="min-h-[44px] w-full sm:w-auto px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
