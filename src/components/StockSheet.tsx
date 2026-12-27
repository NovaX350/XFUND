import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ExternalLink,
  Trash2,
  X,
} from 'lucide-react';
import { TIMEFRAMES } from '../data/defaults';
import { fetchBatchFundamentals, fetchStockQuote } from '../services/marketData';
import { ChartPoint, Holding, StockQuote, Timeframe } from '../types';
import {
  formatChartTimestamp,
  formatCompactNumber,
  formatCurrency,
  formatShares,
  formatSignedCurrency,
  formatSignedPercent,
  formatVolume,
  getCompanyValuation,
} from '../utils/format';
import { InteractiveChart } from './InteractiveChart';
import { OrderSide, OrderTicketModal } from './OrderTicketModal';
import { StockLogo } from './StockLogo';

interface StockSheetProps {
  symbol: string;
  quote?: StockQuote;
  holding?: Holding;
  cashBalance: number;
  onClose: () => void;
  onQuoteUpdate: (quote: StockQuote) => void;
  onSaveHolding: (symbol: string, name: string, shares: number, avgCost: number) => void;
  onExecuteOrder: (
    symbol: string,
    name: string,
    side: OrderSide,
    shares: number,
    price: number,
    totalUsd: number
  ) => void;
  onRemoveSymbol: (symbol: string) => void;
}

