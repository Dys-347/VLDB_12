import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-screen flex items-center justify-center bg-bg-primary text-text-primary p-4">
          <div className="max-w-md w-full bg-bg-panel border border-red-danger/30 rounded-lg p-4">
            <h2 className="text-sm font-semibold text-red-danger mb-2">页面渲染错误</h2>
            <pre className="text-[10px] text-text-secondary whitespace-pre-wrap break-all overflow-auto max-h-60">
              {this.state.error?.toString()}
            </pre>
            <button
              onClick={() => window.location.reload()}
              className="mt-3 px-3 py-1.5 bg-teal-primary text-white rounded-lg text-[11px]"
            >
              刷新页面
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
