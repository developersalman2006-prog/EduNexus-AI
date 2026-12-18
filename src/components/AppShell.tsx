import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  Bookmark,
  BookOpen,
  Briefcase,
  ClipboardList,
  Code2,
  FileArchive,
  FileCheck2,
  FileText,
  FlaskConical,
  FolderPlus,
  GraduationCap,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  PenTool,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Timer,
  Users,
  X,
} from 'lucide-react';
import { ThemeToggle } from './ui/ThemeToggle.tsx';
import type { AppRoute, UserProfile } from '../shared/types.ts';

interface AppShellProps {
  route: AppRoute;
  user: UserProfile;
  isDemo: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute) => void;
  onSignOut: () => void;
  onSwitchDemoRole?: (role: 'student' | 'faculty' | 'admin') => void;
  unreadNotifications?: number;
  children: React.ReactNode;
}

const ROUTE_TITLES: Record<AppRoute, string> = {
  landing: 'Home',
  login: 'Sign In',
  signup: 'Sign Up',
  dashboard: 'Dashboard',
  assistant: 'AI Assistant',
  materials: 'Study Materials',
  aptitude: 'Aptitude Practice',
  interviews: 'Mock Interviews',
  internships: 'Internship Tracker',
  resume: 'Resume Builder',
  roadmaps: 'Learning Roadmaps',
  analytics: 'Analytics',
  announcements: 'Announcements',
  faculty: 'Faculty Dashboard',
  admin: 'Admin Dashboard',
  settings: 'Profile & Settings',
  'vtu-notes': 'VTU Notes',
  'vtu-handwritten': 'Handwritten Notes',
  'vtu-papers': 'Previous Year Question Papers',
  'vtu-cie-papers': 'CIE Question Papers',
  'vtu-see-papers': 'SEE Question Papers',
  'vtu-syllabus': 'VTU Syllabus',
  'vtu-qbank': 'Question Bank',
  'vtu-lab': 'Lab Manuals',
  'vtu-assignments': 'Assignments',
  'vtu-additional': 'Study Resources',
  'vtu-bookmarks': 'VTU Bookmarks',
  exams: 'Smart Exam Prep',
  revision: 'AI Notes & Revision',
  coding: 'Coding Practice',
  community: 'Student Community',
  library: 'Digital Library',
  notifications: 'Smart Notifications',
};

export const AppShell: React.FC<AppShellProps> = ({
  route,
  user,
  isDemo,
  theme,
  onToggleTheme,
  onNavigate,
  onSignOut,
  onSwitchDemoRole,
  unreadNotifications = 0,
  children,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems: Array<{ id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'assistant', label: 'AI Assistant', icon: MessageSquare },
    { id: 'exams', label: 'Smart Exam Prep', icon: Timer },
    { id: 'revision', label: 'AI Revision', icon: Sparkles },
    { id: 'coding', label: 'Coding Practice', icon: Code2 },
    { id: 'library', label: 'Digital Library', icon: Library },
    { id: 'community', label: 'Community', icon: Users },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'materials', label: 'Study Materials', icon: BookOpen },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'announcements', label: 'Announcements', icon: Bell },
  ];

  const careerItems: Array<{ id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'aptitude', label: 'Aptitude', icon: Target },
    { id: 'interviews', label: 'Mock Interviews', icon: Mic },
    { id: 'internships', label: 'Internship Tracker', icon: Briefcase },
    { id: 'resume', label: 'Resume Builder', icon: FileText },
    { id: 'roadmaps', label: 'Learning Roadmaps', icon: Layers },
  ];

  const vtuItems: Array<{ id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'vtu-notes', label: 'VTU Notes', icon: FileText },
    { id: 'vtu-handwritten', label: 'Handwritten Notes', icon: PenTool },
    { id: 'vtu-papers', label: 'Question Papers', icon: FileArchive },
    { id: 'vtu-cie-papers', label: 'CIE Papers', icon: ClipboardList },
    { id: 'vtu-see-papers', label: 'SEE Papers', icon: FileArchive },
    { id: 'vtu-syllabus', label: 'VTU Syllabus', icon: FileCheck2 },
    { id: 'vtu-qbank', label: 'Question Bank', icon: HelpCircle },
    { id: 'vtu-lab', label: 'Lab Manuals', icon: FlaskConical },
    { id: 'vtu-assignments', label: 'Assignments', icon: BookOpen },
    { id: 'vtu-additional', label: 'Study Resources', icon: FolderPlus },
    { id: 'vtu-bookmarks', label: 'Bookmarks', icon: Bookmark },
  ];

  const roleItems: Array<{ id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [];
  if (user.role === 'faculty' || user.role === 'admin') {
    roleItems.push({ id: 'faculty', label: 'Faculty Dashboard', icon: GraduationCap });
  }
  if (user.role === 'admin') {
    roleItems.push({ id: 'admin', label: 'Admin Dashboard', icon: ShieldCheck });
  }

  const handleNav = (id: AppRoute) => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => handleNav('landing')}
          className="text-lg font-bold tracking-tight text-slate-900 dark:text-white cursor-pointer whitespace-nowrap"
        >
          EduNexus AI
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-blue-700 text-white dark:bg-blue-600'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 space-y-1">
          <p className="px-3 pb-1 text-xs font-medium text-slate-400 dark:text-slate-500">
            Career &amp; Placement
          </p>
          {careerItems.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-700 text-white dark:bg-blue-600'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 space-y-1">
          <p className="px-3 pb-1 text-xs font-medium text-slate-400 dark:text-slate-500">
            VTU Study Hub
          </p>
          {vtuItems.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-700 text-white dark:bg-blue-600'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {roleItems.length > 0 && (
          <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 space-y-1">
            <p className="px-3 pb-1 text-xs font-medium text-slate-400 dark:text-slate-500">
              Management
            </p>
            {roleItems.map((item) => {
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-blue-700 text-white dark:bg-blue-600'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="pt-4 mt-4 border-t border-slate-200 dark:border-slate-800 space-y-1">
          <button
            type="button"
            onClick={() => handleNav('settings')}
            className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              route === 'settings'
                ? 'bg-blue-700 text-white dark:bg-blue-600'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>Settings</span>
          </button>
        </div>
      </nav>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-3">
        {isDemo && onSwitchDemoRole && (
          <div>
            <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400 mb-1.5">
              Demo Preview Role
            </p>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(['student', 'faculty', 'admin'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onSwitchDemoRole(r)}
                  className={`py-1 text-[11px] font-medium rounded-md capitalize transition-colors cursor-pointer ${
                    user.role === r
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {user.fullName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 capitalize truncate">
              {user.role} · {user.department}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label={isDemo ? 'Exit demo preview' : 'Sign out'}
            title={isDemo ? 'Exit demo preview' : 'Sign out'}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full border-r border-slate-200 dark:border-slate-800">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
                EduNexus AI
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <h1 className="font-semibold text-slate-900 dark:text-white truncate">
                {ROUTE_TITLES[route]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isDemo && (
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="hidden sm:inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/70 transition-colors cursor-pointer whitespace-nowrap"
              >
                Demo mode — Sign in to save
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              aria-label="Notifications"
              className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-700 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto animate-fade-in">
          {children}
        </main>
      </div>
    </div>
  );
};
