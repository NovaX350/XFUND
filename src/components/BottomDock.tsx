import React, { useEffect, useState } from 'react';
import { ArrowUp, Search } from 'lucide-react';
import { TabId } from '../types';

interface BottomDockProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  onSearchSubmit: (query: string) => void;
  searching?: boolean;
}

const NAV_TABS: Array<{ id: TabId; label: string }> = [
  { id: 'portfolio', label: 'Portfolio' },
  { id: 'watchlist', label: 'Watchlist' },
  { id: 'investing', label: 'Investing' },
  { id: 'tradelog', label: 'Trade Log' },
  { id: 'calculator', label: 'Target Calc' },
  { id: 'about', label: 'About Nova X' },
];

const TOP_THRESHOLD_PX = 8;

export const BottomDock: React.FC<BottomDockProps> = ({
  activeTab,
  onTabChange,
  onSearchSubmit,
  searching = false,
}) => {
  const [query, setQuery] = useState('');
  const [isAtTop, setIsAtTop] = useState(() =>
    typeof window === 'undefined' ? true : window.scrollY <= TOP_THRESHOLD_PX
  );
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    let ticking = false;
    const updateScrollState = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      setIsAtTop(y <= TOP_THRESHOLD_PX);
      ticking = false;
    };

    const handleScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateScrollState);
      }
    };

    updateScrollState();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const showSearch = isAtTop || isFocused;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    onSearchSubmit(trimmed);
    setQuery('');
  };

  return (
    <div
      className="fixed left-0 right-0 z-40 px-3 sm:px-4 pointer-events-none"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}
    >
      <nav
        aria-label="XFUND Command Dock"
        className="pointer-events-auto max-w-2xl mx-auto rounded-2xl sm:rounded-3xl bg-[#0A0A0A]/95 backdrop-blur-md border border-[#222222] shadow-[0_14px_40px_rgba(0,0,0,0.9)] p-2.5 sm:p-3 transition-all duration-300 ease-out"
      >
        <div
          aria-hidden={!showSearch}
          className={`grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out ${
            showSearch
              ? 'grid-rows-[1fr] opacity-100 mb-2'
              : 'grid-rows-[0fr] opacity-0 mb-0 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden">
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
                  tabIndex={showSearch ? 0 : -1}
                  placeholder="Search ticker symbol or company (e.g. NVDA, RKLB, AAPL)..."
                  aria-label="Search ticker symbol or company"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  className="w-full h-11 rounded-full bg-[#000000] border border-[#222222] focus:border-[#FFFFFF] pl-10 pr-4 text-xs sm:text-sm text-white placeholder:text-[#64748B] focus:outline-none transition-colors"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                tabIndex={showSearch ? 0 : -1}
                aria-label="Lookup ticker"
                title="Lookup ticker"
                className="w-11 h-11 shrink-0 rounded-full bg-[#FFFFFF] text-[#000000] flex items-center justify-center font-bold hover:bg-[#E2E8F0] active:scale-95 transition disabled:opacity-60 cursor-pointer"
              >
                <ArrowUp className="w-5 h-5 stroke-[2.6]" />
              </button>
            </form>
          </div>
        </div>

        <div
          className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar"
          role="tablist"
          aria-label="Primary views"
        >
          {NAV_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(tab.id)}
                className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-full text-[11px] sm:text-xs transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF]/50 ${
                  active
                    ? 'bg-[#FFFFFF] text-[#000000] font-bold'
                    : 'text-[#94A3B8] hover:text-white hover:bg-[#111111] font-medium'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
