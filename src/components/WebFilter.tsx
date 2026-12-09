import React, { useState } from 'react';
import { ChildProfile, WebFilterSettings } from '../types';
import {
  Globe,
  ShieldCheck,
  Ban,
  CheckCircle2,
  XCircle,
  Trash2,
  Search,
  Save,
  Check,
} from 'lucide-react';

interface WebFilterProps {
  child: ChildProfile;
  filter: WebFilterSettings;
  onUpdateWebFilter: (childId: string, updated: WebFilterSettings) => void;
}

export const WebFilter: React.FC<WebFilterProps> = ({
  child,
  filter,
  onUpdateWebFilter,
}) => {
  const [settings, setSettings] = useState<WebFilterSettings>(filter);
  const [newBlockedUrl, setNewBlockedUrl] = useState('');
  const [newAllowedUrl, setNewAllowedUrl] = useState('');
  const [testUrl, setTestUrl] = useState('');
  const [testResult, setTestResult] = useState<{
    allowed: boolean;
    reason: string;
  } | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  React.useEffect(() => {
    setSettings(filter);
  }, [filter]);

  const handleSave = () => {
    onUpdateWebFilter(child.id, settings);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const handleAddBlockedUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newBlockedUrl.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '');
    if (!clean || settings.customBlockedUrls.includes(clean)) return;

    const updated = {
      ...settings,
      customBlockedUrls: [...settings.customBlockedUrls, clean],
    };
    setSettings(updated);
    setNewBlockedUrl('');
  };

  const handleRemoveBlockedUrl = (url: string) => {
    setSettings({
      ...settings,
      customBlockedUrls: settings.customBlockedUrls.filter((u) => u !== url),
    });
  };

  const handleAddAllowedUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newAllowedUrl.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '');
    if (!clean || settings.customAllowedUrls.includes(clean)) return;

    const updated = {
      ...settings,
      customAllowedUrls: [...settings.customAllowedUrls, clean],
    };
    setSettings(updated);
    setNewAllowedUrl('');
  };

  const handleRemoveAllowedUrl = (url: string) => {
    setSettings({
      ...settings,
      customAllowedUrls: settings.customAllowedUrls.filter((u) => u !== url),
    });
  };

  // Test URL logic against current rules
  const handleTestUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testUrl.trim()) return;

    const clean = testUrl.trim().toLowerCase().replace(/^https?:\/\//, '');

    // Check Whitelist first
    if (settings.customAllowedUrls.some((u) => clean.includes(u))) {
      setTestResult({
        allowed: true,
        reason: 'Explicitly allowed in Trusted Educational Whitelist',
      });
      return;
    }

    // Check Blocklist
    if (settings.customBlockedUrls.some((u) => clean.includes(u))) {
      setTestResult({
        allowed: false,
        reason: 'Blocked by Custom Domain Blacklist',
      });
      return;
    }

    // Check Adult
    if (settings.blockAdult && (clean.includes('adult') || clean.includes('porn') || clean.includes('xxx') || clean.includes('sex'))) {
      setTestResult({
        allowed: false,
        reason: 'Blocked by Strict Adult Content Firewall',
      });
      return;
    }

    // Check Gambling
    if (settings.blockGambling && (clean.includes('casino') || clean.includes('bet') || clean.includes('poker') || clean.includes('gambling'))) {
      setTestResult({
        allowed: false,
        reason: 'Blocked by Gambling & Betting Protection',
      });
      return;
    }

    // Check Violence
    if (settings.blockViolence && (clean.includes('violence') || clean.includes('weapons') || clean.includes('gun'))) {
      setTestResult({
        allowed: false,
        reason: 'Blocked by Violent Content Protection',
      });
      return;
    }

    // Check Social
    if (settings.blockSocial && (clean.includes('tiktok') || clean.includes('facebook') || clean.includes('instagram') || clean.includes('twitter'))) {
      setTestResult({
        allowed: false,
        reason: 'Blocked by Social Media Restriction',
      });
      return;
    }

    // Check Games
    if (settings.blockGaming && (clean.includes('roblox') || clean.includes('crazygames') || clean.includes('poki'))) {
      setTestResult({
        allowed: false,
        reason: 'Blocked by Web Games Category',
      });
      return;
    }

    setTestResult({
      allowed: true,
      reason: 'Passed all active FamilyGuard safety filters with SafeSearch enforced.',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-4 sm:p-5 rounded-2xl">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <Globe className="w-5 h-5 text-teal-400 shrink-0" />
            <span>Web &amp; Content Filtering</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Enforce SafeSearch, block mature material, and filter web browsing on <strong>{child.name}</strong>'s device.
          </p>
        </div>

        <button
          onClick={handleSave}
          className="w-full sm:w-auto min-h-[44px] flex items-center justify-center gap-1.5 bg-teal-500 hover:bg-teal-600 text-slate-950 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm shadow-teal-500/20 shrink-0"
        >
          {savedSuccess ? (
            <>
              <Check className="w-4 h-4" /> Policy Deployed
            </>
          ) : (
            <>
              <Save className="w-4 h-4" /> Save Web Filters
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Core Protection Toggles */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
            <div className="p-2 rounded-xl bg-teal-500/10 text-teal-400 border border-teal-500/20 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white">Automated Safety Protections</h2>
              <p className="text-xs text-slate-400">Universal content protection filters</p>
            </div>
          </div>

          <div className="space-y-3">
            {/* SafeSearch */}
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-800/50 border border-slate-700/50">
              <div className="min-w-0 flex-1">
                <span className="text-sm font-semibold text-white block">SafeSearch Enforcement</span>
                <span className="text-xs text-slate-400">Enforces Google, Bing &amp; DuckDuckGo strict filtering</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={settings.safeSearch}
                  onChange={(e) => setSettings({ ...settings, safeSearch: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-500"></div>
              </label>
            </div>

            {/* YouTube Restricted */}
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-800/50 border border-slate-700/50">
              <div className="min-w-0 flex-1">
                <span className="text-sm font-semibold text-white block">YouTube Restricted Mode</span>
                <span className="text-xs text-slate-400">Hides potentially mature videos flagged by YouTube</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={settings.youtubeRestricted}
                  onChange={(e) => setSettings({ ...settings, youtubeRestricted: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-500"></div>
              </label>
            </div>

            {/* Block Adult Content */}
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-800/50 border border-slate-700/50">
              <div className="min-w-0 flex-1">
                <span className="text-sm font-semibold text-white block">Block Adult &amp; Explicit Content</span>
                <span className="text-xs text-slate-400">Blocks 2M+ domains containing adult material</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={settings.blockAdult}
                  onChange={(e) => setSettings({ ...settings, blockAdult: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-500"></div>
              </label>
            </div>

            {/* Block Gambling */}
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-800/50 border border-slate-700/50">
              <div className="min-w-0 flex-1">
                <span className="text-sm font-semibold text-white block">Block Gambling &amp; Casinos</span>
                <span className="text-xs text-slate-400">Betting, lotteries, and wager websites</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={settings.blockGambling}
                  onChange={(e) => setSettings({ ...settings, blockGambling: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-500"></div>
              </label>
            </div>

            {/* Block Social Media */}
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-800/50 border border-slate-700/50">
              <div className="min-w-0 flex-1">
                <span className="text-sm font-semibold text-white block">Block Social Media in Browser</span>
                <span className="text-xs text-slate-400">TikTok, Instagram, Twitter/X, and Facebook web access</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={settings.blockSocial}
                  onChange={(e) => setSettings({ ...settings, blockSocial: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-500"></div>
              </label>
            </div>

            {/* Block Online Gaming */}
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-800/50 border border-slate-700/50">
              <div className="min-w-0 flex-1">
                <span className="text-sm font-semibold text-white block">Block Web-based Games</span>
                <span className="text-xs text-slate-400">Browser games (CrazyGames, Poki, etc.)</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={settings.blockGaming}
                  onChange={(e) => setSettings({ ...settings, blockGaming: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-500"></div>
              </label>
            </div>
          </div>
        </div>

        {/* Right Column: Custom Domains & Interactive Test Sandbox */}
        <div className="space-y-6">
          {/* URL Checker Sandbox */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 shrink-0">
                <Search className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-white">URL Policy Tester</h2>
                <p className="text-xs text-slate-400">Test if a website would be allowed or blocked</p>
              </div>
            </div>

            <form onSubmit={handleTestUrl} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Enter domain (e.g., casino-royale.test or khanacademy.org)"
                value={testUrl}
                onChange={(e) => setTestUrl(e.target.value)}
                className="w-full sm:flex-1 min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs text-white placeholder-slate-400 focus:outline-none focus:border-teal-500"
              />
              <button
                type="submit"
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs rounded-xl border border-slate-700 transition-colors shrink-0"
              >
                Test URL
              </button>
            </form>

            {testResult && (
              <div
                className={`p-3 rounded-xl border flex items-start gap-3 text-xs ${
                  testResult.allowed
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                }`}
              >
                {testResult.allowed ? (
                  <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-400 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 flex-shrink-0 text-rose-400 mt-0.5" />
                )}
                <div className="min-w-0">
                  <span className="font-bold block text-sm">
                    {testResult.allowed ? 'Website Allowed' : 'Website Blocked'}
                  </span>
                  <span className="opacity-90">{testResult.reason}</span>
                </div>
              </div>
            )}
          </div>

          {/* Custom Blocklist */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Ban className="w-4 h-4 text-rose-400 shrink-0" />
                <h2 className="text-sm font-bold text-white">
                  Custom Blocked Domains ({settings.customBlockedUrls.length})
                </h2>
              </div>
            </div>

            <form onSubmit={handleAddBlockedUrl} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="e.g. distracting-games.com"
                value={newBlockedUrl}
                onChange={(e) => setNewBlockedUrl(e.target.value)}
                className="w-full sm:flex-1 min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs text-white placeholder-slate-400 focus:outline-none focus:border-rose-500"
              />
              <button
                type="submit"
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs rounded-xl transition-colors shrink-0"
              >
                Block
              </button>
            </form>

            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {settings.customBlockedUrls.map((url) => (
                <div
                  key={url}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/50 text-xs text-slate-300"
                >
                  <span className="font-mono break-all min-w-0 flex-1">{url}</span>
                  <button
                    onClick={() => handleRemoveBlockedUrl(url)}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-700/50 transition-colors shrink-0"
                    title="Remove from blocklist"
                    aria-label={`Remove ${url} from blocklist`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Custom Allowlist */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <h2 className="text-sm font-bold text-white">
                  Always Allowed Domains ({settings.customAllowedUrls.length})
                </h2>
              </div>
            </div>

            <form onSubmit={handleAddAllowedUrl} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="e.g. schoolportal.edu"
                value={newAllowedUrl}
                onChange={(e) => setNewAllowedUrl(e.target.value)}
                className="w-full sm:flex-1 min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-xl transition-colors shrink-0"
              >
                Allow
              </button>
            </form>

            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {settings.customAllowedUrls.map((url) => (
                <div
                  key={url}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/50 text-xs text-slate-300"
                >
                  <span className="font-mono text-emerald-400 break-all min-w-0 flex-1">{url}</span>
                  <button
                    onClick={() => handleRemoveAllowedUrl(url)}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-700/50 transition-colors shrink-0"
                    title="Remove from allowlist"
                    aria-label={`Remove ${url} from allowlist`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