export const StockSheet: React.FC<StockSheetProps> = ({
  symbol,
  quote: initialQuote,
  holding,
  cashBalance,
  onClose,
  onQuoteUpdate,
  onSaveHolding,
  onExecuteOrder,
  onRemoveSymbol,
}) => {
  const [quote, setQuote] = useState<StockQuote | undefined>(initialQuote);
  const [timeframe, setTimeframe] = useState<Timeframe>('1D');
  const [loadingChart, setLoadingChart] = useState(false);
  const [hoverPoint, setHoverPoint] = useState<ChartPoint | null>(null);
  const [orderSide, setOrderSide] = useState<OrderSide | null>(null);

  // Manual fractional shares & cost basis editor state
  const [sharesInput, setSharesInput] = useState<string>(
    holding && holding.shares > 0 ? String(holding.shares) : ''
  );
  const [costInput, setCostInput] = useState<string>(
    holding && holding.avgCost > 0
      ? String(holding.avgCost)
      : initialQuote?.price
      ? initialQuote.price.toFixed(2)
      : ''
  );
  const [savedNotice, setSavedNotice] = useState(false);

  const [costManuallyEdited, setCostManuallyEdited] = useState(
    Boolean(holding && holding.shares > 0 && holding.avgCost > 0)
  );

  // Sync manual inputs when holding changes after a Buy/Sell order
  useEffect(() => {
    setSharesInput(holding && holding.shares > 0 ? formatShares(holding.shares) : '');
    if (holding && holding.shares > 0 && holding.avgCost > 0) {
      setCostInput(holding.avgCost.toFixed(2));
      setCostManuallyEdited(true);
    } else if (quote?.price && quote.price > 0) {
      setCostInput(quote.price.toFixed(2));
      setCostManuallyEdited(false);
    }
  }, [holding?.shares, holding?.avgCost]);

  // Target Price Simulator state
  const basePrice = quote?.price ?? initialQuote?.price ?? 100;
  const sliderMin = Math.min(10, Math.max(1, Math.floor(basePrice * 0.25)));
  const sliderMax = Math.max(1500, Math.ceil(basePrice * 4));
  const [targetPrice, setTargetPrice] = useState<number>(() =>
    Number(Math.min(sliderMax, Math.max(sliderMin, basePrice * 1.35)).toFixed(2))
  );
  const [taxRate, setTaxRate] = useState<0 | 0.15 | 0.24>(0.15);

  useEffect(() => {
    setQuote(initialQuote);
  }, [initialQuote]);

  useEffect(() => {
    if (!quote) return;
    if (!costManuallyEdited && quote.price > 0) {
      setCostInput(quote.price.toFixed(2));
    }
    setTargetPrice((prev) => {
      if (prev >= sliderMin && prev <= sliderMax) return prev;
      return Number((quote.price * 1.35).toFixed(2));
    });
  }, [quote?.symbol, quote?.price, costManuallyEdited]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoadingChart(true);
      const [q, funds] = await Promise.all([
        fetchStockQuote(symbol, timeframe),
        fetchBatchFundamentals([symbol], false),
      ]);
      if (!active) return;
      const f = funds[q.symbol];
      const merged = f
        ? {
            ...q,
            marketCap: f.marketCap ?? q.marketCap,
            enterpriseValue: f.enterpriseValue ?? q.enterpriseValue,
            aum: f.aum ?? q.aum,
            sharesOutstanding: f.sharesOutstanding ?? q.sharesOutstanding,
            isFund: f.isFund,
          }
        : q;
      setQuote(merged);
      onQuoteUpdate(merged);
      setLoadingChart(false);
    };
    load();
    return () => {
      active = false;
    };
  }, [symbol, timeframe]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !orderSide) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, orderSide]);

  const parsedShares = Math.max(0, parseFloat(sharesInput) || 0);
  const parsedCost = Math.max(0, parseFloat(costInput) || basePrice);
  const simShares = parsedShares > 0 ? parsedShares : 1;

  const chartPoints = useMemo(() => quote?.chartPoints[timeframe] || [], [quote, timeframe]);

  const periodBaseline =
    timeframe === '1D' && quote?.previousClose
      ? quote.previousClose
      : chartPoints[0]?.price ?? basePrice;

  const displayPrice = hoverPoint ? hoverPoint.price : basePrice;
  const displayChange = hoverPoint
    ? hoverPoint.price - periodBaseline
    : timeframe === '1D' && quote
    ? quote.dayChange
    : displayPrice - periodBaseline;
  const displayChangePct = periodBaseline > 0 ? (displayChange / periodBaseline) * 100 : 0;
  const isPositive = displayChange >= 0;

  const dayRangePct =
    quote && quote.dayHigh > quote.dayLow
      ? Math.max(0, Math.min(100, ((quote.price - quote.dayLow) / (quote.dayHigh - quote.dayLow)) * 100))
      : 50;
  const yearRangePct =
    quote && quote.fiftyTwoWeekHigh > quote.fiftyTwoWeekLow
      ? Math.max(
          0,
          Math.min(
            100,
            ((quote.price - quote.fiftyTwoWeekLow) /
              (quote.fiftyTwoWeekHigh - quote.fiftyTwoWeekLow)) *
              100
          )
        )
      : 50;

  const projectedValue = simShares * targetPrice;
  const basisTotal = simShares * parsedCost;
  const netGain = projectedValue - basisTotal;
  const netGainPct = basisTotal > 0 ? (netGain / basisTotal) * 100 : 0;
  const estimatedTax = netGain > 0 ? netGain * taxRate : 0;
  const afterTaxPayout = projectedValue - estimatedTax;

  const handleSavePosition = () => {
    const cleanShares = Math.max(0, parseFloat(sharesInput) || 0);
    const cleanCost = Math.max(0, parseFloat(costInput) || basePrice);
    onSaveHolding(symbol, quote?.name || holding?.name || symbol, cleanShares, cleanCost);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const stockName = quote?.name || holding?.name || symbol;
  const novaAiUrl = `https://novaai-jade-xi.vercel.app/?q=${encodeURIComponent(
    `Give me a concise fundamental and technical market briefing on ${symbol} (${stockName}), including key catalysts and risks.`
  )}`;

  const brokers = [
    {
      name: 'Charles Schwab',
      href: `https://www.schwab.com/research/etfs/quotes/summary/${encodeURIComponent(symbol)}`,
    },
    {
      name: 'Robinhood',
      href: `https://robinhood.com/stocks/${encodeURIComponent(symbol)}`,
    },
    {
      name: 'Fidelity',
      href: `https://digital.fidelity.com/prgw/digital/research/quote/dashboard/summary?symbol=${encodeURIComponent(
        symbol
      )}`,
    },
  ];

  const sliderPercent =
    sliderMax > sliderMin ? ((targetPrice - sliderMin) / (sliderMax - sliderMin)) * 100 : 0;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#000000]/80 backdrop-blur-sm p-0 md:p-4"
        role="dialog"
        aria-modal="true"
        aria-label={`${symbol} telemetry and trading sheet`}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="animate-sheet-up w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-[#0A0A0A] border border-[#222222] overflow-hidden shadow-2xl">
          {/* Mobile grab handle */}
          <div className="md:hidden pt-2.5 pb-1 flex justify-center shrink-0">
            <div className="w-10 h-1 rounded-full bg-[#333333]" />
          </div>

          {/* Sticky Sheet Header */}
          <div className="px-5 py-3.5 border-b border-[#222222] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <StockLogo symbol={symbol} name={stockName} size="md" />
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <h2
                    className="text-lg font-bold tracking-[0.08em] text-white"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {symbol}
                  </h2>
                  {quote?.exchange && (
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#64748B]">
                      {quote.exchange}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#94A3B8] truncate mt-0.5">{stockName}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {holding && (
                <button
                  type="button"
                  onClick={() => {
                    onRemoveSymbol(symbol);
                    onClose();
                  }}
                  title="Remove from watchlist"
                  aria-label="Remove from watchlist"
                  className="w-9 h-9 rounded-full bg-[#111111] border border-[#222222] hover:border-[#F87171]/60 text-[#94A3B8] hover:text-[#F87171] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close telemetry sheet"
                className="w-9 h-9 rounded-full bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/50 text-[#E2E8F0] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            {/* Live Price & Chart */}
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="font-mono tabular-nums text-3xl font-bold text-white">
                    {formatCurrency(displayPrice)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-mono tabular-nums text-xs font-semibold px-2 py-0.5 rounded-full border ${
                      isPositive
                        ? 'bg-[#34D399]/10 text-[#34D399] border-[#34D399]/30'
                        : 'bg-[#F87171]/10 text-[#F87171] border-[#F87171]/30'
                    }`}
                  >
                    {isPositive ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    )}
                    {formatSignedCurrency(displayChange)} ({formatSignedPercent(displayChangePct)})
                  </span>
                </div>

                <span className="font-mono text-[10px] text-[#64748B] uppercase">
                  {hoverPoint
                    ? formatChartTimestamp(hoverPoint.time, timeframe)
                    : loadingChart
                    ? 'Updating...'
                    : timeframe === '1D'
                    ? 'Intraday'
                    : `${timeframe} Range`}
                </span>
              </div>

              <div className="my-4">
                <InteractiveChart
                  points={chartPoints}
                  positive={isPositive}
                  baselineValue={periodBaseline}
                  height={165}
                  onHoverPoint={setHoverPoint}
                />
              </div>

              <div className="flex items-center gap-1.5">
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => {
                      setHoverPoint(null);
                      setTimeframe(tf);
                    }}
                    className={`px-3 py-1 rounded-full font-mono text-[11px] transition-all cursor-pointer ${
                      timeframe === tf
                        ? 'bg-[#FFFFFF] text-[#000000] font-bold'
                        : 'text-[#94A3B8] hover:text-white hover:bg-[#111111]'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            {/* Prominent Buy / Sell Investing Action Buttons */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setOrderSide('buy')}
                  className="bg-[#34D399] text-[#000000] font-bold rounded-xl py-3 text-sm hover:brightness-105 active:scale-[0.99] transition cursor-pointer"
                >
                  Buy
                </button>
                <button
                  type="button"
                  onClick={() => setOrderSide('sell')}
                  className="bg-[#F87171] text-[#000000] font-bold rounded-xl py-3 text-sm hover:brightness-105 active:scale-[0.99] transition cursor-pointer"
                >
                  Sell
                </button>
              </div>
              <div className="flex items-center justify-between font-mono text-[10px] text-[#94A3B8] px-1">
                <span>Paper Buying Power: {formatCurrency(cashBalance)}</span>
                <span>
                  Owned: {holding && holding.shares > 0 ? `${formatShares(holding.shares)} sh` : '0 sh'}
                </span>
              </div>
            </div>

            {/* Trade Real Shares via Broker Quick-Launch Bar */}
            <div className="rounded-2xl bg-[#111111] border border-[#222222] p-3.5 space-y-2.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#94A3B8]">
                Trade Real Shares via Broker ↗
              </p>
              <div className="grid grid-cols-3 gap-2">
                {brokers.map((b) => (
                  <a
                    key={b.name}
                    href={b.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] rounded-lg bg-[#0A0A0A] hover:bg-[#1A1A1A] border border-[#222222] hover:border-[#FFFFFF]/40 px-2 flex items-center justify-center gap-1 text-[11px] font-medium text-[#E2E8F0] hover:text-white transition-colors whitespace-nowrap"
                  >
                    <span className="truncate">{b.name === 'Charles Schwab' ? 'Schwab' : b.name}</span>
                    <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                  </a>
                ))}
              </div>
            </div>

            {/* Range Bars & Key Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#222222]">
              <div>
                <div className="flex justify-between font-mono text-[10px] uppercase text-[#94A3B8] mb-1.5">
                  <span>Day Low {quote ? formatCurrency(quote.dayLow) : '—'}</span>
                  <span>High {quote ? formatCurrency(quote.dayHigh) : '—'}</span>
                </div>
                <div className="relative h-1.5 rounded-full bg-[#222222]">
                  <div
                    className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#34D399] border border-black"
                    style={{ left: `calc(${dayRangePct}% - 5px)` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between font-mono text-[10px] uppercase text-[#94A3B8] mb-1.5">
                  <span>52W Low {quote ? formatCurrency(quote.fiftyTwoWeekLow) : '—'}</span>
                  <span>High {quote ? formatCurrency(quote.fiftyTwoWeekHigh) : '—'}</span>
                </div>
                <div className="relative h-1.5 rounded-full bg-[#222222]">
                  <div
                    className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#FFFFFF] border border-black"
                    style={{ left: `calc(${yearRangePct}% - 5px)` }}
                  />
                </div>
              </div>
            </div>

            {(() => {
              const valuation = getCompanyValuation(quote);
              return (
                <div className="rounded-xl bg-[#111111] border border-[#222222] p-3 space-y-2.5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                    <div>
                      <p className="font-mono text-[10px] uppercase text-[#64748B]">Prev Close</p>
                      <p className="mt-0.5 font-mono tabular-nums text-xs sm:text-sm font-medium text-white">
                        {quote ? formatCurrency(quote.previousClose) : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase text-[#64748B]">Volume</p>
                      <p className="mt-0.5 font-mono tabular-nums text-xs sm:text-sm font-medium text-white">
                        {formatVolume(quote?.volume)}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase text-[#64748B]">
                        {valuation.marketCapLabel}
                      </p>
                      <p className="mt-0.5 font-mono tabular-nums text-xs sm:text-sm font-semibold text-white">
                        {formatCompactNumber(valuation.marketCapValue)}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase text-[#64748B]">
                        {valuation.companyValueLabel}
                      </p>
                      <p className="mt-0.5 font-mono tabular-nums text-xs sm:text-sm font-semibold text-[#E2E8F0]">
                        {formatCompactNumber(valuation.companyValue)}
                      </p>
                    </div>
                  </div>
                  {!valuation.isFund && valuation.companyValue && (
                    <p className="pt-2 border-t border-[#222222] text-center font-mono text-[10px] text-[#64748B]">
                      Enterprise Value (Market Cap + Total Debt − Cash)
                      {quote?.sharesOutstanding
                        ? ` · ${formatVolume(quote.sharesOutstanding)} Shares Out`
                        : ''}
                    </p>
                  )}
                </div>
              );
            })()}

            {/* Manual Fractional Position Editor */}
            <div className="rounded-2xl bg-[#111111] border border-[#222222] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#E2E8F0]">
                  Edit Held Position
                </h3>
                <span className="font-mono tabular-nums text-[11px] text-[#94A3B8]">
                  Value: {formatCurrency(parsedShares * basePrice)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-mono text-[10px] uppercase text-[#64748B]">
                    Shares Held
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.00001"
                    min="0"
                    placeholder="0.1465"
                    value={sharesInput}
                    onChange={(e) => {
                      setSharesInput(e.target.value);
                      if (!costManuallyEdited && basePrice > 0) {
                        setCostInput(basePrice.toFixed(2));
                      }
                    }}
                    className="mt-1 w-full rounded-xl bg-[#0A0A0A] border border-[#222222] focus:border-[#FFFFFF] px-3 py-2.5 font-mono tabular-nums text-sm text-white placeholder:text-[#444444] focus:outline-none"
                  />
                </label>
                <div className="block">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase text-[#64748B]">
                      Live / Avg Cost ($)
                    </span>
                    {basePrice > 0 && costManuallyEdited && (
                      <button
                        type="button"
                        onClick={() => {
                          setCostManuallyEdited(false);
                          setCostInput(basePrice.toFixed(2));
                        }}
                        className="font-mono text-[9px] uppercase text-[#34D399] hover:underline cursor-pointer"
                      >
                        Use Live
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    placeholder={basePrice.toFixed(2)}
                    value={costInput}
                    onChange={(e) => {
                      setCostManuallyEdited(true);
                      setCostInput(e.target.value);
                    }}
                    aria-label="Average cost per share"
                    className="mt-1 w-full rounded-xl bg-[#0A0A0A] border border-[#222222] focus:border-[#FFFFFF] px-3 py-2.5 font-mono tabular-nums text-sm text-white placeholder:text-[#444444] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleSavePosition}
                className="w-full min-h-[40px] rounded-xl bg-[#0A0A0A] hover:bg-[#1A1A1A] border border-[#222222] hover:border-[#FFFFFF]/40 font-mono text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {savedNotice ? (
                  <>
                    <Check className="w-4 h-4 text-[#34D399]" /> Saved to Portfolio
                  </>
                ) : holding ? (
                  'Update Position'
                ) : (
                  'Add to Watchlist & Portfolio'
                )}
              </button>
            </div>

            {/* Target Price & Payout Simulator */}
            <div className="rounded-2xl bg-[#111111] border border-[#222222] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#E2E8F0]">
                    Target Price &amp; Payout Simulator
                  </h3>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    Modeling {simShares} {simShares === 1 ? 'share' : 'shares'}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {([1.15, 1.25, 1.5, 2, 3] as const).map((mult) => {
                    const label = mult < 2 ? `+${Math.round((mult - 1) * 100)}%` : `${mult}×`;
                    return (
                      <button
                        key={mult}
                        type="button"
                        onClick={() =>
                          setTargetPrice(
                            Number(Math.min(sliderMax, basePrice * mult).toFixed(2))
                          )
                        }
                        className="px-2 py-1 rounded-md bg-[#0A0A0A] border border-[#222222] hover:border-[#FFFFFF]/50 font-mono text-[10px] text-[#94A3B8] hover:text-white transition-colors cursor-pointer"
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs text-[#94A3B8]">Target Share Price</span>
                <div className="flex items-center gap-1 bg-[#0A0A0A] border border-[#222222] rounded-lg px-2.5 py-1">
                  <span className="font-mono text-sm text-[#64748B]">$</span>
                  <input
                    type="number"
                    step="any"
                    min={1}
                    value={targetPrice}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (Number.isFinite(val) && val >= 0) setTargetPrice(val);
                    }}
                    aria-label="Target share price"
                    className="w-24 bg-transparent text-right font-mono tabular-nums text-base font-bold text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <input
                  type="range"
                  min={sliderMin}
                  max={sliderMax}
                  step={sliderMax > 2000 ? 1 : 0.5}
                  value={Math.min(sliderMax, Math.max(sliderMin, targetPrice))}
                  onChange={(e) => setTargetPrice(parseFloat(e.target.value))}
                  className="xfund-slider"
                  style={{
                    background: `linear-gradient(90deg, #FFFFFF 0%, #FFFFFF ${sliderPercent}%, #222222 ${sliderPercent}%)`,
                  }}
                  aria-label="Target share price slider"
                />
                <div className="flex justify-between font-mono tabular-nums text-[10px] text-[#64748B] mt-1.5">
                  <span>${sliderMin.toLocaleString()}</span>
                  <span>Current: {formatCurrency(basePrice)}</span>
                  <span>${sliderMax.toLocaleString()}+</span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#0A0A0A] border border-[#222222] p-3">
                  <p className="font-mono text-[10px] uppercase text-[#64748B]">Projected Value</p>
                  <p className="mt-1 font-mono tabular-nums text-base font-bold text-white">
                    {formatCurrency(projectedValue)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0A0A0A] border border-[#222222] p-3">
                  <p className="font-mono text-[10px] uppercase text-[#64748B]">Net Gain / Loss</p>
                  <p
                    className={`mt-1 font-mono tabular-nums text-base font-bold ${
                      netGain >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'
                    }`}
                  >
                    {formatSignedCurrency(netGain)}
                  </p>
                  <p
                    className={`font-mono tabular-nums text-[10px] ${
                      netGain >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'
                    }`}
                  >
                    {formatSignedPercent(netGainPct)} vs cost
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-xl bg-[#0A0A0A] border border-[#222222] p-3">
                  <div className="flex items-center justify-between gap-1">
                    <p className="font-mono text-[10px] uppercase text-[#64748B]">After-Tax Est.</p>
                    <select
                      aria-label="Capital gains tax rate"
                      value={taxRate}
                      onChange={(e) => setTaxRate(Number(e.target.value) as 0 | 0.15 | 0.24)}
                      className="bg-transparent font-mono text-[10px] text-white focus:outline-none cursor-pointer"
                    >
                      <option value={0} className="bg-[#0A0A0A]">0%</option>
                      <option value={0.15} className="bg-[#0A0A0A]">15% LT</option>
                      <option value={0.24} className="bg-[#0A0A0A]">24% ST</option>
                    </select>
                  </div>
                  <p className="mt-1 font-mono tabular-nums text-base font-bold text-[#E2E8F0]">
                    {formatCurrency(afterTaxPayout)}
                  </p>
                  <p className="font-mono tabular-nums text-[10px] text-[#64748B]">
                    Tax: {formatCurrency(estimatedTax)}
                  </p>
                </div>
              </div>
            </div>

            {/* Ask NovaAI Deep Link */}
            <a
              href={novaAiUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[48px] rounded-2xl bg-[#FFFFFF] text-[#000000] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#E2E8F0] active:scale-[0.99] transition"
            >
              Ask NovaAI Briefing on {symbol}
              <ExternalLink className="w-4 h-4 stroke-[2.5]" />
            </a>
          </div>
        </div>
      </div>

      {orderSide && (
        <OrderTicketModal
          symbol={symbol}
          name={stockName}
          side={orderSide}
          livePrice={basePrice}
          cashBalance={cashBalance}
          sharesOwned={holding?.shares ?? 0}
          onClose={() => setOrderSide(null)}
          onSideChange={setOrderSide}
          onConfirmOrder={(side, shares, price, totalUsd) => {
            onExecuteOrder(symbol, stockName, side, shares, price, totalUsd);
            setOrderSide(null);
          }}
        />
      )}
    </>
  );
};
