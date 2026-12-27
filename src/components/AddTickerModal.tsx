import React, { useEffect, useRef, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { resolveTickerInput } from '../data/defaults';
import { fetchStockQuote } from '../services/marketData';
import { StockQuote } from '../types';
import { formatCurrency, formatShares, formatSignedPercent } from '../utils/format';
import { StockLogo } from './StockLogo';

interface AddTickerModalProps {
  quotes: Record<string, StockQuote>;
  onQuoteUpdate: (quote: StockQuote) => void;
  onClose: () => void;
  onAdd: (symbol: string, shares: number, avgCost?: number) => void;
}

const QUICK_TICKERS = ['AAPL', 'SCHB', 'SONY', 'SPCX', 'NVDA', 'RKLB'];

export const AddTickerModal: React.FC<AddTickerModalProps> = ({
  quotes,
  onQuoteUpdate,
  onClose,
  onAdd,
}) => {
  const [symbolInput, setSymbolInput] = useState('');
  const [sharesInput, setSharesInput] = useState('');
  const [costInput, setCostInput] = useState('');
  const [costManuallyEdited, setCostManuallyEdited] = useState(false);
  const [liveQuote, setLiveQuote] = useState<StockQuote | null>(null);
  const [fetchingQuote, setFetchingQuote] = useState(false);
  const [error, setError] = useState('');
  const debounceRef = useRef<number | null>(null);

  const resolvedSymbol = resolveTickerInput(symbolInput);

  // Automatically fetch live share price when ticker changes
  useEffect(() => {
    if (!resolvedSymbol) {
      setLiveQuote(null);
      setFetchingQuote(false);
      if (!costManuallyEdited) setCostInput('');
      return;
    }

    const existing = quotes[resolvedSymbol];
    if (existing) {
      setLiveQuote(existing);
      if (!costManuallyEdited && existing.price > 0) {
        setCostInput(existing.price.toFixed(2));
      }
    }

    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    let cancelled = false;

    debounceRef.current = window.setTimeout(async () => {
      setFetchingQuote(true);
      try {
        const fresh = await fetchStockQuote(resolvedSymbol, '1D', true);
        if (cancelled) return;
        setLiveQuote(fresh);
        onQuoteUpdate(fresh);
        if (!costManuallyEdited && fresh.price > 0) {
          setCostInput(fresh.price.toFixed(2));
        }
      } catch {
        // Keep cached quote if available
      } finally {
        if (!cancelled) setFetchingQuote(false);
      }
    }, existing ? 150 : 320);

    return () => {
      cancelled = true;
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [resolvedSymbol]);

  const activePrice = liveQuote?.price ?? 0;
  const parsedShares = Math.max(0, parseFloat(sharesInput) || 0);
  const positionValue = parsedShares * activePrice;

  // When user types shares and cost is blank while live price is known, auto-fill immediately
  const handleSharesChange = (val: string) => {
    setSharesInput(val);
    if (!costManuallyEdited && activePrice > 0 && (!costInput || parseFloat(costInput) === 0)) {
      setCostInput(activePrice.toFixed(2));
    }
  };

  const handleSelectQuick = (sym: string) => {
    setSymbolInput(sym);
    setCostManuallyEdited(false);
    setError('');
    const cached = quotes[sym];
    if (cached && cached.price > 0) {
      setLiveQuote(cached);
      setCostInput(cached.price.toFixed(2));
    } else {
      setCostInput('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedSymbol) {
      setError('Enter a valid ticker symbol (e.g. AAPL, SCHB, SONY, SPCX).');
      return;
    }
    const shares = Math.max(0, parseFloat(sharesInput) || 0);
    const parsedCost = parseFloat(costInput);
    const finalCost =
      Number.isFinite(parsedCost) && parsedCost > 0
        ? parsedCost
        : activePrice > 0
        ? activePrice
        : undefined;
    onAdd(resolvedSymbol, shares, finalCost);
    onClose();
  };

  const isPositive = (liveQuote?.dayChangePercent ?? 0) >= 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#000000]/85 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add Position Drawer"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="animate-sheet-up w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#0A0A0A] border border-[#222222] p-5 space-y-4"
      >
        <div className="sm:hidden flex justify-center -mt-1">
          <div className="w-10 h-1 rounded-full bg-[#333333]" />
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#94A3B8]">
              Add Position
            </p>
            <h2 className="text-lg font-bold text-white">Add Shares You Own</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add Position drawer"
            className="w-9 h-9 rounded-full bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/50 text-[#E2E8F0] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <label className="block">
            <span className="font-mono text-[10px] uppercase text-[#64748B]">
              Ticker Symbol or Company Name
            </span>
            <input
              type="text"
              autoFocus
              autoCapitalize="characters"
              value={symbolInput}
              onChange={(e) => {
                setSymbolInput(e.target.value);
                setCostManuallyEdited(false);
                setError('');
              }}
              placeholder="e.g. AAPL, SCHB, SONY, SPCX"
              className="mt-1 w-full rounded-xl bg-[#111111] border border-[#222222] focus:border-[#FFFFFF] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-[#444444] focus:outline-none"
            />
          </label>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {QUICK_TICKERS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => handleSelectQuick(sym)}
                className={`px-2.5 py-1 rounded-md font-mono text-[10px] border transition-colors cursor-pointer shrink-0 ${
                  resolvedSymbol === sym
                    ? 'bg-[#FFFFFF] text-[#000000] border-[#FFFFFF] font-bold'
                    : 'bg-[#111111] text-[#94A3B8] border-[#222222] hover:text-white'
                }`}
              >
                {sym}
              </button>
            ))}
          </div>
        </div>

        {/* Live Share Price Readout Banner */}
        {resolvedSymbol && (
          <div className="rounded-xl bg-[#111111] border border-[#222222] px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <StockLogo
                symbol={resolvedSymbol}
                name={liveQuote?.name || resolvedSymbol}
                size="sm"
              />
              <div className="min-w-0">
                <p className="font-mono text-xs font-bold text-white truncate">
                  {resolvedSymbol}
                  {liveQuote?.source === 'live' && (
                    <span className="ml-1.5 font-normal text-[9px] uppercase text-[#34D399]">
                      · Live
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-[#94A3B8] truncate">
                  {liveQuote?.name || 'Fetching live price...'}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0">
              {fetchingQuote && !liveQuote ? (
                <Loader2 className="w-4 h-4 text-[#94A3B8] animate-spin" />
              ) : liveQuote ? (
                <>
                  <p className="font-mono tabular-nums text-sm font-bold text-white">
                    {formatCurrency(liveQuote.price)}
                  </p>
                  <p
                    className={`font-mono tabular-nums text-[10px] font-semibold ${
                      isPositive ? 'text-[#34D399]' : 'text-[#F87171]'
                    }`}
                  >
                    {formatSignedPercent(liveQuote.dayChangePercent)}
                  </p>
                </>
              ) : null}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="font-mono text-[10px] uppercase text-[#64748B]">
              Exact Shares (Up to 5 Dec.)
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="0.00001"
              min="0"
              value={sharesInput}
              onChange={(e) => handleSharesChange(e.target.value)}
              placeholder="0.65103"
              className="mt-1 w-full rounded-xl bg-[#111111] border border-[#222222] focus:border-[#FFFFFF] px-3.5 py-2.5 font-mono tabular-nums text-sm text-white placeholder:text-[#444444] focus:outline-none"
            />
          </label>
          <div className="block">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-[#64748B]">
                Live / Avg Cost ($)
              </span>
              {activePrice > 0 && costManuallyEdited && (
                <button
                  type="button"
                  onClick={() => {
                    setCostManuallyEdited(false);
                    setCostInput(activePrice.toFixed(2));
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
              value={costInput}
              onChange={(e) => {
                setCostManuallyEdited(true);
                setCostInput(e.target.value);
              }}
              placeholder={activePrice > 0 ? activePrice.toFixed(2) : 'Auto live'}
              aria-label="Average cost per share"
              className="mt-1 w-full rounded-xl bg-[#111111] border border-[#222222] focus:border-[#FFFFFF] px-3.5 py-2.5 font-mono tabular-nums text-sm text-white placeholder:text-[#444444] focus:outline-none"
            />
          </div>
        </div>

        {/* Real-time calculated position summary */}
        {parsedShares > 0 && activePrice > 0 && (
          <div className="rounded-xl bg-[#000000] border border-[#222222] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-mono tabular-nums text-[#94A3B8]">
              {formatShares(parsedShares)} sh × {formatCurrency(activePrice)}
            </span>
            <span className="font-mono tabular-nums font-bold text-[#34D399]">
              = {formatCurrency(positionValue)}
            </span>
          </div>
        )}

        {error && <p className="text-xs text-[#F87171]">{error}</p>}

        <button
          type="submit"
          className="w-full min-h-[48px] rounded-xl bg-[#FFFFFF] text-[#000000] text-sm font-bold hover:bg-[#E2E8F0] transition cursor-pointer"
        >
          {parsedShares > 0 && activePrice > 0
            ? `Save Position · ${formatCurrency(positionValue)}`
            : 'Save Position to Portfolio'}
        </button>
      </form>
    </div>
  );
};
