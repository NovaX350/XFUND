export function formatCurrency(value: number, currency = 'USD', compact = false): string {
  if (!Number.isFinite(value)) return '$0.00';
  if (compact) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      notation: 'compact',
      maximumFractionDigits: 2,
    }).format(value);
  }
  const abs = Math.abs(value);
  const maxFrac = abs > 0 && abs < 1 ? 4 : 2;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: maxFrac,
  }).format(value);
}

export function formatSignedCurrency(value: number, currency = 'USD'): string {
  if (!Number.isFinite(value)) return '$0.00';
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${formatCurrency(Math.abs(value), currency)}`;
}

export function formatSignedPercent(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0.00%';
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${Math.abs(value).toFixed(decimals)}%`;
}

export function formatShares(shares: number): string {
  if (!Number.isFinite(shares) || shares === 0) return '0';
  if (Number.isInteger(shares)) return shares.toLocaleString('en-US');
  return shares
    .toFixed(6)
    .replace(/0+$/, '')
    .replace(/\.$/, '');
}

export function formatCompactNumber(value?: number): string {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return '—';
  if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
  return value.toLocaleString('en-US');
}

export interface CompanyValuationSummary {
  isFund: boolean;
  marketCapLabel: string;
  marketCapShortLabel: string;
  marketCapValue?: number;
  companyValueLabel: string;
  companyValueShortLabel: string;
  companyValue?: number;
}

export function getCompanyValuation(quote?: {
  marketCap?: number;
  enterpriseValue?: number;
  aum?: number;
  isFund?: boolean;
}): CompanyValuationSummary {
  const isFund = Boolean(quote?.isFund || (!quote?.marketCap && quote?.aum));
  const marketCapValue = isFund ? quote?.aum ?? quote?.marketCap : quote?.marketCap;
  const companyValue = isFund
    ? quote?.aum ?? quote?.enterpriseValue ?? quote?.marketCap
    : quote?.enterpriseValue ?? quote?.marketCap;

  return {
    isFund,
    marketCapLabel: isFund ? 'Fund AUM' : 'Market Cap',
    marketCapShortLabel: isFund ? 'AUM' : 'MCap',
    marketCapValue,
    companyValueLabel: isFund ? 'Total Assets' : 'Company Value',
    companyValueShortLabel: isFund ? 'Assets' : 'Val',
    companyValue,
  };
}

export function formatVolume(value?: number): string {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return '—';
  if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return value.toLocaleString('en-US');
}

export function formatChartTimestamp(ts: number, timeframe: string): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  if (timeframe === '1D') {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  if (timeframe === '1W') {
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
  if (timeframe === '1M') {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}
