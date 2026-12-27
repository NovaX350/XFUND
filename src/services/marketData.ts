import {
  buildFallbackQuote,
  buildFallbackSeries,
  KNOWN_COMPANIES,
  TIMEFRAME_CONFIG,
} from '../data/defaults';
import {
  ChartPoint,
  Holding,
  QuoteSource,
  StockQuote,
  Timeframe,
  YahooChartResponse,
} from '../types';

const CACHE_STORAGE_KEY = 'xfund_quote_cache_v1';
const FUNDAMENTALS_STORAGE_KEY = 'xfund_fundamentals_v1';
const CACHE_TTL_MS = 8_000;
const FUNDAMENTALS_TTL_MS = 5 * 60_000;

export interface FundamentalData {
  marketCap?: number;
  enterpriseValue?: number;
  aum?: number;
  sharesOutstanding?: number;
  isFund: boolean;
}

interface CachedEntry {
  quote: StockQuote;
  fetchedAt: Record<string, number>;
}

const memoryCache = new Map<string, CachedEntry>();
const fundamentalsCache = new Map<string, { data: FundamentalData; fetchedAt: number }>();

function loadFundamentalsCache(): void {
  if (typeof window === 'undefined' || fundamentalsCache.size > 0) return;
  try {
    const raw = localStorage.getItem(FUNDAMENTALS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, { data: FundamentalData; fetchedAt: number }>;
    for (const [sym, entry] of Object.entries(parsed)) {
      if (entry?.data) fundamentalsCache.set(sym, entry);
    }
  } catch {
    // Ignore malformed cache
  }
}

function persistFundamentalsCache(): void {
  if (typeof window === 'undefined') return;
  try {
    const out: Record<string, { data: FundamentalData; fetchedAt: number }> = {};
    for (const [sym, entry] of fundamentalsCache.entries()) {
      out[sym] = entry;
    }
    localStorage.setItem(FUNDAMENTALS_STORAGE_KEY, JSON.stringify(out));
  } catch {
    // Ignore quota errors
  }
}

function loadPersistedCache(): void {
  if (typeof window === 'undefined' || memoryCache.size > 0) return;
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, StockQuote>;
    for (const [sym, q] of Object.entries(parsed)) {
      if (q && typeof q.price === 'number') {
        memoryCache.set(sym, { quote: { ...q, source: 'cached' }, fetchedAt: {} });
      }
    }
  } catch {
    // Ignore malformed cache
  }
}

function persistCache(): void {
  if (typeof window === 'undefined') return;
  try {
    const out: Record<string, StockQuote> = {};
    for (const [sym, entry] of memoryCache.entries()) {
      out[sym] = entry.quote;
    }
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(out));
  } catch {
    // Ignore storage quota errors
  }
}

