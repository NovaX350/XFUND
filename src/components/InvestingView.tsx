import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Search, Zap } from 'lucide-react';
import {
  ALL_DISCOVERY_SYMBOLS,
  BENCHMARK_INDICES,
  DISCOVERY_SECTORS,
  DiscoverySector,
  KNOWN_COMPANIES,
  resolveTickerInput,
} from '../data/defaults';
import { fetchBatchFundamentals, fetchStockQuote } from '../services/marketData';
import { Holding, StockQuote } from '../types';
import {
  formatCompactNumber,
  formatCurrency,
  formatShares,
  formatSignedCurrency,
  formatSignedPercent,
  getCompanyValuation,
} from '../utils/format';
import { OrderSide, OrderTicketModal } from './OrderTicketModal';
import { Sparkline } from './Sparkline';
import { StockLogo } from './StockLogo';

interface InvestingViewProps {
  quotes: Record<string, StockQuote>;
  holdings: Holding[];
  cashBalance: number;
  onSelectSymbol: (symbol: string) => void;
  onQuoteUpdate: (quote: StockQuote) => void;
  onExecuteOrder: (
    symbol: string,
    name: string,
    side: OrderSide,
    shares: number,
    price: number,
    totalUsd: number,
    options?: { directBuy?: boolean }
  ) => void;
  onEditCash: (val: number) => void;
}

type OrderMode = 'dollars' | 'shares';

const QUICK_TICKERS = ['NVDA', 'AAPL', 'TSLA', 'RKLB', 'PLTR', 'SPY', 'JBLU', 'SONY'];
const DOLLAR_PRESETS = [5, 15, 50, 100];
const SECTOR_TABS: DiscoverySector[] = [
  'All',
  'Space & Aerospace',
  'AI & Tech',
  'Index ETFs',
  'Aviation & Consumer',
];

function formatExactShares(shares: number): string {
  if (!Number.isFinite(shares) || shares <= 0) return '0.00000';
  return shares.toFixed(5).replace(/\.?0+$/, (m) => (m.includes('.') ? '' : ''));
}

