import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Flag,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { ApiStatusNotice } from '../components/ApiStatusNotice.tsx';
import { ResponsibleAiBanner } from '../components/ResponsibleAiBanner.tsx';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import {
  formatMinutesLabel,
  getDeadlineStatus,
  getPriorityMeta,
  getTodayIsoDate,
} from '../lib/formatters.ts';
import type {
  FocusPreference,
  PlanningHorizon,
  TaskPlanResponse,
  TaskPriority,
} from '../types/workwise.ts';

export function TaskPlannerView() {
  const {
    aiHealth,
    preferences,
    tasks,
    addTask,
    toggleTaskCompletion,
    deleteTask,
    applyScheduleToTasks,
    logActivity,
    notify,
  } = useWorkspace();

  const todayIso = getTodayIsoDate();

  // Add Task Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState(todayIso);
  const [estimatedMinutes, setEstimatedMinutes] = useState('45');
  const [priorityPref, setPriorityPref] = useState<TaskPriority | 'auto'>('auto');
  const [formError, setFormError] = useState('');

  // Planner Controls
  const [horizon, setHorizon] = useState<PlanningHorizon>('daily');
  const [workingHoursStart, setWorkingHoursStart] = useState(preferences.workingHoursStart);
  const [workingHoursEnd, setWorkingHoursEnd] = useState(preferences.workingHoursEnd);
  const [focusPreference, setFocusPreference] = useState<FocusPreference>('balanced');
  const [taskFilter, setTaskFilter] = useState<'all' | 'pending' | 'completed'>('all');

  // AI Plan State
  const [loading, setLoading] = useState(false);
  const [planError, setPlanError] = useState('');
  const [plan, setPlan] = useState<TaskPlanResponse | null>(null);
  const [scheduleApplied, setScheduleApplied] = useState(false);

  const completedTasks = tasks.filter((t) => t.completed);
  const pendingTasks = tasks.filter((t) => !t.completed);
  const progressPercent =
    tasks.length > 0 ? Math.round((completedTasks.length / tasks.length) * 100) : 0;

  const filteredTasks = tasks.filter((t) => {
    if (taskFilter === 'pending') return !t.completed;
    if (taskFilter === 'completed') return t.completed;
    return true;
  });

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Please enter a task title.');
      return;
    }
    const mins = Number(estimatedMinutes);
    if (!Number.isFinite(mins) || mins < 5 || mins > 1440) {
      setFormError('Estimated time must be between 5 and 1440 minutes.');
      return;
    }

    await addTask({
      title: cleanTitle,
      description: description.trim(),
      deadline: deadline || todayIso,
      estimatedMinutes: Math.round(mins),
      priority: priorityPref === 'auto' ? 'medium' : priorityPref,
    });

    setTitle('');
    setDescription('');
    setEstimatedMinutes('45');
    setPriorityPref('auto');
    notify('success', 'Task added to your planner.');
  };

  const handleGeneratePlan = async (targetHorizon?: PlanningHorizon) => {
    const activeHorizon = targetHorizon ?? horizon;
    if (pendingTasks.length === 0) {
      setPlanError('Add at least one incomplete task before generating a schedule.');
      return;
    }
    if (workingHoursStart >= workingHoursEnd) {
      setPlanError('Working hours end time must be later than start time.');
      return;
    }

    setPlanError('');
    setLoading(true);
    setScheduleApplied(false);

    try {
      const response = await fetch('/api/ai/task-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tasks: pendingTasks.map((t) => ({
            id: t.id,
            title: t.title,
            description: t.description,
            deadline: t.deadline || 'Unspecified',
            estimatedMinutes: t.estimatedMinutes,
            priorityPreference: t.priority,
          })),
          planningHorizon: activeHorizon,
          workingHoursStart,
          workingHoursEnd,
          focusPreference,
          referenceDate: todayIso,
        }),
      });

      const data = (await response.json()) as TaskPlanResponse & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate schedule.');
      }

      setPlan(data);
      await logActivity({
        tool: 'planner',
        title: `Generated ${activeHorizon} AI schedule`,
        detail: `${data.scheduleBlocks.length} blocks · ${data.schedulingConflicts.length} alerts`,
      });
      notify('success', `Generated ${activeHorizon} schedule recommendation.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate schedule right now.';
      setPlanError(msg);
      notify('error', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleApplySchedule = async () => {
    if (!plan) return;
    const updates = plan.prioritizedTasks.map((item) => ({
      taskId: item.taskId,
      priority: item.assignedPriority,
      scheduledSlot: item.recommendedSlot,
      scheduledDay: item.recommendedDay,
    }));
    await applyScheduleToTasks(updates);
    setScheduleApplied(true);
    notify('success', 'Recommended priorities and time slots applied to your tasks.');
  };

  // Group schedule blocks by dayLabel for clean daily/weekly timeline display
  const blocksByDay = (plan?.scheduleBlocks ?? []).reduce<Record<string, TaskPlanResponse['scheduleBlocks']>>(
    (acc, block) => {
      const day = block.dayLabel || 'Scheduled';
      if (!acc[day]) acc[day] = [];
      acc[day].push(block);
      return acc;
    },
    {},
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 tracking-tight">
            AI Task Planner &amp; Scheduler
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Organize tasks, detect capacity conflicts, and build realistic daily or weekly schedules
            within your working hours.
          </p>
        </div>

        {/* Daily / Weekly Planning View Switch */}
        <div
          className="inline-flex p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto"
          role="group"
          aria-label="Planning horizon view"
        >
          <button
            type="button"
            onClick={() => setHorizon('daily')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              horizon === 'daily'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daily View
          </button>
          <button
            type="button"
            onClick={() => setHorizon('weekly')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              horizon === 'weekly'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Weekly View
          </button>
        </div>
      </div>

      <ApiStatusNotice />

      {/* Progress Tracker Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-800">Task Completion Progress</span>
          <span className="text-slate-600 tabular-nums">
            {completedTasks.length} of {tasks.length} completed ({progressPercent}%)
          </span>
        </div>
        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-indigo-600 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Add Task + Task List */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Add New Task</h2>

            <form onSubmit={(e) => void handleAddTask(e)} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="task-title" className="block text-xs font-medium text-slate-700">
                  Task Title
                </label>
                <input
                  id="task-title"
                  type="text"
                  maxLength={160}
                  placeholder="e.g., Prepare quarterly budget briefing"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="task-desc" className="block text-xs font-medium text-slate-700">
                  Description <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <textarea
                  id="task-desc"
                  rows={2}
                  maxLength={800}
                  placeholder="Scope, dependencies, or key deliverables..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label htmlFor="task-deadline" className="block text-xs font-medium text-slate-700">
                    Deadline
                  </label>
                  <input
                    id="task-deadline"
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="task-mins" className="block text-xs font-medium text-slate-700">
                    Est. Minutes
                  </label>
                  <input
                    id="task-mins"
                    type="number"
                    min={5}
                    max={1440}
                    step={5}
                    value={estimatedMinutes}
                    onChange={(e) => setEstimatedMinutes(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="task-prio" className="block text-xs font-medium text-slate-700">
                    Priority
                  </label>
                  <select
                    id="task-prio"
                    value={priorityPref}
                    onChange={(e) => setPriorityPref(e.target.value as TaskPriority | 'auto')}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  >
                    <option value="auto">AI Auto</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Task
              </button>
            </form>
          </section>

          {/* Task List */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Task Backlog ({tasks.length})
              </h2>

              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                {(['all', 'pending', 'completed'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTaskFilter(tab)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                      taskFilter === tab
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {filteredTasks.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No tasks match the current filter.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filteredTasks.map((task) => {
                  const prio = getPriorityMeta(task.priority);
                  const deadlineInfo = getDeadlineStatus(task.deadline, todayIso);
                  return (
                    <li
                      key={task.id}
                      className="p-4 flex items-start gap-3 hover:bg-slate-50/70 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => void toggleTaskCompletion(task.id)}
                        aria-label={
                          task.completed
                            ? `Mark "${task.title}" incomplete`
                            : `Mark "${task.title}" completed`
                        }
                        className="mt-0.5 text-slate-400 hover:text-indigo-600 shrink-0 cursor-pointer"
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
                        {task.description && (
                          <p className="text-xs text-slate-500 line-clamp-2">{task.description}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums">
                          <span className={`inline-flex items-center gap-1 ${prio.textClass}`}>
                            <Flag className="w-3 h-3" />
                            {prio.label}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Clock className="w-3 h-3" />
                            {formatMinutesLabel(task.estimatedMinutes)}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className={deadlineInfo.toneClass}>{deadlineInfo.label}</span>
                        </div>
                        {task.scheduledSlot && (
                          <p className="text-[11px] font-mono text-indigo-700">
                            Scheduled: {task.scheduledDay ? `${task.scheduledDay} · ` : ''}
                            {task.scheduledSlot}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => void deleteTask(task.id)}
                        aria-label={`Delete task "${task.title}"`}
                        className="text-slate-400 hover:text-red-600 p-1 rounded transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Right Column: AI Schedule Generator & Organized Timeline */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Schedule Parameters
                </h2>
                <p className="text-xs text-slate-500">
                  Plans strictly within your stated hours without accessing external calendars.
                </p>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                {pendingTasks.length} open tasks queued
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="plan-start" className="block text-xs font-medium text-slate-700">
                  Work Start
                </label>
                <input
                  id="plan-start"
                  type="time"
                  value={workingHoursStart}
                  onChange={(e) => setWorkingHoursStart(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="plan-end" className="block text-xs font-medium text-slate-700">
                  Work End
                </label>
                <input
                  id="plan-end"
                  type="time"
                  value={workingHoursEnd}
                  onChange={(e) => setWorkingHoursEnd(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="plan-focus" className="block text-xs font-medium text-slate-700">
                  Focus Strategy
                </label>
                <select
                  id="plan-focus"
                  value={focusPreference}
                  onChange={(e) => setFocusPreference(e.target.value as FocusPreference)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                >
                  <option value="balanced">Balanced Mix</option>
                  <option value="deep-work-morning">Deep Work Morning</option>
                  <option value="quick-wins-first">Quick Wins First</option>
                </select>
              </div>
            </div>

            {planError && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{planError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={loading || !aiHealth.configured || pendingTasks.length === 0}
                onClick={() => void handleGeneratePlan()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Optimizing {horizon} plan...
                  </>
                ) : (
                  <>
                    <CalendarCheck2 className="w-4 h-4" />
                    Generate {horizon === 'daily' ? 'Daily' : 'Weekly'} Schedule
                  </>
                )}
              </button>

              {plan && (
                <>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleGeneratePlan()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    Regenerate
                  </button>

                  <button
                    type="button"
                    disabled={scheduleApplied}
                    onClick={() => void handleApplySchedule()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100/80 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {scheduleApplied ? 'Applied to Task List' : 'Apply Schedule to Tasks'}
                  </button>
                </>
              )}
            </div>
          </section>

          {/* AI Schedule Timeline Output */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recommended {horizon === 'daily' ? 'Daily' : 'Weekly'} Schedule
              </h2>
              {plan && (
                <span className="text-xs text-slate-500 tabular-nums">
                  {plan.scheduleBlocks.length} time blocks
                </span>
              )}
            </div>

            {loading && !plan ? (
              <div className="p-6 space-y-4">
                <div className="h-5 w-3/4 bg-slate-100 rounded animate-pulse" />
                <div className="h-16 w-full bg-slate-100 rounded animate-pulse" />
                <div className="h-16 w-full bg-slate-100 rounded animate-pulse" />
              </div>
            ) : !plan ? (
              <div className="p-10 text-center space-y-3">
                <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                  <Calendar className="w-5 h-5" />
                </div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  No AI schedule generated yet
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Select Daily or Weekly planning above, confirm your available working hours, and
                  click <strong>Generate Schedule</strong> to prioritize your backlog and detect
                  scheduling conflicts.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {/* Summary */}
                <div className="p-6 space-y-2">
                  <h3 className="text-xs font-semibold text-slate-500">Planning Summary</h3>
                  <p className="text-sm text-slate-800 leading-relaxed">{plan.summary}</p>
                </div>

                {/* Conflicts & Capacity Alerts */}
                {plan.schedulingConflicts.length > 0 && (
                  <div className="p-6 space-y-3">
                    <h3 className="text-xs font-semibold text-slate-500">
                      Scheduling Conflicts &amp; Capacity Notes
                    </h3>
                    <div className="space-y-2.5">
                      {plan.schedulingConflicts.map((conflict, idx) => (
                        <div
                          key={idx}
                          className={`p-3.5 rounded-lg border text-xs space-y-1 ${
                            conflict.severity === 'warning'
                              ? 'bg-amber-50 border-amber-200 text-amber-950'
                              : 'bg-slate-50 border-slate-200 text-slate-800'
                          }`}
                        >
                          <div className="flex items-start gap-2 font-medium">
                            {conflict.severity === 'warning' ? (
                              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                            ) : (
                              <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                            )}
                            <span>{conflict.description}</span>
                          </div>
                          <p className="pl-6 text-slate-600">{conflict.suggestion}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Organized Timeline */}
                <div className="p-6 space-y-5">
                  <h3 className="text-xs font-semibold text-slate-500">
                    Suggested Time-Blocked Timeline
                  </h3>

                  {Object.keys(blocksByDay).length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No time blocks could be fitted inside the selected window.
                    </p>
                  ) : (
                    <div className="space-y-5">
                      {Object.entries(blocksByDay).map(([dayLabel, blocks]) => (
                        <div key={dayLabel} className="space-y-2.5">
                          <h4 className="text-xs font-semibold text-slate-800 pb-1 border-b border-slate-100">
                            {dayLabel}
                          </h4>
                          <div className="space-y-2">
                            {blocks.map((block, idx) => {
                              const prio = getPriorityMeta(block.priority);
                              return (
                                <div
                                  key={`${block.taskId}-${idx}`}
                                  className="p-3.5 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-start justify-between gap-2.5"
                                >
                                  <div className="space-y-1 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                                      <span className="font-mono font-medium text-indigo-700">
                                        {block.timeWindow}
                                      </span>
                                      <span className="text-slate-300" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="text-slate-500">
                                        {formatMinutesLabel(block.durationMinutes)}
                                      </span>
                                      <span className="text-slate-300" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className={`inline-flex items-center gap-1 ${prio.textClass}`}>
                                        <Flag className="w-3 h-3" />
                                        {prio.label}
                                      </span>
                                    </div>
                                    <p className="text-sm font-medium text-slate-900">
                                      {block.taskTitle}
                                    </p>
                                    <p className="text-xs text-slate-600">{block.notes}</p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Workload Recommendations */}
                {plan.workloadRecommendations.length > 0 && (
                  <div className="p-6 bg-slate-50/80 space-y-2">
                    <h3 className="text-xs font-semibold text-slate-700">
                      Workload Management Recommendations
                    </h3>
                    <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-600 leading-relaxed">
                      {plan.workloadRecommendations.map((rec, idx) => (
                        <li key={idx}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      <ResponsibleAiBanner contextHint="AI-generated schedules and time estimates are advisory suggestions, not guarantees. WorkWise AI does not inspect or modify external calendars." />
    </div>
  );
}
