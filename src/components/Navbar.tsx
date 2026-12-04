import React, { useState } from 'react';
import { ChildProfile } from '../types';
import { UsbDeviceModal } from './UsbDeviceModal';
import { useUsbBridge } from '../hooks/useUsbBridge';
import {
  ShieldCheck,
  Smartphone,
  BookOpen,
  Plus,
  Battery,
  Wifi,
  AlertTriangle,
  Lock,
  PauseCircle,
  PlayCircle,
  Bell,
  Usb,
} from 'lucide-react';

interface NavbarProps {
  childrenList: ChildProfile[];
  activeChildId: string;
  onSelectChild: (id: string) => void;
  onOpenAddChild: () => void;
  onOpenSimulator: () => void;
  onOpenPRD: () => void;
  activeAlertCount: number;
  hasActiveSos: boolean;
  onDismissSos: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  childrenList,
  activeChildId,
  onSelectChild,
  onOpenAddChild,
  onOpenSimulator,
  onOpenPRD,
  activeAlertCount,
  hasActiveSos,
  onDismissSos,
}) => {
  const activeChild = childrenList.find((c) => c.id === activeChildId) || childrenList[0];

  const [usbOpen, setUsbOpen] = useState(false);
  const usb = useUsbBridge(usbOpen);
  const usbDot = usb.offline
    ? 'bg-rose-500'
    : usb.status?.state === 'ok'
      ? 'bg-emerald-400 animate-pulse'
      : usb.status?.state === 'unauthorized'
        ? 'bg-amber-400'
        : 'bg-slate-500';
  const usbLabel = usb.offline
    ? 'USB bridge offline'
    : usb.status?.state === 'ok'
      ? 'Phone connected over USB'
      : 'USB phone';

  return (
    <>
    <header className="bg-slate-900 border-b border-slate-800 sticky top-0 z-30 text-white shadow-md">
      {hasActiveSos && (
        <div className="bg-rose-600 px-4 py-2 text-white flex items-center justify-between text-sm font-medium animate-pulse">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 flex-shrink-0" />
            <span>
              EMERGENCY SOS TRIGGERED by <strong>{activeChild?.name}</strong>! Location update received.
            </span>
          </div>
          <button
            onClick={onDismissSos}
            className="bg-white/20 hover:bg-white/30 text-xs px-3 py-1 rounded transition-colors"
          >
            Acknowledge & Dismiss
          </button>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Logo & Brand */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shadow-lg shadow-teal-500/20">
              <ShieldCheck className="w-6 h-6 text-slate-950" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg tracking-tight text-white">FamilyGuard</span>
                <span className="text-[10px] uppercase font-semibold bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-500/30">
                  Parent Hub
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">Real-time device & content protection</p>
            </div>
          </div>

          {/* Child Profile Selector */}
          <div className="flex items-center gap-2 bg-slate-800/80 p-1 rounded-xl border border-slate-700/60 max-w-sm overflow-x-auto">
            {childrenList.length === 0 ? (
              <button
                onClick={onOpenAddChild}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/30 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Pair Child Device</span>
              </button>
            ) : (
              <>
                {childrenList.map((child) => {
                  const isActive = child.id === activeChildId;
                  return (
                    <button
                      key={child.id}
                      onClick={() => onSelectChild(child.id)}
                      className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                        isActive
                          ? 'bg-slate-700 text-white shadow-sm ring-1 ring-emerald-500/50'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <div className="relative">
                        <img
                          src={child.avatar}
                          alt={child.name}
                          className="w-6 h-6 rounded-full object-cover border border-slate-600"
                        />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-slate-900 ${
                            child.isOnline ? 'bg-emerald-400' : 'bg-slate-500'
                          }`}
                        />
                      </div>
                      <span className="truncate max-w-[90px]">{child.name.split(' ')[0]}</span>
                      {child.isInternetPaused && (
                        <PauseCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                      )}
                    </button>
                  );
                })}
                <button
                  onClick={onOpenAddChild}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
                  title="Add Another Child Profile"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          {/* Right Action buttons */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Live Device Simulator Button */}
            <button
              id="btn-open-simulator"
              onClick={onOpenSimulator}
              className="flex items-center gap-2 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-slate-950 font-semibold text-xs sm:text-sm px-3.5 py-2 rounded-xl shadow-sm shadow-emerald-500/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <Smartphone className="w-4 h-4" />
              <span className="hidden md:inline">Child Phone Simulator</span>
              <span className="md:hidden">Test Device</span>
              <span className="w-2 h-2 rounded-full bg-slate-950 animate-ping hidden sm:inline-block" />
            </button>

            {/* USB Connected Phone */}
            <button
              id="btn-open-usb-phone"
              onClick={() => setUsbOpen(true)}
              className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white border border-slate-700 text-xs sm:text-sm px-3 py-2 rounded-xl transition-colors"
              title={usbLabel}
            >
              <Usb className="w-4 h-4 text-teal-400" />
              <span className="hidden lg:inline">USB Phone</span>
              <span className={`w-2 h-2 rounded-full ${usbDot}`} />
            </button>

            {/* PRD & Device Connection Guide */}
            <button
              id="btn-open-prd"
              onClick={onOpenPRD}
              className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white border border-slate-700 text-xs sm:text-sm px-3 py-2 rounded-xl transition-colors"
              title="API Specs & Android Setup PRD"
            >
              <BookOpen className="w-4 h-4 text-emerald-400" />
              <span className="hidden lg:inline">Connection Specs & PRD</span>
              <span className="lg:hidden">PRD</span>
            </button>
          </div>
        </div>
      </div>
    </header>

      <UsbDeviceModal
        isOpen={usbOpen}
        onClose={() => setUsbOpen(false)}
        status={usb.status}
        offline={usb.offline}
        busy={usb.busy}
        onRefresh={usb.refresh}
        onAction={usb.runAction}
      />
    </>
  );
};
