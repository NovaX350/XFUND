import { Holding, StockQuote, Timeframe } from '../types';

export const STARTER_SYMBOLS = [
  'NVDA',
  'AAPL',
  'TSLA',
  'RKLB',
  'PLTR',
  'SCHB',
  'SPY',
  'JBLU',
  'SONY',
] as const;

export const KNOWN_COMPANIES: Record<string, string> = {
  NVDA: 'NVIDIA Corporation',
  RKLB: 'Rocket Lab Corporation',
  TSLA: 'Tesla, Inc.',
  AAPL: 'Apple Inc.',
  PLTR: 'Palantir Technologies Inc.',
  SCHB: 'Schwab U.S. Broad Market ETF',
  SPY: 'SPDR S&P 500 ETF Trust',
  JBLU: 'JetBlue Airways Corporation',
  MSFT: 'Microsoft Corporation',
  AMZN: 'Amazon.com, Inc.',
  GOOGL: 'Alphabet Inc.',
  GOOG: 'Alphabet Inc.',
  META: 'Meta Platforms, Inc.',
  AMD: 'Advanced Micro Devices, Inc.',
  AVGO: 'Broadcom Inc.',
  NFLX: 'Netflix, Inc.',
  ASTS: 'AST SpaceMobile, Inc.',
  LUNR: 'Intuitive Machines, Inc.',
  SPCE: 'Virgin Galactic Holdings',
  LMT: 'Lockheed Martin Corporation',
  NOC: 'Northrop Grumman Corporation',
  RTX: 'RTX Corporation',
  BA: 'The Boeing Company',
  VOO: 'Vanguard S&P 500 ETF',
  VTI: 'Vanguard Total Stock Market ETF',
  QQQ: 'Invesco QQQ Trust',
  SOXX: 'iShares Semiconductor ETF',
  COIN: 'Coinbase Global, Inc.',
  HOOD: 'Robinhood Markets, Inc.',
  SOFI: 'SoFi Technologies, Inc.',
  ARM: 'Arm Holdings plc',
  SMCI: 'Super Micro Computer, Inc.',
  INTC: 'Intel Corporation',
  MU: 'Micron Technology, Inc.',
  DIS: 'The Walt Disney Company',
  COST: 'Costco Wholesale Corporation',
  UBER: 'Uber Technologies, Inc.',
  SONY: 'Sony Group Corporation',
  SPCX: 'Space Exploration Technologies',
  DIA: 'SPDR Dow Jones Industrial Avg ETF',
};

export const BENCHMARK_INDICES: Array<{ symbol: string; label: string; shortLabel: string }> = [
  { symbol: 'SPY', label: 'S&P 500', shortLabel: 'S&P 500' },
  { symbol: 'QQQ', label: 'NASDAQ 100', shortLabel: 'NASDAQ 100' },
  { symbol: 'DIA', label: 'Dow Jones', shortLabel: 'DOW JONES' },
];

export type DiscoverySector =
  | 'All'
  | 'Space & Aerospace'
  | 'AI & Tech'
  | 'Index ETFs'
  | 'Aviation & Consumer';

export const DISCOVERY_SECTORS: Array<{ id: DiscoverySector; symbols: string[] }> = [
  {
    id: 'Space & Aerospace',
    symbols: ['RKLB', 'ASTS', 'LUNR', 'SPCX', 'SPCE', 'LMT'],
  },
  {
    id: 'AI & Tech',
    symbols: ['NVDA', 'PLTR', 'AAPL', 'TSLA', 'MSFT', 'AMD'],
  },
  {
    id: 'Index ETFs',
    symbols: ['SCHB', 'VOO', 'SPY', 'QQQ', 'DIA', 'VTI'],
  },
  {
    id: 'Aviation & Consumer',
    symbols: ['JBLU', 'SONY', 'DIS', 'UBER', 'COST', 'BA'],
  },
];

export const ALL_DISCOVERY_SYMBOLS: string[] = Array.from(
  new Set(DISCOVERY_SECTORS.flatMap((s) => s.symbols))
);

// Users start with zero pre-filled holdings ($0.00 portfolio value)
// until they add or buy the shares they own.
export const STARTER_HOLDINGS: Holding[] = [];

