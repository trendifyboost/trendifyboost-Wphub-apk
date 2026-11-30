import React, { useState } from 'react';
import { ChildProfile, AppLimit, WebFilterSettings, ScheduleSettings } from '../types';
import {
  Smartphone,
  Wifi,
  Battery,
  Shield,
  Clock,
  Lock,
  PauseCircle,
  Moon,
  AlertTriangle,
  Globe,
  Search,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  PhoneCall,
  Sparkles,
} from 'lucide-react';
import { AppIcon } from './AppIcon';

interface ChildDeviceSimulatorProps {
  isOpen: boolean;
  onClose: () => void;
  child?: ChildProfile;
  apps?: AppLimit[];
  webFilter?: WebFilterSettings;
  schedule?: ScheduleSettings;
  onRequestBonusTime: (childId: string, appName: string, minutes: number, reason: string) => void;
  onTriggerSos: (childId: string) => void;
}

export const ChildDeviceSimulator: React.FC<ChildDeviceSimulatorProps> = ({
  isOpen,
  onClose,
  child,
  apps = [],
  webFilter,
  schedule,
  onRequestBonusTime,
  onTriggerSos,
}) => {
  const [activeScreen, setActiveScreen] = useState<'home' | 'browser' | 'blocked_app' | 'limit_app' | 'request_sent'>('home');
  const [selectedApp, setSelectedApp] = useState<AppLimit | null>(null);
  const [browserUrl, setBrowserUrl] = useState('khanacademy.org');
  const [browserResult, setBrowserResult] = useState<{ allowed: boolean; reason: string }>({
    allowed: true,
    reason: 'FamilyGuard verified safe educational content',
  });
  const [sosSent, setSosSent] = useState(false);

  if (!isOpen) return null;

  if (!child) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-sm w-full text-center space-y-4">
          <Smartphone className="w-12 h-12 text-teal-400 mx-auto" />
          <h2 className="text-lg font-bold text-white">No Child Device Linked</h2>
          <p className="text-xs text-slate-400">
            Please create or pair a child profile first to run the live companion device simulator.
          </p>
          <button
            onClick={onClose}
            className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  // Evaluate browser URL
  const handleBrowseUrl = (url: string) => {
    const clean = url.trim().toLowerCase().replace(/^https?:\/\//, '');
    setBrowserUrl(clean);

    if (webFilter?.customAllowedUrls?.some((u) => clean.includes(u))) {
      setBrowserResult({ allowed: true, reason: 'Allowed by FamilyGuard Trusted Educational Whitelist' });
      return;
    }

    if (webFilter?.customBlockedUrls?.some((u) => clean.includes(u))) {
      setBrowserResult({ allowed: false, reason: 'Blocked by Parent Custom Blacklist' });
      return;
    }

    if (webFilter?.blockAdult && (clean.includes('adult') || clean.includes('porn') || clean.includes('xxx') || clean.includes('sex'))) {
      setBrowserResult({ allowed: false, reason: 'Strict Adult & Mature Filter enforced' });
      return;
    }

    if (webFilter?.blockGambling && (clean.includes('casino') || clean.includes('bet') || clean.includes('poker'))) {
      setBrowserResult({ allowed: false, reason: 'Gambling & Betting Filter enforced' });
      return;
    }

    if (webFilter?.blockSocial && (clean.includes('tiktok') || clean.includes('instagram') || clean.includes('twitter'))) {
      setBrowserResult({ allowed: false, reason: 'Social Media Browsing is restricted' });
      return;
    }

    if (webFilter?.blockGaming && (clean.includes('roblox') || clean.includes('crazygames') || clean.includes('poki'))) {
      setBrowserResult({ allowed: false, reason: 'Web Gaming Filter enforced' });
      return;
    }

    setBrowserResult({ allowed: true, reason: 'Safe content verified with SafeSearch enabled' });
  };

  const handleAppClick = (app: AppLimit) => {
    setSelectedApp(app);
    if (app.status === 'blocked') {
      setActiveScreen('blocked_app');
    } else if (app.status === 'limited' && app.usedMinutesToday >= app.dailyLimitMinutes) {
      setActiveScreen('limit_app');
    } else {
      // Allowed app
      alert(`${app.name} is running normally within time limits (${app.usedMinutesToday}m / ${app.dailyLimitMinutes}m used).`);
    }
  };

  const handleSendRequest = (minutes: number) => {
    if (selectedApp) {
      onRequestBonusTime(child.id, selectedApp.name, minutes, `Child requested extra ${minutes}m on ${child.deviceName}`);
    } else {
      onRequestBonusTime(child.id, 'General screen time', minutes, `Requested from ${child.deviceName}`);
    }
    setActiveScreen('request_sent');
    setTimeout(() => {
      setActiveScreen('home');
    }, 2500);
  };

  const handleTriggerEmergencySos = () => {
    onTriggerSos(child.id);
    setSosSent(true);
    setTimeout(() => setSosSent(false), 4000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="relative max-w-sm w-full flex flex-col items-center">
        {/* Close Modal Button */}
        <button
          onClick={onClose}
          className="absolute -top-12 right-0 text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition-colors"
        >
          <span>Close Simulator</span> ✕
        </button>

        {/* Smartphone Shell */}
        <div className="w-[330px] sm:w-[350px] h-[670px] bg-slate-950 border-[6px] border-slate-800 rounded-[44px] shadow-2xl overflow-hidden flex flex-col relative ring-1 ring-slate-700/50">
          {/* Top Notch / Camera Punch-hole */}
          <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-black border border-slate-800 z-30 flex items-center justify-center">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-900" />
          </div>

          {/* Status Bar */}
          <div className="pt-3 px-6 pb-2 flex items-center justify-between text-[11px] font-medium text-slate-300 z-20 select-none">
            <span>04:20 PM</span>
            <div className="flex items-center gap-2">
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
              <div className="flex items-center gap-0.5">
                <span>{child.batteryLevel}%</span>
                <Battery className="w-3.5 h-3.5 text-slate-300" />
              </div>
            </div>
          </div>

          {/* Phone Screen Canvas */}
          <div className="flex-1 bg-gradient-to-b from-slate-900 via-slate-920 to-slate-950 text-white overflow-y-auto relative flex flex-col p-4">
            {/* Condition 1: Parent Paused Internet */}
            {child.isInternetPaused ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-4 space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
                  <PauseCircle className="w-9 h-9 animate-pulse" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Device Paused</h2>
                  <p className="text-xs text-slate-300 mt-1">
                    Your parent paused internet and app access. Time for homework or family time!
                  </p>
                </div>
                <button
                  onClick={() => handleSendRequest(15)}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md transition-colors"
                >
                  Ask Parent for 15 More Mins
                </button>
                <div className="text-[11px] text-slate-400 flex items-center gap-1">
                  <PhoneCall className="w-3 h-3 text-emerald-400" /> Emergency calls still available
                </div>
              </div>
            ) : child.isBedtimeActive ? (
              /* Condition 2: Bedtime Active */
              <div className="flex-1 flex flex-col items-center justify-center text-center p-4 space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
                  <Moon className="w-9 h-9" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Bedtime Downtime</h2>
                  <p className="text-xs text-slate-300 mt-1">
                    Goodnight {child.name}! Screen time is locked until morning for healthy sleep.
                  </p>
                </div>
                <span className="text-[11px] text-indigo-300 font-mono">
                  Downtime: {schedule?.bedtimeStart || '21:00'} - {schedule?.bedtimeEnd || '06:30'}
                </span>
                <div className="text-[11px] text-slate-400 flex items-center gap-1">
                  <PhoneCall className="w-3 h-3 text-emerald-400" /> Emergency dials permitted
                </div>
              </div>
            ) : activeScreen === 'blocked_app' ? (
              /* Condition 3: Blocked App Screen */
              <div className="flex-1 flex flex-col items-center justify-center text-center p-4 space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
                  <XCircle className="w-9 h-9" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">{selectedApp?.name} is Blocked</h2>
                  <p className="text-xs text-slate-300 mt-1">
                    Your parent has restricted access to this app on {child.deviceName}.
                  </p>
                </div>
                <button
                  onClick={() => setActiveScreen('home')}
                  className="px-6 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs border border-slate-700"
                >
                  Return to Home
                </button>
              </div>
            ) : activeScreen === 'limit_app' ? (
              /* Condition 4: App Limit Reached Screen */
              <div className="flex-1 flex flex-col items-center justify-center text-center p-4 space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
                  <Clock className="w-9 h-9" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Daily Limit Reached</h2>
                  <p className="text-xs text-slate-300 mt-1">
                    You have used your full {selectedApp?.dailyLimitMinutes} minutes allowance for{' '}
                    <strong>{selectedApp?.name}</strong> today.
                  </p>
                </div>

                <div className="space-y-2 w-full">
                  <button
                    onClick={() => handleSendRequest(15)}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-md transition-colors"
                  >
                    Request +15 Minutes Extension
                  </button>
                  <button
                    onClick={() => setActiveScreen('home')}
                    className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold border border-slate-700"
                  >
                    Back to Home
                  </button>
                </div>
              </div>
            ) : activeScreen === 'request_sent' ? (
              /* Condition 5: Request Confirmation */
              <div className="flex-1 flex flex-col items-center justify-center text-center p-4 space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-base font-bold text-white">Request Sent to Parent!</h3>
                <p className="text-xs text-slate-300">
                  A notification has popped up on the FamilyGuard parent dashboard for approval.
                </p>
              </div>
            ) : activeScreen === 'browser' ? (
              /* Condition 6: Child Web Browser Simulation */
              <div className="flex-1 flex flex-col space-y-3">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveScreen('home')}
                    className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-bold text-white">Family Safe Browser</span>
                </div>

                {/* URL Bar */}
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={browserUrl}
                    onChange={(e) => setBrowserUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleBrowseUrl(browserUrl);
                    }}
                    placeholder="Enter website (e.g. khanacademy.org)"
                    className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-white font-mono focus:outline-none"
                  />
                  <button
                    onClick={() => handleBrowseUrl(browserUrl)}
                    className="px-2.5 py-1 bg-teal-600 text-white rounded-lg text-xs font-semibold"
                  >
                    Go
                  </button>
                </div>

                {/* Quick Presets to test filter */}
                <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[10px]">
                  <button
                    onClick={() => handleBrowseUrl('khanacademy.org')}
                    className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 border border-slate-700 whitespace-nowrap"
                  >
                    khanacademy.org
                  </button>
                  <button
                    onClick={() => handleBrowseUrl('casino-royale.test')}
                    className="px-2 py-0.5 rounded bg-slate-800 text-rose-300 border border-slate-700 whitespace-nowrap"
                  >
                    casino.test
                  </button>
                  <button
                    onClick={() => handleBrowseUrl('tiktok.com')}
                    className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700 whitespace-nowrap"
                  >
                    tiktok.com
                  </button>
                </div>

                {/* Browser Viewport */}
                <div className="flex-1 bg-slate-950 rounded-xl border border-slate-800 p-4 flex flex-col items-center justify-center text-center">
                  {browserResult.allowed ? (
                    <div className="space-y-3">
                      <div className="w-12 h-12 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
                        <Globe className="w-6 h-6" />
                      </div>
                      <h3 className="text-sm font-bold text-white">Safe Page Rendered</h3>
                      <p className="text-[11px] text-slate-400 font-mono">{browserUrl}</p>
                      <p className="text-xs text-emerald-400">{browserResult.reason}</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="w-12 h-12 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
                        <Shield className="w-6 h-6" />
                      </div>
                      <h3 className="text-sm font-bold text-white">Access Blocked</h3>
                      <p className="text-[11px] text-slate-400 font-mono">{browserUrl}</p>
                      <p className="text-xs text-rose-300">{browserResult.reason}</p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Condition 7: Standard Child Phone Home Screen */
              <div className="flex-1 flex flex-col justify-between space-y-4">
                {/* Child Greeting & Screen Time Widget */}
                <div className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">Hi, {child.name.split(' ')[0]}</span>
                    <span className="text-[10px] font-semibold text-emerald-400">FamilyGuard Protected</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span>Remaining Allowance:</span>
                    <span className="font-bold text-white">
                      {Math.max(0, child.dailyLimitMinutes - child.screenTimeTodayMinutes)} mins
                    </span>
                  </div>
                  <div className="w-full bg-slate-700 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-400 h-full rounded-full"
                      style={{
                        width: `${Math.min(
                          100,
                          (child.screenTimeTodayMinutes / child.dailyLimitMinutes) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Child App Grid */}
                <div className="grid grid-cols-3 gap-3">
                  {/* Web Browser Shortcut */}
                  <button
                    onClick={() => setActiveScreen('browser')}
                    className="flex flex-col items-center gap-1 group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-teal-600/80 border border-teal-500 flex items-center justify-center text-white shadow-md group-hover:scale-105 transition-transform">
                      <Globe className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-medium text-slate-200 truncate w-full text-center">
                      Safe Web
                    </span>
                  </button>

                  {/* Installed Apps */}
                  {apps.map((app) => {
                    const isBlocked = app.status === 'blocked';
                    const isOver = app.status === 'limited' && app.usedMinutesToday >= app.dailyLimitMinutes;

                    return (
                      <button
                        key={app.id}
                        onClick={() => handleAppClick(app)}
                        className="flex flex-col items-center gap-1 group relative"
                      >
                        <div
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-md transition-transform group-hover:scale-105 ${
                            isBlocked
                              ? 'bg-rose-950/60 border border-rose-800 text-rose-400'
                              : isOver
                              ? 'bg-amber-950/60 border border-amber-800 text-amber-400'
                              : 'bg-slate-800 border border-slate-700 text-white'
                          }`}
                        >
                          <AppIcon name={app.iconName} className="w-6 h-6" />
                        </div>
                        {isBlocked && (
                          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 border border-slate-950 flex items-center justify-center text-[9px] font-bold text-white">
                            ✕
                          </span>
                        )}
                        {isOver && !isBlocked && (
                          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 border border-slate-950 flex items-center justify-center text-[9px] font-bold text-slate-950">
                            !
                          </span>
                        )}
                        <span className="text-[10px] font-medium text-slate-200 truncate w-full text-center">
                          {app.name.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Emergency SOS & Bottom Dock */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <button
                    onClick={handleTriggerEmergencySos}
                    disabled={sosSent}
                    className={`w-full py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-md ${
                      sosSent
                        ? 'bg-emerald-600 text-white'
                        : 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" />
                    <span>{sosSent ? 'SOS Dispatched to Parent!' : 'Emergency SOS Alert'}</span>
                  </button>
                  <p className="text-[10px] text-center text-slate-400">
                    Live client testing for model: {child.deviceModel}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Home Indicator Bar */}
          <div className="h-6 bg-slate-950 flex items-center justify-center">
            <div
              onClick={() => setActiveScreen('home')}
              className="w-28 h-1 bg-slate-700 rounded-full cursor-pointer hover:bg-slate-500 transition-colors"
              title="Home Screen"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
