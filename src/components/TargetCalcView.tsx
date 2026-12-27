import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Holding, StockQuote } from '../types';
import {
  formatCurrency,
  formatShares,
  formatSignedCurrency,
  formatSignedPercent,
} from '../utils/format';
import { StockLogo } from './StockLogo';

interface TargetCalcViewProps {
  watchlistSymbols: string[];
  holdings: Holding[];
  quotes: Record<string, StockQuote>;
  onSelectSymbol: (symbol: string) => void;
}

export const TargetCalcView: React.FC<TargetCalcViewProps> = ({
  watchlistSymbols,
  holdings,
  quotes,
  onSelectSymbol,
}) => {
  const tickerList: Holding[] = useMemo(() => {
    const map = new Map<string, Holding>();
    for (const h of holdings) map.set(h.symbol.toUpperCase(), h);
    for (const sym of watchlistSymbols) {
      const upper = sym.toUpperCase();
      if (!map.has(upper)) {
        map.set(upper, {
          symbol: upper,
          name: quotes[upper]?.name || upper,
          shares: 0,
          avgCost: quotes[upper]?.price || 100,
          addedAt: 0,
        });
      }
    }
    return Array.from(map.values());
  }, [holdings, watchlistSymbols, quotes]);

  const defaultSymbol = tickerList[0]?.symbol || 'NVDA';
  const [selectedSymbol, setSelectedSymbol] = useState<string>(defaultSymbol);
  const activeHolding = tickerList.find((h) => h.symbol === selectedSymbol) || tickerList[0];
  const activeQuote = activeHolding ? quotes[activeHolding.symbol] : undefined;

  const livePrice = activeQuote?.price ?? activeHolding?.avgCost ?? 100;
  const [shares, setShares] = useState<string>(
    activeHolding && activeHolding.shares > 0 ? String(activeHolding.shares) : '1'
  );
  const [avgCost, setAvgCost] = useState<string>(
    activeHolding && activeHolding.avgCost > 0
      ? String(activeHolding.avgCost)
      : livePrice.toFixed(2)
  );
  const sliderMin = Math.min(10, Math.max(1, Math.floor(livePrice * 0.25)));
  const sliderMax = Math.max(1500, Math.ceil(livePrice * 4));
  const [targetPrice, setTargetPrice] = useState<number>(() =>
    Number(Math.min(sliderMax, Math.max(sliderMin, livePrice * 1.5)).toFixed(2))
  );
  const [taxRate, setTaxRate] = useState<0 | 0.15 | 0.24>(0.15);

  useEffect(() => {
    if (!activeHolding) return;
    const p = quotes[activeHolding.symbol]?.price ?? activeHolding.avgCost ?? 100;
    setShares(activeHolding.shares > 0 ? formatShares(activeHolding.shares) : '1');
    setAvgCost(activeHolding.avgCost > 0 ? activeHolding.avgCost.toFixed(2) : p.toFixed(2));
    const max = Math.max(1500, Math.ceil(p * 4));
    const min = Math.min(10, Math.max(1, Math.floor(p * 0.25)));
    setTargetPrice(Number(Math.min(max, Math.max(min, p * 1.5)).toFixed(2)));
  }, [selectedSymbol]);

  const numShares = Math.max(0, parseFloat(shares) || 0);
  const numCost = Math.max(0, parseFloat(avgCost) || livePrice);

  const projectedValue = numShares * targetPrice;
  const currentValue = numShares * livePrice;
  const totalCost = numShares * numCost;
  const gainVsCost = projectedValue - totalCost;
  const gainVsCostPct = totalCost > 0 ? (gainVsCost / totalCost) * 100 : 0;
  const gainVsLive = projectedValue - currentValue;
  const estTax = gainVsCost > 0 ? gainVsCost * taxRate : 0;
  const netAfterTax = projectedValue - estTax;

  const sliderPct =
    sliderMax > sliderMin ? ((targetPrice - sliderMin) / (sliderMax - sliderMin)) * 100 : 0;

  const portfolioTotal = useMemo(
    () =>
      holdings.reduce((sum, h) => {
        if (h.shares <= 0) return sum;
        return sum + h.shares * (quotes[h.symbol]?.price ?? h.avgCost ?? 0);
      }, 0),
    [holdings, quotes]
  );

  const novaUrl = activeHolding
    ? `https://novaai-jade-xi.vercel.app/?q=${encodeURIComponent(
        `Give me a concise fundamental and technical market briefing on ${activeHolding.symbol} (${
          activeQuote?.name || activeHolding.name
        }), including key catalysts and risks.`
      )}`
    : 'https://novaai-jade-xi.vercel.app/';

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      <div className="lg:col-span-8 bg-[#0A0A0A] border border-[#222222] rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {activeHolding && (
              <StockLogo
                symbol={activeHolding.symbol}
                name={activeQuote?.name || activeHolding.name}
                size="md"
              />
            )}
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#94A3B8]">
                Target Price &amp; Payout Simulator
              </p>
              <h1 className="mt-0.5 text-xl sm:text-2xl font-bold text-white">
                Fractional Return Modeler
              </h1>
            </div>
          </div>

          {activeHolding && (
            <button
              type="button"
              onClick={() => onSelectSymbol(activeHolding.symbol)}
              className="px-3 py-1.5 rounded-lg bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/40 font-mono text-[11px] text-[#E2E8F0] hover:text-white transition-colors cursor-pointer"
            >
              Trade {activeHolding.symbol}
            </button>
          )}
        </div>

        {/* Ticker Selector Rail */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {tickerList.map((h) => {
            const active = h.symbol === selectedSymbol;
            return (
              <button
                key={h.symbol}
                type="button"
                onClick={() => setSelectedSymbol(h.symbol)}
                className={`px-3.5 py-2 rounded-full font-mono text-xs transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#FFFFFF] text-[#000000] font-bold'
                    : 'bg-[#111111] border border-[#222222] text-[#94A3B8] hover:text-white'
                }`}
              >
                {h.symbol}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#64748B]">
              Fractional Shares
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={shares}
              onChange={(e) => setShares(e.target.value)}
              className="mt-1.5 w-full rounded-xl bg-[#111111] border border-[#222222] focus:border-[#FFFFFF] px-3.5 py-2.5 font-mono tabular-nums text-sm text-white focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#64748B]">
              Avg Cost Basis ($)
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={avgCost}
              onChange={(e) => setAvgCost(e.target.value)}
              className="mt-1.5 w-full rounded-xl bg-[#111111] border border-[#222222] focus:border-[#FFFFFF] px-3.5 py-2.5 font-mono tabular-nums text-sm text-white focus:outline-none"
            />
          </label>
          <div className="rounded-xl bg-[#111111] border border-[#222222] px-3.5 py-2.5 flex flex-col justify-center">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#64748B]">
              Live Market Price
            </span>
            <span className="mt-1 font-mono tabular-nums text-sm font-semibold text-[#34D399]">
              {formatCurrency(livePrice)}
            </span>
          </div>
        </div>

        {/* Target Slider */}
        <div className="rounded-2xl bg-[#111111] border border-[#222222] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#94A3B8]">
                Target Share Price
              </p>
              <p className="mt-0.5 font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white">
                {formatCurrency(targetPrice)}
              </p>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {([1.15, 1.25, 1.5, 2, 3, 5] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    setTargetPrice(Number(Math.min(sliderMax * 1.5, livePrice * m).toFixed(2)))
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-[#0A0A0A] border border-[#222222] hover:border-[#FFFFFF]/50 font-mono text-[11px] text-[#E2E8F0] hover:text-white transition-colors cursor-pointer"
                >
                  {m < 2 ? `+${Math.round((m - 1) * 100)}%` : `${m}×`}
                </button>
              ))}
            </div>
          </div>

          <input
            type="range"
            min={sliderMin}
            max={sliderMax}
            step={sliderMax > 2000 ? 1 : 0.5}
            value={Math.min(sliderMax, Math.max(sliderMin, targetPrice))}
            onChange={(e) => setTargetPrice(parseFloat(e.target.value))}
            className="xfund-slider"
            style={{
              background: `linear-gradient(90deg, #FFFFFF 0%, #FFFFFF ${Math.min(
                100,
                Math.max(0, sliderPct)
              )}%, #222222 ${Math.min(100, Math.max(0, sliderPct))}%)`,
            }}
            aria-label="Target share price slider"
          />

          <div className="flex justify-between font-mono tabular-nums text-[10px] text-[#64748B]">
            <span>${sliderMin.toLocaleString()}</span>
            <span>
              {formatSignedPercent(livePrice > 0 ? ((targetPrice - livePrice) / livePrice) * 100 : 0)}{' '}
              from live price
            </span>
            <span>${sliderMax.toLocaleString()}+</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#111111] border border-[#222222] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#64748B]">
              Projected Value
            </p>
            <p className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-white">
              {formatCurrency(projectedValue)}
            </p>
            <p className="mt-1 font-mono tabular-nums text-[11px] text-[#94A3B8]">
              {formatShares(numShares)} sh × {formatCurrency(targetPrice)}
            </p>
          </div>

          <div className="rounded-xl bg-[#111111] border border-[#222222] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#64748B]">
              Net Gain / Loss
            </p>
            <p
              className={`mt-1.5 font-mono tabular-nums text-2xl font-bold ${
                gainVsCost >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'
              }`}
            >
              {formatSignedCurrency(gainVsCost)}
            </p>
            <p
              className={`mt-1 font-mono tabular-nums text-[11px] ${
                gainVsCost >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'
              }`}
            >
              {formatSignedPercent(gainVsCostPct)} vs basis ({formatSignedCurrency(gainVsLive)} vs live)
            </p>
          </div>

          <div className="rounded-xl bg-[#111111] border border-[#222222] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#64748B]">
                After-Tax Payout
              </p>
              <select
                aria-label="Tax rate estimate"
                value={taxRate}
                onChange={(e) => setTaxRate(Number(e.target.value) as 0 | 0.15 | 0.24)}
                className="bg-[#0A0A0A] border border-[#222222] rounded px-1.5 py-0.5 font-mono text-[10px] text-white focus:outline-none cursor-pointer"
              >
                <option value={0}>0% Roth</option>
                <option value={0.15}>15% LT</option>
                <option value={0.24}>24% ST</option>
              </select>
            </div>
            <p className="mt-1.5 font-mono tabular-nums text-2xl font-bold text-[#E2E8F0]">
              {formatCurrency(netAfterTax)}
            </p>
            <p className="mt-1 font-mono tabular-nums text-[11px] text-[#64748B]">
              Est. tax: {formatCurrency(estTax)}
            </p>
          </div>
        </div>

        <a
          href={novaUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full min-h-[46px] rounded-2xl bg-[#FFFFFF] text-[#000000] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#E2E8F0] transition"
        >
          Ask NovaAI for {activeHolding?.symbol || 'Market'} Catalysts
          <ExternalLink className="w-4 h-4 stroke-[2.5]" />
        </a>
      </div>

      {/* Scenarios Sidebar */}
      <aside className="lg:col-span-4 bg-[#0A0A0A] border border-[#222222] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="pb-3 border-b border-[#222222]">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#94A3B8]">
            Total Portfolio Scenarios
          </h2>
          <p className="mt-1 font-mono tabular-nums text-lg font-bold text-white">
            {formatCurrency(portfolioTotal)}
            <span className="ml-2 text-[11px] font-normal text-[#64748B]">equities</span>
          </p>
        </div>

        <div className="space-y-2">
          {([
            { label: 'Conservative', mult: 1.15 },
            { label: 'Moderate', mult: 1.25 },
            { label: 'Bull Case', mult: 1.5 },
            { label: 'Orbital 2×', mult: 2.0 },
            { label: 'Starship 3×', mult: 3.0 },
          ] as const).map((sc) => {
            const val = portfolioTotal * sc.mult;
            const delta = val - portfolioTotal;
            return (
              <div
                key={sc.label}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#111111] border border-[#222222] px-3.5 py-3"
              >
                <div>
                  <p className="text-xs font-medium text-[#E2E8F0]">{sc.label}</p>
                  <p className="font-mono text-[10px] text-[#64748B]">
                    +{Math.round((sc.mult - 1) * 100)}% uniform lift
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono tabular-nums text-sm font-semibold text-white">
                    {formatCurrency(val)}
                  </p>
                  <p className="font-mono tabular-nums text-[10px] text-[#34D399]">
                    {formatSignedCurrency(delta)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </section>
  );
};
