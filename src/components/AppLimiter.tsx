import React, { useState } from 'react';
import { ChildProfile, AppLimit } from '../types';
import {
  Gamepad2,
  Search,
  Plus,
  Ban,
  Sparkles,
} from 'lucide-react';
import { AppIcon } from './AppIcon';

interface AppLimiterProps {
  child: ChildProfile;
  apps: AppLimit[];
  onUpdateAppLimit: (childId: string, appId: string, status: AppLimit['status'], limitMinutes: number) => void;
  onAddApp: (childId: string, newApp: Omit<AppLimit, 'id' | 'usedMinutesToday'>) => void;
}

export const AppLimiter: React.FC<AppLimiterProps> = ({
  child,
  apps,
  onUpdateAppLimit,
  onAddApp,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // New App Form State
  const [newAppName, setNewAppName] = useState('');
  const [newPackageName, setNewPackageName] = useState('');
  const [newCategory, setNewCategory] = useState<AppLimit['category']>('games');
  const [newLimit, setNewLimit] = useState(30);

  const filteredApps = apps.filter((app) => {
    const matchesSearch = app.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      app.packageName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'all' || app.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const handleQuickBlockCategory = (cat: 'games' | 'social') => {
    apps.forEach((app) => {
      if (app.category === cat) {
        onUpdateAppLimit(child.id, app.id, 'blocked', 0);
      }
    });
  };

  const handleQuickAllowEducation = () => {
    apps.forEach((app) => {
      if (app.category === 'education') {
        onUpdateAppLimit(child.id, app.id, 'always_allowed', 0);
      }
    });
  };

  const handleAddNewApp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAppName.trim()) return;

    onAddApp(child.id, {
      name: newAppName.trim(),
      packageName: newPackageName.trim() || `com.${newAppName.toLowerCase().replace(/\s+/g, '')}`,
      category: newCategory,
      iconName: newCategory === 'games' ? 'Gamepad2' : newCategory === 'education' ? 'BookOpen' : 'Smartphone',
      dailyLimitMinutes: newLimit,
      status: newLimit > 0 ? 'limited' : 'blocked',
    });

    setNewAppName('');
    setNewPackageName('');
    setIsAddModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 sm:p-5 rounded-2xl">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <Gamepad2 className="w-5 h-5 text-purple-400 shrink-0" />
            <span>App Limits &amp; Time Rules</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Control which apps <strong>{child.name}</strong> can open, set per-app time allowances, or block them entirely.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => handleQuickBlockCategory('games')}
            className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 border border-rose-500/30 transition-colors"
            title="Block all gaming apps at once"
          >
            <Ban className="w-3.5 h-3.5 shrink-0" /> Block All Games
          </button>

          <button
            onClick={() => handleQuickAllowEducation()}
            className="min-h-[44px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 border border-emerald-500/30 transition-colors"
            title="Unlock unlimited access for education apps"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> Always Allow Edu
          </button>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="col-span-2 sm:col-span-1 min-h-[44px] flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white transition-all shadow-sm shadow-purple-600/20"
          >
            <Plus className="w-4 h-4 shrink-0" /> Add App Rule
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search apps or packages..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-base sm:text-xs text-white placeholder-slate-400 focus:outline-none focus:border-purple-500"
          />
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full sm:w-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: 'All Apps' },
            { id: 'games', label: 'Games' },
            { id: 'social', label: 'Social' },
            { id: 'entertainment', label: 'Entertainment' },
            { id: 'education', label: 'Education' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedCategory(tab.id)}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                selectedCategory === tab.id
                  ? 'bg-purple-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:text-white border border-slate-700/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Apps Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredApps.map((app) => {
          const isOver = app.status === 'blocked' || (app.dailyLimitMinutes > 0 && app.usedMinutesToday >= app.dailyLimitMinutes);

          return (
            <div
              key={app.id}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all hover:border-slate-700"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-200 shrink-0">
                    <AppIcon name={app.iconName} className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white truncate">{app.name}</h3>
                    <p className="text-[11px] text-slate-400 font-mono break-all">{app.packageName}</p>
                    <span className="inline-block text-[10px] font-semibold text-purple-400 uppercase tracking-wider mt-0.5">
                      {app.category}
                    </span>
                  </div>
                </div>

                {/* Status Badge */}
                <span
                  className={`text-[11px] sm:text-xs font-semibold px-2.5 py-1 rounded-full border shrink-0 whitespace-nowrap ${
                    app.status === 'blocked'
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                      : app.status === 'always_allowed'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                  }`}
                >
                  {app.status === 'blocked'
                    ? 'Blocked'
                    : app.status === 'always_allowed'
                    ? 'Always Allowed'
                    : `${app.dailyLimitMinutes}m Limit`}
                </span>
              </div>

              {/* Usage Bar (if not always allowed or blocked) */}
              {app.status === 'limited' && (
                <div className="space-y-1.5 bg-slate-800/40 p-3 rounded-xl border border-slate-700/40">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Used today</span>
                    <span className="font-semibold text-white">
                      {app.usedMinutesToday}m / {app.dailyLimitMinutes}m
                    </span>
                  </div>
                  <div className="w-full bg-slate-700 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isOver ? 'bg-rose-500' : 'bg-purple-500'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.round((app.usedMinutesToday / app.dailyLimitMinutes) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Controls */}
              <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                {/* 3-way toggle: Always Allowed | Limited | Blocked */}
                <div className="flex items-center bg-slate-800 p-1 rounded-xl border border-slate-700 text-xs">
                  <button
                    onClick={() => onUpdateAppLimit(child.id, app.id, 'always_allowed', app.dailyLimitMinutes)}
                    className={`flex-1 sm:flex-initial min-h-[40px] px-2.5 py-1.5 rounded-lg font-medium transition-colors ${
                      app.status === 'always_allowed'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Allowed
                  </button>
                  <button
                    onClick={() => onUpdateAppLimit(child.id, app.id, 'limited', app.dailyLimitMinutes || 30)}
                    className={`flex-1 sm:flex-initial min-h-[40px] px-2.5 py-1.5 rounded-lg font-medium transition-colors ${
                      app.status === 'limited'
                        ? 'bg-purple-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Limited
                  </button>
                  <button
                    onClick={() => onUpdateAppLimit(child.id, app.id, 'blocked', 0)}
                    className={`flex-1 sm:flex-initial min-h-[40px] px-2.5 py-1.5 rounded-lg font-medium transition-colors ${
                      app.status === 'blocked'
                        ? 'bg-rose-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Block
                  </button>
                </div>

                {/* Daily limit slider (when limited) */}
                {app.status === 'limited' && (
                  <div className="flex items-center gap-2.5 w-full sm:w-auto">
                    <input
                      type="range"
                      min="10"
                      max="180"
                      step="5"
                      value={app.dailyLimitMinutes}
                      onChange={(e) =>
                        onUpdateAppLimit(child.id, app.id, 'limited', Number(e.target.value))
                      }
                      className="flex-1 sm:w-24 accent-purple-500 bg-slate-700 h-2 rounded-lg cursor-pointer"
                    />
                    <span className="text-xs font-mono font-bold text-purple-300 w-10 text-right shrink-0">
                      {app.dailyLimitMinutes}m
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Custom App Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-safe shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-base sm:text-lg font-bold text-white">Add App Limitation Rule</h2>
              <button
                onClick={() => setIsAddModalOpen(false)}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddNewApp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">App Display Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Discord, Subway Surfers"
                  value={newAppName}
                  onChange={(e) => setNewAppName(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Android Package Name (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. com.discord or com.kiloo.subwaysurf"
                  value={newPackageName}
                  onChange={(e) => setNewPackageName(e.target.value)}
                  className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm text-white font-mono focus:outline-none focus:border-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as AppLimit['category'])}
                  className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-purple-500"
                >
                  <option value="games">Games</option>
                  <option value="social">Social Media</option>
                  <option value="entertainment">Entertainment &amp; Video</option>
                  <option value="education">Education</option>
                  <option value="utility">Utility</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Daily Allowance: {newLimit} minutes (0 = Block completely)
                </label>
                <input
                  type="range"
                  min="0"
                  max="180"
                  step="10"
                  value={newLimit}
                  onChange={(e) => setNewLimit(Number(e.target.value))}
                  className="w-full accent-purple-500 bg-slate-700 h-2 rounded-lg cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white"
                >
                  Add Rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