function parseYahooResponse(
  rawSymbol: string,
  payload: YahooChartResponse,
  timeframe: Timeframe,
  source: QuoteSource
): StockQuote | null {
  const result = payload?.chart?.result?.[0];
  if (!result || !result.meta) return null;

  const meta = result.meta;
  const symbol = (meta.symbol || rawSymbol).toUpperCase();
  const timestamps = result.timestamp || [];
  const closes = result.indicators?.quote?.[0]?.close || [];
  const highs = result.indicators?.quote?.[0]?.high || [];
  const lows = result.indicators?.quote?.[0]?.low || [];

  const points: ChartPoint[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const close = closes[i];
    const ts = timestamps[i];
    if (typeof close === 'number' && Number.isFinite(close) && typeof ts === 'number') {
      points.push({ time: ts * 1000, price: Number(close.toFixed(4)) });
    }
  }

  const lastPointPrice = points.length > 0 ? points[points.length - 1].price : undefined;
  const price =
    typeof meta.regularMarketPrice === 'number' && Number.isFinite(meta.regularMarketPrice)
      ? meta.regularMarketPrice
      : lastPointPrice;

  if (typeof price !== 'number' || !Number.isFinite(price)) return null;

  // Previous close for day change
  const prevClose =
    typeof meta.chartPreviousClose === 'number' && meta.chartPreviousClose > 0 && timeframe === '1D'
      ? meta.chartPreviousClose
      : typeof meta.previousClose === 'number' && meta.previousClose > 0
      ? meta.previousClose
      : points.length > 0
      ? points[0].price
      : price;

  const dayChange = price - prevClose;
  const dayChangePercent = prevClose > 0 ? (dayChange / prevClose) * 100 : 0;

  const validHighs = highs.filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  const validLows = lows.filter((n): n is number => typeof n === 'number' && Number.isFinite(n));

  const dayHigh =
    typeof meta.regularMarketDayHigh === 'number' && meta.regularMarketDayHigh > 0
      ? meta.regularMarketDayHigh
      : validHighs.length > 0
      ? Math.max(...validHighs, price)
      : price * 1.01;

  const dayLow =
    typeof meta.regularMarketDayLow === 'number' && meta.regularMarketDayLow > 0
      ? meta.regularMarketDayLow
      : validLows.length > 0
      ? Math.min(...validLows, price)
      : price * 0.99;

  const fiftyTwoWeekHigh =
    typeof meta.fiftyTwoWeekHigh === 'number' && meta.fiftyTwoWeekHigh > 0
      ? meta.fiftyTwoWeekHigh
      : Math.max(dayHigh, price * 1.15);

  const fiftyTwoWeekLow =
    typeof meta.fiftyTwoWeekLow === 'number' && meta.fiftyTwoWeekLow > 0
      ? meta.fiftyTwoWeekLow
      : Math.min(dayLow, price * 0.72);

  // Merge with existing cached entry so other timeframes stay intact
  const existing = memoryCache.get(symbol)?.quote;
  const mergedCharts: Partial<Record<Timeframe, ChartPoint[]>> = {
    ...(existing?.chartPoints || {}),
    [timeframe]: points.length >= 2 ? points : buildFallbackSeries(symbol, price, timeframe, prevClose),
  };

  // Sample clean sparkline (max 28 points)
  const sparkSource =
    timeframe === '1D' && points.length >= 2
      ? points.map((p) => p.price)
      : existing?.sparkline && existing.sparkline.length >= 2
      ? existing.sparkline
      : points.map((p) => p.price);

  const sparkline = downsample(sparkSource, 28);

  const fund = fundamentalsCache.get(symbol)?.data;
  return {
    symbol,
    name: meta.longName || meta.shortName || KNOWN_COMPANIES[symbol] || existing?.name || symbol,
    exchange: meta.fullExchangeName || meta.exchangeName || existing?.exchange,
    currency: meta.currency || 'USD',
    price,
    previousClose: prevClose,
    dayChange,
    dayChangePercent,
    dayHigh,
    dayLow,
    fiftyTwoWeekHigh,
    fiftyTwoWeekLow,
    volume: typeof meta.regularMarketVolume === 'number' ? meta.regularMarketVolume : existing?.volume,
    marketCap:
      typeof meta.marketCap === 'number'
        ? meta.marketCap
        : fund?.marketCap ?? existing?.marketCap,
    enterpriseValue: fund?.enterpriseValue ?? existing?.enterpriseValue,
    aum: fund?.aum ?? existing?.aum,
    sharesOutstanding: fund?.sharesOutstanding ?? existing?.sharesOutstanding,
    isFund: fund?.isFund ?? existing?.isFund,
    chartPoints: mergedCharts,
    sparkline: sparkline.length >= 2 ? sparkline : [prevClose, price],
    source,
    updatedAt: Date.now(),
  };
}

