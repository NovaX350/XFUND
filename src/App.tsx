import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AboutNovaXView } from './components/AboutNovaXView';
import { AddTickerModal } from './components/AddTickerModal';
import { BottomDock } from './components/BottomDock';
import { Header } from './components/Header';
import { InvestingView } from './components/InvestingView';
import { OrderSide } from './components/OrderTicketModal';
import { PortfolioHud } from './components/PortfolioHud';
import { StockSheet } from './components/StockSheet';
import { TargetCalcView } from './components/TargetCalcView';
import { TradeLogView } from './components/TradeLogView';
import { WatchlistView } from './components/WatchlistView';
import {
  ALL_DISCOVERY_SYMBOLS,
  BENCHMARK_INDICES,
  KNOWN_COMPANIES,
  resolveTickerInput,
  STARTER_HOLDINGS,
  STARTER_SYMBOLS,
} from './data/defaults';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { fetchBatchFundamentals, fetchBatchQuotes, fetchStockQuote } from './services/marketData';
import { Holding, MarketStatusInfo, StockQuote, TabId, Timeframe, TradeRecord } from './types';
import { formatCurrency, formatShares } from './utils/format';
import { getUSMarketStatus } from './utils/marketHours';

// v2 keys start clean at empty holdings ([]) and $0.00 cash/buying power
const HOLDINGS_STORAGE_KEY = 'xfund_holdings_v2';
const CASH_STORAGE_KEY = 'xfund_cash_v2';
const WATCHLIST_STORAGE_KEY = 'xfund_watchlist_v1';
const TRADES_STORAGE_KEY = 'xfund_trade_log_v1';
const LEGACY_TRADES_STORAGE_KEY = 'xfund_trades_v1';
const DEFAULT_CASH = 0;

