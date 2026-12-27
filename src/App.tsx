import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import { AboutNovaXView } from './components/AboutNovaXView';
import { AddTickerModal } from './components/AddTickerModal';
import { BottomDock } from './components/BottomDock';
import { Header } from './components/Header';
import { InvestingView } from './components/InvestingView';
import { OrderSide } from './components/OrderTicketModal';
import { PortfolioHud } from './components/PortfolioHud';
import { ProfileModal } from './components/ProfileModal';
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
import { auth, authPopupResolver, googleProvider } from './lib/firebase';
import { fetchBatchFundamentals, fetchBatchQuotes, fetchStockQuote } from './services/marketData';
import {
  appendUserTrade,
  clearUserCloudPortfolio,
  createUserProfile,
  deleteUserHolding,
  loadUserHoldings,
  loadUserProfile,
  loadUserTrades,
  saveUserHolding,
  updateUserCashBalance,
  updateUserProfileDetails,
  UserProfile,
} from './services/profileService';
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
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [searching, setSearching] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [marketStatus, setMarketStatus] = useState<MarketStatusInfo>(() => getUSMarketStatus());
  const isOnline = useOnlineStatus();
  const toastTimer = useRef<number | null>(null);
  const holdingsRef = useRef<Holding[]>(holdings);
  const tradesRef = useRef<TradeRecord[]>(trades);
  const cashRef = useRef<number>(cashBalance);
  const profileRef = useRef<UserProfile | null>(profile);
  const quotesRef = useRef<Record<string, StockQuote>>(quotes);
  holdingsRef.current = holdings;
  tradesRef.current = trades;
  cashRef.current = cashBalance;
  profileRef.current = profile;
  quotesRef.current = quotes;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Sync Firebase Auth state & load/initialize user profile, holdings, and trades
  useEffect(() => {
    let active = true;
    void getRedirectResult(auth, authPopupResolver).catch((err) => {
      console.error('Redirect sign-in check failed:', err);
    });

    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      if (!active) return;
      if (!u) {
        setAuthUser(null);
        setProfile(null);
        setAuthLoading(false);
        return;
      }

      setAuthUser(u);
      setAuthLoading(true);
      try {
        const existingProfile = await loadUserProfile(u.uid);
        if (!active) return;

        if (!existingProfile) {
          const created = await createUserProfile(u, cashRef.current);
          if (!active) return;
          setProfile(created);

          // Migrate existing local holdings & recent trades under the new profile
          const localHoldings = holdingsRef.current.filter((h) => h.shares > 0);
          const localTrades = tradesRef.current.slice(0, 50);
          await Promise.all([
            ...localHoldings.map((h) => saveUserHolding(u.uid, h)),
            ...localTrades.map((t) => appendUserTrade(u.uid, t)),
          ]);
          if (localHoldings.length > 0) {
            showToast(`Profile created · Synced ${localHoldings.length} positions`);
          } else {
            showToast('Welcome to XFUND! Profile created');
          }
        } else {
          const [cloudHoldings, cloudTrades] = await Promise.all([
            loadUserHoldings(u.uid),
            loadUserTrades(u.uid),
          ]);
          if (!active) return;
          setProfile(existingProfile);
          setHoldings(cloudHoldings);
          setTrades(cloudTrades);
          setCashBalance(existingProfile.cashBalance);
          if (cloudHoldings.length > 0) {
            setWatchlistSymbols((prev) =>
              Array.from(new Set([...cloudHoldings.map((h) => h.symbol.toUpperCase()), ...prev]))
            );
          }
        }
      } catch (err) {
        console.error('Failed to sync profile from Firestore:', err);
      } finally {
        if (active) setAuthLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [showToast]);

  const handleSignIn = useCallback(async () => {
    await signInWithPopup(auth, googleProvider, authPopupResolver);
  }, []);

  const handleSignInRedirect = useCallback(async () => {
    await signInWithRedirect(auth, googleProvider, authPopupResolver);
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
    showToast('Signed out of XFUND profile');
  }, [showToast]);

  const handleSaveProfileDetails = useCallback(
    async (displayName: string, handle: string) => {
      const uid = authUser?.uid || profileRef.current?.uid;
      if (!uid) return;
      const updated = await updateUserProfileDetails(
        uid,
        displayName,
        handle,
        profileRef.current?.photoURL
      );
      setProfile((prev) =>
        prev ? { ...prev, displayName: updated.displayName, handle: updated.handle } : prev
      );
      showToast('Profile updated');
    },
    [authUser?.uid, showToast]
  );

  const handleSyncNow = useCallback(async () => {
    const uid = authUser?.uid || profileRef.current?.uid;
    if (!uid) return;
    setSyncingCloud(true);
    try {
      const [cloudProfile, cloudHoldings, cloudTrades] = await Promise.all([
        loadUserProfile(uid),
        loadUserHoldings(uid),
        loadUserTrades(uid),
      ]);
      if (cloudProfile) {
        setProfile(cloudProfile);
        setCashBalance(cloudProfile.cashBalance);
      }
      setHoldings(cloudHoldings);
      setTrades(cloudTrades);
      showToast('Profile & holdings synced');
    } catch (err) {
      console.error('Cloud sync failed:', err);
      showToast('Unable to sync right now');
    } finally {
      setSyncingCloud(false);
    }
  }, [authUser?.uid, showToast]);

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
      const record: TradeRecord = {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
        shares: Number(entry.shares.toFixed(6)),
        executionPrice: Number(entry.executionPrice.toFixed(4)),
        totalDollarAmount: Number(entry.totalDollarAmount.toFixed(2)),
        ...(entry.realizedPnL !== undefined
          ? { realizedPnL: Number(entry.realizedPnL.toFixed(2)) }
          : {}),
      };
      setTrades((prev) => [record, ...prev.slice(0, 499)]);
      const uid = profileRef.current?.uid;
      if (uid) {
        appendUserTrade(uid, record).catch((err) =>
          console.error('Failed to mirror trade to Firestore:', err)
        );
      }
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

      const updatedHolding: Holding = {
        symbol: upper,
        name: resolvedName,
        shares,
        avgCost,
        addedAt: prevHolding?.addedAt ?? Date.now(),
      };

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
        return [updatedHolding, ...prev];
      });

      const uid = profileRef.current?.uid;
      if (uid) {
        if (shares <= 0) {
          deleteUserHolding(uid, upper).catch((err) =>
            console.error('Failed to delete holding in Firestore:', err)
          );
        } else {
          saveUserHolding(uid, updatedHolding).catch((err) =>
            console.error('Failed to save holding in Firestore:', err)
          );
        }
      }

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

      const uid = profileRef.current?.uid;

      if (side === 'buy') {
        if (!options?.directBuy) {
          const nextCash = Math.max(0, Number((cashRef.current - totalUsd).toFixed(2)));
          setCashBalance(nextCash);
          if (uid) {
            updateUserCashBalance(uid, nextCash).catch((err) =>
              console.error('Failed to update cash in Firestore:', err)
            );
          }
        }
        const prevShares = Math.max(0, prevHolding?.shares ?? 0);
        const prevCost = prevShares * (prevHolding?.avgCost || price);
        const newShares = prevShares + shares;
        const newAvgCost = newShares > 0 ? (prevCost + totalUsd) / newShares : price;
        const nextHolding: Holding = {
          symbol: upper,
          name: resolvedName,
          shares: Number(newShares.toFixed(6)),
          avgCost: Number(newAvgCost.toFixed(4)),
          addedAt: prevHolding?.addedAt ?? Date.now(),
        };
        setHoldings((prev) => {
          const idx = prev.findIndex((h) => h.symbol === upper);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = nextHolding;
            return copy;
          }
          return [nextHolding, ...prev];
        });
        if (uid) {
          saveUserHolding(uid, nextHolding).catch((err) =>
            console.error('Failed to save holding in Firestore:', err)
          );
        }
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
        const nextCash = Number((cashRef.current + totalUsd).toFixed(2));
        setCashBalance(nextCash);
        if (uid) {
          updateUserCashBalance(uid, nextCash).catch((err) =>
            console.error('Failed to update cash in Firestore:', err)
          );
        }
        const remainingRaw = Math.max(0, (prevHolding?.shares ?? 0) - shares);
        const remainingShares = remainingRaw < 1e-5 ? 0 : Number(remainingRaw.toFixed(6));
        setHoldings((prev) =>
          prev
            .map((h) => (h.symbol === upper ? { ...h, shares: remainingShares } : h))
            .filter((h) => h.shares > 0)
        );
        if (uid) {
          if (remainingShares <= 0) {
            deleteUserHolding(uid, upper).catch((err) =>
              console.error('Failed to delete sold-out holding in Firestore:', err)
            );
          } else if (prevHolding) {
            saveUserHolding(uid, { ...prevHolding, shares: remainingShares }).catch((err) =>
              console.error('Failed to update holding after sell in Firestore:', err)
            );
          }
        }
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
      const uid = profileRef.current?.uid;
      if (uid) {
        deleteUserHolding(uid, upper).catch((err) =>
          console.error('Failed to remove holding from Firestore:', err)
        );
      }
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
        const nextHolding: Holding = {
          symbol: upper,
          name: resolvedName,
          shares,
          avgCost: avgCost ?? (prevHolding?.avgCost || q.price),
          addedAt: prevHolding?.addedAt ?? Date.now(),
        };
        setHoldings((prev) => {
          const existing = prev.find((h) => h.symbol === upper);
          if (existing) {
            return prev.map((h) => (h.symbol === upper ? nextHolding : h));
          }
          return [nextHolding, ...prev];
        });
        const uid = profileRef.current?.uid;
        if (uid) {
          saveUserHolding(uid, nextHolding).catch((err) =>
            console.error('Failed to save added holding to Firestore:', err)
          );
        }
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
    const uid = profileRef.current?.uid;
    const prevHoldings = holdingsRef.current;
    const prevTrades = tradesRef.current;
    setHoldings([]);
    setCashBalance(DEFAULT_CASH);
    setTrades([]);
    setWatchlistSymbols([...STARTER_SYMBOLS]);
    localStorage.setItem(HOLDINGS_STORAGE_KEY, JSON.stringify([]));
    localStorage.setItem(CASH_STORAGE_KEY, DEFAULT_CASH.toFixed(2));
    localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify([...STARTER_SYMBOLS]));
    localStorage.removeItem(TRADES_STORAGE_KEY);
    localStorage.removeItem(LEGACY_TRADES_STORAGE_KEY);
    if (uid) {
      clearUserCloudPortfolio(uid, prevHoldings, prevTrades).catch((err) =>
        console.error('Failed to clear cloud portfolio:', err)
      );
    }
    showToast('Portfolio cleared to $0.00');
  }, [showToast]);

  const handleResetCash = useCallback(() => {
    setCashBalance(DEFAULT_CASH);
    const uid = profileRef.current?.uid;
    if (uid) {
      updateUserCashBalance(uid, DEFAULT_CASH).catch((err) =>
        console.error('Failed to reset cash in Firestore:', err)
      );
    }
    showToast('Buying power reset to $0.00');
  }, [showToast]);

  const handleEditCash = useCallback(
    (val: number) => {
      setCashBalance(val);
      const uid = profileRef.current?.uid;
      if (uid) {
        updateUserCashBalance(uid, val).catch((err) =>
          console.error('Failed to update cash in Firestore:', err)
        );
      }
      showToast(`Buying power set to ${formatCurrency(val)}`);
    },
    [showToast]
  );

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
        profile={profile}
        onRefresh={() => {
          refreshQuotes(timeframe, true);
          showToast('Refreshing live quotes...');
        }}
        onLogoClick={() => setActiveTab('portfolio')}
        onOpenProfile={() => setShowProfileModal(true)}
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
              onEditCash={handleEditCash}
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
            onEditCash={handleEditCash}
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

      {showProfileModal && (
        <ProfileModal
          profile={profile}
          authLoading={authLoading}
          syncingCloud={syncingCloud}
          holdings={holdings}
          quotes={quotes}
          cashBalance={cashBalance}
          tradeCount={trades.length}
          onClose={() => setShowProfileModal(false)}
          onSignIn={handleSignIn}
          onSignInRedirect={handleSignInRedirect}
          onSignOut={handleSignOut}
          onSaveProfile={handleSaveProfileDetails}
          onSyncNow={handleSyncNow}
          onSelectSymbol={setSelectedSymbol}
          onOpenAdd={() => setShowAddModal(true)}
        />
      )}
    </div>
  );
}