export const InvestingView: React.FC<InvestingViewProps> = ({
  quotes,
  holdings,
  cashBalance,
  onSelectSymbol,
  onQuoteUpdate,
  onExecuteOrder,
  onEditCash,
}) => {
  const [sector, setSector] = useState<DiscoverySector>('All');
  const [tickerInput, setTickerInput] = useState('NVDA');
  const [activeSymbol, setActiveSymbol] = useState('NVDA');
  const [side, setSide] = useState<OrderSide>('buy');
  const [mode, setMode] = useState<OrderMode>('dollars');
  const [amountInput, setAmountInput] = useState('50');
  const [fetchingSymbol, setFetchingSymbol] = useState(false);
  const [editingCash, setEditingCash] = useState(false);
  const [cashInput, setCashInput] = useState('');
  const [ticketState, setTicketState] = useState<{ symbol: string; side: OrderSide } | null>(null);

  const holdingsMap = useMemo(() => {
    const map: Record<string, Holding> = {};
    for (const h of holdings) map[h.symbol.toUpperCase()] = h;
    return map;
  }, [holdings]);

  // Auto-fetch live quote whenever the user selects or types a valid ticker
  useEffect(() => {
    const resolved = resolveTickerInput(tickerInput);
    if (!resolved || resolved.length > 10) return;

    const timer = window.setTimeout(async () => {
      setActiveSymbol(resolved);
      if (!quotes[resolved]) {
        setFetchingSymbol(true);
      }
      try {
        const [q, funds] = await Promise.all([
          fetchStockQuote(resolved, '1D', false),
          fetchBatchFundamentals([resolved], false),
        ]);
        const f = funds[q.symbol];
        onQuoteUpdate(
          f
            ? {
                ...q,
                marketCap: f.marketCap ?? q.marketCap,
                enterpriseValue: f.enterpriseValue ?? q.enterpriseValue,
                aum: f.aum ?? q.aum,
                sharesOutstanding: f.sharesOutstanding ?? q.sharesOutstanding,
                isFund: f.isFund,
              }
            : q
        );
      } finally {
        setFetchingSymbol(false);
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [tickerInput]);

  const activeQuote = quotes[activeSymbol];
  const livePrice = activeQuote?.price ?? 0;
  const activeName = activeQuote?.name || KNOWN_COMPANIES[activeSymbol] || activeSymbol;
  const ownedHolding = holdingsMap[activeSymbol];
  const sharesOwned = ownedHolding?.shares ?? 0;

  const rawAmount = Math.max(0, parseFloat(amountInput) || 0);
  const computedShares =
    livePrice > 0 ? (mode === 'dollars' ? rawAmount / livePrice : rawAmount) : 0;
  const computedUsd =
    livePrice > 0 ? (mode === 'dollars' ? rawAmount : rawAmount * livePrice) : 0;

  const isBuy = side === 'buy';
  const usesDirectBuy = isBuy && computedUsd > cashBalance + 0.005;
  const canSell = !isBuy && computedShares > 0 && computedShares <= sharesOwned + 1e-6;
  const isValidOrder =
    livePrice > 0 && computedUsd >= 0.01 && computedShares > 0 && (isBuy || canSell);

  const sectorSymbols = useMemo(() => {
    if (sector === 'All') return ALL_DISCOVERY_SYMBOLS;
    return DISCOVERY_SECTORS.find((s) => s.id === sector)?.symbols ?? ALL_DISCOVERY_SYMBOLS;
  }, [sector]);

  const brokers = useMemo(
    () => [
      {
        name: 'Charles Schwab',
        href: `https://www.schwab.com/research/etfs/quotes/summary/${encodeURIComponent(
          activeSymbol
        )}`,
      },
      {
        name: 'Robinhood',
        href: `https://robinhood.com/stocks/${encodeURIComponent(activeSymbol)}`,
      },
      {
        name: 'Fidelity',
        href: `https://digital.fidelity.com/prgw/digital/research/quote/dashboard/summary?symbol=${encodeURIComponent(
          activeSymbol
        )}`,
      },
    ],
    [activeSymbol]
  );

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidOrder) return;
    const finalShares =
      !isBuy && Math.abs(computedShares - sharesOwned) < 1e-5 ? sharesOwned : computedShares;
    const finalUsd = finalShares * livePrice;
    onExecuteOrder(activeSymbol, activeName, side, finalShares, livePrice, finalUsd, {
      directBuy: usesDirectBuy,
    });
    if (!isBuy) {
      setAmountInput('');
    }
  };

  const handleCashSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(cashInput);
    if (Number.isFinite(parsed) && parsed >= 0) {
      onEditCash(Number(parsed.toFixed(2)));
    }
    setEditingCash(false);
  };

  const ticketQuote = ticketState ? quotes[ticketState.symbol] : undefined;
  const ticketHolding = ticketState ? holdingsMap[ticketState.symbol] : undefined;

  return (
    <section className="space-y-5">
      {/* Live Benchmark Indices Strip (SPY, QQQ, DIA) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#94A3B8]">
            Live Benchmark Indices
          </h2>
          <span className="font-mono text-[10px] text-[#64748B]">REAL-TIME ETF PROXIES</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {BENCHMARK_INDICES.map((idx) => {
            const q = quotes[idx.symbol];
            const isPositive = (q?.dayChangePercent ?? 0) >= 0;
            return (
              <button
                key={idx.symbol}
                type="button"
                onClick={() => onSelectSymbol(idx.symbol)}
                className="text-left rounded-2xl bg-[#0A0A0A] border border-[#222222] hover:border-[#FFFFFF]/40 p-4 transition-colors cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <StockLogo symbol={idx.symbol} name={q?.name || idx.label} size="md" />
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#94A3B8]">
                      {idx.shortLabel}
                    </p>
                    <p className="font-mono text-xs font-bold text-white">{idx.symbol}</p>
                    <p className="mt-0.5 font-mono tabular-nums text-base font-bold text-white">
                      {q ? formatCurrency(q.price) : '—'}
                    </p>
                    {q?.aum && (
                      <p className="mt-0.5 font-mono tabular-nums text-[10px] text-[#64748B]">
                        AUM {formatCompactNumber(q.aum)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <Sparkline
                    data={q?.sparkline ?? []}
                    positive={isPositive}
                    width={64}
                    height={24}
                  />
                  {q && (
                    <span
                      className={`font-mono tabular-nums text-[11px] font-semibold ${
                        isPositive ? 'text-[#34D399]' : 'text-[#F87171]'
                      }`}
                    >
                      {formatSignedPercent(q.dayChangePercent)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Fractional Order Launcher */}
      <div className="rounded-2xl bg-[#0A0A0A] border border-[#222222] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#111111] border border-[#222222] flex items-center justify-center">
              <Zap className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
                Quick Invest / Buy Shares
              </h2>
              <p className="font-mono text-[10px] text-[#94A3B8]">
                Fractional order launcher · Logged automatically to Trade Log
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {editingCash ? (
              <form onSubmit={handleCashSave} className="flex items-center gap-1.5">
                <input
                  type="number"
                  step="any"
                  min="0"
                  autoFocus
                  value={cashInput}
                  onChange={(e) => setCashInput(e.target.value)}
                  placeholder="0.00"
                  aria-label="Set paper buying power"
                  className="w-24 h-8 rounded-lg bg-[#000000] border border-[#FFFFFF] px-2 font-mono tabular-nums text-xs text-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="h-8 px-2.5 rounded-lg bg-[#FFFFFF] text-[#000000] font-mono text-[11px] font-bold cursor-pointer"
                >
                  Set
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setCashInput(cashBalance > 0 ? cashBalance.toFixed(2) : '');
                  setEditingCash(true);
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/40 font-mono text-[11px] text-[#E2E8F0] transition-colors cursor-pointer"
              >
                <span className="text-[#94A3B8]">Cash</span>
                <span className="tabular-nums font-bold text-white">
                  {formatCurrency(cashBalance)}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Ticker selection row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <StockLogo symbol={activeSymbol} name={activeName} size="md" />
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={tickerInput}
                  onChange={(e) => setTickerInput(e.target.value.toUpperCase())}
                  placeholder="Enter any ticker (e.g. NVDA, SPCX, AAPL)"
                  aria-label="Order ticker symbol"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  className="w-full h-11 rounded-xl bg-[#000000] border border-[#222222] focus:border-[#FFFFFF] pl-9 pr-3 font-mono text-sm font-bold text-white placeholder:text-[#64748B] placeholder:font-normal focus:outline-none transition-colors"
                />
              </div>
              <div className="text-right shrink-0 min-w-[88px]">
                <p className="font-mono tabular-nums text-sm font-bold text-white">
                  {fetchingSymbol && !livePrice ? '...' : livePrice ? formatCurrency(livePrice) : '—'}
                </p>
                {activeQuote && (
                  <p
                    className={`font-mono tabular-nums text-[10px] font-semibold ${
                      activeQuote.dayChangePercent >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'
                    }`}
                  >
                    {formatSignedPercent(activeQuote.dayChangePercent)}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {QUICK_TICKERS.map((sym) => {
                const selected = activeSymbol === sym;
                return (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => {
                      setTickerInput(sym);
                      setActiveSymbol(sym);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg font-mono text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                      selected
                        ? 'bg-[#FFFFFF] text-[#000000] border-[#FFFFFF]'
                        : 'bg-[#111111] text-[#94A3B8] border-[#222222] hover:text-white hover:border-[#FFFFFF]/40'
                    }`}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl bg-[#000000] border border-[#222222] p-3 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <p className="text-[#94A3B8] truncate">{activeName}</p>
                <p className="mt-0.5 font-mono tabular-nums text-[11px] text-[#E2E8F0]">
                  Owned: {formatShares(sharesOwned)} sh
                  {ownedHolding
                    ? ` · ${formatCurrency(sharesOwned * livePrice)}`
                    : ' · No active position'}
                </p>
                {(() => {
                  const val = getCompanyValuation(activeQuote);
                  if (!val.marketCapValue && !val.companyValue) return null;
                  return (
                    <p className="mt-0.5 font-mono tabular-nums text-[10px] text-[#64748B] truncate">
                      {val.isFund
                        ? `${val.marketCapLabel}: ${formatCompactNumber(val.marketCapValue)}`
                        : `${val.marketCapLabel}: ${formatCompactNumber(
                            val.marketCapValue
                          )} · ${val.companyValueLabel}: ${formatCompactNumber(val.companyValue)}`}
                    </p>
                  );
                })()}
              </div>
              <button
                type="button"
                onClick={() => onSelectSymbol(activeSymbol)}
                className="px-2.5 py-1.5 rounded-lg bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/40 font-mono text-[10px] text-[#E2E8F0] hover:text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                Chart ↗
              </button>
            </div>
          </div>

          {/* Right side: Buy/Sell form */}
          <form onSubmit={handleQuickSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#000000] border border-[#222222]">
              <button
                type="button"
                onClick={() => setSide('buy')}
                className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  isBuy ? 'bg-[#34D399] text-[#000000]' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Buy
              </button>
              <button
                type="button"
                onClick={() => setSide('sell')}
                className={`py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  !isBuy ? 'bg-[#F87171] text-[#000000]' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Sell
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center rounded-xl bg-[#000000] border border-[#222222] focus-within:border-[#FFFFFF] px-3 h-11 transition-colors">
                {mode === 'dollars' && (
                  <span className="font-mono text-base font-bold text-[#94A3B8] mr-1">$</span>
                )}
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  placeholder={mode === 'dollars' ? '50.00' : '0.14650'}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  aria-label={mode === 'dollars' ? 'Order dollar amount' : 'Order share quantity'}
                  className="w-full bg-transparent font-mono tabular-nums text-base font-bold text-white placeholder:text-[#444444] focus:outline-none"
                />
                {mode === 'shares' && (
                  <span className="font-mono text-[10px] uppercase text-[#94A3B8] ml-1.5">SH</span>
                )}
              </div>

              <div className="inline-flex rounded-xl bg-[#000000] border border-[#222222] p-0.5 shrink-0 h-11 items-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('dollars');
                    setAmountInput(computedUsd > 0 ? computedUsd.toFixed(2) : '');
                  }}
                  className={`px-2.5 h-9 rounded-lg font-mono text-[11px] transition-colors cursor-pointer ${
                    mode === 'dollars'
                      ? 'bg-[#FFFFFF] text-[#000000] font-bold'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  $
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('shares');
                    setAmountInput(computedShares > 0 ? formatExactShares(computedShares) : '');
                  }}
                  className={`px-2.5 h-9 rounded-lg font-mono text-[11px] transition-colors cursor-pointer ${
                    mode === 'shares'
                      ? 'bg-[#FFFFFF] text-[#000000] font-bold'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  SH
                </button>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {DOLLAR_PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setMode('dollars');
                    setAmountInput(amt.toString());
                  }}
                  className="py-1.5 rounded-lg bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/50 font-mono tabular-nums text-[11px] text-[#E2E8F0] hover:text-white transition-colors cursor-pointer"
                >
                  ${amt}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  if (isBuy) {
                    if (cashBalance > 0) {
                      setMode('dollars');
                      setAmountInput(cashBalance.toFixed(2));
                    } else {
                      setMode('dollars');
                      setAmountInput('250');
                    }
                  } else {
                    setMode('shares');
                    setAmountInput(sharesOwned > 0 ? formatExactShares(sharesOwned) : '');
                  }
                }}
                className="py-1.5 rounded-lg bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/50 font-mono text-[11px] text-[#E2E8F0] hover:text-white transition-colors cursor-pointer"
              >
                Max
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3B8]">
              <span>
                {mode === 'dollars' ? 'Est. Shares' : 'Est. Total'}:{' '}
                <strong className="text-white tabular-nums">
                  {mode === 'dollars'
                    ? `${formatExactShares(computedShares)} sh`
                    : formatCurrency(computedUsd)}
                </strong>
              </span>
              {usesDirectBuy && computedUsd > 0 && (
                <span className="text-[#E2E8F0]">Direct position log</span>
              )}
              {!isBuy && computedShares > sharesOwned + 1e-6 && (
                <span className="text-[#F87171]">Exceeds owned shares</span>
              )}
            </div>

            <button
              type="submit"
              disabled={!isValidOrder}
              className={`w-full min-h-[46px] rounded-xl font-bold text-sm transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                isBuy
                  ? 'bg-[#34D399] text-[#000000] hover:brightness-105'
                  : 'bg-[#F87171] text-[#000000] hover:brightness-105'
              }`}
            >
              {isBuy
                ? `${usesDirectBuy ? 'Log Direct Buy' : 'Execute Buy'} ${activeSymbol}`
                : `Execute Sell ${activeSymbol}`}
              {computedUsd > 0 ? ` · ${formatCurrency(computedUsd)}` : ''}
            </button>
          </form>
        </div>

        {/* Real Brokerage Execution Bar */}
        <div className="pt-3.5 border-t border-[#222222] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#94A3B8]">
            Place Real-Money Order for <span className="text-white font-bold">{activeSymbol}</span>{' '}
            via Broker
          </p>
          <div className="grid grid-cols-3 gap-2 sm:w-auto w-full">
            {brokers.map((b) => (
              <a
                key={b.name}
                href={b.href}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-3 rounded-lg bg-[#111111] hover:bg-[#1A1A1A] border border-[#222222] hover:border-[#FFFFFF]/40 flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#E2E8F0] hover:text-white transition-colors whitespace-nowrap"
              >
                <span>{b.name === 'Charles Schwab' ? 'Schwab' : b.name}</span>
                <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Curated Sector Discovery Shelves */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#94A3B8] px-0.5">
            Sector Discovery Shelves
          </h2>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {SECTOR_TABS.map((tab) => {
              const active = sector === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSector(tab)}
                  className={`px-3 py-1.5 rounded-full text-[11px] whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                    active
                      ? 'bg-[#FFFFFF] text-[#000000] border-[#FFFFFF] font-bold'
                      : 'bg-[#0A0A0A] text-[#94A3B8] border-[#222222] hover:text-white hover:border-[#FFFFFF]/40 font-medium'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {sectorSymbols.map((sym) => {
            const q = quotes[sym];
            const name = q?.name || KNOWN_COMPANIES[sym] || sym;
            const held = holdingsMap[sym];
            const isPositive = (q?.dayChangePercent ?? 0) >= 0;

            return (
              <div
                key={sym}
                className="rounded-2xl bg-[#0A0A0A] border border-[#222222] hover:border-[#333333] p-3.5 flex items-center justify-between gap-3 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelectSymbol(sym)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <StockLogo symbol={sym} name={name} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-white">{sym}</span>
                      {held && (
                        <span className="font-mono tabular-nums text-[9px] text-[#34D399] bg-[#34D399]/10 border border-[#34D399]/25 px-1.5 py-0.5 rounded">
                          {formatShares(held.shares)} SH
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#94A3B8] truncate">{name}</p>
                    {(() => {
                      const val = getCompanyValuation(q);
                      if (!val.marketCapValue && !val.companyValue) return null;
                      return (
                        <p className="mt-0.5 font-mono tabular-nums text-[10px] text-[#64748B] truncate">
                          {val.isFund
                            ? `${val.marketCapShortLabel} ${formatCompactNumber(val.marketCapValue)}`
                            : `${val.marketCapShortLabel} ${formatCompactNumber(
                                val.marketCapValue
                              )} · ${val.companyValueShortLabel} ${formatCompactNumber(
                                val.companyValue
                              )}`}
                        </p>
                      );
                    })()}
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="font-mono tabular-nums text-xs font-bold text-white">
                        {q ? formatCurrency(q.price) : '—'}
                      </span>
                      {q && (
                        <span
                          className={`font-mono tabular-nums text-[10px] font-semibold ${
                            isPositive ? 'text-[#34D399]' : 'text-[#F87171]'
                          }`}
                        >
                          {formatSignedCurrency(q.dayChange)} ({formatSignedPercent(q.dayChangePercent)})
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setTicketState({ symbol: sym, side: 'buy' })}
                  className="h-9 px-3.5 rounded-xl bg-[#34D399]/15 hover:bg-[#34D399] text-[#34D399] hover:text-[#000000] border border-[#34D399]/35 font-mono text-xs font-bold transition-colors shrink-0 cursor-pointer"
                >
                  Buy
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {ticketState && (
        <OrderTicketModal
          symbol={ticketState.symbol}
          name={ticketQuote?.name || KNOWN_COMPANIES[ticketState.symbol] || ticketState.symbol}
          side={ticketState.side}
          livePrice={ticketQuote?.price || 0}
          cashBalance={cashBalance}
          sharesOwned={ticketHolding?.shares ?? 0}
          onClose={() => setTicketState(null)}
          onSideChange={(nextSide) =>
            setTicketState((prev) => (prev ? { ...prev, side: nextSide } : null))
          }
          onConfirmOrder={(orderSide, shares, price, totalUsd) => {
            onExecuteOrder(
              ticketState.symbol,
              ticketQuote?.name || KNOWN_COMPANIES[ticketState.symbol] || ticketState.symbol,
              orderSide,
              shares,
              price,
              totalUsd
            );
            setTicketState(null);
          }}
        />
      )}
    </section>
  );
};
