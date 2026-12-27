import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Pencil } from 'lucide-react';
import { TIMEFRAMES } from '../data/defaults';
import { buildPortfolioSeries } from '../services/marketData';
import { ChartPoint, Holding, StockQuote, Timeframe } from '../types';
import {
  formatChartTimestamp,
  formatCurrency,
  formatShares,
  formatSignedCurrency,
  formatSignedPercent,
} from '../utils/format';
import { InteractiveChart } from './InteractiveChart';
import { StockLogo } from './StockLogo';

interface PortfolioHudProps {
  holdings: Holding[];
  quotes: Record<string, StockQuote>;
  cashBalance: number;
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  onSelectSymbol: (symbol: string) => void;
  onOpenAdd: () => void;
  onEditCash: (newCash: number) => void;
}

export const PortfolioHud: React.FC<PortfolioHudProps> = ({
  holdings,
  quotes,
  cashBalance,
  timeframe,
  onTimeframeChange,
  onSelectSymbol,
  onOpenAdd,
  onEditCash,
}) => {
  const [hoverPoint, setHoverPoint] = useState<ChartPoint | null>(null);
  const [editingCash, setEditingCash] = useState(false);
  const [cashDraft, setCashDraft] = useState(String(cashBalance));

  const portfolio = useMemo(
    () => buildPortfolioSeries(holdings, quotes, timeframe),
    [holdings, quotes, timeframe]
  );

  const stats = useMemo(() => {
    const active = holdings.filter((h) => h.shares > 0);
    let costBasis = 0;
    let totalValue = 0;
    const weighted = active.map((h) => {
      const price = quotes[h.symbol]?.price ?? h.avgCost;
      const value = h.shares * price;
      const cost = h.shares * (h.avgCost || price);
      costBasis += cost;
      totalValue += value;
      return {
        symbol: h.symbol,
        name: quotes[h.symbol]?.name || h.name,
        shares: h.shares,
        value,
        gain: value - cost,
        gainPct: cost > 0 ? ((value - cost) / cost) * 100 : 0,
      };
    });
    weighted.sort((a, b) => b.value - a.value);
    const totalReturn = totalValue - costBasis;
    const totalReturnPct = costBasis > 0 ? (totalReturn / costBasis) * 100 : 0;
    return {
      activeCount: active.length,
      costBasis,
      totalReturn,
      totalReturnPct,
      weighted,
    };
  }, [holdings, quotes]);

  const hasPositions = stats.activeCount > 0;
  const displayValue = hasPositions ? (hoverPoint ? hoverPoint.price : portfolio.totalValue) : 0;
  const displayChange = hasPositions
    ? hoverPoint
      ? hoverPoint.price - portfolio.periodStartValue
      : portfolio.periodChange
    : 0;
  const displayChangePct =
    hasPositions && portfolio.periodStartValue > 0
      ? (displayChange / portfolio.periodStartValue) * 100
      : 0;
  const isPositive = displayChange >= 0;

  const commitCash = () => {
    const parsed = parseFloat(cashDraft);
    if (Number.isFinite(parsed) && parsed >= 0) {
      onEditCash(Number(parsed.toFixed(2)));
    }
    setEditingCash(false);
  };

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Primary Hero HUD Panel */}
        <div className="lg:col-span-8 bg-[#0A0A0A] border border-[#222222] rounded-2xl p-4 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#94A3B8]">
                  Total Portfolio Value
                  {hasPositions && hoverPoint && (
                    <span className="ml-2 text-white">
                      · {formatChartTimestamp(hoverPoint.time, timeframe)}
                    </span>
                  )}
                </p>
                <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
                  <h1 className="font-mono tabular-nums text-[34px] sm:text-[42px] leading-none font-bold tracking-tight text-white">
                    {formatCurrency(displayValue)}
                  </h1>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {hasPositions ? (
                    <span
                      className={`inline-flex items-center gap-1 font-mono tabular-nums text-xs sm:text-sm font-semibold px-2.5 py-1 rounded-full border ${
                        isPositive
                          ? 'bg-[#34D399]/10 text-[#34D399] border-[#34D399]/30'
                          : 'bg-[#F87171]/10 text-[#F87171] border-[#F87171]/30'
                      }`}
                    >
                      {isPositive ? (
                        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {formatSignedCurrency(displayChange)} · {displayChangePct.toFixed(2)}%
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums text-xs sm:text-sm font-semibold px-2.5 py-1 rounded-full border bg-[#111111] text-[#94A3B8] border-[#222222]">
                      +$0.00 · 0.00%
                    </span>
                  )}
                  <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#94A3B8]">
                    {timeframe === '1D' ? 'Today' : `Past ${timeframe}`}
                  </span>
                </div>
              </div>

              {/* Buying Power & Return Readouts */}
              <div className="flex items-center gap-5 pt-1 text-right">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#64748B]">
                    Buying Power
                  </p>
                  {editingCash ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitCash();
                      }}
                      className="mt-0.5 flex items-center justify-end gap-1"
                    >
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        autoFocus
                        value={cashDraft}
                        onChange={(e) => setCashDraft(e.target.value)}
                        onBlur={commitCash}
                        className="w-24 rounded bg-[#000000] border border-[#FFFFFF]/50 px-1.5 py-0.5 text-right font-mono tabular-nums text-xs text-white focus:outline-none"
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setCashDraft(cashBalance.toFixed(2));
                        setEditingCash(true);
                      }}
                      title="Edit virtual buying power"
                      className="mt-0.5 inline-flex items-center gap-1 font-mono tabular-nums text-sm font-medium text-[#E2E8F0] hover:text-white cursor-pointer"
                    >
                      {formatCurrency(cashBalance)}
                      <Pencil className="w-3 h-3 text-[#64748B]" />
                    </button>
                  )}
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#64748B]">
                    Total Return
                  </p>
                  <p
                    className={`mt-0.5 font-mono tabular-nums text-sm font-semibold ${
                      !hasPositions
                        ? 'text-[#94A3B8]'
                        : stats.totalReturn >= 0
                        ? 'text-[#34D399]'
                        : 'text-[#F87171]'
                    }`}
                  >
                    {hasPositions ? formatSignedPercent(stats.totalReturnPct) : '0.00%'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Chart or Flat $0.00 Baseline Telemetry Line */}
          <div className="my-5">
            {hasPositions ? (
              <InteractiveChart
                points={portfolio.points}
                positive={isPositive}
                baselineValue={portfolio.periodStartValue}
                height={190}
                onHoverPoint={setHoverPoint}
              />
            ) : (
              <div className="h-[190px] relative flex flex-col justify-center px-1">
                {/* Subtle orbital horizontal grid */}
                <div className="absolute inset-x-0 top-[22%] border-t border-dashed border-[#222222]" />
                <div className="absolute inset-x-0 bottom-[22%] border-t border-dashed border-[#222222]" />
                {/* Flat $0.00 baseline telemetry line */}
                <div className="relative w-full flex items-center">
                  <div className="w-full h-[2px] bg-[#333333] rounded-full" />
                  <span className="absolute right-0 -top-5 font-mono tabular-nums text-[10px] text-[#64748B]">
                    BASELINE $0.00
                  </span>
                  <span className="absolute right-0 w-2.5 h-2.5 rounded-full bg-[#FFFFFF] border-2 border-[#000000] shadow-[0_0_8px_rgba(255,255,255,0.45)]" />
                </div>
              </div>
            )}
          </div>

          {/* Timeframe Selector Pills */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#222222]">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Chart timeframe">
              {TIMEFRAMES.map((tf) => {
                const active = tf === timeframe;
                return (
                  <button
                    key={tf}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setHoverPoint(null);
                      onTimeframeChange(tf);
                    }}
                    className={`px-3.5 py-1.5 min-h-[34px] rounded-full font-mono text-xs transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]/50 ${
                      active
                        ? 'bg-[#FFFFFF] text-[#000000] font-bold'
                        : 'text-[#94A3B8] hover:text-white hover:bg-[#111111]'
                    }`}
                  >
                    {tf}
                  </button>
                );
              })}
            </div>

            <span className="hidden sm:inline font-mono text-[10px] text-[#64748B] tracking-[0.06em]">
              {stats.activeCount} {stats.activeCount === 1 ? 'POSITION' : 'POSITIONS'} · BASIS{' '}
              {formatCurrency(stats.costBasis)}
            </span>
          </div>
        </div>

        {/* Allocation Breakdown Panel */}
        <div className="lg:col-span-4 bg-[#0A0A0A] border border-[#222222] rounded-2xl p-4 sm:p-5 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-[#222222]">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#94A3B8]">
              Allocation Weights
            </h2>
            <span
              className={`font-mono tabular-nums text-[11px] font-semibold ${
                !hasPositions
                  ? 'text-[#64748B]'
                  : stats.totalReturn >= 0
                  ? 'text-[#34D399]'
                  : 'text-[#F87171]'
              }`}
            >
              {hasPositions ? formatSignedCurrency(stats.totalReturn) : '$0.00'}
            </span>
          </div>

          <div className="mt-3 flex-1 flex flex-col justify-between gap-2.5">
            {!hasPositions ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-2">
                <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#64748B]">
                  0.0% Allocated
                </p>
                <p className="mt-1.5 text-xs text-[#94A3B8]">
                  Add shares you own to track live weights and daily P&amp;L.
                </p>
              </div>
            ) : (
              stats.weighted.slice(0, 6).map((item) => {
                const weight =
                  portfolio.totalValue > 0 ? (item.value / portfolio.totalValue) * 100 : 0;
                const up = item.gain >= 0;
                return (
                  <button
                    key={item.symbol}
                    type="button"
                    onClick={() => onSelectSymbol(item.symbol)}
                    className="group w-full text-left py-1.5 rounded-xl hover:bg-[#111111] px-2 -mx-2 transition-colors cursor-pointer flex items-center gap-2.5"
                  >
                    <StockLogo symbol={item.symbol} name={item.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-1.5 min-w-0">
                          <span className="font-mono text-xs font-bold text-white">
                            {item.symbol}
                          </span>
                          <span className="font-mono tabular-nums text-[10px] text-[#64748B] truncate">
                            {formatShares(item.shares)} sh
                          </span>
                        </div>
                        <div className="flex items-baseline gap-2 shrink-0">
                          <span className="font-mono tabular-nums text-xs text-[#E2E8F0]">
                            {formatCurrency(item.value)}
                          </span>
                          <span
                            className={`font-mono tabular-nums text-[10px] w-[38px] text-right ${
                              up ? 'text-[#34D399]' : 'text-[#F87171]'
                            }`}
                          >
                            {weight.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#111111] overflow-hidden border border-[#222222]">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(2, Math.min(100, weight))}%`,
                            backgroundColor: up ? '#34D399' : '#F87171',
                          }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <button
            type="button"
            onClick={onOpenAdd}
            className="mt-4 w-full min-h-[42px] rounded-xl bg-[#111111] hover:bg-[#1A1A1A] border border-[#222222] hover:border-[#FFFFFF]/40 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            + Add Shares You Own
          </button>
        </div>
      </div>

      {/* Empty Portfolio Onboarding Telemetry Card */}
      {!hasPositions && (
        <div className="bg-[#0A0A0A] border border-[#222222] rounded-2xl p-5 text-center space-y-3">
          <p className="font-mono text-xs sm:text-sm font-semibold tracking-[0.12em] text-white">
            NO ACTIVE POSITIONS · $0.00
          </p>
          <p className="text-xs text-[#94A3B8] max-w-md mx-auto">
            Enter the exact whole or fractional shares you own (e.g. AAPL, SCHB, SONY, SPCX) to
            activate live portfolio tracking.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onOpenAdd}
              className="bg-[#FFFFFF] text-[#000000] font-bold px-5 py-3 rounded-xl text-xs sm:text-sm hover:bg-[#E2E8F0] active:scale-[0.99] transition cursor-pointer"
            >
              + Add Shares You Own
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
