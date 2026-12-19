import { Component, type ErrorInfo, type ReactNode } from 'react';

interface LazyViewFallbackProps {
  fullScreen?: boolean;
  label?: string;
}

export function LazyViewFallback({
  fullScreen = false,
  label = 'Loading...',
}: LazyViewFallbackProps) {
  return (
    <div
      className={`${
        fullScreen ? 'h-screen w-screen' : 'flex-1 h-full w-full min-h-[200px]'
      } flex flex-col items-center justify-center gap-2.5 bg-[#f7f8fa] dark:bg-[#0f1117] text-zinc-500 dark:text-zinc-400`}
    >
      <div className="w-6 h-6 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
      <span className="text-xs font-medium">{label}</span>
    </div>
  );
}

interface ChunkErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ChunkErrorBoundary extends Component<
  { children: ReactNode },
  ChunkErrorBoundaryState
> {
  state: ChunkErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ChunkErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Failed to load this module.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Lazy chunk load failed:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 h-full w-full flex flex-col items-center justify-center gap-3 p-6 text-center bg-[#f7f8fa] dark:bg-[#0f1117]">
          <div className="max-w-sm rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#161922] p-6 shadow-sm space-y-3">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Unable to load this view
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              A newer version of Daily Notes may have been deployed, or your connection dropped briefly. Reload to get the latest version.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
