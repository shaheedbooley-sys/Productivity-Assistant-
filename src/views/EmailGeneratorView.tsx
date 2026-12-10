import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  Send,
  Wand2,
} from 'lucide-react';
import { ApiStatusNotice } from '../components/ApiStatusNotice.tsx';
import { ResponsibleAiBanner } from '../components/ResponsibleAiBanner.tsx';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import type { EmailGenerateResponse, EmailLength, EmailTone } from '../types/workwise.ts';

const TONES: EmailTone[] = ['Formal', 'Friendly', 'Persuasive', 'Professional', 'Concise'];
const LENGTHS: Array<{ value: EmailLength; label: string }> = [
  { value: 'short', label: 'Short' },
  { value: 'standard', label: 'Standard' },
  { value: 'detailed', label: 'Detailed' },
];

export function EmailGeneratorView() {
  const { aiHealth, preferences, logActivity, notify } = useWorkspace();

  const [recipient, setRecipient] = useState('');
  const [subject, setSubject] = useState('');
  const [keyPoints, setKeyPoints] = useState('');
  const [tone, setTone] = useState<EmailTone>(preferences.defaultEmailTone);
  const [length, setLength] = useState<EmailLength>('standard');
  const [refinementInstruction, setRefinementInstruction] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<EmailGenerateResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const runGeneration = async (options?: {
    overrideTone?: EmailTone;
    overrideLength?: EmailLength;
    refinePrompt?: string;
    isRegenerate?: boolean;
  }) => {
    const cleanRecipient = recipient.trim();
    const cleanSubject = subject.trim();
    const cleanPoints = keyPoints.trim();

    if (!cleanRecipient) {
      setError('Please enter a recipient or target audience.');
      return;
    }
    if (!cleanSubject) {
      setError('Please enter an email subject or purpose.');
      return;
    }
    if (cleanPoints.length < 5) {
      setError('Please describe at least a few key points to communicate.');
      return;
    }

    const activeTone = options?.overrideTone ?? tone;
    const activeLength = options?.overrideLength ?? length;
    const refineText = options?.refinePrompt ?? '';

    setError('');
    setLoading(true);
    try {
      const response = await fetch('/api/ai/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: cleanRecipient,
          subject: cleanSubject,
          keyPoints: cleanPoints,
          tone: activeTone,
          length: activeLength,
          refinementInstruction: refineText || undefined,
          previousDraft: refineText && result ? result.fullEmailText : undefined,
        }),
      });

      const data = (await response.json()) as EmailGenerateResponse & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate email.');
      }

      setResult(data);
      if (refineText) setRefinementInstruction('');
      await logActivity({
        tool: 'email',
        title: `Email drafted: ${data.subjectLine}`,
        detail: `${activeTone} tone · ${activeLength} length`,
      });
      notify('success', options?.isRegenerate ? 'Email draft regenerated.' : 'Email draft ready.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate email right now.';
      setError(msg);
      notify('error', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runGeneration();
  };

  const handleClear = () => {
    setRecipient('');
    setSubject('');
    setKeyPoints('');
    setRefinementInstruction('');
    setError('');
    setResult(null);
  };

  const handleLoadSample = () => {
    setRecipient('Project Stakeholders & Operations Leads');
    setSubject('Q4 Milestone Timeline Adjustment & Review Meeting');
    setKeyPoints(
      '- Phase 2 QA testing uncovered two data export edge cases.\n' +
        '- Target launch shifts by 5 business days to ensure full verification.\n' +
        '- Core reporting features remain on schedule.\n' +
        '- Requesting confirmation for a 20-minute alignment check this Thursday at 10:00 AM.',
    );
    setTone('Professional');
    setLength('standard');
    setError('');
  };

  const handleCopy = async () => {
    if (!result) return;
    const textToCopy = `Subject: ${result.subjectLine}\n\n${result.fullEmailText}`;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      notify('success', 'Email copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('error', 'Clipboard access was blocked. Select and copy the text manually.');
    }
  };

  const handleToneSwitch = (nextTone: EmailTone) => {
    setTone(nextTone);
    if (result) {
      void runGeneration({
        overrideTone: nextTone,
        refinePrompt: `Rewrite this draft in a ${nextTone} tone while preserving all key points.`,
        isRegenerate: true,
      });
    }
  };

  const handleLengthSwitch = (nextLength: EmailLength) => {
    setLength(nextLength);
    if (result) {
      void runGeneration({
        overrideLength: nextLength,
        refinePrompt: `Adjust this email to a ${nextLength} length while preserving clarity and key details.`,
        isRegenerate: true,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
            Smart Email Generator
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Compose polished workplace emails structured with appropriate greetings, body copy, and
            sign-offs.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadSample}
          className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          Load sample inputs
        </button>
      </div>

      <ApiStatusNotice />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Input Form Panel */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="email-recipient" className="block text-xs font-medium text-slate-700">
                Recipient or Audience
              </label>
              <input
                id="email-recipient"
                type="text"
                maxLength={200}
                placeholder="e.g., Hiring Manager, Finance Team, Client Lead"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="email-subject" className="block text-xs font-medium text-slate-700">
                Email Subject or Purpose
              </label>
              <input
                id="email-subject"
                type="text"
                maxLength={200}
                placeholder="e.g., Follow-up on Q4 budget proposal"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="email-points" className="block text-xs font-medium text-slate-700">
                Key Points to Communicate
              </label>
              <textarea
                id="email-points"
                rows={5}
                maxLength={4000}
                placeholder="List the core facts, requests, dates, or context you want included..."
                value={keyPoints}
                onChange={(e) => setKeyPoints(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-y"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-700">Desired Tone</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Desired email tone">
                {TONES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTone(t)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      tone === t
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-700">Response Length</span>
              <div className="inline-flex p-1 bg-slate-100 rounded-lg" role="group" aria-label="Response length">
                {LENGTHS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setLength(item.value)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      length === item.value
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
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

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={loading || !aiHealth.configured}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Drafting...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Generate Email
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
                Reset
              </button>
            </div>
          </form>
        </section>

        {/* Output Preview & Refinement Panel */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Generated Email Draft
              </h2>
              <p className="text-xs text-slate-500">
                {result ? `${tone} tone · ${length} length` : 'Waiting for your prompt'}
              </p>
            </div>

            {result && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void runGeneration({ isRegenerate: true })}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Regenerate
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Email'}
                </button>
              </div>
            )}
          </div>

          {loading && !result ? (
            <div className="p-6 space-y-4">
              <div className="h-5 w-2/3 bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-5/6 bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-4/5 bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-1/3 bg-slate-100 rounded animate-pulse" />
            </div>
          ) : !result ? (
            <div className="p-10 text-center space-y-3">
              <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                <Mail className="w-5 h-5" />
              </div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                No email draft generated yet
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Enter your recipient, subject, and key points on the left, choose a tone, and click{' '}
                <strong>Generate Email</strong> to craft a structured workplace draft.
              </p>
            </div>
          ) : (
            <div className="p-6 space-y-6">
              {/* Quick Tone & Length Adjustment Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-500 mr-1">Adjust tone:</span>
                  {TONES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={loading}
                      onClick={() => handleToneSwitch(t)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        tone === t
                          ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-xs text-slate-500 mr-1">Length:</span>
                  {LENGTHS.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      disabled={loading}
                      onClick={() => handleLengthSwitch(item.value)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        length === item.value
                          ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Formatted Email Output */}
              <div className="space-y-4">
                <div className="pb-3 border-b border-slate-100">
                  <p className="text-xs text-slate-500">Subject Line</p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {result.subjectLine}
                  </p>
                </div>

                <div className="space-y-3 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                  <p>{result.greeting}</p>
                  {result.bodyParagraphs.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                  <p className="pt-1">{result.signOff}</p>
                </div>
              </div>

              {/* Etiquette & Verification Notes */}
              {result.etiquetteNotes && result.etiquetteNotes.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-800">
                    Before You Send — Review Notes
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600">
                    {result.etiquetteNotes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Refine Draft Input */}
              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <label
                  htmlFor="refine-email"
                  className="block text-xs font-medium text-slate-700"
                >
                  Refine this draft
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="refine-email"
                    type="text"
                    maxLength={600}
                    placeholder="e.g., Make the opening warmer and emphasize the Thursday deadline"
                    value={refinementInstruction}
                    onChange={(e) => setRefinementInstruction(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    disabled={loading || !refinementInstruction.trim()}
                    onClick={() =>
                      void runGeneration({
                        refinePrompt: refinementInstruction.trim(),
                        isRegenerate: true,
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Apply Refinement
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      <ResponsibleAiBanner contextHint="Always review AI-generated emails for accuracy, tone, recipient details, and any placeholder text before sending." />
    </div>
  );
}
