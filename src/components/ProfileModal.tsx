import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  Copy,
  ExternalLink,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { KNOWN_COMPANIES } from '../data/defaults';
import { AuthEnvironmentInfo, checkAuthEnvironment } from '../lib/firebase';
import { UserProfile } from '../services/profileService';
import { Holding, StockQuote } from '../types';
import {
  formatCompactNumber,
  formatCurrency,
  formatShares,
  formatSignedCurrency,
  formatSignedPercent,
  getCompanyValuation,
} from '../utils/format';
import { StockLogo } from './StockLogo';

interface ProfileModalProps {
  profile: UserProfile | null;
  authLoading: boolean;
  syncingCloud: boolean;
  holdings: Holding[];
  quotes: Record<string, StockQuote>;
  cashBalance: number;
  tradeCount: number;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignInRedirect?: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveProfile: (displayName: string, handle: string) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onSelectSymbol: (symbol: string) => void;
  onOpenAdd: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  profile,
  authLoading,
  syncingCloud,
  holdings,
  quotes,
  cashBalance,
  tradeCount,
  onClose,
  onSignIn,
  onSignInRedirect,
  onSignOut,
  onSaveProfile,
  onSyncNow,
  onSelectSymbol,
  onOpenAdd,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authEnv, setAuthEnv] = useState<AuthEnvironmentInfo | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<'host' | 'url' | null>(null);
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(profile?.displayName || '');
  const [handleInput, setHandleInput] = useState(profile?.handle || '');
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    if (profile) return;
    let active = true;
    void checkAuthEnvironment().then((info) => {
      if (active) setAuthEnv(info);
    });
    return () => {
      active = false;
    };
  }, [profile]);

  useEffect(() => {
    setNameInput(profile?.displayName || '');
    setHandleInput(profile?.handle || '');
  }, [profile?.displayName, profile?.handle]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sortedHoldings = useMemo(() => {
    return [...holdings]
      .filter((h) => h.shares > 0)
      .sort((a, b) => {
        const va = a.shares * (quotes[a.symbol]?.price ?? a.avgCost ?? 0);
        const vb = b.shares * (quotes[b.symbol]?.price ?? b.avgCost ?? 0);
        return vb - va;
      });
  }, [holdings, quotes]);

  const totals = useMemo(() => {
    let marketValue = 0;
    let costBasis = 0;
    for (const h of sortedHoldings) {
      const price = quotes[h.symbol]?.price ?? h.avgCost ?? 0;
      marketValue += h.shares * price;
      costBasis += h.shares * (h.avgCost || price);
    }
    const unrealized = marketValue - costBasis;
    const unrealizedPct = costBasis > 0 ? (unrealized / costBasis) * 100 : 0;
    return { marketValue, costBasis, unrealized, unrealizedPct };
  }, [sortedHoldings, quotes]);

  const mapAuthErrorMessage = (err: unknown): string => {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    const msg = err instanceof Error ? err.message : '';
    const host = authEnv?.currentHost || (typeof window !== 'undefined' ? window.location.hostname : '');
    if (code.includes('popup-closed-by-user') || msg.includes('popup-closed')) {
      return 'Sign-in cancelled. Tap below to try again.';
    }
    if (code.includes('popup-blocked') || msg.includes('popup-blocked')) {
      return 'Your browser blocked the sign-in popup. Allow popups for this site or open XFUND in Safari.';
    }
    if (code.includes('unauthorized-domain') || msg.includes('unauthorized-domain')) {
      return host
        ? `This domain (${host}) is not listed under Authorized domains in Firebase Authentication.`
        : 'This domain is not authorized for Google Sign-In.';
    }
    if (code.includes('bad-request') || msg.includes('bad-request')) {
      return 'Google Sign-In returned an invalid action response. Open XFUND directly in Safari or verify this domain is authorized in Firebase.';
    }
    if (code.includes('operation-not-supported-in-this-environment')) {
      return 'Google Sign-In popups are not supported inside this embedded viewer. Open XFUND in Safari or Chrome.';
    }
    if (code.includes('network-request-failed')) {
      return 'Network error while connecting to Google Sign-In. Check your connection and try again.';
    }
    return 'Unable to sign in right now. If you are on an iPhone Home Screen shortcut, open XFUND in Safari and try again.';
  };

  const handleCopyText = async (text: string, target: 'host' | 'url') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget(null), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleSignInClick = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await onSignIn();
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleRedirectClick = async () => {
    if (!onSignInRedirect) return;
    setAuthError(null);
    setSigningIn(true);
    try {
      await onSignInRedirect();
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
      setSigningIn(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveProfile(nameInput, handleInput);
      setEditing(false);
      setSavedFlag(true);
      window.setTimeout(() => setSavedFlag(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const initials = (profile?.displayName || 'X')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#000000]/85 backdrop-blur-sm p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="XFUND Profile & Holdings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-sheet-up w-full max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-[#0A0A0A] border border-[#222222] overflow-hidden shadow-2xl">
        {/* Grab handle */}
        <div className="md:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-[#333333]" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#222222] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <UserIcon className="w-4 h-4 text-[#E2E8F0]" aria-hidden="true" />
            <h2 className="font-mono text-xs font-bold uppercase tracking-[0.12em] text-white">
              {profile ? 'Investor Profile' : 'Sign Up · Free Profile'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="w-9 h-9 rounded-full bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/50 text-[#E2E8F0] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {authLoading ? (
            <div className="py-12 text-center">
              <p className="font-mono text-xs uppercase tracking-[0.12em] text-[#94A3B8]">
                Loading profile...
              </p>
            </div>
          ) : !profile ? (
            /* Signed-out Free Sign-Up Flow */
            <div className="space-y-5 py-2">
              <div className="text-center space-y-2.5">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-[#111111] border border-[#222222] flex items-center justify-center">
                  <UserIcon className="w-7 h-7 text-white" aria-hidden="true" />
                </div>
                <h3
                  className="text-lg font-bold tracking-[0.06em] text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  CREATE YOUR PROFILE
                </h3>
                <p className="text-xs sm:text-sm text-[#94A3B8] max-w-sm mx-auto leading-relaxed">
                  Sign up for free in one tap to display your stock holdings directly underneath
                  your XFUND profile and sync them securely across devices.
                </p>
              </div>

              <div className="rounded-2xl bg-[#000000] border border-[#222222] p-4 space-y-3 text-xs">
                <div className="flex items-start gap-3">
                  <Cloud className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-white">Holdings Synced to Your Profile</p>
                    <p className="text-[#94A3B8] mt-0.5">
                      Your fractional positions, cash balance, and Trade Log follow you everywhere.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3 pt-2.5 border-t border-[#222222]">
                  <ShieldCheck className="w-4 h-4 text-[#E2E8F0] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-white">Private &amp; Free Forever</p>
                    <p className="text-[#94A3B8] mt-0.5">
                      Only you can view or edit your holdings and personal profile details.
                    </p>
                  </div>
                </div>
              </div>

              {holdings.length > 0 && (
                <p className="font-mono text-[11px] text-center text-[#34D399]">
                  Your {holdings.length} current local{' '}
                  {holdings.length === 1 ? 'position' : 'positions'} will automatically sync under
                  your new profile.
                </p>
              )}

              {authEnv?.domainAuthorized === false && (
                <div className="rounded-2xl bg-[#000000] border border-[#F87171]/40 p-3.5 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-[#F87171] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-semibold text-white">
                        Domain Not Authorized in Firebase
                      </p>
                      <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                        Google Sign-In shows &ldquo;The requested action is invalid&rdquo; until
                        this domain is added under Firebase Console &rarr; Authentication &rarr;
                        Settings &rarr; Authorized domains:
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 min-w-0 truncate rounded-lg bg-[#0A0A0A] border border-[#222222] px-2.5 py-1.5 font-mono text-[11px] text-white">
                      {authEnv.currentHost}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyText(authEnv.currentHost, 'host')}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/40 font-mono text-[10px] text-white cursor-pointer"
                    >
                      {copiedTarget === 'host' ? (
                        <>
                          <Check className="w-3 h-3 text-[#34D399]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {authEnv?.isIOSStandalone && (
                <div className="rounded-2xl bg-[#000000] border border-[#333333] p-3.5 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-[#E2E8F0] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-semibold text-white">
                        Running as iPhone Home Screen App
                      </p>
                      <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                        Apple&rsquo;s standalone Home Screen view isolates Google Sign-In popups
                        and can trigger &ldquo;The requested action is invalid.&rdquo; Copy this
                        link and sign up inside Safari first, or try redirect sign-in below.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyText(authEnv.currentUrl, 'url')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/40 font-mono text-[11px] text-white cursor-pointer"
                    >
                      {copiedTarget === 'url' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#34D399]" />
                          Link Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy Link for Safari
                        </>
                      )}
                    </button>
                    <a
                      href={authEnv.currentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/40 font-mono text-[11px] text-white"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open in Safari
                    </a>
                  </div>
                </div>
              )}

              {authError && (
                <div className="rounded-xl bg-[#F87171]/10 border border-[#F87171]/30 px-3 py-2 text-center space-y-1">
                  <p className="text-xs font-mono text-[#F87171]">{authError}</p>
                  {authEnv?.currentHost && (
                    <p className="text-[10px] font-mono text-[#94A3B8]">
                      Host: {authEnv.currentHost}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={signingIn || authEnv?.domainAuthorized === false}
                  onClick={handleSignInClick}
                  className="w-full min-h-[48px] rounded-xl bg-[#FFFFFF] text-[#000000] text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#E2E8F0] active:scale-[0.99] transition cursor-pointer disabled:opacity-50"
                >
                  {signingIn ? 'Connecting...' : 'Sign Up / Continue with Google (Free)'}
                </button>

                {onSignInRedirect && authEnv?.isIOS && !authEnv.isInIframe && authEnv.domainAuthorized !== false && (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={handleRedirectClick}
                    className="w-full min-h-[40px] rounded-xl bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/40 text-xs font-mono text-[#E2E8F0] flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                  >
                    Try Redirect Sign-In (iOS Safari)
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Signed-in Profile & Holdings Underneath */
            <div className="space-y-5">
              {/* Profile Identity Card */}
              <div className="rounded-2xl bg-[#000000] border border-[#222222] p-4 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {profile.photoURL ? (
                      <img
                        src={profile.photoURL}
                        alt={profile.displayName}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-full border border-[#333333] object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[#111111] border border-[#333333] flex items-center justify-center font-mono text-sm font-bold text-white shrink-0">
                        {initials || 'X'}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-white truncate">
                          {profile.displayName}
                        </h3>
                        {savedFlag && <Check className="w-3.5 h-3.5 text-[#34D399] shrink-0" />}
                      </div>
                      <p className="font-mono text-xs text-[#34D399] truncate">@{profile.handle}</p>
                      <p className="font-mono text-[10px] text-[#64748B] truncate mt-0.5">
                        {profile.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditing((prev) => !prev)}
                      title="Edit profile"
                      aria-label="Edit profile"
                      className="w-8 h-8 rounded-lg bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/40 text-[#E2E8F0] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onSignOut}
                      title="Sign out"
                      aria-label="Sign out"
                      className="w-8 h-8 rounded-lg bg-[#111111] border border-[#222222] hover:border-[#F87171]/60 text-[#94A3B8] hover:text-[#F87171] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {editing && (
                  <form
                    onSubmit={handleProfileSave}
                    className="pt-3 border-t border-[#222222] space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="block">
                        <span className="font-mono text-[10px] uppercase text-[#64748B]">
                          Display Name
                        </span>
                        <input
                          type="text"
                          value={nameInput}
                          maxLength={60}
                          onChange={(e) => setNameInput(e.target.value)}
                          className="mt-1 w-full h-9 rounded-lg bg-[#0A0A0A] border border-[#222222] focus:border-[#FFFFFF] px-2.5 text-xs text-white focus:outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="font-mono text-[10px] uppercase text-[#64748B]">
                          Handle
                        </span>
                        <input
                          type="text"
                          value={handleInput}
                          maxLength={30}
                          onChange={(e) => setHandleInput(e.target.value)}
                          className="mt-1 w-full h-9 rounded-lg bg-[#0A0A0A] border border-[#222222] focus:border-[#FFFFFF] px-2.5 font-mono text-xs text-white focus:outline-none"
                        />
                      </label>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing(false)}
                        className="px-3 py-1.5 rounded-lg bg-[#111111] border border-[#222222] text-[11px] font-mono text-[#94A3B8] hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="px-3.5 py-1.5 rounded-lg bg-[#FFFFFF] text-[#000000] text-[11px] font-mono font-bold hover:bg-[#E2E8F0] cursor-pointer disabled:opacity-50"
                      >
                        {saving ? 'Saving...' : 'Save Profile'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Compact Profile Telemetry */}
                <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-[#222222] text-center">
                  <div>
                    <p className="font-mono text-[9px] uppercase text-[#64748B]">Holdings</p>
                    <p className="mt-0.5 font-mono tabular-nums text-sm font-bold text-white">
                      {formatCurrency(totals.marketValue)}
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[9px] uppercase text-[#64748B]">Unrealized</p>
                    <p
                      className={`mt-0.5 font-mono tabular-nums text-sm font-bold ${
                        totals.unrealized > 0
                          ? 'text-[#34D399]'
                          : totals.unrealized < 0
                          ? 'text-[#F87171]'
                          : 'text-[#E2E8F0]'
                      }`}
                    >
                      {totals.unrealized === 0 ? '$0.00' : formatSignedCurrency(totals.unrealized)}
                    </p>
                  </div>
                  <div>
                    <p className="font-mono text-[9px] uppercase text-[#64748B]">Cash</p>
                    <p className="mt-0.5 font-mono tabular-nums text-sm font-bold text-[#E2E8F0]">
                      {formatCurrency(cashBalance)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Holdings Displayed Directly Underneath Profile */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h4 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#94A3B8]">
                    Your Holdings ({sortedHoldings.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdd();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFFFF] text-[#000000] font-mono text-[10px] font-bold hover:bg-[#E2E8F0] transition cursor-pointer"
                  >
                    <Plus className="w-3 h-3 stroke-[2.8]" />
                    Add Shares
                  </button>
                </div>

                {sortedHoldings.length === 0 ? (
                  <div className="rounded-2xl bg-[#000000] border border-[#222222] p-6 text-center space-y-3">
                    <p className="font-mono text-xs uppercase tracking-[0.1em] text-[#94A3B8]">
                      NO HOLDINGS UNDER PROFILE · $0.00
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Add shares you own or place an order in the Investing tab to see them listed
                      underneath your profile.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdd();
                      }}
                      className="px-4 py-2 rounded-xl bg-[#FFFFFF] text-[#000000] text-xs font-bold hover:bg-[#E2E8F0] transition cursor-pointer"
                    >
                      + Add Shares You Own
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#000000] border border-[#222222] divide-y divide-[#222222] overflow-hidden">
                    {sortedHoldings.map((h) => {
                      const q = quotes[h.symbol];
                      const livePrice = q?.price ?? h.avgCost ?? 0;
                      const value = h.shares * livePrice;
                      const cost = h.shares * (h.avgCost || livePrice);
                      const pnl = value - cost;
                      const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;
                      const val = getCompanyValuation(q);
                      const name = q?.name || h.name || KNOWN_COMPANIES[h.symbol] || h.symbol;

                      return (
                        <button
                          key={h.symbol}
                          type="button"
                          onClick={() => {
                            onClose();
                            onSelectSymbol(h.symbol);
                          }}
                          className="w-full px-3.5 py-3 hover:bg-[#111111] transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <StockLogo symbol={h.symbol} name={name} size="sm" />
                            <div className="min-w-0">
                              <div className="flex items-baseline gap-2">
                                <span className="font-mono text-xs font-bold text-white">
                                  {h.symbol}
                                </span>
                                <span className="font-mono tabular-nums text-[10px] text-[#94A3B8]">
                                  {formatShares(h.shares)} sh @ {formatCurrency(livePrice)}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#64748B] truncate">
                                {val.marketCapValue
                                  ? val.isFund
                                    ? `${val.marketCapShortLabel} ${formatCompactNumber(
                                        val.marketCapValue
                                      )}`
                                    : `${val.marketCapShortLabel} ${formatCompactNumber(
                                        val.marketCapValue
                                      )} · ${val.companyValueShortLabel} ${formatCompactNumber(
                                        val.companyValue
                                      )}`
                                  : name}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="font-mono tabular-nums text-xs font-bold text-white">
                              {formatCurrency(value)}
                            </p>
                            <p
                              className={`font-mono tabular-nums text-[10px] font-semibold ${
                                pnl > 0
                                  ? 'text-[#34D399]'
                                  : pnl < 0
                                  ? 'text-[#F87171]'
                                  : 'text-[#64748B]'
                              }`}
                            >
                              {formatSignedCurrency(pnl)} ({formatSignedPercent(pnlPct)})
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Cloud Sync Footer */}
              <div className="pt-2 border-t border-[#222222] flex items-center justify-between gap-2 text-[10px] font-mono text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" aria-hidden="true" />
                  Synced · {tradeCount} {tradeCount === 1 ? 'trade' : 'trades'} backed up
                </span>
                <button
                  type="button"
                  disabled={syncingCloud}
                  onClick={onSyncNow}
                  className="inline-flex items-center gap-1 text-[#E2E8F0] hover:text-white cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${syncingCloud ? 'animate-spin' : ''}`} />
                  {syncingCloud ? 'Syncing' : 'Sync'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
