import * as React from "react";
import { Alert } from "./ui/alert.tsx";
import { Button } from "./ui/button.tsx";
import { Surface } from "./ui/surface.tsx";

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  title?: string;
  fallback?: React.ReactNode | ((error: Error, reset: () => void) => React.ReactNode);
  onError?: (error: Error, errorInfo: React.ErrorInfo) => void;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    this.props.onError?.(error, errorInfo);
  }

  private reset = (): void => {
    this.setState({ error: null });
  };

  override render() {
    if (this.state.error) {
      if (this.props.fallback !== undefined) {
        return typeof this.props.fallback === "function"
          ? this.props.fallback(this.state.error, this.reset)
          : this.props.fallback;
      }
      return (
        <div
          className="flex min-h-dvh flex-col items-center justify-center bg-background p-6 text-foreground"
          role="alert"
          data-testid="app-error-boundary"
        >
          <Surface
            tone="card"
            padding="lg"
            className="flex w-full max-w-md flex-col gap-4 shadow-[var(--shadow-card)]"
          >
            <h1 className="m-0 text-base font-semibold tracking-[var(--tracking-tight)] text-foreground">
              {this.props.title ?? "Something went wrong"}
            </h1>
            <Alert tone="destructive">
              {this.state.error.message || "An unexpected rendering error occurred."}
            </Alert>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="primary" onClick={this.reset}>
                Try again
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  if (typeof window !== "undefined") window.location.reload();
                }}
              >
                Reload page
              </Button>
            </div>
          </Surface>
        </div>
      );
    }
    return this.props.children;
  }
}
