// Vercel Serverless Function: /api/fundamentals
// Fetches live Market Cap, Enterprise Value (Company Value), Shares Outstanding, and ETF AUM
// in one batched zero-key request via TradingView public scanner endpoint.

const SYMBOL_REGEX = /^[A-Z0-9.\-]{1,12}$/;
const EXCHANGE_PRIORITY: Record<string, number> = {
  NASDAQ: 1,
  NYSE: 2,
  AMEX: 3,
  ARCA: 4,
  BATS: 5,
  OTC: 6,
};

interface VercelRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

export interface FundamentalEntry {
  marketCap?: number;
  enterpriseValue?: number;
  aum?: number;
  sharesOutstanding?: number;
  isFund: boolean;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const rawSymbols = Array.isArray(req.query.symbols) ? req.query.symbols[0] : req.query.symbols;
  const symbols = Array.from(
    new Set(
      (rawSymbols || '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => SYMBOL_REGEX.test(s))
    )
  ).slice(0, 60);

  if (symbols.length === 0) {
    res.status(400).json({ error: 'Provide one or more valid ticker symbols.' });
    return;
  }

  try {
    const upstream = await fetch('https://scanner.tradingview.com/america/scan', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent':
          'Mozilla/5.0 (compatible; XFUND-Telemetry/2.0; +https://novaai-jade-xi.vercel.app)',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        filter: [{ left: 'name', operation: 'in_range', right: symbols }],
        columns: [
          'name',
          'exchange',
          'market_cap_basic',
          'enterprise_value_current',
          'aum',
          'total_shares_outstanding_fundamental',
          'type',
        ],
        range: [0, Math.max(symbols.length * 3, 60)],
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!upstream.ok) {
      res.status(upstream.status).json({
        error: `Upstream fundamentals service returned ${upstream.status}`,
      });
      return;
    }

    const payload = (await upstream.json()) as {
      data?: Array<{
        d?: Array<string | number | null>;
      }>;
    };

    const bestPriority: Record<string, number> = {};
    const data: Record<string, FundamentalEntry> = {};

    for (const row of payload.data || []) {
      const d = row.d;
      if (!Array.isArray(d)) continue;
      const sym = typeof d[0] === 'string' ? d[0].toUpperCase() : '';
      if (!sym || !symbols.includes(sym)) continue;
      const exchange = typeof d[1] === 'string' ? d[1].toUpperCase() : '';
      const priority = EXCHANGE_PRIORITY[exchange] ?? 99;
      if (bestPriority[sym] !== undefined && priority >= bestPriority[sym]) {
        continue;
      }

      const marketCap = typeof d[2] === 'number' && Number.isFinite(d[2]) && d[2] > 0 ? d[2] : undefined;
      const enterpriseValue =
        typeof d[3] === 'number' && Number.isFinite(d[3]) && d[3] > 0 ? d[3] : undefined;
      const aum = typeof d[4] === 'number' && Number.isFinite(d[4]) && d[4] > 0 ? d[4] : undefined;
      const sharesOutstanding =
        typeof d[5] === 'number' && Number.isFinite(d[5]) && d[5] > 0 ? d[5] : undefined;
      const assetType = typeof d[6] === 'string' ? d[6].toLowerCase() : '';
      const isFund = assetType === 'fund' || (!marketCap && !!aum);

      if (marketCap || enterpriseValue || aum || sharesOutstanding) {
        bestPriority[sym] = priority;
        data[sym] = {
          marketCap,
          enterpriseValue,
          aum,
          sharesOutstanding,
          isFund,
        };
      }
    }

    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.status(200).json({ data });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach fundamentals upstream';
    res.status(502).json({ error: message });
  }
}
