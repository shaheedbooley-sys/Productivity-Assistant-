import {
  AlertCircle,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  Flag,
  Mail,
} from 'lucide-react';
import { ApiStatusNotice } from '../components/ApiStatusNotice.tsx';
import { ResponsibleAiBanner } from '../components/ResponsibleAiBanner.tsx';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import {
  formatMinutesLabel,
  formatRelativeTime,
  getDeadlineStatus,
  getPriorityMeta,
  getTodayIsoDate,
} from '../lib/formatters.ts';
import type { NavSection } from '../types/workwise.ts';

interface DashboardViewProps {
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({ onNavigate }: DashboardViewProps) {
  const { preferences, tasks, activities, toggleTaskCompletion } = useWorkspace();
  const todayIso = getTodayIsoDate();

  const hour = new Date().getHours();
  const timeGreeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  const completedCount = tasks.filter((t) => t.completed).length;
  const totalCount = tasks.length;
  const pendingTasks = tasks.filter((t) => !t.completed);
  const dueTodayOrOverdue = pendingTasks.filter(
    (t) => t.deadline && t.deadline <= todayIso,
  );
  const remainingMinutes = pendingTasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);

  const todaysTasks = tasks.filter(
    (t) => t.scheduledDay === todayIso || t.deadline === todayIso || t.scheduledDay === 'Today',
  );
  const visibleTodayTasks = todaysTasks.length > 0 ? todaysTasks : tasks.slice(0, 5);