function downsample(values: number[], maxCount: number): number[] {
  if (values.length <= maxCount) return values;
  const step = (values.length - 1) / (maxCount - 1);
  const out: number[] = [];
  for (let i = 0; i < maxCount; i++) {
    out.push(values[Math.round(i * step)]);
  }
  return out;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 6500): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchStockQuote(
  rawSymbol: string,
  timeframe: Timeframe = '1D',
  force = false
): Promise<StockQuote> {
  loadPersistedCache();
  const symbol = rawSymbol.trim().toUpperCase();
  const cfg = TIMEFRAME_CONFIG[timeframe];
  const cached = memoryCache.get(symbol);

  if (
    !force &&
    cached &&
    cached.quote.chartPoints[timeframe] &&
    cached.fetchedAt[timeframe] &&
    Date.now() - cached.fetchedAt[timeframe] < CACHE_TTL_MS
  ) {
    return cached.quote;
  }

  // 1) Primary: Vercel serverless / local Express proxy route (/api/quote)
  try {
    const res = await fetchJsonWithTimeout(
      `/api/quote?symbol=${encodeURIComponent(symbol)}&range=${encodeURIComponent(
        cfg.range
      )}&interval=${encodeURIComponent(cfg.interval)}`,
      6500
    );
    if (res.ok) {
      const json = (await res.json()) as YahooChartResponse;
      const parsed = parseYahooResponse(symbol, json, timeframe, 'live');
      if (parsed) {
        memoryCache.set(symbol, {
          quote: parsed,
          fetchedAt: { ...(cached?.fetchedAt || {}), [timeframe]: Date.now() },
        });
        persistCache();
        return parsed;
      }
    }
  } catch {
    // Fall through to CORS proxy fallback
  }

  // 2) Secondary: Client-side CORS-proxy fallback for pure static local previews
  const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?interval=${encodeURIComponent(cfg.interval)}&range=${encodeURIComponent(cfg.range)}`;

  const corsProxies = [
    `https://corsproxy.io/?url=${encodeURIComponent(yahooUrl)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(yahooUrl)}`,
  ];

  for (const proxyUrl of corsProxies) {
    try {
      const res = await fetchJsonWithTimeout(proxyUrl, 6000);
      if (res.ok) {
        const json = (await res.json()) as YahooChartResponse;
        const parsed = parseYahooResponse(symbol, json, timeframe, 'proxy');
        if (parsed) {
          memoryCache.set(symbol, {
            quote: parsed,
            fetchedAt: { ...(cached?.fetchedAt || {}), [timeframe]: Date.now() },
          });
          persistCache();
          return parsed;
        }
      }
    } catch {
      // Try next proxy
    }
  }

  // 3) Tertiary: Cached quote (enriched with fallback timeframe curve if missing)
  if (cached) {
    const chartPoints = cached.quote.chartPoints[timeframe]
      ? cached.quote.chartPoints
      : {
          ...cached.quote.chartPoints,
          [timeframe]: buildFallbackSeries(
            symbol,
            cached.quote.price,
            timeframe,
            cached.quote.previousClose
          ),
        };
    return {
      ...cached.quote,
      chartPoints,
      source: cached.quote.source === 'reference' ? 'reference' : 'cached',
    };
  }

  // 4) Last resort: Deterministic reference snapshot (transparently labeled)
  const fallback = buildFallbackQuote(symbol, timeframe);
  memoryCache.set(symbol, {
    quote: fallback,
    fetchedAt: { [timeframe]: Date.now() },
  });
  return fallback;
}

export async function fetchBatchFundamentals(
  symbols: string[],
  force = false
): Promise<Record<string, FundamentalData>> {
  loadFundamentalsCache();
  const unique = Array.from(new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean)));
  const out: Record<string, FundamentalData> = {};
  const toFetch: string[] = [];

  for (const sym of unique) {
    const cached = fundamentalsCache.get(sym);
    if (!force && cached && Date.now() - cached.fetchedAt < FUNDAMENTALS_TTL_MS) {
      out[sym] = cached.data;
    } else {
      toFetch.push(sym);
      if (cached) out[sym] = cached.data;
    }
  }

  if (toFetch.length === 0) return out;

  // Fetch in chunks of 45 symbols per request
  for (let i = 0; i < toFetch.length; i += 45) {
    const chunk = toFetch.slice(i, i + 45);
    try {
      const res = await fetchJsonWithTimeout(
        `/api/fundamentals?symbols=${encodeURIComponent(chunk.join(','))}`,
        8000
      );
      if (res.ok) {
        const json = (await res.json()) as { data?: Record<string, FundamentalData> };
        const entries = json.data || {};
        const now = Date.now();
        for (const [sym, data] of Object.entries(entries)) {
          const upper = sym.toUpperCase();
          fundamentalsCache.set(upper, { data, fetchedAt: now });
          out[upper] = data;
          const mem = memoryCache.get(upper);
          if (mem) {
            mem.quote = {
              ...mem.quote,
              marketCap: data.marketCap ?? mem.quote.marketCap,
              enterpriseValue: data.enterpriseValue ?? mem.quote.enterpriseValue,
              aum: data.aum ?? mem.quote.aum,
              sharesOutstanding: data.sharesOutstanding ?? mem.quote.sharesOutstanding,
              isFund: data.isFund,
            };
          }
        }
        persistFundamentalsCache();
      }
    } catch {
      // Keep cached/fallback valuations intact
    }
  }

  return out;
}

