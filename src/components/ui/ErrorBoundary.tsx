import React from 'react';
import { Button } from './Button';
import { Card, FeedbackBanner } from './Primitives';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'حدث خطأ غير متوقع أثناء عرض الصفحة.';
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown): void {
    if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error('MKMS UI ErrorBoundary caught:', error);
    }
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: null });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <main className="min-h-[100dvh] flex items-center justify-center bg-surface-bg p-4">
          <Card className="w-full max-w-md space-y-4">
            <h1 className="text-xl font-bold text-text-primary">تعذر عرض الصفحة مؤقتاً</h1>
            <FeedbackBanner
              tone="error"
              message={this.state.message ?? 'حدث خطأ غير متوقع أثناء تحميل الواجهة.'}
            />
            <Button fullWidth onClick={this.handleReload}>
              إعادة تحميل الصفحة
            </Button>
          </Card>
        </main>
      );
    }
    return this.props.children;
  }
}
