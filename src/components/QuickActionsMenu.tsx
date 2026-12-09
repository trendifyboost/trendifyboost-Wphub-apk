import React, { useEffect, useRef, useState } from 'react';
import { ChildProfile } from '../types';
import {
  Zap,
  X,
  Lock,
  Unlock,
  MapPin,
  RefreshCw,
  Clock,
  ChevronUp,
} from 'lucide-react';

interface QuickActionsMenuProps {
  child: ChildProfile;
  onLockToggle: (childId: string) => void;
  onRefreshLocation: (childId: string) => void;
  onGrantBonus15m: (childId: string) => void;
}

export const QuickActionsMenu: React.FC<QuickActionsMenuProps> = ({
  child,
  onLockToggle,
  onRefreshLocation,
  onGrantBonus15m,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isRefreshingLocation, setIsRefreshingLocation] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const refreshTimerRef = useRef<number | null>(null);

  const isLocked = child.isBedtimeActive;
  const remainingMinutes = Math.max(0, child.dailyLimitMinutes - child.screenTimeTodayMinutes);

  // Dismiss on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Clean up transient refresh timer on unmount
  useEffect(() => {
    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  const handleLockClick = () => {
    onLockToggle(child.id);
    setIsOpen(false);
  };

  const handleRefreshClick = () => {
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
    }
    setIsRefreshingLocation(true);
    onRefreshLocation(child.id);
    refreshTimerRef.current = window.setTimeout(() => {
      setIsRefreshingLocation(false);
      refreshTimerRef.current = null;
    }, 550);
  };

  const handleBonusClick = () => {
    onGrantBonus15m(child.id);
    setIsOpen(false);
  };

  const batteryText =
    child.isOnline || child.batteryLevel > 0 || child.isCharging ? `${child.batteryLevel}%` : '—';
  const locationSubtext =
    child.location.accuracyMeters > 0
      ? `${child.location.updatedTime} · ±${child.location.accuracyMeters}m`
      : 'Awaiting GPS fix';

  return (
    <div ref={containerRef} className="fixed bottom-20 md:bottom-4 left-3 md:left-4 z-40 flex flex-col items-start">
      {/* Upward Command Popover */}
      <div
        id="quick-actions-popover"
        role="menu"
        aria-label={`Quick actions for ${child.name}`}
        aria-hidden={!isOpen}
        className={`mb-2.5 w-[calc(100vw-1.5rem)] max-w-xs sm:w-80 origin-bottom-left rounded-2xl bg-slate-900/95 backdrop-blur-md border border-slate-800 shadow-2xl p-3 transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
          isOpen
            ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
            : 'opacity-0 translate-y-2 scale-95 pointer-events-none'
        }`}
      >
        {/* Target Context Header — clean unboxed metadata */}
        <div className="px-2 pb-2.5 mb-2 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">{child.name}</p>
            <p className="text-[11px] text-slate-400 truncate font-mono tabular-nums mt-0.5">
              <span>{isLocked ? 'Locked' : child.isOnline ? 'Online' : 'Offline'}</span>
              <span aria-hidden="true" className="mx-1.5 text-slate-600">
                ·
              </span>
              <span>{remainingMinutes}m left today</span>
            </p>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap shrink-0">
            {batteryText}
          </span>
        </div>

        {/* Action Items */}
        <div className="space-y-1.5">
          {/* 1. Lock Device Now / Unlock Device */}
          <button
            type="button"
            role="menuitem"
            tabIndex={isOpen ? 0 : -1}
            onClick={handleLockClick}
            className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left flex items-center gap-3 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
              isLocked
                ? 'bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-100 border border-indigo-500/30'
                : 'bg-slate-800/70 hover:bg-slate-800 text-slate-100 border border-transparent hover:border-slate-700'
            }`}
          >
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                isLocked
                  ? 'bg-indigo-500/25 text-indigo-300'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {isLocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold whitespace-nowrap truncate">
                {isLocked ? 'Unlock Device Now' : 'Lock Device Now'}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {isLocked
                  ? 'Lift immediate lock and restore access'
                  : 'Pause screen immediately · Undo available'}
              </div>
            </div>
          </button>

          {/* 2. Refresh Location */}
          <button
            type="button"
            role="menuitem"
            tabIndex={isOpen ? 0 : -1}
            onClick={handleRefreshClick}
            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left flex items-center gap-3 bg-slate-800/70 hover:bg-slate-800 text-slate-100 border border-transparent hover:border-slate-700 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
          >
            <div className="w-8 h-8 rounded-lg bg-teal-500/15 text-teal-400 flex items-center justify-center shrink-0">
              {isRefreshingLocation ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <MapPin className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold whitespace-nowrap truncate">
                {isRefreshingLocation ? 'Refreshing Location…' : 'Refresh Location'}
              </div>
              <div className="text-[11px] text-slate-400 truncate font-mono tabular-nums">
                {locationSubtext}
              </div>
            </div>
          </button>

          {/* 3. Bonus 15m */}
          <button
            type="button"
            role="menuitem"
            tabIndex={isOpen ? 0 : -1}
            onClick={handleBonusClick}
            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl text-left flex items-center gap-3 bg-slate-800/70 hover:bg-slate-800 text-slate-100 border border-transparent hover:border-slate-700 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
          >
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold whitespace-nowrap truncate">
                Bonus 15m
              </div>
              <div className="text-[11px] text-slate-400 truncate font-mono tabular-nums">
                Raise daily limit to {child.dailyLimitMinutes + 15}m · Undo available
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Expandable Floating Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="quick-actions-popover"
        aria-haspopup="menu"
        className={`min-h-[44px] px-3.5 sm:px-4 py-2.5 rounded-2xl text-xs font-semibold shadow-xl border transition-[transform,background-color,border-color,color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 active:scale-[0.98] ${
          isOpen
            ? 'bg-teal-500 text-slate-950 border-teal-400 shadow-teal-500/20'
            : isLocked
            ? 'bg-slate-900/95 backdrop-blur-md text-indigo-200 border-indigo-500/50 hover:bg-slate-800 hover:text-white'
            : 'bg-slate-900/95 backdrop-blur-md text-slate-100 border-slate-700 hover:border-teal-500/60 hover:bg-slate-800'
        }`}
      >
        {isOpen ? (
          <X className="w-4 h-4 shrink-0" />
        ) : isLocked ? (
          <Lock className="w-4 h-4 text-indigo-400 shrink-0" />
        ) : (
          <Zap className="w-4 h-4 text-teal-400 shrink-0" />
        )}
        <span>{isOpen ? 'Close' : isLocked ? 'Locked' : 'Quick Actions'}</span>
        {!isOpen && <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
      </button>
    </div>
  );
};
