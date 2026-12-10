import { useState } from 'react';
import { ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';

interface ResponsibleAiBannerProps {
  contextHint?: string;
  compact?: boolean;
}

export function ResponsibleAiBanner({ contextHint, compact = false }: ResponsibleAiBannerProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      aria-label="Responsible AI Notice"
      className="bg-slate-100/80 border border-slate-200 rounded-xl px-4 py-3 text-slate-700"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <ShieldAlert className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed text-slate-600">
            <span className="font-semibold text-slate-800">Responsible AI Notice:</span>{' '}
            {contextHint ||
              'AI-generated content may contain errors and does not replace human judgement. Verify important facts before acting, and avoid submitting confidential or sensitive workplace information.'}
          </div>
        </div>
        {!compact && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {expanded ? 'Hide details' : 'View guidelines'}
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      {expanded && !compact && (
        <ul className="mt-3 pt-3 border-t border-slate-200/80 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-600 list-disc pl-5">
          <li>Review and proofread all AI-generated emails before sending them to recipients.</li>
          <li>Cross-check meeting summaries, decisions, and deadlines against your original notes.</li>
          <li>Treat AI-generated schedules and time allocations as suggestions, not guarantees.</li>
          <li>Do not enter passwords, personal financial records, or confidential workplace secrets.</li>
          <li>Always verify critical operational, legal, or HR decisions with appropriate human judgment.</li>
        </ul>
      )}
    </section>
  );
}
