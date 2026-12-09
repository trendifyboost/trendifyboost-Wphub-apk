import React, { useState } from 'react';
import { ChildProfile, ScheduleSettings } from '../types';
import {
  Clock,
  Moon,
  School,
  Sparkles,
  Check,
  PauseCircle,
  PlayCircle,
  Save,
  AlertCircle,
  Sliders,
} from 'lucide-react';

interface ScreenTimeManagerProps {
  child: ChildProfile;
  schedule: ScheduleSettings;
  onUpdateSchedule: (childId: string, updated: ScheduleSettings) => void;
  onTogglePauseInternet: (childId: string) => void;
  onAddBonusMinutes: (childId: string, minutes: number) => void;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const ScreenTimeManager: React.FC<ScreenTimeManagerProps> = ({
  child,
  schedule,
  onUpdateSchedule,
  onTogglePauseInternet,
  onAddBonusMinutes,
}) => {
  const [formData, setFormData] = useState<ScheduleSettings>(schedule);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Sync if schedule prop updates externally
  React.useEffect(() => {
    setFormData(schedule);
  }, [schedule]);

  const handleSave = () => {
    onUpdateSchedule(child.id, formData);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const toggleBedtimeDay = (dayIndex: number) => {
    const exists = formData.bedtimeDays.includes(dayIndex);
    const newDays = exists
      ? formData.bedtimeDays.filter((d) => d !== dayIndex)
      : [...formData.bedtimeDays, dayIndex];
    setFormData({ ...formData, bedtimeDays: newDays });
  };

  const toggleSchoolDay = (dayIndex: number) => {
    const exists = formData.schoolDays.includes(dayIndex);
    const newDays = exists
      ? formData.schoolDays.filter((d) => d !== dayIndex)
      : [...formData.schoolDays, dayIndex];
    setFormData({ ...formData, schoolDays: newDays });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 sm:p-5 rounded-2xl">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <Clock className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>Screen Time &amp; Bedtime Schedules</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Configure daily allowances, nighttime locks, and school focus periods for <strong>{child.name}</strong>.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
          <button
            onClick={() => onTogglePauseInternet(child.id)}
            className={`min-h-[44px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
              child.isInternetPaused
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-slate-800 text-slate-300 hover:text-white border-slate-700'
            }`}
          >
            {child.isInternetPaused ? (
              <>
                <PlayCircle className="w-4 h-4" /> Resume Internet
              </>
            ) : (
              <>
                <PauseCircle className="w-4 h-4 text-amber-400" /> Pause Internet
              </>
            )}
          </button>

          <button
            onClick={handleSave}
            className="min-h-[44px] flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm shadow-emerald-500/20"
          >
            {savedSuccess ? (
              <>
                <Check className="w-4 h-4" /> Saved &amp; Pushed
              </>
            ) : (
              <>
                <Save className="w-4 h-4" /> Save Schedule
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Section 1: Daily Time Limits */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Daily Allowances</h2>
                <p className="text-xs text-slate-400">Total screen time per day before device locks</p>
              </div>
            </div>
          </div>

          {/* Weekday Limit Slider */}
          <div className="space-y-2 bg-slate-800/50 p-4 rounded-xl border border-slate-700/50">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">School Days (Weekdays)</span>
              <span className="text-sm font-bold text-emerald-400">
                {Math.floor(formData.weekdayLimitMinutes / 60)}h {formData.weekdayLimitMinutes % 60}m
              </span>
            </div>
            <input
              type="range"
              min="30"
              max="420"
              step="15"
              value={formData.weekdayLimitMinutes}
              onChange={(e) => setFormData({ ...formData, weekdayLimitMinutes: Number(e.target.value) })}
              className="w-full accent-emerald-500 bg-slate-700 h-2 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>30m</span>
              <span>3h (Recommended)</span>
              <span>7h</span>
            </div>
          </div>

          {/* Weekend Limit Slider */}
          <div className="space-y-2 bg-slate-800/50 p-4 rounded-xl border border-slate-700/50">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">Weekends (Fri - Sat / Sat - Sun)</span>
              <span className="text-sm font-bold text-teal-400">
                {Math.floor(formData.weekendLimitMinutes / 60)}h {formData.weekendLimitMinutes % 60}m
              </span>
            </div>
            <input
              type="range"
              min="60"
              max="480"
              step="30"
              value={formData.weekendLimitMinutes}
              onChange={(e) => setFormData({ ...formData, weekendLimitMinutes: Number(e.target.value) })}
              className="w-full accent-teal-500 bg-slate-700 h-2 rounded-lg cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>1h</span>
              <span>4h (Standard)</span>
              <span>8h</span>
            </div>
          </div>

          {/* Instant Quick Bonus Screen Time */}
          <div className="pt-2">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Instant Bonus Time</span>
            <div className="grid grid-cols-3 gap-2 mt-2">
              <button
                onClick={() => onAddBonusMinutes(child.id, 15)}
                className="min-h-[44px] py-2 px-1 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-200 hover:text-white border border-slate-700 text-xs font-semibold transition-colors flex items-center justify-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" /> +15m
              </button>
              <button
                onClick={() => onAddBonusMinutes(child.id, 30)}
                className="min-h-[44px] py-2 px-1 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-200 hover:text-white border border-slate-700 text-xs font-semibold transition-colors flex items-center justify-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" /> +30m
              </button>
              <button
                onClick={() => onAddBonusMinutes(child.id, 60)}
                className="min-h-[44px] py-2 px-1 rounded-xl bg-slate-800 hover:bg-slate-750 text-slate-200 hover:text-white border border-slate-700 text-xs font-semibold transition-colors flex items-center justify-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" /> +1h
              </button>
            </div>
          </div>
        </div>

        {/* Section 2: Bedtime Downtime Schedule */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-5">
          <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 shrink-0">
                <Moon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-white">Bedtime Downtime</h2>
                <p className="text-xs text-slate-400">Lock device during sleep hours</p>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={formData.bedtimeEnabled}
                onChange={(e) => setFormData({ ...formData, bedtimeEnabled: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
            </label>
          </div>

          <div className={`space-y-4 transition-opacity ${formData.bedtimeEnabled ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-700/50">
                <label className="block text-xs font-medium text-slate-400 mb-1">Bedtime Starts</label>
                <input
                  type="time"
                  value={formData.bedtimeStart}
                  onChange={(e) => setFormData({ ...formData, bedtimeStart: e.target.value })}
                  className="w-full min-h-[44px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-base sm:text-sm text-white font-mono"
                />
              </div>

              <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-700/50">
                <label className="block text-xs font-medium text-slate-400 mb-1">Bedtime Ends</label>
                <input
                  type="time"
                  value={formData.bedtimeEnd}
                  onChange={(e) => setFormData({ ...formData, bedtimeEnd: e.target.value })}
                  className="w-full min-h-[44px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-base sm:text-sm text-white font-mono"
                />
              </div>
            </div>

            {/* Days active */}
            <div>
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
                Active Nights
              </span>
              <div className="flex gap-1 sm:gap-1.5">
                {DAYS.map((day, idx) => {
                  const isSelected = formData.bedtimeDays.includes(idx);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleBedtimeDay(idx)}
                      className={`flex-1 min-h-[40px] py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg border transition-all ${
                        isSelected
                          ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                          : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-800/40 border border-slate-700/40 text-xs text-slate-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-indigo-400 flex-shrink-0 mt-0.5" />
              <span>
                During bedtime, apps and web access are blocked. The child can still call designated emergency family
                contacts or dial local emergency services.
              </span>
            </div>
          </div>
        </div>

        {/* Section 3: School Hours Focus Lock */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-5 lg:col-span-2">
          <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 shrink-0">
                <School className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-white">School Hours Focus Mode</h2>
                <p className="text-xs text-slate-400">
                  Allow educational apps (Khan Academy, Duolingo, Calculator) while blocking entertainment and gaming
                </p>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={formData.schoolHoursEnabled}
                onChange={(e) => setFormData({ ...formData, schoolHoursEnabled: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
            </label>
          </div>

          <div
            className={`grid grid-cols-1 sm:grid-cols-3 gap-4 transition-opacity ${
              formData.schoolHoursEnabled ? 'opacity-100' : 'opacity-40 pointer-events-none'
            }`}
          >
            <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-700/50">
              <label className="block text-xs font-medium text-slate-400 mb-1">School Starts</label>
              <input
                type="time"
                value={formData.schoolHoursStart}
                onChange={(e) => setFormData({ ...formData, schoolHoursStart: e.target.value })}
                className="w-full min-h-[44px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-base sm:text-sm text-white font-mono"
              />
            </div>

            <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-700/50">
              <label className="block text-xs font-medium text-slate-400 mb-1">School Ends</label>
              <input
                type="time"
                value={formData.schoolHoursEnd}
                onChange={(e) => setFormData({ ...formData, schoolHoursEnd: e.target.value })}
                className="w-full min-h-[44px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-base sm:text-sm text-white font-mono"
              />
            </div>

            <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-700/50">
              <label className="block text-xs font-medium text-slate-400 mb-1">School Days</label>
              <div className="flex gap-1">
                {DAYS.map((day, idx) => {
                  const isSelected = formData.schoolDays.includes(idx);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleSchoolDay(idx)}
                      className={`flex-1 min-h-[40px] py-1 text-xs font-semibold rounded-lg border ${
                        isSelected
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-slate-900 text-slate-400 border-slate-700'
                      }`}
                    >
                      {day[0]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
