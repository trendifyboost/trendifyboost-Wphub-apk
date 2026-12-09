import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  ShieldCheck,
  Mail,
  Lock,
  User,
  Globe,
  Copy,
  Check,
  Smartphone,
  QrCode,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { api, describeApiError } from '../lib/apiClient';
import type { ParentAccountDto } from '../../shared/api';

export interface AuthenticatedParent {
  id: string;
  displayName: string;
  email: string;
  username: string;
  provider: 'google' | 'password';
  sessionToken?: string;
  photoURL?: string | null;
}

interface ParentLoginScreenProps {
  publicUrl: string;
  onAuthenticated: (parent: AuthenticatedParent) => void;
  onEnterChildCode: (code: string) => void;
}

export const ParentLoginScreen: React.FC<ParentLoginScreenProps> = ({
  publicUrl,
  onAuthenticated,
  onEnterChildCode,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'google' | 'password' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Child quick-enroll drawer
  const [showChildEntry, setShowChildEntry] = useState(false);
  const [childCode, setChildCode] = useState('');

  const handleCopyPublicUrl = () => {
    navigator.clipboard.writeText(publicUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setBusy('google');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      onAuthenticated({
        id: user.uid,
        displayName: user.displayName || user.email?.split('@')[0] || 'Parent',
        email: user.email || '',
        username: user.email || user.uid,
        provider: 'google',
        photoURL: user.photoURL,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Sign-in popup was closed. Tap Continue with Gmail to try again.');
      } else {
        setError(msg);
      }
    } finally {
      setBusy(null);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedUser = username.trim();
    if (trimmedUser.length < 3) {
      setError('Enter a username or email (at least 3 characters).');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setBusy('password');
    try {
      const res =
        mode === 'signup'
          ? await api.registerParent({
              username: trimmedUser,
              password,
              displayName: displayName.trim() || undefined,
            })
          : await api.loginParent({
              username: trimmedUser,
              password,
            });

      const parent: ParentAccountDto = res.parent;
      onAuthenticated({
        id: parent.id,
        displayName: parent.displayName,
        email: parent.email || parent.username,
        username: parent.username,
        provider: 'password',
        sessionToken: res.token,
      });
    } catch (err) {
      setError(describeApiError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleChildCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = childCode.replace(/\D/g, '');
    if (cleaned.length === 6) {
      onEnterChildCode(cleaned);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Public URL Bar */}
      <div className="max-w-5xl w-full mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-slate-950" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-white">FamilyGuard</span>
              <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                Parent Portal
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              Permanent Remote Child Access &amp; Live Activity Tracking
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 min-w-0">
          <Globe className="w-3.5 h-3.5 text-teal-400 shrink-0" />
          <span className="text-[11px] font-mono text-slate-300 truncate">{publicUrl}</span>
          <button
            type="button"
            onClick={handleCopyPublicUrl}
            className="min-h-[32px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1 shrink-0 transition-colors"
          >
            {copiedUrl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copiedUrl ? 'Copied' : 'Copy URL'}</span>
          </button>
        </div>
      </div>

      {/* Main Centered Auth Card */}
      <div className="max-w-md w-full mx-auto my-6 space-y-4">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-5">
          <div className="text-center space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Parent Account Login
            </h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Sign in with Gmail or your parent username &amp; password to generate unique child device
              connection links, QR codes, and manage connected devices remotely anytime.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Primary Gmail / Google Sign-In */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={busy !== null}
            className="w-full min-h-[48px] flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-950 font-bold text-sm shadow-lg transition-all"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            <span>{busy === 'google' ? 'Signing in with Gmail...' : 'Continue with Gmail (Google)'}</span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-800" />
            <span className="shrink-0 mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              or username &amp; password
            </span>
            <div className="flex-grow border-t border-slate-800" />
          </div>

          {/* Sign In / Create Account Toggle */}
          <div className="grid grid-cols-2 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className={`min-h-[40px] rounded-lg transition-colors ${
                mode === 'signin' ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`min-h-[40px] rounded-lg transition-colors ${
                mode === 'signup' ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Create Parent Account
            </button>
          </div>

          {/* Username/Password Form */}
          <form onSubmit={handlePasswordSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Parent Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Mom, Dad, Alex"
                    maxLength={80}
                    className="w-full min-h-[44px] bg-slate-950 border border-slate-700 rounded-xl pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Username or Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="parent@example.com or username"
                  maxLength={64}
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-700 rounded-xl pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  maxLength={128}
                  className="w-full min-h-[44px] bg-slate-950 border border-slate-700 rounded-xl pl-10 pr-3.5 py-2.5 text-base sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy !== null}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 disabled:opacity-60 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/20 transition-all"
            >
              <span>
                {busy === 'password'
                  ? mode === 'signup'
                    ? 'Creating Account...'
                    : 'Signing In...'
                  : mode === 'signup'
                  ? 'Create Account & Continue'
                  : 'Sign In to Parent Dashboard'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Child Device Direct Pairing Entry */}
        <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-3">
          <button
            type="button"
            onClick={() => setShowChildEntry((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left text-xs font-semibold text-slate-300 hover:text-white"
          >
            <span className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-teal-400 shrink-0" />
              <span>On a child's device? Connect with a 6-digit code</span>
            </span>
            <QrCode className="w-4 h-4 text-slate-500 shrink-0" />
          </button>

          {showChildEntry && (
            <form onSubmit={handleChildCodeSubmit} className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={childCode}
                onChange={(e) => setChildCode(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit code"
                className="flex-1 min-h-[44px] bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-base sm:text-sm text-white font-mono tracking-widest text-center focus:outline-none focus:border-teal-500"
              />
              <button
                type="submit"
                disabled={childCode.length !== 6}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 font-bold text-xs whitespace-nowrap transition-colors"
              >
                Connect Child Device
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Footer note */}
      <div className="text-center text-[11px] text-slate-500 max-w-md mx-auto">
        Transparent, consent-based family safety. Child devices display a visible status banner while
        connected and always keep emergency dialing available.
      </div>
    </div>
  );
};
