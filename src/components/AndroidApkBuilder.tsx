import React, { useEffect, useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  generateAndroidCompanionProject,
  AndroidProjectConfig,
  GeneratedAndroidFile,
} from '../utils/androidCompanionGenerator';
import {
  Package,
  Download,
  Copy,
  Check,
  FileCode2,
  FolderTree,
  Terminal,
  CloudCog,
  ShieldCheck,
  Smartphone,
  Link2,
  ExternalLink,
  Trash2,
} from 'lucide-react';

export const HOSTED_APK_URL_STORAGE_KEY = 'familyguard_hosted_apk_url_v1';

export function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function loadHostedApkUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem(HOSTED_APK_URL_STORAGE_KEY) || '';
    return isValidHttpUrl(raw) ? raw.trim() : '';
  } catch {
    return '';
  }
}

export function saveHostedApkUrl(url: string): string {
  const trimmed = url.trim();
  if (typeof window === 'undefined') return isValidHttpUrl(trimmed) ? trimmed : '';
  try {
    if (!trimmed) {
      window.localStorage.removeItem(HOSTED_APK_URL_STORAGE_KEY);
      return '';
    }
    if (!isValidHttpUrl(trimmed)) return '';
    window.localStorage.setItem(HOSTED_APK_URL_STORAGE_KEY, trimmed);
    return trimmed;
  } catch {
    return isValidHttpUrl(trimmed) ? trimmed : '';
  }
}

interface AndroidApkBuilderProps {
  defaultPairingCode?: string;
  defaultChildName?: string;
  compact?: boolean;
  hostedApkUrl?: string;
  onHostedApkUrlChange?: (url: string) => void;
}

