import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';

export function ToastContainer() {
  const { toasts, dismissToast } = useWorkspace();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';
        return (
          <div
            key={toast.id}
            role="status"
            className={`flex items-start gap-2.5 p-3.5 rounded-xl border shadow-sm bg-white ${
              isSuccess
                ? 'border-emerald-200 text-slate-800'
                : isError
                  ? 'border-red-200 text-slate-800'
                  : 'border-slate-200 text-slate-800'
            }`}
          >
            {isSuccess ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : isError ? (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            )}
            <p className="text-xs leading-relaxed flex-1 text-slate-700">{toast.message}</p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 p-0.5 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
