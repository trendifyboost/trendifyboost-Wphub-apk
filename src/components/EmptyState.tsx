import React from 'react';
import {
  ShieldCheck,
  Plus,
  BookOpen,
  Package,
} from 'lucide-react';

interface EmptyStateProps {
  onOpenAddChild: () => void;
  onOpenBuildApk: () => void;
  onOpenPRD: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  onOpenAddChild,
  onOpenBuildApk,
  onOpenPRD,
}) => {
  return (
    <div className="max-w-3xl mx-auto py-12 px-4 text-center space-y-8">
      <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center mx-auto shadow-xl shadow-teal-500/20">
        <ShieldCheck className="w-10 h-10 text-slate-950" />
      </div>

      <div className="space-y-3">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          No Child Devices Paired Yet
        </h1>
        <p className="text-slate-400 text-sm max-w-lg mx-auto leading-relaxed">
          Create a child profile to generate a 6-digit pairing PIN, build the Android Companion APK, and link a real
          Android phone or tablet for screen time, web filtering, geofencing, and remote control.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 flex-wrap">
        <button
          onClick={onOpenAddChild}
          className="w-full sm:w-auto min-h-[44px] px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-bold text-sm shadow-lg shadow-teal-500/25 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-5 h-5" />
          <span>Pair First Child Device</span>
        </button>

        <button
          onClick={onOpenBuildApk}
          className="w-full sm:w-auto min-h-[44px] px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white border border-teal-500/40 font-semibold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Package className="w-4 h-4 text-teal-400" />
          <span>Build Android Companion App</span>
        </button>

        <button
          onClick={onOpenPRD}
          className="w-full sm:w-auto min-h-[44px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700 font-semibold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <BookOpen className="w-4 h-4 text-emerald-400" />
          <span>Connection Guide &amp; API</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 text-left">
        <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-2xl space-y-2">
          <div className="w-8 h-8 rounded-lg bg-teal-500/10 text-teal-400 border border-teal-500/20 flex items-center justify-center font-bold text-xs font-mono">
            1
          </div>
          <h3 className="text-sm font-bold text-white">Create Profile</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Add your child&apos;s name and daily screen-time allowance to issue a live 6-digit pairing PIN from the server.
          </p>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-2xl space-y-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center font-bold text-xs font-mono">
            2
          </div>
          <h3 className="text-sm font-bold text-white">Build &amp; Install APK</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Download the pre-configured Kotlin Android Studio project ZIP, build the APK, and enter the 6-digit PIN on the phone.
          </p>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 p-4 rounded-2xl space-y-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 flex items-center justify-center font-bold text-xs font-mono">
            3
          </div>
          <h3 className="text-sm font-bold text-white">Control Remotely</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            Manage app limits, web filters, bedtime lockouts, GPS safe zones, and live remote commands with real telemetry.
          </p>
        </div>
      </div>
    </div>
  );
};
