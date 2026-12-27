import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { KNOWN_COMPANIES } from '../data/defaults';
import { Holding, StockQuote } from '../types';
import {
  formatCompactNumber,
  formatCurrency,
  formatShares,
  formatSignedPercent,
  getCompanyValuation,
} from '../utils/format';
import { Sparkline } from './Sparkline';
import { StockLogo } from './StockLogo';

interface WatchlistViewProps {
  watchlistSymbols: string[];
  holdings: Holding[];
  quotes: Record<string, StockQuote>;
  title?: string;
  onSelectSymbol: (symbol: string) => void;
  onOpenAdd: () => void;
}

type FilterMode = 'all' | 'held' | 'watch';
type SortMode = 'value' | 'mcap' | 'change' | 'price' | 'symbol';

export const WatchlistView: React.FC<WatchlistViewProps> = ({
  watchlistSymbols,
  holdings,
  quotes,
  title = 'Market Watchlist',
  onSelectSymbol,
  onOpenAdd,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [sort, setSort] = useState<SortMode>('symbol');

  const combinedRows = useMemo(() => {
    const holdingMap = new Map<string, Holding>();
    for (const h of holdings) {
      holdingMap.set(h.symbol.toUpperCase(), h);
    }

    const uniqueSymbols = Array.from(
      new Set([
        ...holdings.map((h) => h.symbol.toUpperCase()),
        ...watchlistSymbols.map((s) => s.toUpperCase()),
      ])
    );

    const list = uniqueSymbols.map((sym) => {
      const h = holdingMap.get(sym);
      return {
        symbol: sym,
        name: quotes[sym]?.name || h?.name || KNOWN_COMPANIES[sym] || sym,
        shares: h?.shares ?? 0,
        avgCost: h?.avgCost ?? 0,
      };
    });

    const filtered = list.filter((item) => {
      if (filter === 'held') return item.shares > 0;
      if (filter === 'watch') return item.shares <= 0;
      return true;
    });

    return filtered.sort((a, b) => {
      const qa = quotes[a.symbol];
      const qb = quotes[b.symbol];
      const pa = qa?.price ?? a.avgCost ?? 0;
      const pb = qb?.price ?? b.avgCost ?? 0;
      if (sort === 'value') {
        const va = a.shares * pa;
        const vb = b.shares * pb;
        if (vb !== va) return vb - va;
        return pb - pa;
      }
      if (sort === 'mcap') {
        const ma = getCompanyValuation(qa).marketCapValue ?? 0;
        const mb = getCompanyValuation(qb).marketCapValue ?? 0;
        return mb - ma;
      }
      if (sort === 'change') {
        return (qb?.dayChangePercent ?? 0) - (qa?.dayChangePercent ?? 0);
      }
      if (sort === 'price') {
        return pb - pa;
      }
      return a.symbol.localeCompare(b.symbol);
    });
  }, [watchlistSymbols, holdings, quotes, filter, sort]);

  return (
    <section className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="text-sm sm:text-base font-semibold text-white whitespace-nowrap">
            {title}
          </h2>
          <span className="font-mono text-[11px] text-[#64748B]">
            {combinedRows.length} {combinedRows.length === 1 ? 'TICKER' : 'TICKERS'}
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0A0A0A] border border-[#222222] shrink-0">
            {(
              [
                ['all', 'All'],
                ['held', 'Held'],
                ['watch', 'Watch'],
              ] as [FilterMode, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-2.5 py-1 rounded-md font-mono text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                  filter === id
                    ? 'bg-[#FFFFFF] text-[#000000] font-bold'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Sort watchlist"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
            className="bg-[#0A0A0A] border border-[#222222] text-[#E2E8F0] font-mono text-[11px] rounded-lg px-2.5 py-1.5 min-h-[32px] focus-visible:outline-none focus-visible:border-[#FFFFFF] cursor-pointer shrink-0"
          >
            <option value="symbol">Sort: A–Z</option>
            <option value="mcap">Sort: Market Cap</option>
            <option value="value">Sort: Value</option>
            <option value="change">Sort: Change %</option>
            <option value="price">Sort: Price</option>
          </select>

          <button
            type="button"
            onClick={onOpenAdd}
            className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[32px] rounded-lg bg-[#FFFFFF] text-[#000000] text-[11px] font-bold whitespace-nowrap shrink-0 hover:bg-[#E2E8F0] transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            Add
          </button>
        </div>
      </div>

      {/* Ticker Grid */}
      {combinedRows.length === 0 ? (
        <div className="rounded-2xl bg-[#0A0A0A] border border-[#222222] p-8 text-center">
          <p className="text-sm text-[#E2E8F0]">
            {filter === 'held'
              ? 'No owned positions yet.'
              : 'No tickers match this filter.'}
          </p>
          <button
            type="button"
            onClick={() => (filter === 'held' ? onOpenAdd() : setFilter('all'))}
            className="mt-3 text-xs font-mono text-white underline cursor-pointer"
          >
            {filter === 'held' ? '+ Add Shares You Own' : 'Show all tickers'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {combinedRows.map((row) => {
            const q = quotes[row.symbol];
            const price = q?.price ?? row.avgCost ?? 0;
            const changePct = q?.dayChangePercent ?? 0;
            const positive = changePct >= 0;
            const posValue = row.shares * price;
            const spark = q?.sparkline || [price, price];

            return (
              <button
                key={row.symbol}
                type="button"
                onClick={() => onSelectSymbol(row.symbol)}
                className="group w-full min-h-[72px] rounded-2xl bg-[#0A0A0A] hover:bg-[#111111] border border-[#222222] hover:border-[#444444] px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]/50"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <StockLogo symbol={row.symbol} name={row.name} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-sm sm:text-[15px] font-bold text-white tracking-wide">
                        {row.symbol}
                      </span>
                      {row.shares > 0 && (
                        <span className="font-mono tabular-nums text-[10px] text-[#34D399] whitespace-nowrap truncate">
                          {formatShares(row.shares)} sh · Pos {formatCurrency(posValue)}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#94A3B8] truncate">{row.name}</p>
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
                  </div>
                </div>

                <div className="hidden sm:flex items-center shrink-0 px-1">
                  <Sparkline data={spark} positive={positive} width={70} height={26} />
                </div>
                <div className="flex sm:hidden items-center shrink-0">
                  <Sparkline data={spark} positive={positive} width={44} height={22} />
                </div>

                <div className="shrink-0 text-right min-w-[84px]">
                  <p className="font-mono tabular-nums text-sm sm:text-[15px] font-semibold text-white">
                    {price > 0 ? formatCurrency(price) : '—'}
                    {price > 0 && (
                      <span className="ml-0.5 text-[10px] font-normal text-[#64748B]">/sh</span>
                    )}
                  </p>
                  <span
                    className={`mt-1 inline-block font-mono tabular-nums text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                      positive
                        ? 'bg-[#34D399]/12 text-[#34D399]'
                        : 'bg-[#F87171]/12 text-[#F87171]'
                    }`}
                  >
                    {formatSignedPercent(changePct)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
