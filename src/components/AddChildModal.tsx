import React, { useState } from 'react';
import { ChildProfile } from '../types';
import { UserPlus, Smartphone } from 'lucide-react';

interface AddChildModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddChild: (newChild: ChildProfile) => void;
}

export const AddChildModal: React.FC<AddChildModalProps> = ({
  isOpen,
  onClose,
  onAddChild,
}) => {
  const [name, setName] = useState('');
  const [age, setAge] = useState(10);
  const [grade, setGrade] = useState('5th Grade');
  const [deviceName, setDeviceName] = useState("Kid's Phone");
  const [deviceModel, setDeviceModel] = useState('itel S24 (Android 13)');
  const [dailyLimit, setDailyLimit] = useState(150); // 2h 30m

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const randomPin = `FG-${Math.floor(1000 + Math.random() * 9000)}`;
    const newChild: ChildProfile = {
      id: `child-${Date.now()}`,
      name: name.trim(),
      age: Number(age),
      grade: grade.trim(),
      avatar: `https://images.unsplash.com/photo-${1500000000000 + Math.floor(Math.random() * 500000000)}?w=150&auto=format&fit=crop&q=80`,
      deviceName: deviceName.trim(),
      deviceModel: deviceModel.trim(),
      osVersion: 'Android 13 / itel OS',
      batteryLevel: 92,
      isCharging: false,
      isOnline: true,
      lastSeen: 'Just paired',
      currentStatus: 'at_home',
      location: {
        lat: 23.8103,
        lng: 90.4125,
        address: 'Banani, Dhaka',
        updatedTime: 'Just now',
        accuracyMeters: 10,
      },
      screenTimeTodayMinutes: 0,
      dailyLimitMinutes: dailyLimit,
      isInternetPaused: false,
      isBedtimeActive: false,
      pairingCode: randomPin,
    };

    onAddChild(newChild);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-white">Add Child Profile</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1">Child's Name</label>
            <input
              type="text"
              required
              placeholder="e.g. Aryan, Zara, Rayan"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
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
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">School Grade</label>
              <input
                type="text"
                placeholder="e.g. 5th Grade"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Device Label</label>
              <input
                type="text"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Device Model</label>
              <input
                type="text"
                value={deviceModel}
                onChange={(e) => setDeviceModel(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-300 font-semibold mb-1">
              Initial Daily Limit: {Math.floor(dailyLimit / 60)}h {dailyLimit % 60}m
            </label>
            <input
              type="range"
              min="30"
              max="360"
              step="15"
              value={dailyLimit}
              onChange={(e) => setDailyLimit(Number(e.target.value))}
              className="w-full accent-emerald-500 bg-slate-700 h-2 rounded-lg cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-slate-300 hover:text-white bg-slate-800 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold"
            >
              Generate Pairing PIN
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
