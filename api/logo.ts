// Vercel Serverless Function: /api/logo
// Streams official company ticker logos server-side (Zero API Keys, no CORS/adblock failures)

const SYMBOL_REGEX = /^[A-Z0-9.\-]{1,12}$/;

interface VercelRequest {
  method?: string;
  query: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  send: (body: Buffer | string) => void;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const rawSymbol = Array.isArray(req.query.symbol) ? req.query.symbol[0] : req.query.symbol;
  const rawDomain = Array.isArray(req.query.domain) ? req.query.domain[0] : req.query.domain;
  const symbol = (rawSymbol || '').trim().toUpperCase();

  if (!SYMBOL_REGEX.test(symbol)) {
    res.status(400).json({ error: 'Invalid ticker symbol.' });
    return;
  }

  const candidates = [
    `https://assets.parqet.com/logos/symbol/${encodeURIComponent(symbol)}?format=png`,
    `https://financialmodelingprep.com/image-stock/${encodeURIComponent(symbol)}.png`,
  ];

  if (rawDomain && /^[a-z0-9.\-]{3,80}$/i.test(rawDomain.trim())) {
    candidates.push(
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(rawDomain.trim())}&sz=128`
    );
  }

  for (const url of candidates) {
    try {
      const upstream = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; XFUND-LogoProxy/1.0)',
          Accept: 'image/*',
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!upstream.ok) continue;
      const contentType = upstream.headers.get('content-type') || 'image/png';
      if (!contentType.toLowerCase().startsWith('image/')) continue;

      const bytes = Buffer.from(await upstream.arrayBuffer());
      if (bytes.length < 250) continue;

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, s-maxage=604800, max-age=604800, stale-while-revalidate=86400');
      res.status(200).send(bytes);
      return;
    } catch {
      // Try next upstream logo source
    }
  }

  res.status(404).json({ error: `Logo not found for ${symbol}` });
}
