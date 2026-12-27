// Vercel Serverless Function: /api/quote
// Fetches live price, extended hours, intraday (1m/5m), and historical telemetry from Yahoo Finance (Zero API Keys)

const ALLOWED_RANGES = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', 'max']);
const ALLOWED_INTERVALS = new Set([
  '1m',
  '2m',
  '5m',
  '15m',
  '30m',
  '60m',
  '90m',
  '1h',
  '1d',
  '5d',
  '1wk',
  '1mo',
  '3mo',
]);
const SYMBOL_REGEX = /^[A-Z0-9.\-^=]{1,15}$/;

const RANGE_TO_DEFAULT_INTERVAL: Record<string, string> = {
  '1d': '1m',
  '5d': '15m',
  '1mo': '1d',
  '3mo': '1d',
  '6mo': '1d',
  '1y': '1wk',
  '2y': '1wk',
  '5y': '1mo',
  max: '1mo',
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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const rawSymbol = Array.isArray(req.query.symbol) ? req.query.symbol[0] : req.query.symbol;
  const rawRange = Array.isArray(req.query.range) ? req.query.range[0] : req.query.range;
  const rawInterval = Array.isArray(req.query.interval) ? req.query.interval[0] : req.query.interval;

  const symbol = (rawSymbol || '').trim().toUpperCase();
  if (!SYMBOL_REGEX.test(symbol)) {
    res.status(400).json({ error: 'Invalid ticker symbol format.' });
    return;
  }

  const range = rawRange && ALLOWED_RANGES.has(rawRange) ? rawRange : '1d';
  const interval =
    rawInterval && ALLOWED_INTERVALS.has(rawInterval)
      ? rawInterval
      : RANGE_TO_DEFAULT_INTERVAL[range] || '5m';

  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol
  )}?interval=${encodeURIComponent(interval)}&range=${encodeURIComponent(
    range
  )}&includePrePost=true`;

  try {
    const upstream = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; XFUND-Telemetry/2.0; +https://novaai-jade-xi.vercel.app)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!upstream.ok) {
      res.status(upstream.status).json({
        error: `Upstream quote service returned ${upstream.status}`,
      });
      return;
    }

    const payload = await upstream.json();
    // Short cache for 10s live market polling
    res.setHeader('Cache-Control', 's-maxage=8, stale-while-revalidate=20');
    res.status(200).json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach market data upstream';
    res.status(502).json({ error: message });
  }
}
