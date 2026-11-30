import React from 'react';
import {
  ShieldCheck,
  Smartphone,
  Plus,
  BookOpen,
  QrCode,
  KeyRound,
  CheckCircle2,
  Lock,
  Package,
} from 'lucide-react';

interface EmptyStateProps {
  onOpenAddChild: () => void;
  onOpenPRD: () => void;
  onOpenApkBuilder: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  onOpenAddChild,
  onOpenPRD,
  onOpenApkBuilder,
}) => {
  return (
    <div className="max-w-3xl mx-auto py-12 px-4 text-center space-y-8">
      {/* Hero Icon */}
      <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center mx-auto shadow-xl shadow-teal-500/20">
        <ShieldCheck className="w-10 h-10 text-slate-950" />
      </div>

      {/* Title & Description */}
      <div className="space-y-3">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          No Child Devices Paired Yet
        </h1>
        <p className="text-slate-400 text-sm max-w-lg mx-auto leading-relaxed">
          Welcome to FamilyGuard Parental Control. Pair your child's smartphone or tablet to start monitoring screen
          time, configuring app limits, and setting up geofenced safe zones.
        </p>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
        <button
          onClick={onOpenAddChild}
          className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-bold text-sm shadow-lg shadow-teal-500/25 transition-all hover:scale-105 active:scale-95 flex items-center justify-center gap-2"
        >
          <Plus className="w-5 h-5" />
          <span>Pair First Child Device</span>
        </button>

        <button
          onClick={onOpenApkBuilder}
          className="w-full sm:w-auto px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-emerald-300 hover:text-emerald-200 border border-emerald-500/30 font-semibold text-sm transition-colors flex items-center justify-center gap-2"
        >
          <Package className="w-4 h-4 text-emerald-400" />
          <span>Build Android APK</span>
        </button>

        <button
          onClick={onOpenPRD}
          className="w-full sm:w-auto px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700 font-semibold text-sm transition-colors flex items-center justify-center gap-2"
        >
          <BookOpen className="w-4 h-4 text-teal-400" />
          <span>Connection Guide & PRD</span>
        </button>
      </div>

      {/* Steps Quick Card */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 text-left">
        <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-2xl space-y-2">
          <div className="w-8 h-8 rounded-lg bg-teal-500/10 text-teal-400 border border-teal-500/20 flex items-center justify-center font-bold text-xs">
            1
          </div>
          <h3 className="text-sm font-bold text-white">Create Profile</h3>
          <p className="text-xs text-slate-400">
            Enter your child's name, age, and device details to generate a unique 6-digit PIN.
          </p>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-2xl space-y-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center font-bold text-xs">
            2
          </div>
          <h3 className="text-sm font-bold text-white">Link Device</h3>
          <p className="text-xs text-slate-400">
            Enter the PIN in the companion app or test instantly with the Child Phone Simulator.
          </p>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-2xl space-y-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 flex items-center justify-center font-bold text-xs">
            3
          </div>
          <h3 className="text-sm font-bold text-white">Set Rules</h3>
          <p className="text-xs text-slate-400">
            Configure daily allowances, bedtime lockouts, category web filters, and safe zones.
          </p>
        </div>
      </div>
    </div>
  );
};
