import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  X,
  QrCode,
  Link2,
  Copy,
  Check,
  Share2,
  Download,
  RefreshCw,
  CheckCircle2,
  Smartphone,
  ShieldCheck,
  ExternalLink,
  AlertCircle,
  Package,
  Clock,
  SearchCheck,
} from 'lucide-react';
import type { ChildProfile } from '../types';
import { isValidHttpUrl } from './AndroidApkBuilder';

interface ChildConnectLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  child: ChildProfile | null;
  isPaired: boolean;
  publicUrl: string;
  guardianEmail?: string;
  hostedApkUrl?: string;
  onRegenerateCode: (childId: string) => Promise<string>;
  onUnpairDevice: (childId: string) => Promise<void>;
  onCheckBindingStatus?: (childId: string) => Promise<boolean>;
  onOpenBuildApk?: () => void;
  onOpenChildEnrollmentPreview: (pairingCode: string) => void;
}

function formatSpacedCode(code: string): string {
  const digits = code.replace(/\D/g, '');
  if (digits.length === 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  return code;
}

export const ChildConnectLinkModal: React.FC<ChildConnectLinkModalProps> = ({
  isOpen,
  onClose,
  child,
  isPaired,
  publicUrl,
  guardianEmail,
  hostedApkUrl = '',
  onRegenerateCode,
  onUnpairDevice,
  onCheckBindingStatus,
  onOpenBuildApk,
  onOpenChildEnrollmentPreview,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string | null>(null);
  const [qrMode, setQrMode] = useState<'invite' | 'apk'>('invite');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedDeepLink, setCopiedDeepLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'regen' | 'unpair' | 'check' | null>(null);
  const [bindingCheckMsg, setBindingCheckMsg] = useState<{
    tone: 'success' | 'waiting' | 'error';
    text: string;
  } | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const hasHostedApk = isValidHttpUrl(hostedApkUrl);
  const pairingCode = child?.pairingCode || '';
  const cleanOrigin = publicUrl.replace(/\/$/, '');
  const inviteUrl =
    child && pairingCode
      ? `${cleanOrigin}/?connect=${encodeURIComponent(pairingCode)}&child=${encodeURIComponent(child.id)}${
          guardianEmail ? `&guardian=${encodeURIComponent(guardianEmail)}` : ''
        }`
      : '';
  const deepLinkUrl =
    child && pairingCode
      ? `familyguard://connect?code=${encodeURIComponent(pairingCode)}&child=${encodeURIComponent(child.id)}${
          guardianEmail ? `&guardian=${encodeURIComponent(guardianEmail)}` : ''
        }`
      : '';

  const activeQrTarget = qrMode === 'apk' && hasHostedApk ? hostedApkUrl.trim() : inviteUrl;

  useEffect(() => {
    if (!isOpen) {
      setBindingCheckMsg(null);
      setShareStatus(null);
      setQrMode('invite');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!hasHostedApk && qrMode === 'apk') {
      setQrMode('invite');
    }
  }, [hasHostedApk, qrMode]);

  useEffect(() => {
    if (!isOpen || !child?.pairingCodeExpiresAt) return;
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, child?.pairingCodeExpiresAt]);

  useEffect(() => {
    if (!isOpen || !activeQrTarget || isPaired) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    setQrError(null);
    QRCode.toDataURL(activeQrTarget, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#020617',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrError('Could not render QR code image.');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeQrTarget, isPaired]);

  if (!isOpen || !child) return null;

  const expiryMs = child.pairingCodeExpiresAt ? Date.parse(child.pairingCodeExpiresAt) : NaN;
  const remainingSec = Number.isFinite(expiryMs)
    ? Math.max(0, Math.floor((expiryMs - nowTick) / 1000))
    : null;
  const isExpired = remainingSec !== null && remainingSec <= 0;

  const formatRemaining = (sec: number) => {
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const remSec = sec % 60;
    if (hrs > 0) return `${hrs}h ${mins}m`;
    return `${mins}m ${String(remSec).padStart(2, '0')}s`;
  };

  const handleCopyLink = async () => {
    const value = qrMode === 'apk' && hasHostedApk ? hostedApkUrl.trim() : inviteUrl;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setShareStatus('Copy manually from the URL field.');
    }
  };

  const handleCopyDeepLink = async () => {
    if (!deepLinkUrl) return;
    try {
      await navigator.clipboard.writeText(deepLinkUrl);
      setCopiedDeepLink(true);
      setTimeout(() => setCopiedDeepLink(false), 2000);
    } catch {
      setShareStatus('Copy failed — enter the 6-digit code in the app instead.');
    }
  };

  const handleCopyCode = async () => {
    if (!pairingCode) return;
    try {
      await navigator.clipboard.writeText(pairingCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleShare = async () => {
    const shareTarget = qrMode === 'apk' && hasHostedApk ? hostedApkUrl.trim() : inviteUrl;
    if (!shareTarget) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title:
            qrMode === 'apk'
              ? `Install FamilyGuard Companion APK for ${child.name}`
              : `Bind ${child.name}'s Device — FamilyGuard`,
          text:
            qrMode === 'apk'
              ? `Download and install FamilyGuard Companion APK on ${child.name}'s Android phone, then enter binding code ${formatSpacedCode(pairingCode)}.`
              : `Open this link on ${child.name}'s device and enter binding code ${formatSpacedCode(pairingCode)} to connect with FamilyGuard.`,
          url: shareTarget,
        });
        setShareStatus(qrMode === 'apk' ? 'APK link shared!' : 'Invite shared!');
        setTimeout(() => setShareStatus(null), 2500);
        return;
      } catch {
        // Fall back to copy
      }
    }
    await handleCopyLink();
    setShareStatus('Link copied — send it via WhatsApp, SMS, or Email to the child device.');
    setTimeout(() => setShareStatus(null), 3500);
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    const suffix = qrMode === 'apk' ? 'apk-qr' : 'qr';
    link.download = `familyguard-${child.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${suffix}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleRegen = async () => {
    setBusyAction('regen');
    setBindingCheckMsg(null);
    try {
      await onRegenerateCode(child.id);
    } catch {
      // Handled by parent toast
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnpair = async () => {
    setBusyAction('unpair');
    setBindingCheckMsg(null);
    try {
      await onUnpairDevice(child.id);
    } catch {
      // Handled by parent toast
    } finally {
      setBusyAction(null);
    }
  };

  const handleCheckStatus = async () => {
    if (!onCheckBindingStatus) return;
    setBusyAction('check');
    setBindingCheckMsg(null);
    try {
      const bound = await onCheckBindingStatus(child.id);
      if (bound) {
        setBindingCheckMsg({
          tone: 'success',
          text: `${child.name}'s device is now bound and connected!`,
        });
      } else {
        setBindingCheckMsg({
          tone: 'waiting',
          text: 'Not bound yet — finish Step 1 & Step 2 on the child device, then check again.',
        });
      }
    } catch {
      setBindingCheckMsg({
        tone: 'error',
        text: 'Could not verify binding status right now. Try again in a moment.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5 text-slate-950" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white truncate">
                Bind {child.name}&apos;s Device
              </h2>
              <p className="text-xs text-slate-400 truncate">
                2-step guided setup with visible guardian consent
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-6 pb-safe overflow-y-auto space-y-4">
          {isPaired ? (
            <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-5 space-y-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-white">
                    {child.name}&apos;s device is bound and connected
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Remote access is active. Track live GPS, battery, screen time, and send remote
                    lock, alarm, or message commands anytime from your dashboard.
                  </p>
                </div>
              </div>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between text-slate-400 gap-2">
                  <span>Connected Device</span>
                  <span className="text-white font-semibold truncate">{child.deviceName}</span>
                </div>
                {guardianEmail && (
                  <div className="flex items-center justify-between text-slate-400 gap-2">
                    <span>Guardian Account</span>
                    <span className="text-teal-300 font-mono truncate">{guardianEmail}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-slate-400 gap-2">
                  <span>Live Status</span>
                  <span className={child.isOnline ? 'text-emerald-400 font-semibold' : 'text-slate-300'}>
                    {child.isOnline ? 'Online & Syncing' : child.lastSeen}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={handleUnpair}
                  disabled={busyAction !== null}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <RefreshCw className={`w-4 h-4 ${busyAction === 'unpair' ? 'animate-spin' : ''}`} />
                  <span>{busyAction === 'unpair' ? 'Revoking...' : 'Unpair & Generate New Binding Code'}</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* 2-Step Binding Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* STEP 1: QR & Link / APK */}
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-extrabold items-center justify-center shrink-0">
                        1
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-white leading-tight">
                          Open Setup on Child&apos;s Device
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Scan the QR code or share the unique URL
                        </p>
                      </div>
                    </div>

                    {pairingCode && !isExpired ? (
                      <div className="flex flex-col items-center gap-3 pt-1">
                        {hasHostedApk && (
                          <div
                            role="tablist"
                            aria-label="QR Code Target"
                            className="w-full grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800"
                          >
                            <button
                              type="button"
                              role="tab"
                              aria-selected={qrMode === 'invite'}
                              onClick={() => setQrMode('invite')}
                              className={`min-h-[34px] px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                qrMode === 'invite'
                                  ? 'bg-emerald-500 text-slate-950 font-bold'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              Invite &amp; Deep-Link QR
                            </button>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={qrMode === 'apk'}
                              onClick={() => setQrMode('apk')}
                              className={`min-h-[34px] px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                qrMode === 'apk'
                                  ? 'bg-teal-400 text-slate-950 font-bold'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              Android APK QR
                            </button>
                          </div>
                        )}

                        <div className="bg-white p-2.5 rounded-2xl shadow-xl">
                          {qrDataUrl ? (
                            <img
                              src={qrDataUrl}
                              alt={
                                qrMode === 'apk'
                                  ? `QR code to download FamilyGuard Companion APK for ${child.name}`
                                  : `QR code to bind ${child.name}'s device`
                              }
                              className="w-40 h-40 sm:w-44 sm:h-44 block"
                            />
                          ) : (
                            <div className="w-40 h-40 sm:w-44 sm:h-44 flex items-center justify-center text-slate-500 text-xs text-center px-2">
                              {qrError || 'Generating QR code...'}
                            </div>
                          )}
                        </div>

                        <div className="w-full space-y-2">
                          <div className="bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-2 flex items-center gap-2">
                            <Link2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                            <input
                              type="text"
                              readOnly
                              value={qrMode === 'apk' && hasHostedApk ? hostedApkUrl.trim() : inviteUrl}
                              onFocus={(e) => e.currentTarget.select()}
                              aria-label={qrMode === 'apk' ? 'Direct Android APK download URL' : 'Unique child setup URL'}
                              className="flex-1 min-w-0 bg-transparent text-[11px] font-mono text-teal-300 focus:outline-none"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={handleCopyLink}
                              className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              {copiedLink ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-teal-400" />
                              )}
                              <span>{copiedLink ? 'Copied' : qrMode === 'apk' ? 'Copy APK URL' : 'Copy Link'}</span>
                            </button>
                            {qrMode === 'apk' && hasHostedApk ? (
                              <a
                                href={hostedApkUrl.trim()}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[42px] px-3 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Download APK</span>
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={handleShare}
                                className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                              >
                                <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Share</span>
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={handleDownloadQr}
                              disabled={!qrDataUrl}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-slate-300 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 border border-slate-800 transition-colors whitespace-nowrap"
                            >
                              <Download className="w-3.5 h-3.5 text-teal-400" />
                              <span>Save QR</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleCopyDeepLink}
                              disabled={!deepLinkUrl}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-slate-300 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 border border-slate-800 transition-colors whitespace-nowrap"
                            >
                              {copiedDeepLink ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                              )}
                              <span>{copiedDeepLink ? 'Copied' : 'App Deep-Link'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="py-8 text-center space-y-3">
                        <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
                        <p className="text-xs text-slate-300">
                          {isExpired
                            ? 'This binding code has expired. Generate a fresh code and QR.'
                            : 'No active binding code yet.'}
                        </p>
                        <button
                          type="button"
                          onClick={handleRegen}
                          disabled={busyAction !== null}
                          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-2 transition-colors"
                        >
                          <RefreshCw className={`w-4 h-4 ${busyAction === 'regen' ? 'animate-spin' : ''}`} />
                          <span>Generate Binding Code</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {shareStatus && (
                    <p className="text-[11px] text-emerald-400 font-medium">{shareStatus}</p>
                  )}
                </div>

                {/* STEP 2: Binding Code & Check Status */}
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex w-6 h-6 rounded-lg bg-teal-500/20 text-teal-400 border border-teal-500/30 text-xs font-extrabold items-center justify-center shrink-0">
                        2
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-white leading-tight">
                          Enter Binding Code &amp; Allow
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Confirm guardian email, profile &amp; permissions
                        </p>
                      </div>
                    </div>

                    {pairingCode && !isExpired ? (
                      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 text-center space-y-2.5">
                        <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                          Binding Code
                        </div>
                        <div className="font-mono text-3xl sm:text-4xl font-extrabold tracking-[0.22em] text-emerald-400 tabular-nums select-all">
                          {formatSpacedCode(pairingCode)}
                        </div>
                        {remainingSec !== null && (
                          <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 font-mono tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-teal-400" />
                            <span>Valid for {formatRemaining(remainingSec)}</span>
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={handleCopyCode}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 border border-slate-700 transition-colors"
                          >
                            {copiedCode ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleRegen}
                            disabled={busyAction !== null}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 border border-slate-700 transition-colors"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 text-emerald-400 ${
                                busyAction === 'regen' ? 'animate-spin' : ''
                              }`}
                            />
                            <span>{busyAction === 'regen' ? 'Updating...' : 'New Code'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 text-center text-xs text-slate-400">
                        Generate a new code in Step 1 to begin binding.
                      </div>
                    )}

                    <ol className="space-y-1.5 text-[11px] text-slate-400 pl-1">
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold">•</span>
                        <span>Accept the Guardian Consent screen on the child device.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold">•</span>
                        <span>
                          Confirm{' '}
                          <span className="text-slate-200 font-medium">
                            {guardianEmail || 'your guardian account'}
                          </span>{' '}
                          in the 3-second confirmation prompt.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="text-emerald-400 font-bold">•</span>
                        <span>Pick an avatar, confirm child name &amp; age, and toggle permissions.</span>
                      </li>
                    </ol>
                  </div>

                  <div className="space-y-2">
                    {onCheckBindingStatus && (
                      <button
                        type="button"
                        onClick={handleCheckStatus}
                        disabled={busyAction !== null}
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 disabled:opacity-60 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all"
                      >
                        <SearchCheck
                          className={`w-4 h-4 ${busyAction === 'check' ? 'animate-pulse' : ''}`}
                        />
                        <span>
                          {busyAction === 'check' ? 'Checking Binding Status...' : 'Check Binding Status'}
                        </span>
                      </button>
                    )}

                    {bindingCheckMsg && (
                      <div
                        className={`rounded-xl px-3 py-2 text-[11px] font-medium border ${
                          bindingCheckMsg.tone === 'success'
                            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                            : bindingCheckMsg.tone === 'waiting'
                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                            : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                        }`}
                      >
                        {bindingCheckMsg.text}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Footer: Preview Wizard + Android APK Builder shortcut */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {pairingCode && !isExpired && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenChildEnrollmentPreview(pairingCode);
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Preview Child Setup Here</span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  </button>
                )}

                {onOpenBuildApk && (
                  <button
                    type="button"
                    onClick={onOpenBuildApk}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-teal-300 hover:text-teal-200 border border-teal-500/30 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Package className="w-4 h-4 shrink-0" />
                    <span>{hasHostedApk ? 'Configure Cloud APK URL' : 'Build Android APK'}</span>
                  </button>
                )}
              </div>
            </>
          )}

          {/* Transparency & Android Note */}
          <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 flex items-start gap-2.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              The browser link connects while the tab is open. For persistent Android device protection
              after closing the browser, build and install the visible{' '}
              <span className="text-slate-200 font-medium">FamilyGuard Companion APK</span> via GitHub
              Actions (requires standard Android installation approval and visible guardian consent).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
