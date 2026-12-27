export type Timeframe = '1D' | '1W' | '1M' | '1Y' | 'ALL';

export type TabId = 'portfolio' | 'watchlist' | 'investing' | 'tradelog' | 'calculator' | 'about';

export type QuoteSource = 'live' | 'proxy' | 'cached' | 'reference';

export type MarketSession = 'open' | 'pre' | 'after' | 'closed';

export interface MarketStatusInfo {
  session: MarketSession;
  label: string;
  shortLabel: string;
  countdown: string;
  nextOpenText: string;
  isLivePolling: boolean;
}

export interface ChartPoint {
  time: number; // Unix timestamp in ms
  price: number;
}

export interface StockQuote {
  symbol: string;
  name: string;
  exchange?: string;
  currency: string;
  price: number;
  previousClose: number;
  dayChange: number;
  dayChangePercent: number;
  dayHigh: number;
  dayLow: number;
  fiftyTwoWeekHigh: number;
  fiftyTwoWeekLow: number;
  volume?: number;
  marketCap?: number;
  enterpriseValue?: number;
  aum?: number;
  sharesOutstanding?: number;
  isFund?: boolean;
  chartPoints: Partial<Record<Timeframe, ChartPoint[]>>;
  sparkline: number[];
  source: QuoteSource;
  updatedAt: number;
}

export interface Holding {
  symbol: string;
  name: string;
  shares: number;
  avgCost: number;
  addedAt: number;
}

export interface TradeRecord {
  id: string;
  timestamp: number; // Unix ms
  side: 'BUY' | 'SELL';
  symbol: string;
  companyName: string;
  shares: number; // stored up to 5-6 decimal places
  executionPrice: number;
  totalDollarAmount: number;
  realizedPnL?: number;
}

export interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: {
        symbol?: string;
        shortName?: string;
        longName?: string;
        exchangeName?: string;
        fullExchangeName?: string;
        currency?: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketDayHigh?: number;
        regularMarketDayLow?: number;
        fiftyTwoWeekHigh?: number;
        fiftyTwoWeekLow?: number;
        regularMarketVolume?: number;
        marketCap?: number;
        regularMarketTime?: number;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          close?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          open?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
    error?: {
      code?: string;
      description?: string;
    } | null;
  };
}
