import React, { useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { formatCurrency, formatShares } from '../utils/format';
import { StockLogo } from './StockLogo';

export type OrderSide = 'buy' | 'sell';
type OrderMode = 'dollars' | 'shares';

interface OrderTicketModalProps {
  symbol: string;
  name: string;
  side: OrderSide;
  livePrice: number;
  cashBalance: number;
  sharesOwned: number;
  onClose: () => void;
  onSideChange: (side: OrderSide) => void;
  onConfirmOrder: (side: OrderSide, shares: number, price: number, totalUsd: number) => void;
}

const DOLLAR_PRESETS = [5, 12.65, 50, 100];

export const OrderTicketModal: React.FC<OrderTicketModalProps> = ({
  symbol,
  name,
  side,
  livePrice,
  cashBalance,
  sharesOwned,
  onClose,
  onSideChange,
  onConfirmOrder,
}) => {
  const [mode, setMode] = useState<OrderMode>('dollars');
  const [amountInput, setAmountInput] = useState<string>(side === 'buy' ? '50.00' : '');

  const price = Math.max(0.0001, livePrice);
  const rawVal = Math.max(0, parseFloat(amountInput) || 0);

  const computedShares = mode === 'dollars' ? rawVal / price : rawVal;
  const computedUsd = mode === 'dollars' ? rawVal : rawVal * price;

  const isBuy = side === 'buy';
  const maxSellUsd = sharesOwned * price;
  const canAfford = isBuy ? computedUsd <= cashBalance + 0.005 : computedShares <= sharesOwned + 1e-6;
  const isValid = computedUsd > 0.009 && computedShares > 0 && canAfford;

  const errorText =
    computedUsd > 0 && !canAfford
      ? isBuy
        ? `Exceeds available buying power (${formatCurrency(cashBalance)}).`
        : `Exceeds owned position (${formatShares(sharesOwned)} shares).`
      : null;

  const remainingCash = isBuy ? Math.max(0, cashBalance - computedUsd) : cashBalance + computedUsd;
  const remainingShares = isBuy
    ? sharesOwned + computedShares
    : Math.max(0, sharesOwned - computedShares);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;
    const finalShares =
      !isBuy && Math.abs(computedShares - sharesOwned) < 1e-5 ? sharesOwned : computedShares;
    const finalUsd = finalShares * price;
    onConfirmOrder(side, finalShares, price, finalUsd);
  };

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

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-[#000000]/85 backdrop-blur-sm p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${isBuy ? 'Buy' : 'Sell'} ${symbol} order ticket`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-sheet-up w-full max-w-md rounded-t-3xl md:rounded-3xl bg-[#0A0A0A] border border-[#222222] overflow-hidden shadow-2xl">
        <div className="md:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[#333333]" />
        </div>

        <div className="px-5 py-3.5 border-b border-[#222222] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <StockLogo symbol={symbol} name={name} size="sm" />
            <div className="min-w-0">
              <h2 className="font-mono text-sm font-bold text-white tracking-wide">
                {isBuy ? 'Buy' : 'Sell'} {symbol}
              </h2>
              <p className="font-mono tabular-nums text-[11px] text-[#94A3B8]">
                Live {formatCurrency(price)} · Paper Order
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close order ticket"
            className="w-9 h-9 rounded-full bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/50 text-[#E2E8F0] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#000000] border border-[#222222]">
            <button
              type="button"
              onClick={() => onSideChange('buy')}
              className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                isBuy ? 'bg-[#34D399] text-[#000000]' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Buy
            </button>
            <button
              type="button"
              onClick={() => onSideChange('sell')}
              className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                !isBuy ? 'bg-[#F87171] text-[#000000]' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Sell
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#94A3B8]">
              Order Type
            </span>
            <div className="inline-flex rounded-lg bg-[#000000] border border-[#222222] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setMode('dollars');
                  setAmountInput(computedUsd > 0 ? computedUsd.toFixed(2) : '');
                }}
                className={`px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors cursor-pointer ${
                  mode === 'dollars'
                    ? 'bg-[#FFFFFF] text-[#000000] font-bold'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Dollars ($)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('shares');
                  setAmountInput(
                    computedShares > 0 ? formatShares(Number(computedShares.toFixed(6))) : ''
                  );
                }}
                className={`px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors cursor-pointer ${
                  mode === 'shares'
                    ? 'bg-[#FFFFFF] text-[#000000] font-bold'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Shares
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center rounded-2xl bg-[#000000] border border-[#222222] focus-within:border-[#FFFFFF] px-4 py-3 transition-colors">
              {mode === 'dollars' && (
                <span className="font-mono text-2xl font-bold text-[#94A3B8] mr-1">$</span>
              )}
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                autoFocus
                placeholder={mode === 'dollars' ? '0.00' : '0.1465'}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full bg-transparent font-mono tabular-nums text-2xl font-bold text-white placeholder:text-[#444444] focus:outline-none"
              />
              {mode === 'shares' && (
                <span className="font-mono text-xs uppercase text-[#94A3B8] ml-2">SH</span>
              )}
            </div>

            <div className="mt-2.5 grid grid-cols-5 gap-1.5">
              {DOLLAR_PRESETS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setMode('dollars');
                    setAmountInput(amt.toFixed(2));
                  }}
                  className="py-1.5 rounded-lg bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/50 font-mono tabular-nums text-[11px] text-[#E2E8F0] hover:text-white transition-colors cursor-pointer"
                >
                  ${amt % 1 === 0 ? amt : amt.toFixed(2)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  if (isBuy) {
                    setMode('dollars');
                    setAmountInput(cashBalance.toFixed(2));
                  } else {
                    setMode('shares');
                    setAmountInput(formatShares(sharesOwned));
                  }
                }}
                className="py-1.5 rounded-lg bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/50 font-mono text-[11px] text-[#E2E8F0] hover:text-white transition-colors cursor-pointer"
              >
                Max
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-[#111111] border border-[#222222] p-3.5 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#94A3B8]">
                {mode === 'dollars' ? 'Est. Fractional Shares' : 'Est. Order Total'}
              </span>
              <span className="font-mono tabular-nums font-semibold text-white">
                {mode === 'dollars'
                  ? `${formatShares(computedShares)} sh`
                  : formatCurrency(computedUsd)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#94A3B8]">
                {isBuy ? 'Available Buying Power' : 'Position Value Owned'}
              </span>
              <span className="font-mono tabular-nums text-[#E2E8F0]">
                {isBuy
                  ? formatCurrency(cashBalance)
                  : `${formatCurrency(maxSellUsd)} (${formatShares(sharesOwned)} sh)`}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#222222]">
              <span className="text-[#94A3B8]">After Order</span>
              <span className="font-mono tabular-nums text-[#E2E8F0]">
                {formatCurrency(remainingCash)} cash · {formatShares(remainingShares)} sh
              </span>
            </div>
          </div>

          {errorText && <p className="text-xs font-mono text-[#F87171]">{errorText}</p>}

          <button
            type="submit"
            disabled={!isValid}
            className={`w-full min-h-[48px] rounded-xl font-bold text-sm transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
              isBuy
                ? 'bg-[#34D399] text-[#000000] hover:brightness-105'
                : 'bg-[#F87171] text-[#000000] hover:brightness-105'
            }`}
          >
            Confirm {isBuy ? 'Buy' : 'Sell'} Order
            {computedUsd > 0 ? ` · ${formatCurrency(computedUsd)}` : ''}
          </button>

          <div className="pt-3 border-t border-[#222222] space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#94A3B8]">
              Trade Real Shares via Broker ↗
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {brokers.map((b) => (
                <a
                  key={b.name}
                  href={b.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] rounded-lg bg-[#111111] hover:bg-[#1A1A1A] border border-[#222222] hover:border-[#FFFFFF]/40 px-2 flex items-center justify-center gap-1 text-[11px] font-medium text-[#E2E8F0] hover:text-white transition-colors whitespace-nowrap"
                >
                  <span className="truncate">{b.name === 'Charles Schwab' ? 'Schwab' : b.name}</span>
                  <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                </a>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
