import { MarketSession, MarketStatusInfo } from '../types';

// Static major US market holidays (MM-DD) for clean NYSE/NASDAQ closure awareness
const FIXED_HOLIDAYS = new Set(['01-01', '06-19', '07-04', '12-25']);

interface NYParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  weekday: number; // 0=Sun..6=Sat
  hour: number; // 0-23
  minute: number; // 0-59
  second: number; // 0-59
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const nyFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function getNYParts(date: Date): NYParts {
  const parts = nyFormatter.formatToParts(date);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value || '0';
  const rawHour = parseInt(pick('hour'), 10);
  return {
    year: parseInt(pick('year'), 10),
    month: parseInt(pick('month'), 10),
    day: parseInt(pick('day'), 10),
    weekday: WEEKDAY_MAP[pick('weekday')] ?? 0,
    hour: rawHour === 24 ? 0 : rawHour,
    minute: parseInt(pick('minute'), 10),
    second: parseInt(pick('second'), 10),
  };
}

function isFixedHoliday(month: number, day: number): boolean {
  const key = `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return FIXED_HOLIDAYS.has(key);
}

function isTradingDay(weekday: number, month: number, day: number): boolean {
  if (weekday === 0 || weekday === 6) return false;
  if (isFixedHoliday(month, day)) return false;
  return true;
}

function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) return `${days}d ${hours}h ${pad(minutes)}m`;
  if (hours > 0) return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  return `${pad(minutes)}m ${pad(seconds)}s`;
}

/**
 * Computes live NYSE / NASDAQ market session status & countdown to the next 9:30 AM ET opening bell.
 * Regular Hours: 9:30 AM – 4:00 PM America/New_York (Mon–Fri)
 * Pre-Market:    4:00 AM – 9:30 AM ET
 * After-Hours:   4:00 PM – 8:00 PM ET
 */
export function getUSMarketStatus(now: Date = new Date()): MarketStatusInfo {
  const ny = getNYParts(now);
  const minsOfDay = ny.hour * 60 + ny.minute;
  const secsOfDay = minsOfDay * 60 + ny.second;

  const OPEN_SEC = 9 * 3600 + 30 * 60; // 9:30 AM ET
  const CLOSE_SEC = 16 * 3600; // 4:00 PM ET
  const PRE_SEC = 4 * 3600; // 4:00 AM ET
  const AFTER_END_SEC = 20 * 3600; // 8:00 PM ET

  const tradingToday = isTradingDay(ny.weekday, ny.month, ny.day);

  let session: MarketSession = 'closed';
  if (tradingToday) {
    if (secsOfDay >= OPEN_SEC && secsOfDay < CLOSE_SEC) {
      session = 'open';
    } else if (secsOfDay >= PRE_SEC && secsOfDay < OPEN_SEC) {
      session = 'pre';
    } else if (secsOfDay >= CLOSE_SEC && secsOfDay < AFTER_END_SEC) {
      session = 'after';
    }
  }

  // Calculate exact seconds until next target bell
  let secondsUntilTarget = 0;
  let nextOpenText = 'OPENS 9:30 AM ET';

  if (session === 'open') {
    secondsUntilTarget = CLOSE_SEC - secsOfDay;
    nextOpenText = 'CLOSES 4:00 PM ET';
  } else if (session === 'pre') {
    secondsUntilTarget = OPEN_SEC - secsOfDay;
    nextOpenText = 'OPENS 9:30 AM ET';
  } else {
    // Walk forward day by day in NY time to find next trading day's 9:30 AM ET
    let daysAhead = tradingToday && secsOfDay < OPEN_SEC ? 0 : 1;
    for (let i = 0; i < 7; i++) {
      const probe = new Date(now.getTime() + daysAhead * 86_400_000);
      const p = getNYParts(probe);
      if (isTradingDay(p.weekday, p.month, p.day)) {
        break;
      }
      daysAhead++;
    }
    secondsUntilTarget = daysAhead * 86400 + (OPEN_SEC - secsOfDay);
    if (daysAhead === 0) {
      nextOpenText = 'OPENS 9:30 AM ET';
    } else if (daysAhead === 1) {
      nextOpenText = 'OPENS TOMORROW 9:30 AM ET';
    } else {
      const nextDate = new Date(now.getTime() + daysAhead * 86_400_000);
      const nextDayLabel = nextDate
        .toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short' })
        .toUpperCase();
      nextOpenText = `OPENS ${nextDayLabel} 9:30 AM ET`;
    }
  }

  const countdown = formatDuration(secondsUntilTarget);

  if (session === 'open') {
    return {
      session,
      label: 'MARKET OPEN · LIVE FEED',
      shortLabel: 'OPEN · LIVE',
      countdown,
      nextOpenText,
      isLivePolling: true,
    };
  }
  if (session === 'pre') {
    return {
      session,
      label: 'PRE-MARKET',
      shortLabel: 'PRE-MKT',
      countdown,
      nextOpenText,
      isLivePolling: true,
    };
  }
  if (session === 'after') {
    return {
      session,
      label: 'AFTER-HOURS',
      shortLabel: 'AFTER-HRS',
      countdown,
      nextOpenText,
      isLivePolling: false,
    };
  }
  return {
    session: 'closed',
    label: 'MARKET CLOSED · OPENS 9:30 AM ET',
    shortLabel: 'CLOSED',
    countdown,
    nextOpenText,
    isLivePolling: false,
  };
}
