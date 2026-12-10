import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  Copy,
  Download,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Square,
} from 'lucide-react';
import { ApiStatusNotice } from '../components/ApiStatusNotice.tsx';
import { ResponsibleAiBanner } from '../components/ResponsibleAiBanner.tsx';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { getTodayIsoDate } from '../lib/formatters.ts';
import type { MeetingSummaryResponse } from '../types/workwise.ts';

export function MeetingSummarizerView() {
  const { aiHealth, addTask, logActivity, notify } = useWorkspace();

  const [title, setTitle] = useState('');
  const [meetingDate, setMeetingDate] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<MeetingSummaryResponse | null>(null);
  const [reviewedItems, setReviewedItems] = useState<Record<number, boolean>>({});
  const [addedToPlanner, setAddedToPlanner] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);

  const runSummarization = async (isRegenerate = false) => {
    const cleanTitle = title.trim();
    const cleanNotes = notes.trim();

    if (!cleanTitle) {
      setError('Please enter a meeting title.');
      return;
    }
    if (cleanNotes.length < 20) {
      setError('Please paste meeting notes or a transcript (at least 20 characters).');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const response = await fetch('/api/ai/meeting-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: cleanTitle,
          meetingDate: meetingDate.trim() || undefined,
          notes: cleanNotes,
        }),
      });

      const data = (await response.json()) as MeetingSummaryResponse & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || 'Failed to summarize meeting notes.');
      }

      setSummary(data);
      setReviewedItems({});
      setAddedToPlanner({});
      await logActivity({
        tool: 'meeting',
        title: `Summarized: ${data.meetingTitle}`,
        detail: `${data.actionItems.length} action items · ${data.importantDecisions.length} decisions`,
      });
      notify(
        'success',
        isRegenerate ? 'Meeting summary regenerated.' : 'Structured meeting summary ready.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to summarize meeting notes.';
      setError(msg);
      notify('error', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSummarization(false);
  };

  const handleClear = () => {
    setTitle('');
    setMeetingDate('');
    setNotes('');
    setError('');
    setSummary(null);
    setReviewedItems({});
    setAddedToPlanner({});
  };

  const handleLoadSample = () => {
    setTitle('Q4 Product Readiness & Support Sync');
    setMeetingDate(getTodayIsoDate());
    setNotes(
      'Attendees: Maya Lin (Product), David Ross (Engineering), Priya Patel (Support).\n' +
        'Maya opened the call to review launch readiness for the client reporting portal.\n' +
        'Discussion: David reported that export performance improved by 40% after pagination updates, though CSV date formatting still needs edge-case tests. Priya noted customers asked for clearer onboarding tooltips.\n' +
        'Decisions: The team agreed to ship the reporting portal with CSV export enabled and add onboarding tooltips in the following sprint.\n' +
        'Action Items:\n' +
        '- David Ross will complete the CSV date formatting unit tests by Friday.\n' +
        '- Priya Patel will draft three short onboarding tooltip copy suggestions.\n' +
        '- Someone needs to schedule a dry-run demo with the customer success team next week.',
    );
    setError('');
  };

  const buildPlainSummaryText = (s: MeetingSummaryResponse): string => {
    const lines: string[] = [
      `# ${s.meetingTitle}`,
      `Date: ${s.meetingDate}`,
      '',
      '## 1. Meeting Overview',
      s.overview,
      '',
      '## 2. Key Discussion Points',
      ...s.keyDiscussionPoints.map((pt) => `- ${pt}`),
      '',
      '## 3. Important Decisions',
      ...s.importantDecisions.map((d) => `- ${d}`),
      '',
      '## 4. Action Items',
      ...(s.actionItems.length > 0
        ? s.actionItems.map(
            (item) => `- ${item.task} (Owner: ${item.owner} | Deadline: ${item.deadline})`,
          )
        : ['- No explicit action items recorded.']),
      '',
      '## 5. Participants Mentioned',
      s.participantsMentioned.length > 0 ? s.participantsMentioned.join(', ') : 'Unspecified',
      '',
      `Note: ${s.unspecifiedNotice}`,
    ];
    return lines.join('\n');
  };

  const handleCopy = async () => {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(buildPlainSummaryText(summary));
      setCopied(true);
      notify('success', 'Meeting summary copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('error', 'Clipboard access was blocked. Please copy manually.');
    }
  };

  const handleDownload = () => {
    if (!summary) return;
    const text = buildPlainSummaryText(summary);
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeFile = summary.meetingTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    link.href = url;
    link.download = `${safeFile || 'meeting-summary'}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('success', 'Summary downloaded as Markdown.');
  };

  const handleSendActionToPlanner = async (index: number) => {
    if (!summary) return;
    const item = summary.actionItems[index];
    if (!item || addedToPlanner[index]) return;
    await addTask({
      title: item.task.slice(0, 160),
      description: `From meeting "${summary.meetingTitle}". Owner: ${item.owner}.`,
      deadline: /^\d{4}-\d{2}-\d{2}$/.test(item.deadline) ? item.deadline : getTodayIsoDate(),
      estimatedMinutes: 30,
      priority: 'medium',
    });
    setAddedToPlanner((prev) => ({ ...prev, [index]: true }));
    notify('success', 'Action item added to AI Task Planner.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
            Meeting Notes Summarizer
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Extract structured overviews, decisions, and action items strictly grounded in your
            supplied notes.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadSample}
          className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          Load sample transcript
        </button>
      </div>

      <ApiStatusNotice />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Input Panel */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="meeting-title" className="block text-xs font-medium text-slate-700">
                Meeting Title
              </label>
              <input
                id="meeting-title"
                type="text"
                maxLength={200}
                placeholder="e.g., Weekly Operations Standup"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="meeting-date" className="block text-xs font-medium text-slate-700">
                Meeting Date <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="meeting-date"
                type="date"
                value={meetingDate}
                onChange={(e) => setMeetingDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="meeting-notes" className="block text-xs font-medium text-slate-700">
                  Meeting Notes or Transcript
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {notes.length.toLocaleString()} / 25,000 chars
                </span>
              </div>
              <textarea
                id="meeting-notes"
                rows={10}
                maxLength={25000}
                placeholder="Paste raw notes, bullet points, or a meeting transcript..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-y"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={loading || !aiHealth.configured}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Summarizing...
                  </>
                ) : (
                  <>
                    <FileText className="w-4 h-4" />
                    Summarize Notes
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleClear}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-4 h-4" />
                Clear
              </button>
            </div>
          </form>
        </section>

        {/* Structured Summary Output */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-slate-900 truncate">
                {summary ? summary.meetingTitle : 'Structured Meeting Summary'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {summary
                  ? `Date: ${summary.meetingDate} · ${
                      summary.participantsMentioned.length > 0
                        ? summary.participantsMentioned.join(', ')
                        : 'Participants: Unspecified'
                    }`
                  : 'Missing owners, dates, or decisions are explicitly marked Unspecified'}
              </p>
            </div>

            {summary && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void runSummarization(true)}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Regenerate
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </div>
            )}
          </div>

          {loading && !summary ? (
            <div className="p-6 space-y-4">
              <div className="h-5 w-1/2 bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-5/6 bg-slate-100 rounded animate-pulse" />
              <div className="h-24 w-full bg-slate-100 rounded animate-pulse" />
            </div>
          ) : !summary ? (
            <div className="p-10 text-center space-y-3">
              <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                <FileText className="w-5 h-5" />
              </div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                No meeting summary yet
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Paste meeting notes on the left to generate a structured breakdown of overview,
                discussion points, decisions, action items, owners, and deadlines.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {/* 1. Overview */}
              <div className="p-6 space-y-2">
                <h3 className="text-xs font-semibold text-slate-500">01. Meeting Overview</h3>
                <p className="text-sm text-slate-800 leading-relaxed">{summary.overview}</p>
              </div>

              {/* 2. Key Discussion Points */}
              <div className="p-6 space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-500">
                  02. Key Discussion Points
                </h3>
                {summary.keyDiscussionPoints.length === 0 ? (
                  <p className="text-sm text-slate-500">Unspecified</p>
                ) : (
                  <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-800 leading-relaxed">
                    {summary.keyDiscussionPoints.map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 3. Important Decisions */}
              <div className="p-6 space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-500">03. Important Decisions</h3>
                {summary.importantDecisions.length === 0 ? (
                  <p className="text-sm text-slate-500">Unspecified</p>
                ) : (
                  <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-800 leading-relaxed">
                    {summary.importantDecisions.map((decision, idx) => (
                      <li key={idx}>{decision}</li>
                    ))}
                  </ul>
                )}
              </div>

              {/* 4. Action Items, Owners & Deadlines */}
              <div className="p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-500">
                    04. Action Items, Owners &amp; Deadlines
                  </h3>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {Object.values(reviewedItems).filter(Boolean).length} /{' '}
                    {summary.actionItems.length} reviewed
                  </span>
                </div>

                {summary.actionItems.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No action items were explicitly identified in the supplied notes.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {summary.actionItems.map((item, idx) => {
                      const isChecked = Boolean(reviewedItems[idx]);
                      const isAdded = Boolean(addedToPlanner[idx]);
                      return (
                        <div
                          key={idx}
                          className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() =>
                                setReviewedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))
                              }
                              aria-label={`Mark action item ${idx + 1} as reviewed`}
                              className="mt-0.5 text-slate-400 hover:text-indigo-600 shrink-0 cursor-pointer"
                            >
                              {isChecked ? (
                                <CheckSquare className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>

                            <div className="min-w-0 flex-1 space-y-1">
                              <p
                                className={`text-sm font-medium ${
                                  isChecked ? 'line-through text-slate-400' : 'text-slate-900'
                                }`}
                              >
                                {item.task}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span>
                                  Responsible:{' '}
                                  <strong
                                    className={
                                      item.owner === 'Unspecified'
                                        ? 'font-medium text-amber-700'
                                        : 'font-medium text-slate-800'
                                    }
                                  >
                                    {item.owner}
                                  </strong>
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  Deadline:{' '}
                                  <strong
                                    className={
                                      item.deadline === 'Unspecified'
                                        ? 'font-medium text-amber-700'
                                        : 'font-medium text-slate-800'
                                    }
                                  >
                                    {item.deadline}
                                  </strong>
                                </span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isAdded}
                            onClick={() => void handleSendActionToPlanner(idx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:text-emerald-700 disabled:hover:bg-transparent"
                          >
                            {isAdded ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Added to Planner
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                Add to Tasks
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 5. Grounding & Unspecified Notice */}
              <div className="p-6 bg-slate-50/80 space-y-1">
                <h3 className="text-xs font-semibold text-slate-700">
                  Source Grounding &amp; Unspecified Details
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">{summary.unspecifiedNotice}</p>
              </div>
            </div>
          )}
        </section>
      </div>

      <ResponsibleAiBanner contextHint="Verify all meeting summaries, decisions, assignees, and deadlines directly against your original meeting notes before sharing or assigning work." />
    </div>
  );
}