export const AndroidApkBuilder: React.FC<AndroidApkBuilderProps> = ({
  defaultPairingCode = '',
  defaultChildName = 'Child Device',
  compact = false,
  hostedApkUrl,
  onHostedApkUrlChange,
}) => {
  const defaultOrigin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://familyguard.example.com';

  const [config, setConfig] = useState<AndroidProjectConfig>({
    appName: 'FamilyGuard Companion',
    packageName: 'com.familyguard.companion',
    pairingCode: defaultPairingCode,
    dashboardUrl: defaultOrigin,
    childName: defaultChildName,
    minSdk: 26,
    targetSdk: 34,
    versionName: '1.0.0',
    versionCode: 1,
  });

  useEffect(() => {
    setConfig((prev) => ({
      ...prev,
      pairingCode: defaultPairingCode,
      childName: defaultChildName,
    }));
  }, [defaultPairingCode, defaultChildName]);

  const [internalHostedUrl, setInternalHostedUrl] = useState<string>(() =>
    hostedApkUrl !== undefined ? hostedApkUrl : loadHostedApkUrl()
  );
  const effectiveHostedUrl = hostedApkUrl !== undefined ? hostedApkUrl : internalHostedUrl;
  const [apkUrlDraft, setApkUrlDraft] = useState<string>(effectiveHostedUrl);
  const [apkUrlStatus, setApkUrlStatus] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (hostedApkUrl !== undefined) {
      setApkUrlDraft(hostedApkUrl);
    }
  }, [hostedApkUrl]);

  const files = useMemo(() => generateAndroidCompanionProject(config), [config]);
  const [selectedPath, setSelectedPath] = useState<string>('app/src/main/AndroidManifest.xml');
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadDone, setDownloadDone] = useState(false);

  const selectedFile: GeneratedAndroidFile =
    files.find((f) => f.path === selectedPath) || files[0];

  const handleCopyFile = (file: GeneratedAndroidFile) => {
    navigator.clipboard.writeText(file.content);
    setCopiedFile(file.path);
    setTimeout(() => setCopiedFile(null), 2000);
  };

  const handleSaveHostedUrl = () => {
    const trimmed = apkUrlDraft.trim();
    if (!trimmed) {
      handleClearHostedUrl();
      return;
    }
    if (!isValidHttpUrl(trimmed)) {
      setApkUrlStatus({
        tone: 'error',
        text: 'Enter a valid https:// or http:// direct .apk release URL.',
      });
      return;
    }
    const saved = saveHostedApkUrl(trimmed);
    setInternalHostedUrl(saved);
    onHostedApkUrlChange?.(saved);
    setApkUrlStatus({
      tone: 'success',
      text: 'Direct APK download link saved. Bind Device now offers a scannable Android APK QR.',
    });
  };

  const handleClearHostedUrl = () => {
    saveHostedApkUrl('');
    setInternalHostedUrl('');
    setApkUrlDraft('');
    onHostedApkUrlChange?.('');
    setApkUrlStatus({
      tone: 'info',
      text: 'Cleared hosted APK URL.',
    });
  };

  const handleDownloadZip = async () => {
    setIsDownloading(true);
    setDownloadDone(false);
    try {
      const zip = new JSZip();
      const rootFolderName = 'familyguard-android-companion';
      const root = zip.folder(rootFolderName);
      if (root) {
        files.forEach((f) => {
          root.file(
            f.path,
            f.content,
            f.path.endsWith('.sh') ? { unixPermissions: '755' } : undefined
          );
        });
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${rootFolderName}-${config.versionName}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setDownloadDone(true);
      setTimeout(() => setDownloadDone(false), 3500);
    } finally {
      setIsDownloading(false);
    }
  };

  const categories: GeneratedAndroidFile['category'][] = [
    'Kotlin Source',
    'Manifest & XML',
    'Gradle',
    'CI / Build',
  ];

  return (
    <div
      className={`${
        compact ? 'space-y-4' : 'bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-5'
      }`}
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-start sm:items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-baseline gap-2.5 flex-wrap">
                <span>Android Companion APK Project Builder</span>
                <span className="font-mono tabular-nums text-[11px] font-semibold text-teal-300">
                  {files.length} Ready-to-Build Files
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Generates a complete Kotlin + Jetpack Compose + WorkManager Android Studio project &amp; GitHub Actions Release pipeline.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={isDownloading}
          className="w-full md:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 disabled:opacity-60 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0"
        >
          {downloadDone ? (
            <>
              <Check className="w-4 h-4" />
              <span>Downloaded Project (.zip)</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              <span>
                {isDownloading ? 'Packaging Android Project...' : 'Download Android Project (.zip)'}
              </span>
            </>
          )}
        </button>
      </div>

      {/* GitHub Actions Cloud APK Pipeline & Hosted Download URL */}
      <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
          <div className="flex items-center gap-2">
            <CloudCog className="w-4 h-4 text-teal-400 shrink-0" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Cloud APK Build &amp; Direct Download URL
            </h4>
          </div>
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            Artifact: familyguard-companion-debug.apk
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          <div className="bg-slate-900/80 border border-slate-800 rounded-lg px-3 py-2.5 space-y-1">
            <span className="font-mono tabular-nums text-[11px] font-bold text-emerald-400">
              01. Export ZIP
            </span>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Download the project ZIP pre-filled with your dashboard URL and pairing PIN.
            </p>
          </div>
          <div className="bg-slate-900/80 border border-slate-800 rounded-lg px-3 py-2.5 space-y-1">
            <span className="font-mono tabular-nums text-[11px] font-bold text-teal-400">
              02. Auto-Build on GitHub
            </span>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Push to GitHub — <code className="font-mono text-teal-300">.github/workflows/build-apk.yml</code> builds &amp; publishes the <code className="font-mono text-teal-300">latest</code> release APK.
            </p>
          </div>
          <div className="bg-slate-900/80 border border-slate-800 rounded-lg px-3 py-2.5 space-y-1">
            <span className="font-mono tabular-nums text-[11px] font-bold text-sky-400">
              03. Surface APK QR
            </span>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Save the GitHub Release <code className="font-mono text-sky-300">.apk</code> URL below so the Bind Device modal shows a scannable APK QR.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block space-y-1.5">
            <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Hosted APK Download URL (Optional — enables direct APK QR in Bind Device)</span>
            </span>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={apkUrlDraft}
                onChange={(e) => {
                  setApkUrlDraft(e.target.value);
                  if (apkUrlStatus) setApkUrlStatus(null);
                }}
                placeholder="https://github.com/your-org/familyguard-android/releases/latest/download/familyguard-companion-debug.apk"
                className="flex-1 min-w-0 min-h-[44px] sm:min-h-[38px] bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-base sm:text-xs font-mono text-teal-200 placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSaveHostedUrl}
                  className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save Link</span>
                </button>
                {(effectiveHostedUrl || apkUrlDraft) && (
                  <button
                    type="button"
                    onClick={handleClearHostedUrl}
                    className="min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>
          </label>

          {effectiveHostedUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-3 py-2 text-emerald-200">
              <span className="truncate font-mono">{effectiveHostedUrl}</span>
              <a
                href={effectiveHostedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-emerald-300 hover:text-emerald-200 whitespace-nowrap shrink-0"
              >
                <span>Test Link</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}

          {apkUrlStatus && (
            <p
              className={`text-[11px] font-medium ${
                apkUrlStatus.tone === 'error'
                  ? 'text-rose-400'
                  : apkUrlStatus.tone === 'success'
                  ? 'text-emerald-400'
                  : 'text-slate-400'
              }`}
            >
              {apkUrlStatus.text}
            </p>
          )}
        </div>
      </div>

      {/* Build Configuration Inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-950/70 p-3.5 sm:p-4 rounded-xl border border-slate-800">
        <label className="space-y-1">
          <span className="text-[11px] font-semibold text-slate-400 block">Companion App Name</span>
          <input
            type="text"
            value={config.appName}
            onChange={(e) => setConfig((prev) => ({ ...prev, appName: e.target.value }))}
            className="w-full min-h-[44px] sm:min-h-[36px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-base sm:text-xs text-white focus:outline-none focus:border-teal-500"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] font-semibold text-slate-400 block">Application ID (Package)</span>
          <input
            type="text"
            value={config.packageName}
            onChange={(e) => setConfig((prev) => ({ ...prev, packageName: e.target.value }))}
            className="w-full min-h-[44px] sm:min-h-[36px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-base sm:text-xs text-teal-300 font-mono focus:outline-none focus:border-teal-500"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] font-semibold text-slate-400 block">Pre-filled Pairing PIN</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="6-digit PIN"
            value={config.pairingCode}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, pairingCode: e.target.value.replace(/\D/g, '') }))
            }
            className="w-full min-h-[44px] sm:min-h-[36px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-base sm:text-xs text-emerald-300 font-mono tracking-widest tabular-nums focus:outline-none focus:border-teal-500"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] font-semibold text-slate-400 block">Dashboard API URL</span>
          <input
            type="text"
            value={config.dashboardUrl}
            onChange={(e) => setConfig((prev) => ({ ...prev, dashboardUrl: e.target.value }))}
            className="w-full min-h-[44px] sm:min-h-[36px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-base sm:text-xs text-slate-200 font-mono focus:outline-none focus:border-teal-500"
          />
        </label>
      </div>

      {/* Included Modules Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 flex items-start gap-2.5">
          <Smartphone className="w-4 h-4 text-teal-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-white">5-Step Compose Onboarding &amp; Lock UI</p>
            <p className="text-slate-400 text-[11px] mt-0.5 leading-relaxed">
              Guardian consent, 3s prompt, profile, categorized permissions, Device Admin &amp; battery/auto-start reliability, Bedtime Lock &amp; 911 SOS.
            </p>
          </div>
        </div>
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-white">Deep-Links, Telemetry &amp; Prompts</p>
            <p className="text-slate-400 text-[11px] mt-0.5 leading-relaxed">
              Handles <code className="font-mono text-teal-300">familyguard://</code> + HTTPS links, GPS/battery/UsageStats sync, camera, mic &amp; screen-share prompts.
            </p>
          </div>
        </div>
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 flex items-start gap-2.5">
          <CloudCog className="w-4 h-4 text-sky-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-white">GitHub Actions Cloud APK Release</p>
            <p className="text-slate-400 text-[11px] mt-0.5 leading-relaxed">
              Bundled workflow compiles <code className="font-mono text-sky-300">familyguard-companion-debug.apk</code> with JDK 17 + SDK 34 and publishes a direct Release URL.
            </p>
          </div>
        </div>
      </div>

      {/* Interactive File Explorer & Code Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Mobile Compact File Selector (< lg) */}
        <div className="lg:hidden space-y-1.5">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-300">
            <FolderTree className="w-4 h-4 text-teal-400" />
            <span>Inspect Generated File ({files.length})</span>
          </label>
          <select
            value={selectedFile.path}
            onChange={(e) => setSelectedPath(e.target.value)}
            className="w-full min-h-[44px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs font-mono text-teal-300 focus:outline-none focus:border-teal-500"
          >
            {categories.map((cat) => (
              <optgroup key={cat} label={cat}>
                {files
                  .filter((f) => f.category === cat)
                  .map((file) => (
                    <option key={file.path} value={file.path}>
                      {file.path.split('/').pop()} — {file.path}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>

        {/* Desktop File Tree (>= lg) */}
        <div className="hidden lg:block lg:col-span-4 bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-3 max-h-[420px] overflow-y-auto">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-300 pb-2 border-b border-slate-800">
            <FolderTree className="w-4 h-4 text-teal-400" />
            <span>Project Source Tree</span>
          </div>

          {categories.map((cat) => {
            const catFiles = files.filter((f) => f.category === cat);
            return (
              <div key={cat} className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1.5">
                  {cat}
                </span>
                {catFiles.map((file) => {
                  const isSelected = selectedFile.path === file.path;
                  const shortName = file.path.split('/').pop() || file.path;
                  return (
                    <button
                      key={file.path}
                      onClick={() => setSelectedPath(file.path)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-center gap-2 ${
                        isSelected
                          ? 'bg-teal-500/15 text-teal-300 border border-teal-500/30 font-semibold'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                      }`}
                    >
                      <FileCode2 className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="truncate font-mono text-[11px]" title={file.path}>
                        {shortName}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Code Viewer */}
        <div className="lg:col-span-8 bg-slate-950 border border-slate-800 rounded-xl flex flex-col overflow-hidden max-h-[380px] sm:max-h-[420px]">
          <div className="px-3.5 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 bg-slate-900/60">
            <div className="min-w-0">
              <div className="font-mono text-xs font-semibold text-white truncate">
                {selectedFile.path}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {selectedFile.description}
              </div>
            </div>
            <button
              onClick={() => handleCopyFile(selectedFile)}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs flex items-center gap-1.5 flex-shrink-0 border border-slate-700 transition-colors"
            >
              {copiedFile === selectedFile.path ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <pre className="p-3.5 text-[11px] font-mono text-emerald-300 overflow-auto flex-1 leading-relaxed">
            {selectedFile.content}
          </pre>
        </div>
      </div>

      {/* Quick Build Command Footer */}
      <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-slate-300">
          <Terminal className="w-4 h-4 text-teal-400 flex-shrink-0" />
          <span>
            Local build command:{' '}
            <code className="font-mono bg-slate-900 border border-slate-800 px-2 py-0.5 rounded text-emerald-300">
              gradle assembleDebug
            </code>
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-400">
          Output: app/build/outputs/apk/debug/app-debug.apk
        </span>
      </div>
    </div>
  );
};
