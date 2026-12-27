import React, { useState } from 'react';
import { Download, ExternalLink, RotateCcw, Share2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { TradeRecord } from '../types';
import { formatCurrency, formatShares } from '../utils/format';
import { NovaXEmblem } from './BrandMark';

interface AboutNovaXViewProps {
  onResetDefaults: () => void;
  onResetCash: () => void;
  holdingCount: number;
  cashBalance: number;
  trades: TradeRecord[];
}

const ECOSYSTEM_APPS = [
  {
    name: 'NovaAI',
    subtitle: 'AI Research & Market Briefings',
    description:
      'Generate crisp fundamental, technical, and catalyst briefings for any ticker inside XFUND.',
    href: 'https://novaai-jade-xi.vercel.app/',
    cta: 'Open NovaAI',
    live: true,
  },
  {
    name: 'SkyArcX',
    subtitle: 'Aerospace & Flight Telemetry',
    description:
      'Track orbital trajectories, launch telemetry, and real-time flight systems built by Nova X Inc.',
    href: 'https://skyarcx.vercel.app/',
    cta: 'Launch SkyArcX',
    live: true,
  },
  {
    name: 'StreamX',
    subtitle: 'Media & Live Broadcast Hub',
    description:
      'Next-generation streaming surface for the Nova X Inc. ecosystem with OLED dark-room clarity.',
    href: '',
    cta: 'Coming Soon',
    live: false,
  },
];

export const AboutNovaXView: React.FC<AboutNovaXViewProps> = ({
  onResetDefaults,
  onResetCash,
  holdingCount,
  cashBalance,
  trades,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);

  return (
    <section className="space-y-5">
      {/* Nova X Hero Panel */}
      <div className="bg-[#0A0A0A] border border-[#222222] rounded-2xl p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center gap-5">
        <NovaXEmblem size={68} />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#94A3B8]">
            Nova X Inc. Ecosystem
          </p>
          <h1
            className="mt-1 text-xl sm:text-2xl font-bold tracking-[0.08em] text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            XFUND
          </h1>
          <p className="mt-2 text-sm text-[#94A3B8] max-w-2xl leading-relaxed">
            Ultra-minimalist equity tracking, real-time market-hours telemetry, and fractional Buy /
            Sell paper investing styled in Pure OLED Black &amp; Starship Monochrome. Zero API keys
            required — all holdings, cash balance, and fills stay local in your browser.
          </p>
        </div>

        {!isInstalled && (isInstallable || isIOS) && (
          <div className="shrink-0">
            {isInstallable ? (
              <button
                type="button"
                onClick={install}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#FFFFFF] text-[#000000] text-xs font-bold hover:bg-[#E2E8F0] transition cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4 stroke-[2.5]" />
                Install App
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowIOSGuide((prev) => !prev)}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/50 text-xs font-semibold text-white transition cursor-pointer whitespace-nowrap"
              >
                <Share2 className="w-4 h-4" />
                Add to iPhone Home
              </button>
            )}
          </div>
        )}
      </div>

      {showIOSGuide && (
        <div className="rounded-2xl bg-[#111111] border border-[#333333] p-4 text-sm text-[#E2E8F0]">
          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-white">
            iOS Safari Install Guide
          </p>
          <p className="mt-1.5 text-xs text-[#94A3B8] leading-relaxed">
            1. Tap the <strong className="text-white">Share</strong> button in Safari&apos;s toolbar.{' '}
            2. Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
          </p>
        </div>
      )}

      {/* Ecosystem Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {ECOSYSTEM_APPS.map((app) => (
          <div
            key={app.name}
            className="rounded-2xl bg-[#0A0A0A] border border-[#222222] p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-base font-bold text-white">{app.name}</h2>
                <span
                  className={`font-mono text-[10px] uppercase tracking-[0.08em] ${
                    app.live ? 'text-[#34D399]' : 'text-[#64748B]'
                  }`}
                >
                  {app.live ? 'Live' : 'Queued'}
                </span>
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-[#E2E8F0]">{app.subtitle}</p>
              <p className="mt-2.5 text-xs text-[#94A3B8] leading-relaxed">{app.description}</p>
            </div>

            {app.live ? (
              <a
                href={app.href}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[42px] rounded-xl bg-[#111111] hover:bg-[#1A1A1A] border border-[#222222] hover:border-[#FFFFFF]/40 text-xs font-semibold text-[#E2E8F0] hover:text-white flex items-center justify-center gap-1.5 transition-colors"
              >
                {app.cta}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <div className="w-full min-h-[42px] rounded-xl bg-[#111111]/40 border border-dashed border-[#222222] text-xs font-mono text-[#64748B] flex items-center justify-center">
                {app.cta}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Recent Paper Trade Ledger */}
      {trades.length > 0 && (
        <div className="rounded-2xl bg-[#0A0A0A] border border-[#222222] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#94A3B8]">
              Recent Paper Order Fills
            </h3>
            <span className="font-mono text-[10px] text-[#64748B]">
              {trades.length} {trades.length === 1 ? 'ORDER' : 'ORDERS'}
            </span>
          </div>
          <div className="divide-y divide-[#222222]">
            {trades.slice(0, 6).map((t) => (
              <div
                key={t.id}
                className="py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                      t.side === 'BUY'
                        ? 'bg-[#34D399]/15 text-[#34D399]'
                        : 'bg-[#F87171]/15 text-[#F87171]'
                    }`}
                  >
                    {t.side}
                  </span>
                  <span className="font-mono font-bold text-white">{t.symbol}</span>
                  <span className="font-mono tabular-nums text-[#94A3B8] truncate">
                    {formatShares(t.shares)} sh @ {formatCurrency(t.executionPrice)}
                  </span>
                </div>
                <span className="font-mono tabular-nums font-semibold text-[#E2E8F0] shrink-0">
                  {formatCurrency(t.totalDollarAmount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Local Data Control */}
      <div className="rounded-2xl bg-[#0A0A0A] border border-[#222222] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-white">Local Portfolio &amp; Paper Cash</h3>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            {holdingCount} tracked tickers · {formatCurrency(cashBalance)} buying power stored in{' '}
            <span className="font-mono text-[#E2E8F0]">localStorage</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onResetCash}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#111111] border border-[#222222] hover:border-[#34D399]/50 font-mono text-xs text-[#E2E8F0] hover:text-[#34D399] transition-colors cursor-pointer whitespace-nowrap"
          >
            Reset Cash ($0.00)
          </button>

          <button
            type="button"
            onClick={() => {
              if (!resetConfirm) {
                setResetConfirm(true);
                window.setTimeout(() => setResetConfirm(false), 3500);
                return;
              }
              onResetDefaults();
              setResetConfirm(false);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border font-mono text-xs transition-colors cursor-pointer whitespace-nowrap ${
              resetConfirm
                ? 'bg-[#F87171]/15 border-[#F87171]/60 text-[#F87171] font-semibold'
                : 'bg-[#111111] border-[#222222] hover:border-[#FFFFFF]/40 text-[#94A3B8] hover:text-white'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {resetConfirm ? 'Confirm Clear Portfolio' : 'Clear Portfolio ($0.00)'}
          </button>
        </div>
      </div>
    </section>
  );
};
