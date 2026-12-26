import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { useDropStore } from '../store/useDropStore';

export function ToastContainer() {
  const toasts = useDropStore((s) => s.toasts);
  const removeToast = useDropStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 bottom-20 z-50 flex max-w-sm flex-col gap-2 sm:bottom-6">
      {toasts.map((toast) => {
        const Icon =
          toast.variant === 'success'
            ? CheckCircle2
            : toast.variant === 'warning'
              ? AlertTriangle
              : toast.variant === 'error'
                ? XCircle
                : Info;

        const color =
          toast.variant === 'success'
            ? 'text-emerald-400'
            : toast.variant === 'warning'
              ? 'text-amber-400'
              : toast.variant === 'error'
                ? 'text-rose-400'
                : 'text-blue-400';

        return (
          <div
            key={toast.id}
            className="animate-float-in pointer-events-auto flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2.5 text-sm shadow-lg"
          >
            <Icon className={`h-4 w-4 shrink-0 ${color}`} />
            <span className="flex-1 text-xs font-medium">{toast.message}</span>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className="rounded p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
