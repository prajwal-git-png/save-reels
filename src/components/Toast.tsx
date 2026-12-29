import { AlertCircle, Check, Info } from 'lucide-react';
import type { ToastPayload } from '../types';

interface ToastProps {
  toast: ToastPayload | null;
}

export function Toast({ toast }: ToastProps) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-ig-fade pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 px-4"
    >
      <div className="flex items-center gap-2 whitespace-nowrap rounded-md border border-neutral-800 bg-neutral-950 px-4 py-2.5 text-xs font-medium text-neutral-50 shadow-sm dark:border-neutral-200 dark:bg-neutral-100 dark:text-neutral-950">
        {toast.tone === 'success' && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400 dark:text-emerald-600" />}
        {toast.tone === 'error' && <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-400 dark:text-red-600" />}
        {toast.tone === 'neutral' && <Info className="h-3.5 w-3.5 shrink-0 text-neutral-400 dark:text-neutral-600" />}
        <span>{toast.message}</span>
      </div>
    </div>
  );
}
