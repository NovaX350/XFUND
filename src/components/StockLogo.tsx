import React, { useMemo, useState } from 'react';

interface StockLogoProps {
  symbol: string;
  name?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

// Local verified logos bundled in /public/logos/ for instant zero-fail loading
const LOCAL_LOGOS: Record<string, string> = {
  NVDA: '/logos/NVDA.png',
  AAPL: '/logos/AAPL.png',
  TSLA: '/logos/TSLA.png',
  RKLB: '/logos/RKLB.png',
  PLTR: '/logos/PLTR.png',
  SCHB: '/logos/SCHB.png',
  SPY: '/logos/SPY.png',
  DIA: '/logos/DIA.png',
  JBLU: '/logos/JBLU.png',
  SONY: '/logos/SONY.svg',
  SPCX: '/logos/SPCX.svg',
  MSFT: '/logos/MSFT.png',
  AMZN: '/logos/AMZN.png',
  GOOGL: '/logos/GOOGL.png',
  GOOG: '/logos/GOOG.png',
  META: '/logos/META.png',
  AMD: '/logos/AMD.png',
  AVGO: '/logos/AVGO.png',
  NFLX: '/logos/NFLX.png',
  ASTS: '/logos/ASTS.png',
  LUNR: '/logos/LUNR.png',
  SPCE: '/logos/SPCE.png',
  LMT: '/logos/LMT.png',
  NOC: '/logos/NOC.png',
  RTX: '/logos/RTX.png',
  BA: '/logos/BA.png',
  VOO: '/logos/VOO.png',
  VTI: '/logos/VTI.png',
  QQQ: '/logos/QQQ.png',
  SOXX: '/logos/SOXX.png',
  COIN: '/logos/COIN.png',
  HOOD: '/logos/HOOD.png',
  SOFI: '/logos/SOFI.png',
  ARM: '/logos/ARM.png',
  SMCI: '/logos/SMCI.png',
  INTC: '/logos/INTC.png',
  MU: '/logos/MU.png',
  DIS: '/logos/DIS.png',
  COST: '/logos/COST.png',
  UBER: '/logos/UBER.png',
};

const TRADINGVIEW_SLUGS: Record<string, string> = {
  NVDA: 'nvidia',
  RKLB: 'rocket-lab-usa',
  TSLA: 'tesla',
  AAPL: 'apple',
  PLTR: 'palantir',
  SPY: 'spdr-sandp500-etf-tr',
  SONY: 'sony',
  SPCX: 'spacex',
  MSFT: 'microsoft',
  AMZN: 'amazon',
  GOOGL: 'alphabet',
  GOOG: 'alphabet',
  META: 'meta-platforms',
  AMD: 'advanced-micro-devices',
  AVGO: 'broadcom',
  NFLX: 'netflix',
  LMT: 'lockheed-martin',
  NOC: 'northrop-grumman',
  BA: 'boeing',
  VOO: 'vanguard',
  VTI: 'vanguard',
  QQQ: 'invesco',
  COIN: 'coinbase',
  HOOD: 'robinhood',
  INTC: 'intel',
  DIS: 'walt-disney',
  COST: 'costco',
  UBER: 'uber',
};

const COMPANY_DOMAINS: Record<string, string> = {
  NVDA: 'nvidia.com',
  RKLB: 'rocketlabusa.com',
  TSLA: 'tesla.com',
  AAPL: 'apple.com',
  PLTR: 'palantir.com',
  SCHB: 'schwab.com',
  SPY: 'ssga.com',
  DIA: 'ssga.com',
  JBLU: 'jetblue.com',
  SONY: 'sony.com',
  SPCX: 'spacex.com',
  MSFT: 'microsoft.com',
  AMZN: 'amazon.com',
  GOOGL: 'abc.xyz',
  GOOG: 'abc.xyz',
  META: 'meta.com',
  AMD: 'amd.com',
  AVGO: 'broadcom.com',
  NFLX: 'netflix.com',
  ASTS: 'ast-science.com',
  LUNR: 'intuitivemachines.com',
  SPCE: 'virgingalactic.com',
  LMT: 'lockheedmartin.com',
  NOC: 'northropgrumman.com',
  RTX: 'rtx.com',
  BA: 'boeing.com',
  VOO: 'vanguard.com',
  VTI: 'vanguard.com',
  QQQ: 'invesco.com',
  SOXX: 'ishares.com',
  COIN: 'coinbase.com',
  HOOD: 'robinhood.com',
  SOFI: 'sofi.com',
  ARM: 'arm.com',
  SMCI: 'supermicro.com',
  INTC: 'intel.com',
  MU: 'micron.com',
  DIS: 'disney.com',
  COST: 'costco.com',
  UBER: 'uber.com',
};

function deriveSlug(symbol: string, name?: string): string {
  if (TRADINGVIEW_SLUGS[symbol]) return TRADINGVIEW_SLUGS[symbol];
  if (name) {
    return name
      .toLowerCase()
      .replace(
        /,?\s*(inc\.?|corp\.?|corporation|holdings|plc|trust|etf|company|co\.?|u\.s\.|technologies)$/g,
        ''
      )
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
  return symbol.toLowerCase();
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { box: string; text: string }> = {
  sm: { box: 'w-8 h-8', text: 'text-[10px]' },
  md: { box: 'w-10 h-10', text: 'text-xs' },
  lg: { box: 'w-12 h-12', text: 'text-sm' },
};

/**
 * Renders official company logos inside a crisp circular dark badge (#111111 / #222222):
 * 1. Instant local verified asset (/logos/${SYMBOL}.png|.svg) — zero missing, zero CORS
 * 2. Server-side /api/logo proxy (handles ANY newly searched ticker)
 * 3. Parqet PNG / FinancialModelingPrep PNG / TradingView SVG / Google Favicon fallbacks
 * 4. Monochrome monogram fallback
 */
export const StockLogo: React.FC<StockLogoProps> = ({
  symbol,
  name,
  size = 'md',
  className = '',
}) => {
  const upper = symbol.trim().toUpperCase();
  const [sourceIndex, setSourceIndex] = useState(0);

  const sources = useMemo(() => {
    const list: string[] = [];
    if (LOCAL_LOGOS[upper]) {
      list.push(LOCAL_LOGOS[upper]);
    }
    const domain = COMPANY_DOMAINS[upper];
    list.push(
      `/api/logo?symbol=${encodeURIComponent(upper)}${
        domain ? `&domain=${encodeURIComponent(domain)}` : ''
      }`
    );
    list.push(`https://assets.parqet.com/logos/symbol/${encodeURIComponent(upper)}?format=png`);
    list.push(`https://financialmodelingprep.com/image-stock/${encodeURIComponent(upper)}.png`);
    const slug = deriveSlug(upper, name);
    if (slug) {
      list.push(`https://s3-symbol-logo.tradingview.com/${encodeURIComponent(slug)}--big.svg`);
    }
    if (domain) {
      list.push(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`);
    }
    return list;
  }, [upper, name]);

  React.useEffect(() => {
    setSourceIndex(0);
  }, [upper]);

  const sz = SIZE_CLASSES[size];
  const currentUrl = sources[sourceIndex];
  const monogram = upper.slice(0, upper.length <= 2 ? 2 : 3);

  return (
    <div
      className={`${sz.box} rounded-full bg-[#111111] border border-[#222222] overflow-hidden flex items-center justify-center shrink-0 ${className}`}
      aria-hidden="true"
    >
      {currentUrl ? (
        <img
          src={currentUrl}
          alt={`${upper} logo`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setSourceIndex((prev) => prev + 1)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className={`font-mono font-bold text-[#E2E8F0] tracking-tight ${sz.text}`}>
          {monogram}
        </span>
      )}
    </div>
  );
};
