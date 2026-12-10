import type { TaskPriority } from '../types/workwise.ts';

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMinutesLabel(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatRelativeTime(isoString: string): string {
  const time = new Date(isoString).getTime();
  if (Number.isNaN(time)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function getPriorityMeta(priority: TaskPriority): {
  label: string;
  textClass: string;
  dotColorClass: string;
} {
  switch (priority) {
    case 'high':
      return {
        label: 'High Priority',
        textClass: 'text-red-700',
        dotColorClass: 'text-red-600',
      };
    case 'medium':
      return {
        label: 'Medium Priority',
        textClass: 'text-amber-700',
        dotColorClass: 'text-amber-600',
      };
    case 'low':
    default:
      return {
        label: 'Low Priority',
        textClass: 'text-slate-600',
        dotColorClass: 'text-slate-500',
      };
  }
}

export function getDeadlineStatus(deadline: string, todayIso: string): {
  label: string;
  toneClass: string;
} {
  if (!deadline || deadline === 'Unspecified') {
    return { label: 'No deadline', toneClass: 'text-slate-500' };
  }
  if (deadline < todayIso) {
    return { label: `Overdue · ${deadline}`, toneClass: 'text-red-700 font-medium' };
  }
  if (deadline === todayIso) {
    return { label: `Due Today · ${deadline}`, toneClass: 'text-amber-700 font-medium' };
  }
  return { label: deadline, toneClass: 'text-slate-600' };
}
