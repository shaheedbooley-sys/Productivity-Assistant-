import { KeyRound, RefreshCw } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';

export function ApiStatusNotice() {
  const { aiHealth, refreshAiHealth } = useWorkspace();

  if (aiHealth.configured) {
    return null;
  }

  return (
    <div
      role="alert"
      className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-wrap items-start justify-between gap-4"
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <KeyRound className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-amber-950">
            AI Service Configuration Required
          </h3>
          <p className="text-xs text-amber-900/90 leading-relaxed max-w-2xl">
            No Gemini API credential is currently detected on the server. Add{' '}
            <code className="font-mono bg-amber-100 px-1 py-0.5 rounded text-amber-950">
              GEMINI_API_KEY
            </code>{' '}
            in the <strong>Settings &gt; Secrets</strong> panel to enable live Smart Email generation,
            Meeting Notes summarization, and AI Task Planning.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => void refreshAiHealth()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-950 bg-white border border-amber-300 hover:bg-amber-100/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        Re-check status
      </button>
    </div>
  );
}
