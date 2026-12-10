import { useState } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'motion/react';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { ToastContainer } from './components/ToastContainer.tsx';
import { TopBar } from './components/TopBar.tsx';
import { WorkspaceProvider } from './context/WorkspaceContext.tsx';
import type { NavSection } from './types/workwise.ts';
import { DashboardView } from './views/DashboardView.tsx';
import { EmailGeneratorView } from './views/EmailGeneratorView.tsx';
import { MeetingSummarizerView } from './views/MeetingSummarizerView.tsx';
import { SettingsView } from './views/SettingsView.tsx';
import { TaskPlannerView } from './views/TaskPlannerView.tsx';

function WorkspaceShell() {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const renderSection = () => {
    switch (activeSection) {
      case 'email':
        return <EmailGeneratorView />;
      case 'meeting':
        return <MeetingSummarizerView />;
      case 'planner':
        return <TaskPlannerView />;
      case 'settings':
        return <SettingsView />;
      case 'dashboard':
      default:
        return <DashboardView onNavigate={setActiveSection} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-7 max-w-7xl w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {renderSection()}
            </motion.div>
          </AnimatePresence>
        </main>

        <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 lg:px-8 py-4 text-xs text-slate-500">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <span>WorkWise AI · Intelligent Workplace Productivity Platform</span>
            <span>
              AI outputs are advisory. Verify critical details and avoid entering confidential data.
            </span>
          </div>
        </footer>
      </div>

      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <WorkspaceProvider>
          <WorkspaceShell />
        </WorkspaceProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
