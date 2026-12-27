import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected application error.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('XFUND ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full bg-[#000000] text-[#E2E8F0] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#0A0A0A] border border-[#222222] p-6 text-center space-y-4">
            <h1 className="font-mono text-sm font-bold uppercase tracking-[0.12em] text-white">
              XFUND Recovery Mode
            </h1>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Something went wrong while syncing your session. Reload the app to restore normal
              telemetry.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#FFFFFF] text-[#000000] text-xs font-bold hover:bg-[#E2E8F0] transition cursor-pointer"
            >
              Reload XFUND
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
