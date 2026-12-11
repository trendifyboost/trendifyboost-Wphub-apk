import React, { useState } from 'react';
import { ChildProfile } from '../types';
import { UsbDeviceModal } from './UsbDeviceModal';
import { useUsbBridge } from '../hooks/useUsbBridge';
import {
  ShieldCheck,
  BookOpen,
  Plus,
  AlertTriangle,
  PauseCircle,
  Usb,
  Package,
  LogOut,
  User,
} from 'lucide-react';
import type { AuthenticatedParent } from './ParentLoginScreen';

interface NavbarProps {
  childrenList: ChildProfile[];
  activeChildId: string;
  onSelectChild: (id: string) => void;
  onOpenAddChild: () => void;
  onOpenBuildApk: () => void;
  onOpenPRD: () => void;
  hasActiveSos: boolean;
  onDismissSos: () => void;
  parentAccount?: AuthenticatedParent | null;
  onSignOut?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  childrenList,
  activeChildId,
  onSelectChild,
  onOpenAddChild,
  onOpenBuildApk,
  onOpenPRD,
  hasActiveSos,
  onDismissSos,
  parentAccount,
  onSignOut,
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
      <header className="bg-slate-900/95 backdrop-blur-md border-b border-slate-800 sticky top-0 z-30 text-white shadow-md">
        {hasActiveSos && (
          <div className="bg-rose-600 px-3 sm:px-4 py-2 text-white flex items-center justify-between gap-2 text-xs sm:text-sm font-medium animate-pulse">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
              <span className="truncate">
                EMERGENCY SOS by <strong>{activeChild?.name}</strong>!
              </span>
            </div>
            <button
              onClick={onDismissSos}
              className="min-h-[36px] bg-white/20 hover:bg-white/30 text-xs px-3 py-1 rounded-lg transition-colors shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-2 sm:gap-4">
            {/* Logo & Brand */}
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shadow-lg shadow-teal-500/20 shrink-0">
                <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6 text-slate-950" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-base sm:text-lg tracking-tight text-white truncate">
                    FamilyGuard
                  </span>
                  <span className="hidden sm:inline-block text-[10px] uppercase font-semibold bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-500/30 shrink-0">
                    Parent Hub
                  </span>
                </div>
                <p className="text-xs text-slate-400 hidden sm:block">
                  Real-time device &amp; content protection
                </p>
              </div>
            </div>

            {/* Desktop Child Profile Selector */}
            <div className="hidden md:flex items-center gap-2 bg-slate-800/80 p-1 rounded-xl border border-slate-700/60 max-w-sm overflow-x-auto no-scrollbar">
              {childrenList.length === 0 ? (
                <button
                  onClick={onOpenAddChild}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/30 transition-colors whitespace-nowrap"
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
                        className={`flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all shrink-0 ${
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
                          <span className="absolute -bottom-0.5 -right-0.5 flex w-2.5 h-2.5">
                            {child.isOnline && (
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                            )}
                            <span
                              className={`relative inline-flex w-2.5 h-2.5 rounded-full border border-slate-900 transition-colors duration-300 ${
                                child.isOnline ? 'bg-emerald-400' : 'bg-slate-500'
                              }`}
                            />
                          </span>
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
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700 transition-colors shrink-0"
                    title="Add Another Child Profile"
                    aria-label="Add Another Child Profile"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {/* Right Action buttons */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <button
                id="btn-open-apk-builder"
                onClick={onOpenBuildApk}
                className="min-h-[40px] sm:min-h-[40px] flex items-center gap-1.5 sm:gap-2 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-slate-950 font-semibold text-xs sm:text-sm px-3 sm:px-3.5 py-2 rounded-xl shadow-sm shadow-emerald-500/20 transition-all whitespace-nowrap shrink-0"
              >
                <Package className="w-4 h-4 shrink-0" />
                <span className="hidden md:inline">Build Android App</span>
                <span className="md:hidden">APK</span>
              </button>

              <button
                id="btn-open-usb-phone"
                onClick={() => setUsbOpen(true)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs sm:text-sm px-2.5 sm:px-3 py-2 rounded-xl transition-colors"
                title={usbLabel}
                aria-label={usbLabel}
              >
                <Usb className="w-4 h-4 text-teal-400 shrink-0" />
                <span className="hidden lg:inline">USB Phone</span>
                <span className={`w-2 h-2 rounded-full shrink-0 ${usbDot}`} />
              </button>

              <button
                id="btn-open-prd"
                onClick={onOpenPRD}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs sm:text-sm px-2.5 sm:px-3 py-2 rounded-xl transition-colors"
                title="API Specs & Android Setup PRD"
                aria-label="Connection Specs and PRD"
              >
                <BookOpen className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="hidden lg:inline">Connection Specs &amp; PRD</span>
                <span className="hidden sm:inline lg:hidden">PRD</span>
              </button>

              {parentAccount && onSignOut && (
                <button
                  id="btn-parent-signout"
                  type="button"
                  onClick={onSignOut}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center gap-1.5 bg-slate-800 hover:bg-rose-500/15 text-slate-300 hover:text-rose-300 border border-slate-700 hover:border-rose-500/40 text-xs px-2.5 py-2 rounded-xl transition-colors shrink-0"
                  title={`Signed in as ${parentAccount.displayName} (${parentAccount.email || parentAccount.username}) — Click to sign out`}
                  aria-label="Sign out of parent account"
                >
                  {parentAccount.photoURL ? (
                    <img
                      src={parentAccount.photoURL}
                      alt={parentAccount.displayName}
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded-full object-cover border border-slate-600 shrink-0"
                    />
                  ) : (
                    <User className="w-4 h-4 text-teal-400 shrink-0" />
                  )}
                  <span className="hidden xl:inline max-w-[90px] truncate font-medium">
                    {parentAccount.displayName.split(' ')[0]}
                  </span>
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Non-sticky Mobile Child Switcher Strip (scrolls naturally so sticky header stays < 15%) */}
      {childrenList.length > 0 && (
        <div className="md:hidden bg-slate-950 border-b border-slate-800/80 px-3 py-2">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {childrenList.map((child) => {
              const isActive = child.id === activeChildId;
              return (
                <button
                  key={child.id}
                  onClick={() => onSelectChild(child.id)}
                  className={`min-h-[40px] flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium transition-all shrink-0 border ${
                    isActive
                      ? 'bg-slate-800 text-white border-emerald-500/50 shadow-sm'
                      : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  <div className="relative">
                    <img
                      src={child.avatar}
                      alt={child.name}
                      className="w-6 h-6 rounded-full object-cover border border-slate-600"
                    />
                    <span className="absolute -bottom-0.5 -right-0.5 flex w-2.5 h-2.5">
                      {child.isOnline && (
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      )}
                      <span
                        className={`relative inline-flex w-2.5 h-2.5 rounded-full border border-slate-900 transition-colors duration-300 ${
                          child.isOnline ? 'bg-emerald-400' : 'bg-slate-500'
                        }`}
                      />
                    </span>
                  </div>
                  <span className="truncate max-w-[110px]">{child.name}</span>
                  {child.isInternetPaused && (
                    <PauseCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  )}
                </button>
              );
            })}
            <button
              onClick={onOpenAddChild}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-900 border border-dashed border-slate-700 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-400" />
              <span>Add</span>
            </button>
          </div>
        </div>
      )}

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