export const TIMEFRAME_CONFIG: Record<
  Timeframe,
  { range: string; interval: string; label: string; pointsFallback: number; stepMs: number }
> = {
  '1D': { range: '1d', interval: '1m', label: '1D', pointsFallback: 36, stepMs: 10 * 60 * 1000 },
  '1W': { range: '5d', interval: '15m', label: '1W', pointsFallback: 40, stepMs: 3 * 60 * 60 * 1000 },
  '1M': { range: '1mo', interval: '1d', label: '1M', pointsFallback: 24, stepMs: 24 * 60 * 60 * 1000 },
  '1Y': { range: '1y', interval: '1wk', label: '1Y', pointsFallback: 52, stepMs: 7 * 24 * 60 * 60 * 1000 },
  ALL: { range: '5y', interval: '1mo', label: 'ALL', pointsFallback: 60, stepMs: 30 * 24 * 60 * 60 * 1000 },
};

export const TIMEFRAMES: Timeframe[] = ['1D', '1W', '1M', '1Y', 'ALL'];

// Resolve user search input (either ticker symbol or partial company name)
export function resolveTickerInput(input: string): string {
  const cleaned = input.trim().toUpperCase();
  if (!cleaned) return '';
  if (KNOWN_COMPANIES[cleaned]) return cleaned;

  // Match company name substring if user typed e.g. "Rocket Lab" or "Nvidia"
  const match = Object.entries(KNOWN_COMPANIES).find(([, name]) =>
    name.toUpperCase().includes(cleaned)
  );
  if (match) return match[0];

  // Fallback to sanitized symbol string
  return cleaned.replace(/[^A-Z0-9.\-^=]/g, '').slice(0, 12);
}

