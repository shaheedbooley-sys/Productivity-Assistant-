import { CalendarCheck2, FileText, Mail, Menu } from 'lucide-react';
import type { NavSection } from '../types/workwise.ts';

interface TopBarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenMobileMenu: () => void;
}

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  email: 'Smart Email Generator',
  meeting: 'Meeting Notes Summarizer',
  planner: 'AI Task Planner',
  settings: 'Settings',
};

export function TopBar({ activeSection, onSelectSection, onOpenMobileMenu }: TopBarProps) {
  const quickAction =
    activeSection === 'dashboard'
      ? { label: 'Plan Tasks', target: 'planner' as NavSection, icon: CalendarCheck2 }
      : activeSection === 'email'
        ? { label: 'Meeting Summarizer', target: 'meeting' as NavSection, icon: FileText }
        : activeSection === 'meeting'
          ? { label: 'AI Task Planner', target: 'planner' as NavSection, icon: CalendarCheck2 }
          : activeSection === 'planner'
            ? { label: 'Smart Email', target: 'email' as NavSection, icon: Mail }
            : { label: 'Back to Dashboard', target: 'dashboard' as NavSection, icon: CalendarCheck2 };

  const ActionIcon = quickAction.icon;

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
          <button
            type="button"
            onClick={() => onSelectSection('dashboard')}
            className="text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            WorkWise AI
          </button>
          <span className="text-slate-300 select-none" aria-hidden="true">
            /
          </span>
          <span className="font-display font-semibold text-slate-900 truncate">
            {SECTION_TITLES[activeSection]}
          </span>
        </nav>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={() => onSelectSection(quickAction.target)}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ActionIcon className="w-3.5 h-3.5" />
          {quickAction.label}
        </button>
      </div>
    </header>
  );
}
