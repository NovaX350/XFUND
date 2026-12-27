import React, { useMemo, useState } from 'react';
import { ArrowRight, Download, ReceiptText } from 'lucide-react';
import { KNOWN_COMPANIES } from '../data/defaults';
import { TradeRecord } from '../types';
import { formatCurrency, formatSignedCurrency } from '../utils/format';
import { StockLogo } from './StockLogo';

interface TradeLogViewProps {
  tradeLog: TradeRecord[];
  onGoToInvesting: () => void;
  onSelectSymbol: (symbol: string) => void;
}

type TaxMode = 'lt0' | 'lt15' | 'st22';
type SideFilter = 'ALL' | 'BUY' | 'SELL';

const TAX_RATES: Array<{ id: TaxMode; label: string; rate: number; sub: string }> = [
  { id: 'lt0', label: '0% LT', rate: 0, sub: 'Long-Term (0% bracket)' },
  { id: 'lt15', label: '15% LT', rate: 0.15, sub: 'Long-Term (15% baseline)' },
  { id: 'st22', label: '22% ST', rate: 0.22, sub: 'Short-Term (22% baseline)' },
];

function formatTradeShares(shares: number): string {
  if (!Number.isFinite(shares)) return '0.00000';
  return shares.toFixed(5);
}

function formatTradeTimestamp(ts: number): string {
  try {
    return new Date(ts).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

function csvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const TradeLogView: React.FC<TradeLogViewProps> = ({
  tradeLog,
  onGoToInvesting,
  onSelectSymbol,
}) => {
  const [taxMode, setTaxMode] = useState<TaxMode>('lt15');
  const [sideFilter, setSideFilter] = useState<SideFilter>('ALL');

  const stats = useMemo(() => {
    let buyCount = 0;
    let sellCount = 0;
    let realizedPnL = 0;
    for (const entry of tradeLog) {
      if (entry.side === 'BUY') buyCount += 1;
      else {
        sellCount += 1;
        realizedPnL += entry.realizedPnL ?? 0;
      }
    }
    const taxCfg = TAX_RATES.find((t) => t.id === taxMode) ?? TAX_RATES[1];
    const estimatedTax = realizedPnL > 0 ? realizedPnL * taxCfg.rate : 0;
    return {
      total: tradeLog.length,
      buyCount,
      sellCount,
      realizedPnL,
      estimatedTax,
      taxCfg,
    };
  }, [tradeLog, taxMode]);

  const filteredTrades = useMemo(() => {
    const ordered = [...tradeLog].sort((a, b) => b.timestamp - a.timestamp);
    if (sideFilter === 'ALL') return ordered;
    return ordered.filter((t) => t.side === sideFilter);
  }, [tradeLog, sideFilter]);

  const handleExportCsv = () => {
    if (tradeLog.length === 0) return;
    const headers = [
      'ID',
      'Timestamp',
      'Side',
      'Symbol',
      'Company',
      'Shares',
      'Execution Price (USD)',
      'Total Amount (USD)',
      'Realized PnL (USD)',
    ];
    const rows = [...tradeLog]
      .sort((a, b) => b.timestamp - a.timestamp)
      .map((t) => [
        t.id,
        new Date(t.timestamp).toISOString(),
        t.side,
        t.symbol,
        t.companyName || KNOWN_COMPANIES[t.symbol] || t.symbol,
        t.shares.toFixed(5),
        t.executionPrice.toFixed(4),
        t.totalDollarAmount.toFixed(2),
        t.side === 'SELL' ? (t.realizedPnL ?? 0).toFixed(2) : '',
      ]);
    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `xfund-trade-log-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-5">
      {/* Summary Telemetry Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-[#0A0A0A] border border-[#222222] p-4 sm:p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#94A3B8]">
            Total Trades
          </p>
          <p className="mt-1.5 font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white">
            {stats.total}
          </p>
          <p className="mt-1 font-mono tabular-nums text-[11px] text-[#64748B]">
            <span className="text-[#34D399]">{stats.buyCount} BUY</span> ·{' '}
            <span className="text-[#F87171]">{stats.sellCount} SELL</span>
          </p>
        </div>

        <div className="rounded-2xl bg-[#0A0A0A] border border-[#222222] p-4 sm:p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#94A3B8]">
            Realized Gain / Loss
          </p>
          <p
            className={`mt-1.5 font-mono tabular-nums text-2xl sm:text-3xl font-bold ${
              stats.realizedPnL > 0
                ? 'text-[#34D399]'
                : stats.realizedPnL < 0
                ? 'text-[#F87171]'
                : 'text-white'
            }`}
          >
            {stats.realizedPnL === 0 ? '$0.00' : formatSignedCurrency(stats.realizedPnL)}
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#64748B]">
            Cumulative across closed lots
          </p>
        </div>

        <div className="rounded-2xl bg-[#0A0A0A] border border-[#222222] p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#94A3B8]">
              Est. Capital Gains Tax
            </p>
          </div>
          <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white">
            {formatCurrency(stats.estimatedTax)}
          </p>
          <div className="grid grid-cols-3 gap-1 pt-0.5">
            {TAX_RATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTaxMode(t.id)}
                className={`py-1 rounded-lg font-mono text-[10px] font-bold transition-colors cursor-pointer border ${
                  taxMode === t.id
                    ? 'bg-[#FFFFFF] text-[#000000] border-[#FFFFFF]'
                    : 'bg-[#111111] text-[#94A3B8] border-[#222222] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chronological Execution Ledger */}
      <div className="rounded-2xl bg-[#0A0A0A] border border-[#222222] overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-[#222222] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#94A3B8]">
              Execution Ledger
            </h2>
            <div className="inline-flex rounded-lg bg-[#000000] border border-[#222222] p-0.5">
              {(['ALL', 'BUY', 'SELL'] as SideFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setSideFilter(f)}
                  className={`px-2.5 py-1 rounded-md font-mono text-[10px] font-bold transition-colors cursor-pointer ${
                    sideFilter === f
                      ? 'bg-[#FFFFFF] text-[#000000]'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={tradeLog.length === 0}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-xl bg-[#111111] border border-[#222222] hover:border-[#FFFFFF]/50 font-mono text-xs font-semibold text-[#E2E8F0] hover:text-white transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>

        {filteredTrades.length === 0 ? (
          <div className="p-8 sm:p-10 text-center space-y-3">
            <div className="w-11 h-11 mx-auto rounded-2xl bg-[#111111] border border-[#222222] flex items-center justify-center">
              <ReceiptText className="w-5 h-5 text-[#64748B]" aria-hidden="true" />
            </div>
            <p className="font-mono text-xs uppercase tracking-[0.12em] text-[#94A3B8]">
              {tradeLog.length === 0
                ? 'NO EXECUTED TRADES · 0 ENTRIES'
                : `NO ${sideFilter} ENTRIES`}
            </p>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              Every Buy, Sell, or manual position addition is automatically recorded here with
              exact fractional share counts and realized gains.
            </p>
            {tradeLog.length === 0 && (
              <button
                type="button"
                onClick={onGoToInvesting}
                className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-xl bg-[#FFFFFF] text-[#000000] text-xs font-bold hover:bg-[#E2E8F0] transition cursor-pointer"
              >
                Open Investing Tab
                <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#222222]">
            {filteredTrades.map((entry) => {
              const isBuy = entry.side === 'BUY';
              const company = entry.companyName || KNOWN_COMPANIES[entry.symbol] || entry.symbol;
              const pnl = entry.realizedPnL;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onSelectSymbol(entry.symbol)}
                  className="w-full text-left px-4 sm:px-5 py-3.5 hover:bg-[#111111]/80 transition-colors flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <StockLogo symbol={entry.symbol} name={company} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                            isBuy
                              ? 'bg-[#34D399]/15 text-[#34D399] border-[#34D399]/30'
                              : 'bg-[#F87171]/15 text-[#F87171] border-[#F87171]/30'
                          }`}
                        >
                          {entry.side}
                        </span>
                        <span className="font-mono text-sm font-bold text-white">
                          {entry.symbol}
                        </span>
                        <span className="text-xs text-[#94A3B8] truncate hidden sm:inline">
                          {company}
                        </span>
                      </div>
                      <p className="mt-1 font-mono tabular-nums text-[11px] text-[#E2E8F0]">
                        {formatTradeShares(entry.shares)} SH @{' '}
                        {formatCurrency(entry.executionPrice)}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-[#64748B]">
                        {formatTradeTimestamp(entry.timestamp)}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 ml-auto">
                    <p className="font-mono tabular-nums text-sm font-bold text-white">
                      {formatCurrency(entry.totalDollarAmount)}
                    </p>
                    {!isBuy && typeof pnl === 'number' && (
                      <p
                        className={`mt-0.5 font-mono tabular-nums text-[11px] font-semibold ${
                          pnl > 0
                            ? 'text-[#34D399]'
                            : pnl < 0
                            ? 'text-[#F87171]'
                            : 'text-[#94A3B8]'
                        }`}
                      >
                        P&amp;L {formatSignedCurrency(pnl)}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