// Deterministic pseudo-random series generator strictly used as last-resort
// fallback when upstream market feeds are blocked by sandbox egress / offline.
function seededNoise(seed: string, index: number): number {
  let h = 2166136261;
  const s = `${seed}:${index}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000 - 0.5;
}

const REFERENCE_PRICES: Record<
  string,
  {
    price: number;
    prevClose: number;
    high52: number;
    low52: number;
    marketCap?: number;
    enterpriseValue?: number;
    aum?: number;
    isFund?: boolean;
    volume: number;
  }
> = {
  NVDA: { price: 141.83, prevClose: 140.81, high52: 158.0, low52: 95.0, marketCap: 3.4039e12, enterpriseValue: 3.3449e12, volume: 192_400_000 },
  RKLB: { price: 56.44, prevClose: 57.4, high52: 64.2, low52: 14.5, marketCap: 3.8068e10, enterpriseValue: 3.358e10, volume: 18_700_000 },
  TSLA: { price: 393.52, prevClose: 394.02, high52: 488.54, low52: 214.0, marketCap: 1.5555e12, enterpriseValue: 1.5266e12, volume: 78_200_000 },
  AAPL: { price: 345.67, prevClose: 342.43, high52: 360.0, low52: 224.0, marketCap: 5.0233e12, enterpriseValue: 5.0524e12, volume: 41_900_000 },
  PLTR: { price: 208.16, prevClose: 207.83, high52: 224.0, low52: 62.0, marketCap: 5.0156e11, enterpriseValue: 4.9133e11, volume: 63_400_000 },
  SCHB: { price: 28.5, prevClose: 28.29, high52: 29.8, low52: 22.1, aum: 4.4282e10, isFund: true, volume: 8_100_000 },
  SPY: { price: 740.23, prevClose: 734.44, high52: 752.0, low52: 580.0, aum: 7.8457e11, isFund: true, volume: 52_600_000 },
  JBLU: { price: 3.5, prevClose: 3.44, high52: 7.4, low52: 2.9, marketCap: 1.3207e9, enterpriseValue: 9.1487e9, volume: 14_300_000 },
  SONY: { price: 26.56, prevClose: 26.38, high52: 29.5, low52: 18.2, marketCap: 1.5589e11, enterpriseValue: 1.5926e11, volume: 7_400_000 },
  SPCX: { price: 155.15, prevClose: 154.91, high52: 172.0, low52: 118.0, marketCap: 2.1071e12, enterpriseValue: 2.0559e12, volume: 22_400_000 },
  QQQ: { price: 680.84, prevClose: 677.26, high52: 695.0, low52: 472.0, aum: 4.7608e11, isFund: true, volume: 36_800_000 },
  DIA: { price: 504.53, prevClose: 500.17, high52: 515.0, low52: 392.0, aum: 4.5077e10, isFund: true, volume: 4_100_000 },
};

export function buildFallbackSeries(
  symbol: string,
  endPrice: number,
  timeframe: Timeframe,
  startAnchor?: number
) {
  const cfg = TIMEFRAME_CONFIG[timeframe];
  const count = cfg.pointsFallback;
  const now = Date.now();
  const volatility =
    timeframe === '1D'
      ? 0.008
      : timeframe === '1W'
      ? 0.018
      : timeframe === '1M'
      ? 0.035
      : timeframe === '1Y'
      ? 0.07
      : 0.11;

  const anchorRatio =
    timeframe === '1D'
      ? startAnchor
        ? startAnchor / endPrice
        : 0.992
      : timeframe === '1W'
      ? 0.972
      : timeframe === '1M'
      ? 0.94
      : timeframe === '1Y'
      ? 0.72
      : 0.42;

  const startPrice = startAnchor && timeframe === '1D' ? startAnchor : endPrice * anchorRatio;
  const pts: { time: number; price: number }[] = [];

  for (let i = 0; i < count; i++) {
    const progress = i / (count - 1);
    const linear = startPrice + (endPrice - startPrice) * progress;
    const wave =
      Math.sin(progress * Math.PI * (timeframe === '1D' ? 2.5 : 3.2) + symbol.charCodeAt(0)) *
      volatility *
      0.35 *
      endPrice;
    const jitter = seededNoise(`${symbol}-${timeframe}`, i) * volatility * endPrice * (1 - progress * 0.4);
    const price =
      i === count - 1
        ? endPrice
        : i === 0 && timeframe === '1D' && startAnchor
        ? startAnchor
        : Math.max(0.5, Number((linear + (wave + jitter) * Math.sin(progress * Math.PI)).toFixed(2)));
    pts.push({
      time: now - (count - 1 - i) * cfg.stepMs,
      price,
    });
  }
  return pts;
}

export function buildFallbackQuote(symbol: string, timeframe: Timeframe = '1D'): StockQuote {
  const upper = symbol.toUpperCase();
  const ref = REFERENCE_PRICES[upper];
  const basePrice =
    ref?.price ?? Number((45 + Math.abs(seededNoise(upper, 1)) * 260).toFixed(2));
  const prevClose =
    ref?.prevClose ?? Number((basePrice * (1 - seededNoise(upper, 2) * 0.04)).toFixed(2));
  const dayChange = Number((basePrice - prevClose).toFixed(2));
  const dayChangePercent = prevClose ? Number(((dayChange / prevClose) * 100).toFixed(2)) : 0;
  const dayLow = Number((Math.min(basePrice, prevClose) * 0.986).toFixed(2));
  const dayHigh = Number((Math.max(basePrice, prevClose) * 1.014).toFixed(2));
  const series = buildFallbackSeries(upper, basePrice, timeframe, prevClose);
  const sparkSeries = buildFallbackSeries(upper, basePrice, '1D', prevClose).map((p) => p.price);

  return {
    symbol: upper,
    name: KNOWN_COMPANIES[upper] || `${upper} Equity`,
    currency: 'USD',
    price: basePrice,
    previousClose: prevClose,
    dayChange,
    dayChangePercent,
    dayHigh,
    dayLow,
    fiftyTwoWeekHigh: ref?.high52 ?? Number((basePrice * 1.28).toFixed(2)),
    fiftyTwoWeekLow: ref?.low52 ?? Number((basePrice * 0.61).toFixed(2)),
    volume: ref?.volume,
    marketCap: ref?.marketCap,
    enterpriseValue: ref?.enterpriseValue,
    aum: ref?.aum,
    isFund: ref?.isFund,
    chartPoints: {
      [timeframe]: series,
    },
    sparkline: sparkSeries,
    source: 'reference',
    updatedAt: Date.now(),
  };
}