export async function fetchBatchQuotes(
  symbols: string[],
  timeframe: Timeframe = '1D',
  force = false
): Promise<Record<string, StockQuote>> {
  loadFundamentalsCache();
  const unique = Array.from(new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean)));
  const [results, fundamentals] = await Promise.all([
    Promise.all(unique.map((sym) => fetchStockQuote(sym, timeframe, force))),
    fetchBatchFundamentals(unique, false),
  ]);
  const map: Record<string, StockQuote> = {};
  for (const q of results) {
    const f = fundamentals[q.symbol];
    map[q.symbol] = f
      ? {
          ...q,
          marketCap: f.marketCap ?? q.marketCap,
          enterpriseValue: f.enterpriseValue ?? q.enterpriseValue,
          aum: f.aum ?? q.aum,
          sharesOutstanding: f.sharesOutstanding ?? q.sharesOutstanding,
          isFund: f.isFund,
        }
      : q;
  }
  return map;
}

export function buildPortfolioSeries(
  holdings: Holding[],
  quotes: Record<string, StockQuote>,
  timeframe: Timeframe
): { points: ChartPoint[]; totalValue: number; periodStartValue: number; periodChange: number; periodChangePct: number } {
  const active = holdings.filter((h) => h.shares > 0);
  if (active.length === 0) {
    return {
      points: [],
      totalValue: 0,
      periodStartValue: 0,
      periodChange: 0,
      periodChangePct: 0,
    };
  }

  const totalValue = active.reduce((sum, h) => {
    const price = quotes[h.symbol]?.price ?? h.avgCost ?? 0;
    return sum + h.shares * price;
  }, 0);

  // Use normalized bucket resampling across all active holdings so timestamps align cleanly
  const sampleCount = 40;
  const seriesData = active.map((h) => {
    const q = quotes[h.symbol];
    const raw =
      q?.chartPoints[timeframe] && (q.chartPoints[timeframe]?.length ?? 0) >= 2
        ? q.chartPoints[timeframe]!
        : buildFallbackSeries(h.symbol, q?.price ?? h.avgCost, timeframe, q?.previousClose);
    return { shares: h.shares, raw };
  });

  // Reference timeline from the series with the most points
  const refSeries = seriesData.reduce((longest, curr) =>
    curr.raw.length > longest.raw.length ? curr : longest
  ).raw;

  const points: ChartPoint[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const frac = i / (sampleCount - 1);
    const refIdx = Math.round(frac * (refSeries.length - 1));
    const time = refSeries[refIdx]?.time ?? Date.now();
    let val = 0;
    for (const item of seriesData) {
      const idx = Math.round(frac * (item.raw.length - 1));
      const p = item.raw[idx]?.price ?? item.raw[item.raw.length - 1]?.price ?? 0;
      val += item.shares * p;
    }
    points.push({ time, price: i === sampleCount - 1 ? totalValue : val });
  }

  // For 1D, anchor baseline to weighted previousClose so change matches sum of daily P&L
  const periodStartValue =
    timeframe === '1D'
      ? active.reduce((sum, h) => {
          const prev = quotes[h.symbol]?.previousClose ?? quotes[h.symbol]?.price ?? h.avgCost;
          return sum + h.shares * prev;
        }, 0)
      : points[0]?.price ?? totalValue;

  const periodChange = totalValue - periodStartValue;
  const periodChangePct = periodStartValue > 0 ? (periodChange / periodStartValue) * 100 : 0;

  return {
    points,
    totalValue,
    periodStartValue,
    periodChange,
    periodChangePct,
  };
}
