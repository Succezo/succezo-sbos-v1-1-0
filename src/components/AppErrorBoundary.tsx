import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
  variant?: 'root' | 'module';
  moduleName?: string;
  resetKey?: string | number;
  onReset?: () => void;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  incidentId: string;
}

/**
 * Fault-isolation React ErrorBoundary for both root application resilience and
 * per-module isolation inside the Business OS workspace.
 */
export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  public state: AppErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    incidentId: '',
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    const incidentId = `ERR-${Date.now().toString(36).toUpperCase()}`;
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error occurred.',
      incidentId,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Structured console diagnostic without leaking stack traces to end-user UI
    if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error('[AppErrorBoundary]', {
        variant: this.props.variant || 'root',
        moduleName: this.props.moduleName,
        incidentId: this.state.incidentId,
        message: error?.message,
        componentStack: info?.componentStack?.slice(0, 400),
      });
    }
  }

  componentDidUpdate(prevProps: AppErrorBoundaryProps): void {
    if (
      this.state.hasError &&
      this.props.resetKey !== undefined &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({ hasError: false, errorMessage: '', incidentId: '' });
    }
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: '', incidentId: '' });
    this.props.onReset?.();
  };

  private handleReload = (): void => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isRoot = (this.props.variant || 'root') === 'root';
    const label = this.props.moduleName
      ? `Module "${this.props.moduleName}" paused to protect your session`
      : 'This view encountered an unexpected interruption';

    if (!isRoot) {
      return (
        <div
          role="alert"
          data-testid="module-error-boundary-fallback"
          className="w-full rounded-xl border border-amber-300/60 dark:border-amber-700/60 bg-white/95 dark:bg-slate-900/90 p-6 sm:p-8 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-start gap-4">
            <div className="w-10 h-10 rounded-lg bg-amber-100 dark:bg-amber-950/60 border border-amber-300/70 dark:border-amber-800 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400" />
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight">
                {label}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                All other Business OS modules and saved workspace data remain unaffected. Retry
                this module or switch to another tab to continue working.
              </p>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1">
                Reference: {this.state.incidentId}
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={this.handleRetry}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#FF6B1A] hover:bg-[#e85d10] text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retry Module
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        role="alert"
        data-testid="root-error-boundary-fallback"
        className="min-h-screen w-full flex items-center justify-center bg-[#f4f8ff] dark:bg-[#040C1E] px-6 py-12"
      >
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/95 p-8 shadow-xl space-y-5">
          <div className="w-11 h-11 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300/70 dark:border-amber-800 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400" />
          </div>
          <div className="space-y-2">
            <h1 className="text-lg font-semibold text-slate-950 dark:text-white tracking-tight">
              Application Recovery Guard
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              An unexpected display error occurred. Your underlying data and periodic state
              snapshots remain safe.
            </p>
            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Incident ID: {this.state.incidentId}
            </div>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Try Recovering
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#FF6B1A] hover:bg-[#e85d10] text-white transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reload Workspace
            </button>
          </div>
        </div>
      </div>
    );
  }
}
