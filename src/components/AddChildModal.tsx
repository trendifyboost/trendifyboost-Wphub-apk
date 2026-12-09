import React, { useState } from 'react';
import { ChildProfile } from '../types';
import { UserPlus } from 'lucide-react';

interface AddChildModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddChild: (newChild: ChildProfile) => void;
}

const AVATAR_PALETTES: Array<[string, string]> = [
  ['#0f766e', '#10b981'],
  ['#1d4ed8', '#38bdf8'],
  ['#6d28d9', '#a78bfa'],
  ['#b45309', '#f59e0b'],
  ['#be123c', '#fb7185'],
];

function buildInitialsAvatar(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = (
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`
      : (parts[0] || 'FG').slice(0, 2)
  ).toUpperCase();
  const hash = Array.from(name).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const [from, to] = AVATAR_PALETTES[hash % AVATAR_PALETTES.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${from}"/><stop offset="100%" stop-color="${to}"/></linearGradient></defs><rect width="128" height="128" rx="28" fill="url(#g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="system-ui,-apple-system,sans-serif" font-size="48" font-weight="700">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const AddChildModal: React.FC<AddChildModalProps> = ({
  isOpen,
  onClose,
  onAddChild,
}) => {
  const [name, setName] = useState('');
  const [age, setAge] = useState(10);
  const [grade, setGrade] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [deviceModel, setDeviceModel] = useState('');
  const [dailyLimit, setDailyLimit] = useState(120);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const trimmedName = name.trim();
    const newChild: ChildProfile = {
      id: `child-${Date.now()}`,
      name: trimmedName,
      age: Number(age),
      grade: grade.trim() || 'Student',
      avatar: buildInitialsAvatar(trimmedName),
      deviceName: deviceName.trim() || `${trimmedName}'s Android`,
      deviceModel: deviceModel.trim() || 'Awaiting Android device',
      osVersion: 'Awaiting pairing',
      batteryLevel: 0,
      isCharging: false,
      isOnline: false,
      lastSeen: 'Not paired yet',
      currentStatus: 'offline',
      location: {
        lat: 0,
        lng: 0,
        address: 'Waiting for GPS telemetry',
        updatedTime: 'Not reported yet',
        accuracyMeters: 0,
      },
      screenTimeTodayMinutes: 0,
      dailyLimitMinutes: dailyLimit,
      isInternetPaused: false,
      isBedtimeActive: false,
      pairingCode: '',
      pairingStatus: 'pending',
    };

    onAddChild(newChild);
    setName('');
    setAge(10);
    setGrade('');
    setDeviceName('');
    setDeviceModel('');
    setDailyLimit(120);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-5 sm:p-6 pb-safe shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base sm:text-lg font-bold text-white">Add Child Profile</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Child&apos;s Name</label>
            <input
              type="text"
              required
              placeholder="Enter child's name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Age</label>
              <input
                type="number"
                min="3"
                max="18"
                value={age}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">School Grade (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Grade 5"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Device Label (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Android Phone"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Device Model (Optional)</label>
              <input
                type="text"
                placeholder="Auto-detected on pair"
                value={deviceModel}
                onChange={(e) => setDeviceModel(e.target.value)}
                className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1 font-mono tabular-nums">
              Initial Daily Limit: {Math.floor(dailyLimit / 60)}h {dailyLimit % 60}m
            </label>
            <input
              type="range"
              min="30"
              max="360"
              step="15"
              value={dailyLimit}
              onChange={(e) => setDailyLimit(Number(e.target.value))}
              className="w-full accent-emerald-500 bg-slate-700 h-2.5 rounded-lg cursor-pointer"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl text-slate-300 hover:text-white bg-slate-800 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold"
            >
              Create Profile &amp; Request Code
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
