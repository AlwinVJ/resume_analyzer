import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: null,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    if (typeof console !== 'undefined' && console.error) {
      console.error('[UI ErrorBoundary]', error, errorInfo);
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-ivory-50 text-charcoal-900 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#FDFCF8] rounded-sm border border-ivory-200 shadow-card p-6 text-center space-y-4">
            <div className="w-11 h-11 rounded-sm bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-charcoal-400">
                ResuLens Workspace
              </p>
              <h2 className="font-serif text-2xl font-normal text-charcoal-900 mt-1">
                Unable to display this view
              </h2>
              <p className="text-xs sm:text-sm text-charcoal-600 mt-2 leading-relaxed">
                Something went wrong while rendering the interface. Your saved data is safe—try reloading the page.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleRetry}
                className="px-4 py-2 text-xs font-medium rounded-sm border border-ivory-200 bg-[#FDFCF8] text-charcoal-800 hover:bg-ivory-100 transition-colors"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-sm bg-forest-800 text-ivory-50 hover:bg-forest-700 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload Page</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