  const upcomingDeadlines = [...pendingTasks]
    .filter((t) => Boolean(t.deadline))
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 6);

  const featureCards = [
    {
      id: 'email' as NavSection,
      title: 'Smart Email Generator',
      summary:
        'Draft structured, audience-aware workplace emails across five selectable tones with instant refinement.',
      meta: 'Drafting · Tone Control · Refinement',
      cta: 'Open Email Generator',
      icon: Mail,
    },
    {
      id: 'meeting' as NavSection,
      title: 'Meeting Notes Summarizer',
      summary:
        'Convert raw transcripts into verified overviews, key decisions, and action items with explicit gap flagging.',
      meta: 'Overview · Decisions · Action Items',
      cta: 'Open Summarizer',
      icon: FileText,
    },
    {
      id: 'planner' as NavSection,
      title: 'AI Task Planner',
      summary:
        'Prioritize workloads, detect capacity conflicts, and build realistic daily or weekly time-blocked plans.',
      meta: 'Priority Ranking · Conflict Checks · Timeline',
      cta: 'Open Task Planner',
      icon: CalendarCheck2,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500">{formattedDate}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 tracking-tight text-balance">
            {timeGreeting}, {preferences.displayName}
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
            Organize communications, distill meeting outcomes, and structure your workload from one
            unified workspace.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 text-xs text-slate-500 tabular-nums">
          <span>
            Working window: {preferences.workingHoursStart}–{preferences.workingHoursEnd}
          </span>
        </div>
      </section>

      <ApiStatusNotice />

      {/* Productivity Statistics Strip */}
      <section
        aria-label="Productivity statistics"
        className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
      >
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Tasks Completed</p>
          <p className="font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {completedCount}
            <span className="text-sm font-normal text-slate-400"> / {totalCount}</span>
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0}% completion rate
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Active Workload</p>
          <p className="font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {pendingTasks.length}
          </p>
          <p className="text-xs text-slate-500">Pending tasks remaining</p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Due Today / Overdue</p>
          <p
            className={`font-display text-2xl font-semibold tabular-nums ${
              dueTodayOrOverdue.length > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {dueTodayOrOverdue.length}
          </p>
          <p className="text-xs text-slate-500">Priority attention items</p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Estimated Effort Left</p>
          <p className="font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {formatMinutesLabel(remainingMinutes)}
          </p>
          <p className="text-xs text-slate-500">Across open tasks</p>
        </div>
      </section>

      {/* AI Tools Overview & Quick Access Cards */}
      <section aria-label="AI productivity tools" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            AI Productivity Tools
          </h2>
          <span className="text-xs text-slate-500">3 specialized workspaces</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {featureCards.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.id}
                className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5 hover:border-indigo-300 transition-colors"
              >
                <div className="space-y-3">
                  <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs text-slate-500">{card.meta}</p>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {card.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{card.summary}</p>
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => onNavigate(card.id)}
                    className="inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap cursor-pointer"
                  >
                    {card.cta}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Operational Split: Today's Tasks & Upcoming Deadlines + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Today's Tasks */}
        <section
          aria-label="Today's tasks"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Today&apos;s Tasks
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Check off completed items or open the planner to reorganize priorities.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage all
            </button>
          </div>

          {visibleTodayTasks.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-medium text-slate-800">No tasks added yet</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Add your responsibilities in the AI Task Planner to generate a prioritized daily
                schedule.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer"
              >
                Go to Task Planner
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {visibleTodayTasks.map((task) => {
                const prio = getPriorityMeta(task.priority);
                return (
                  <li
                    key={task.id}
                    className="px-6 py-3.5 flex items-start gap-3.5 hover:bg-slate-50/80 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => void toggleTaskCompletion(task.id)}
                      aria-label={
                        task.completed
                          ? `Mark "${task.title}" as incomplete`
                          : `Mark "${task.title}" as completed`
                      }
                      className="mt-0.5 text-slate-400 hover:text-indigo-600 transition-colors shrink-0 cursor-pointer"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <p
                        className={`text-sm font-medium ${
                          task.completed ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 tabular-nums">
                        <span className={`inline-flex items-center gap-1 ${prio.textClass}`}>
                          <Flag className="w-3 h-3" />
                          {prio.label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatMinutesLabel(task.estimatedMinutes)}
                        </span>
                        {task.scheduledSlot && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-700 font-mono text-[11px]">
                              {task.scheduledSlot}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right Column: Upcoming Deadlines & Recent Activity */}
        <div className="lg:col-span-5 space-y-6">
          {/* Upcoming Deadlines */}
          <section
            aria-label="Upcoming deadlines"
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Upcoming Deadlines
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {upcomingDeadlines.length} open
              </span>
            </div>

            {upcomingDeadlines.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                All tasks with deadlines are completed.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {upcomingDeadlines.map((task) => {
                  const status = getDeadlineStatus(task.deadline, todayIso);
                  return (
                    <li
                      key={task.id}
                      className="px-6 py-3 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-800 truncate">{task.title}</p>
                        <p className={`text-xs mt-0.5 tabular-nums ${status.toneClass}`}>
                          {status.label}
                        </p>
                      </div>
                      {task.deadline <= todayIso && (
                        <AlertCircle
                          className={`w-4 h-4 shrink-0 ${
                            task.deadline < todayIso ? 'text-red-600' : 'text-amber-600'
                          }`}
                          aria-label="Urgent deadline"
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Recent Activity */}
          <section
            aria-label="Recent AI activity"
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent Activity
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {activities.length} logged
              </span>
            </div>

            {activities.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-xs text-slate-600">
                  No AI tool activity recorded yet in this session.
                </p>
                <p className="text-xs text-slate-400">
                  Draft an email, summarize meeting notes, or generate a schedule to see activity
                  here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {activities.slice(0, 5).map((item) => {
                  const ToolIcon =
                    item.tool === 'email'
                      ? Mail
                      : item.tool === 'meeting'
                        ? FileText
                        : CalendarCheck2;
                  return (
                    <li key={item.id} className="px-6 py-3.5 flex items-start gap-3">
                      <ToolIcon className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-800 truncate">{item.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {item.detail} ·{' '}
                          <span className="tabular-nums">{formatRelativeTime(item.createdAt)}</span>
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      <ResponsibleAiBanner />
    </div>
  );
}
