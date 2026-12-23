'use client';

import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import * as React from 'react';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  title: string;
  description?: string | undefined;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (options: { title: string; description?: string; variant?: ToastVariant }) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const nextIdRef = React.useRef(1);

  const dismiss = React.useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = React.useCallback(
    ({
      title,
      description,
      variant = 'success',
    }: {
      title: string;
      description?: string;
      variant?: ToastVariant;
    }) => {
      const id = nextIdRef.current++;
      setItems((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => dismiss(id), 3800);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-full max-w-sm px-4 sm:px-0 pointer-events-none"
      >
        {items.map((item) => {
          const Icon =
            item.variant === 'error'
              ? AlertCircle
              : item.variant === 'info'
                ? Info
                : CheckCircle2;
          const borderClass =
            item.variant === 'error'
              ? 'border-destructive/40 text-destructive'
              : item.variant === 'info'
                ? 'border-border text-foreground'
                : 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300';

          return (
            <output
              key={item.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border bg-card p-3.5 shadow-lg ${borderClass}`}
            >
              <Icon className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="flex-1 text-sm">
                <p className="font-semibold text-foreground">{item.title}</p>
                {item.description && (
                  <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </output>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