function loadHoldings(): Holding[] {
  if (typeof window === 'undefined') return STARTER_HOLDINGS;
  try {
    const raw = localStorage.getItem(HOLDINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Holding[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (h) => h && typeof h.symbol === 'string' && h.symbol.trim().length > 0
    );
  } catch {
    return [];
  }
}

function loadWatchlist(): string[] {
  if (typeof window === 'undefined') return [...STARTER_SYMBOLS];
  try {
    const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return [...STARTER_SYMBOLS];
    const parsed = JSON.parse(raw) as string[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [...STARTER_SYMBOLS];
    return Array.from(
      new Set(parsed.map((s) => String(s).trim().toUpperCase()).filter(Boolean))
    );
  } catch {
    return [...STARTER_SYMBOLS];
  }
}

function loadCash(): number {
  if (typeof window === 'undefined') return DEFAULT_CASH;
  try {
    const raw = localStorage.getItem(CASH_STORAGE_KEY);
    if (raw === null) return DEFAULT_CASH;
    const val = parseFloat(raw);
    return Number.isFinite(val) && val >= 0 ? val : DEFAULT_CASH;
  } catch {
    return DEFAULT_CASH;
  }
}

function normalizeTradeRecord(raw: Record<string, unknown>): TradeRecord | null {
  if (!raw || typeof raw.symbol !== 'string' || !raw.symbol.trim()) return null;
  const symbol = raw.symbol.trim().toUpperCase();
  const sideRaw = String(raw.side || 'BUY').toUpperCase();
  const side: 'BUY' | 'SELL' = sideRaw === 'SELL' ? 'SELL' : 'BUY';
  const shares = Number(raw.shares);
  const executionPrice = Number(raw.executionPrice ?? raw.price);
  if (!Number.isFinite(shares) || shares <= 0 || !Number.isFinite(executionPrice)) return null;
  const totalDollarAmount = Number(raw.totalDollarAmount ?? raw.totalUsd ?? shares * executionPrice);
  const realizedRaw = raw.realizedPnL;
  const realizedPnL =
    typeof realizedRaw === 'number' && Number.isFinite(realizedRaw) ? realizedRaw : undefined;
  return {
    id:
      typeof raw.id === 'string' && raw.id
        ? raw.id
        : `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Number(raw.timestamp) || Date.now(),
    side,
    symbol,
    companyName:
      typeof raw.companyName === 'string' && raw.companyName.trim()
        ? raw.companyName.trim()
        : KNOWN_COMPANIES[symbol] || symbol,
    shares: Number(shares.toFixed(6)),
    executionPrice: Number(executionPrice.toFixed(4)),
    totalDollarAmount: Number(totalDollarAmount.toFixed(2)),
    ...(realizedPnL !== undefined ? { realizedPnL: Number(realizedPnL.toFixed(2)) } : {}),
  };
}

function loadTrades(): TradeRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      localStorage.getItem(TRADES_STORAGE_KEY) || localStorage.getItem(LEGACY_TRADES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<Record<string, unknown>>;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => normalizeTradeRecord(entry))
      .filter((entry): entry is TradeRecord => entry !== null);
  } catch {
    return [];
  }
}

export default function App() {
  const [holdings, setHoldings] = useState<Holding[]>(loadHoldings);
  const [watchlistSymbols, setWatchlistSymbols] = useState<string[]>(loadWatchlist);
  const [cashBalance, setCashBalance] = useState<number>(loadCash);
  const [trades, setTrades] = useState<TradeRecord[]>(loadTrades);
  const [quotes, setQuotes] = useState<Record<string, StockQuote>>({});
  const [timeframe, setTimeframe] = useState<Timeframe>('1D');
  const [activeTab, setActiveTab] = useState<TabId>('portfolio');
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [searching, setSearching] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [marketStatus, setMarketStatus] = useState<MarketStatusInfo>(() => getUSMarketStatus());
  const isOnline = useOnlineStatus();
  const toastTimer = useRef<number | null>(null);
  const holdingsRef = useRef<Holding[]>(holdings);
  const quotesRef = useRef<Record<string, StockQuote>>(quotes);
  holdingsRef.current = holdings;
  quotesRef.current = quotes;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Tick US Market Hours countdown every 1s
  useEffect(() => {
    const id = window.setInterval(() => {
      setMarketStatus(getUSMarketStatus());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Persist user state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(HOLDINGS_STORAGE_KEY, JSON.stringify(holdings));
    } catch {
      // Ignore storage errors
    }
  }, [holdings]);

  useEffect(() => {
    try {
      localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(watchlistSymbols));
    } catch {
      // Ignore storage errors
    }
  }, [watchlistSymbols]);

  useEffect(() => {
    try {
      localStorage.setItem(CASH_STORAGE_KEY, cashBalance.toFixed(2));
    } catch {
      // Ignore storage errors
    }
  }, [cashBalance]);

  useEffect(() => {
    try {
      localStorage.setItem(TRADES_STORAGE_KEY, JSON.stringify(trades.slice(0, 500)));
    } catch {
      // Ignore storage errors
    }
  }, [trades]);

  // Poll watchlist, holdings, benchmark indices, and Investing sector discovery symbols
  const trackedSymbols = useMemo(
    () =>
      Array.from(
        new Set([
          ...watchlistSymbols.map((s) => s.toUpperCase()),
          ...holdings.map((h) => h.symbol.toUpperCase()),
          ...BENCHMARK_INDICES.map((b) => b.symbol),
          ...ALL_DISCOVERY_SYMBOLS,
        ])
      ),
    [watchlistSymbols, holdings]
  );

  const refreshQuotes = useCallback(
    async (tf: Timeframe = timeframe, force = false) => {
      if (trackedSymbols.length === 0) return;
      setSyncing(true);
      try {
        const fetched = await fetchBatchQuotes(trackedSymbols, tf, force);
        setQuotes((prev) => {
          const next = { ...prev };
          for (const [sym, q] of Object.entries(fetched)) {
            next[sym] = {
              ...q,
              chartPoints: {
                ...(prev[sym]?.chartPoints || {}),
                ...q.chartPoints,
              },
            };
          }
          return next;
        });
      } finally {
        setSyncing(false);
      }
    },
    [trackedSymbols, timeframe]
  );

  useEffect(() => {
    refreshQuotes(timeframe, false);
  }, [timeframe, trackedSymbols.length]);

  // Automatic real-time polling: every 10s when US markets are OPEN, 60s otherwise
  const pollIntervalMs = marketStatus.session === 'open' ? 10_000 : 60_000;
  useEffect(() => {
    if (!isOnline) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshQuotes(timeframe, true);
      }
    }, pollIntervalMs);
    return () => window.clearInterval(id);
  }, [isOnline, timeframe, pollIntervalMs, refreshQuotes]);

  const handleQuoteUpdate = useCallback((updated: StockQuote) => {
    setQuotes((prev) => {
      const existing = prev[updated.symbol];
      return {
        ...prev,
        [updated.symbol]: {
          ...updated,
          marketCap: updated.marketCap ?? existing?.marketCap,
          enterpriseValue: updated.enterpriseValue ?? existing?.enterpriseValue,
          aum: updated.aum ?? existing?.aum,
          sharesOutstanding: updated.sharesOutstanding ?? existing?.sharesOutstanding,
          isFund: updated.isFund ?? existing?.isFund,
          chartPoints: {
            ...(existing?.chartPoints || {}),
            ...updated.chartPoints,
          },
        },
      };
    });
  }, []);

  const ensureInWatchlist = useCallback((symbol: string) => {
    const upper = symbol.toUpperCase();
    setWatchlistSymbols((prev) => (prev.includes(upper) ? prev : [upper, ...prev]));
  }, []);

  const appendTradeRecord = useCallback(
    (entry: Omit<TradeRecord, 'id' | 'timestamp'>) => {
      setTrades((prev) => [
        {
          ...entry,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: Date.now(),
          shares: Number(entry.shares.toFixed(6)),
          executionPrice: Number(entry.executionPrice.toFixed(4)),
          totalDollarAmount: Number(entry.totalDollarAmount.toFixed(2)),
          ...(entry.realizedPnL !== undefined
            ? { realizedPnL: Number(entry.realizedPnL.toFixed(2)) }
            : {}),
        },
        ...prev.slice(0, 499),
      ]);
    },
    []
  );

  const handleSaveHolding = useCallback(
    (symbol: string, name: string, shares: number, avgCost: number) => {
      const upper = symbol.toUpperCase();
      ensureInWatchlist(upper);
      const prevHolding = holdingsRef.current.find((h) => h.symbol === upper);
      const prevShares = prevHolding?.shares ?? 0;
      const delta = shares - prevShares;
      const liveQuotePrice = quotesRef.current[upper]?.price ?? avgCost;
      const resolvedName = name || prevHolding?.name || KNOWN_COMPANIES[upper] || upper;

      setHoldings((prev) => {
        if (shares <= 0) {
          return prev.filter((h) => h.symbol !== upper);
        }
        const idx = prev.findIndex((h) => h.symbol === upper);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], name: resolvedName, shares, avgCost };
          return copy;
        }
        return [{ symbol: upper, name: resolvedName, shares, avgCost, addedAt: Date.now() }, ...prev];
      });

      if (Math.abs(delta) > 1e-6) {
        if (delta > 0) {
          const execPrice = avgCost > 0 ? avgCost : liveQuotePrice;
          appendTradeRecord({
            side: 'BUY',
            symbol: upper,
            companyName: resolvedName,
            shares: delta,
            executionPrice: execPrice,
            totalDollarAmount: delta * execPrice,
          });
        } else {
          const soldShares = Math.abs(delta);
          const execPrice = liveQuotePrice > 0 ? liveQuotePrice : prevHolding?.avgCost ?? avgCost;
          const basis = prevHolding?.avgCost ?? execPrice;
          appendTradeRecord({
            side: 'SELL',
            symbol: upper,
            companyName: resolvedName,
            shares: soldShares,
            executionPrice: execPrice,
            totalDollarAmount: soldShares * execPrice,
            realizedPnL: (execPrice - basis) * soldShares,
          });
        }
      }

      showToast(shares > 0 ? `Saved ${upper} position` : `Cleared ${upper} shares`);
    },
    [ensureInWatchlist, appendTradeRecord, showToast]
  );

  const handleExecuteOrder = useCallback(
    (
      symbol: string,
      name: string,
      side: OrderSide,
      shares: number,
      price: number,
      totalUsd: number,
      options?: { directBuy?: boolean }
    ) => {
      const upper = symbol.toUpperCase();
      ensureInWatchlist(upper);
      const resolvedName = name || KNOWN_COMPANIES[upper] || upper;
      const prevHolding = holdingsRef.current.find((h) => h.symbol === upper);

      if (side === 'buy') {
        if (!options?.directBuy) {
          setCashBalance((prev) => Math.max(0, Number((prev - totalUsd).toFixed(2))));
        }
        setHoldings((prev) => {
          const idx = prev.findIndex((h) => h.symbol === upper);
          if (idx >= 0) {
            const curr = prev[idx];
            const prevShares = Math.max(0, curr.shares);
            const prevCost = prevShares * (curr.avgCost || price);
            const newShares = prevShares + shares;
            const newAvgCost = newShares > 0 ? (prevCost + totalUsd) / newShares : price;
            const copy = [...prev];
            copy[idx] = {
              ...curr,
              name: resolvedName,
              shares: Number(newShares.toFixed(6)),
              avgCost: Number(newAvgCost.toFixed(4)),
            };
            return copy;
          }
          return [
            {
              symbol: upper,
              name: resolvedName,
              shares: Number(shares.toFixed(6)),
              avgCost: Number(price.toFixed(4)),
              addedAt: Date.now(),
            },
            ...prev,
          ];
        });
        appendTradeRecord({
          side: 'BUY',
          symbol: upper,
          companyName: resolvedName,
          shares,
          executionPrice: price,
          totalDollarAmount: totalUsd,
        });
        showToast(
          `${options?.directBuy ? 'Logged' : 'Bought'} ${formatShares(shares)} ${upper} · ${formatCurrency(totalUsd)}`
        );
      } else {
        const basis = prevHolding?.avgCost ?? price;
        const realizedPnL = (price - basis) * shares;
        setCashBalance((prev) => Number((prev + totalUsd).toFixed(2)));
        setHoldings((prev) =>
          prev
            .map((h) => {
              if (h.symbol !== upper) return h;
              const remaining = Math.max(0, h.shares - shares);
              return {
                ...h,
                shares: remaining < 1e-5 ? 0 : Number(remaining.toFixed(6)),
              };
            })
            .filter((h) => h.shares > 0)
        );
        appendTradeRecord({
          side: 'SELL',
          symbol: upper,
          companyName: resolvedName,
          shares,
          executionPrice: price,
          totalDollarAmount: totalUsd,
          realizedPnL,
        });
        showToast(`Sold ${formatShares(shares)} ${upper} · ${formatCurrency(totalUsd)}`);
      }
    },
    [ensureInWatchlist, appendTradeRecord, showToast]
  );

  const handleRemoveSymbol = useCallback(
    (symbol: string) => {
      const upper = symbol.toUpperCase();
      setHoldings((prev) => prev.filter((h) => h.symbol !== upper));
      setWatchlistSymbols((prev) => prev.filter((s) => s !== upper));
      showToast(`Removed ${upper}`);
    },
    [showToast]
  );

  const handleAddTicker = useCallback(
    async (symbol: string, shares: number, avgCost?: number) => {
      const upper = symbol.toUpperCase();
      ensureInWatchlist(upper);
      const q = await fetchStockQuote(upper, timeframe, true);
      handleQuoteUpdate(q);

      if (shares > 0) {
        const resolvedName = q.name || KNOWN_COMPANIES[upper] || upper;
        const execPrice = avgCost ?? q.price;
        const prevHolding = holdingsRef.current.find((h) => h.symbol === upper);
        const prevShares = prevHolding?.shares ?? 0;
        const delta = shares - prevShares;
        setHoldings((prev) => {
          const existing = prev.find((h) => h.symbol === upper);
          if (existing) {
            return prev.map((h) =>
              h.symbol === upper
                ? {
                    ...h,
                    name: resolvedName,
                    shares,
                    avgCost: avgCost ?? (h.avgCost || q.price),
                  }
                : h
            );
          }
          return [
            {
              symbol: upper,
              name: resolvedName,
              shares,
              avgCost: execPrice,
              addedAt: Date.now(),
            },
            ...prev,
          ];
        });
        if (delta > 1e-6) {
          appendTradeRecord({
            side: 'BUY',
            symbol: upper,
            companyName: resolvedName,
            shares: delta,
            executionPrice: execPrice,
            totalDollarAmount: delta * execPrice,
          });
        } else if (delta < -1e-6) {
          const soldShares = Math.abs(delta);
          const basis = prevHolding?.avgCost ?? q.price;
          appendTradeRecord({
            side: 'SELL',
            symbol: upper,
            companyName: resolvedName,
            shares: soldShares,
            executionPrice: q.price,
            totalDollarAmount: soldShares * q.price,
            realizedPnL: (q.price - basis) * soldShares,
          });
        }
        showToast(`Added ${formatShares(shares)} ${upper}`);
      } else {
        setSelectedSymbol(upper);
        showToast(`Watching ${upper}`);
      }
    },
    [timeframe, ensureInWatchlist, handleQuoteUpdate, appendTradeRecord, showToast]
  );

  const handleSearchSubmit = useCallback(
    async (rawQuery: string) => {
      const resolved = resolveTickerInput(rawQuery);
      if (!resolved) return;
      setSearching(true);
      try {
        const [q, funds] = await Promise.all([
          fetchStockQuote(resolved, timeframe, true),
          fetchBatchFundamentals([resolved], false),
        ]);
        const f = funds[q.symbol];
        handleQuoteUpdate(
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
        setSelectedSymbol(q.symbol);
      } finally {
        setSearching(false);
      }
    },
    [timeframe, handleQuoteUpdate]
  );

  const handleResetDefaults = useCallback(() => {
    setHoldings([]);
    setCashBalance(DEFAULT_CASH);
    setTrades([]);
    setWatchlistSymbols([...STARTER_SYMBOLS]);
    localStorage.setItem(HOLDINGS_STORAGE_KEY, JSON.stringify([]));
    localStorage.setItem(CASH_STORAGE_KEY, DEFAULT_CASH.toFixed(2));
    localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify([...STARTER_SYMBOLS]));
    localStorage.removeItem(TRADES_STORAGE_KEY);
    localStorage.removeItem(LEGACY_TRADES_STORAGE_KEY);
    showToast('Portfolio cleared to $0.00');
  }, [showToast]);

  const handleResetCash = useCallback(() => {
    setCashBalance(DEFAULT_CASH);
    showToast('Buying power reset to $0.00');
  }, [showToast]);

  const currentYear = new Date().getFullYear();
  const activeHolding = selectedSymbol
    ? holdings.find((h) => h.symbol === selectedSymbol)
    : undefined;

  return (
    <div className="min-h-dvh w-full overflow-x-hidden overflow-y-auto bg-[#000000] text-[#E2E8F0] flex flex-col">
      <Header
        syncing={syncing}
        isOnline={isOnline}
        marketStatus={marketStatus}
        onRefresh={() => {
          refreshQuotes(timeframe, true);
          showToast('Refreshing live quotes...');
        }}
        onLogoClick={() => setActiveTab('portfolio')}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-40 space-y-6">
        {activeTab === 'portfolio' && (
          <>
            <PortfolioHud
              holdings={holdings}
              quotes={quotes}
              cashBalance={cashBalance}
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              onSelectSymbol={setSelectedSymbol}
              onOpenAdd={() => setShowAddModal(true)}
              onEditCash={(val) => {
                setCashBalance(val);
                showToast(`Buying power set to ${formatCurrency(val)}`);
              }}
            />
            <WatchlistView
              watchlistSymbols={watchlistSymbols}
              holdings={holdings}
              quotes={quotes}
              title="Market Watchlist"
              onSelectSymbol={setSelectedSymbol}
              onOpenAdd={() => setShowAddModal(true)}
            />
          </>
        )}

        {activeTab === 'watchlist' && (
          <WatchlistView
            watchlistSymbols={watchlistSymbols}
            holdings={holdings}
            quotes={quotes}
            title="Live Market Watchlist"
            onSelectSymbol={setSelectedSymbol}
            onOpenAdd={() => setShowAddModal(true)}
          />
        )}

        {activeTab === 'investing' && (
          <InvestingView
            quotes={quotes}
            holdings={holdings}
            cashBalance={cashBalance}
            onSelectSymbol={setSelectedSymbol}
            onQuoteUpdate={handleQuoteUpdate}
            onExecuteOrder={handleExecuteOrder}
            onEditCash={(val) => {
              setCashBalance(val);
              showToast(`Buying power set to ${formatCurrency(val)}`);
            }}
          />
        )}

        {activeTab === 'tradelog' && (
          <TradeLogView
            tradeLog={trades}
            onGoToInvesting={() => setActiveTab('investing')}
            onSelectSymbol={setSelectedSymbol}
          />
        )}

        {activeTab === 'calculator' && (
          <TargetCalcView
            watchlistSymbols={watchlistSymbols}
            holdings={holdings}
            quotes={quotes}
            onSelectSymbol={setSelectedSymbol}
          />
        )}

        {activeTab === 'about' && (
          <AboutNovaXView
            onResetDefaults={handleResetDefaults}
            onResetCash={handleResetCash}
            holdingCount={holdings.length}
            cashBalance={cashBalance}
            trades={trades}
          />
        )}

        <footer className="pt-4 pb-2 text-center">
          <p className="font-mono text-[11px] tracking-[0.06em] text-[#64748B]">
            © {currentYear} By Nova X Inc.
          </p>
        </footer>
      </main>

      {toast && (
        <div className="fixed top-22 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#0A0A0A]/95 border border-[#333333] text-xs font-mono text-white shadow-xl pointer-events-none whitespace-nowrap">
          {toast}
        </div>
      )}

      <BottomDock
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSearchSubmit={handleSearchSubmit}
        searching={searching}
      />

      {selectedSymbol && (
        <StockSheet
          symbol={selectedSymbol}
          quote={quotes[selectedSymbol]}
          holding={activeHolding}
          cashBalance={cashBalance}
          onClose={() => setSelectedSymbol(null)}
          onQuoteUpdate={handleQuoteUpdate}
          onSaveHolding={handleSaveHolding}
          onExecuteOrder={handleExecuteOrder}
          onRemoveSymbol={handleRemoveSymbol}
        />
      )}

      {showAddModal && (
        <AddTickerModal
          quotes={quotes}
          onQuoteUpdate={handleQuoteUpdate}
          onClose={() => setShowAddModal(false)}
          onAdd={handleAddTicker}
        />
      )}
    </div>
  );
}
