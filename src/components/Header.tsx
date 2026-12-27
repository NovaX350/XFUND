import React from 'react';
import { MarketStatusInfo } from '../types';
import { XFundEmblem } from './BrandMark';

interface HeaderProps {
  syncing: boolean;
  isOnline: boolean;
  marketStatus: MarketStatusInfo;
  onRefresh: () => void;
  onLogoClick: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  syncing,
  isOnline,
  marketStatus,
  onRefresh,
  onLogoClick,
}) => {
  const isOpen = marketStatus.session === 'open';
  const isExtended = marketStatus.session === 'pre' || marketStatus.session === 'after';

  const dotColor = !isOnline
    ? 'bg-[#F87171]'
    : isOpen
    ? 'bg-[#34D399] shadow-[0_0_8px_#34D399]'
    : isExtended
    ? 'bg-[#E2E8F0]'
    : 'bg-[#94A3B8]';

  const textColor = !isOnline
    ? 'text-[#F87171]'
    : isOpen
    ? 'text-[#34D399]'
    : isExtended
    ? 'text-[#E2E8F0]'
    : 'text-[#94A3B8]';

  const badgeText = !isOnline
    ? 'OFFLINE'
    : marketStatus.label;

  const shortBadgeText = !isOnline
    ? 'OFFLINE'
    : marketStatus.shortLabel;

  return (
    <header
      className="sticky top-0 z-40 w-full bg-[#000000]/85 backdrop-blur-md border-b border-[#222222]"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top, 0px) + 14px)',
      }}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-3 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center gap-3.5 text-left min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]/50 rounded-xl cursor-pointer"
          aria-label="XFUND Home"
        >
          <XFundEmblem size={44} />
          <span
            className="text-2xl sm:text-3xl leading-none font-bold uppercase text-white tracking-[0.16em] whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            XFUND
          </span>
        </button>

        <div className="flex flex-col items-end shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            title="Refresh live market quotes"
            className="inline-flex items-center gap-2 rounded-full bg-[#0A0A0A] border border-[#222222] hover:border-[#FFFFFF]/40 px-3 py-1.5 min-h-[32px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]/50 cursor-pointer"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor} ${
                (isOpen || syncing) && isOnline ? 'animate-pulse' : ''
              }`}
              aria-hidden="true"
            />
            <span
              className={`font-mono text-[10px] font-semibold tracking-[0.07em] whitespace-nowrap ${textColor}`}
            >
              <span className="hidden md:inline">{badgeText}</span>
              <span className="md:hidden">{shortBadgeText}</span>
            </span>
          </button>

          <span className="mt-1 font-mono tabular-nums text-[9px] sm:text-[10px] text-[#64748B] whitespace-nowrap">
            {isOpen
              ? `Closes in ${marketStatus.countdown}`
              : `Opens in ${marketStatus.countdown}`}
          </span>
        </div>
      </div>
    </header>
  );
};
