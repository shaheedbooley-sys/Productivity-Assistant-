import { useState, type FormEvent } from 'react';
import { CheckCircle2, Cloud, LogIn, LogOut, RotateCcw, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import type { EmailTone } from '../types/workwise.ts';

const TONES: EmailTone[] = ['Formal', 'Friendly', 'Persuasive', 'Professional', 'Concise'];

export function SettingsView() {
  const {
    user,
    authReady,
    aiHealth,
    preferences,
    updatePreferences,
    signInWithGoogle,
    signOutUser,
    resetLocalWorkspace,
    refreshAiHealth,
  } = useWorkspace();

  const [displayName, setDisplayName] = useState(preferences.displayName);
  const [workingHoursStart, setWorkingHoursStart] = useState(preferences.workingHoursStart);
  const [workingHoursEnd, setWorkingHoursEnd] = useState(preferences.workingHoursEnd);
  const [defaultEmailTone, setDefaultEmailTone] = useState<EmailTone>(preferences.defaultEmailTone);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = displayName.trim();
    if (!cleanName) {
      setFormError('Display name cannot be empty.');
      return;
    }
    if (workingHoursStart >= workingHoursEnd) {
      setFormError('End of working hours must be later than the start time.');
      return;
    }

    setSaving(true);
    try {
      await updatePreferences({
        displayName: cleanName,
        workingHoursStart,
        workingHoursEnd,
        defaultEmailTone,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h1 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
          Workspace Settings
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Configure planning defaults, cloud synchronization, and review Responsible AI safeguards.
        </p>
      </div>

      {/* Workspace Preferences Form */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Profile &amp; Tool Defaults
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Applied automatically across your Dashboard, Email Generator, and Task Planner.
          </p>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="pref-name" className="block text-xs font-medium text-slate-700">
                Display Name
              </label>
              <input
                id="pref-name"
                type="text"
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pref-tone" className="block text-xs font-medium text-slate-700">
                Default Email Tone
              </label>
              <select
                id="pref-tone"
                value={defaultEmailTone}
                onChange={(e) => setDefaultEmailTone(e.target.value as EmailTone)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              >
                {TONES.map((tone) => (
                  <option key={tone} value={tone}>
                    {tone}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pref-start" className="block text-xs font-medium text-slate-700">
                Default Working Hours Start
              </label>
              <input
                id="pref-start"
                type="time"
                value={workingHoursStart}
                onChange={(e) => setWorkingHoursStart(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pref-end" className="block text-xs font-medium text-slate-700">
                Default Working Hours End
              </label>
              <input
                id="pref-end"
                type="time"
                value={workingHoursEnd}
                onChange={(e) => setWorkingHoursEnd(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {formError}
            </p>
          )}

          <div className="pt-1 flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>
      </section>

      {/* Cloud Sync & AI Service Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-5 h-5 text-indigo-600" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Account &amp; Sync
            </h2>
          </div>

          {authReady && user ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">
                Signed in as <strong className="text-slate-900">{user.email}</strong>. Tasks and
                preferences are synced to your private cloud workspace.
              </p>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">
                Currently using browser local storage. Sign in with Google to persist tasks and
                activity securely in the cloud.
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  disabled={!authReady}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign in with Google
                </button>
                <button
                  type="button"
                  onClick={resetLocalWorkspace}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset local data
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              AI Engine Readiness
            </h2>
            <button
              type="button"
              onClick={() => void refreshAiHealth()}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
            >
              Refresh
            </button>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${
                  aiHealth.configured ? 'text-emerald-600' : 'text-amber-600'
                }`}
              />
              <span className="font-medium text-slate-800">
                {aiHealth.configured
                  ? `Connected · ${aiHealth.modelLabel}`
                  : 'API key configuration required in Settings > Secrets'}
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              All AI requests are processed exclusively on the server using environment-managed
              credentials. Raw email drafts and meeting transcripts are not persisted to the
              database.
            </p>
          </div>
        </section>
      </div>

      {/* Responsible AI & Privacy Guidelines */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-indigo-600" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Responsible AI &amp; Privacy Guidelines
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-slate-600 leading-relaxed">
          <div className="space-y-2">
            <p className="font-medium text-slate-800">Verification &amp; Human Oversight</p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs">
              <li>AI-generated outputs may contain inaccuracies or phrasing gaps.</li>
              <li>Review every generated email carefully before sending to external recipients.</li>
              <li>Verify meeting summaries, owners, and deadlines against original notes.</li>
              <li>Treat AI-generated task schedules as planning suggestions, not guarantees.</li>
            </ul>
          </div>
          <div className="space-y-2">
            <p className="font-medium text-slate-800">Data Minimization &amp; Workplace Safety</p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs">
              <li>
                Avoid submitting confidential legal, medical, HR, or financial credentials into AI
                prompts.
              </li>
              <li>
                WorkWise AI does not replace professional judgment or human accountability.
              </li>
              <li>
                Unmentioned participants, decisions, or due dates in meeting notes are marked
                Unspecified rather than guessed.
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
