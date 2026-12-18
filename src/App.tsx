import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, logOut } from './lib/firebase.ts';
import { apiGet, apiSend } from './lib/api.ts';
import { LandingPage } from './components/LandingPage.tsx';
import { AuthPage } from './components/AuthPage.tsx';
import { AppShell } from './components/AppShell.tsx';
import { DashboardPage } from './components/pages/DashboardPage.tsx';
import { AiAssistantPage } from './components/pages/AiAssistantPage.tsx';
import { StudyMaterialsPage } from './components/pages/StudyMaterialsPage.tsx';
import { AptitudePracticePage } from './components/pages/AptitudePracticePage.tsx';
import { MockInterviewsPage } from './components/pages/MockInterviewsPage.tsx';
import { InternshipTrackerPage } from './components/pages/InternshipTrackerPage.tsx';
import { ResumeBuilderPage } from './components/pages/ResumeBuilderPage.tsx';
import { LearningRoadmapsPage } from './components/pages/LearningRoadmapsPage.tsx';
import { AnalyticsPage } from './components/pages/AnalyticsPage.tsx';
import { AnnouncementsPage } from './components/pages/AnnouncementsPage.tsx';
import { FacultyDashboardPage } from './components/pages/FacultyDashboardPage.tsx';
import { AdminDashboardPage } from './components/pages/AdminDashboardPage.tsx';
import { SettingsPage } from './components/pages/SettingsPage.tsx';
import { VtuNotesPortalPage } from './components/pages/VtuNotesPortalPage.tsx';
import { VtuQuestionPapersPage } from './components/pages/VtuQuestionPapersPage.tsx';
import { VtuStudyHubPage } from './components/pages/VtuStudyHubPage.tsx';
import { SmartExamPrepPage } from './components/pages/SmartExamPrepPage.tsx';
import { AiRevisionPage } from './components/pages/AiRevisionPage.tsx';
import { CodingPracticePage } from './components/pages/CodingPracticePage.tsx';
import { CommunityPage } from './components/pages/CommunityPage.tsx';
import { DigitalLibraryPage } from './components/pages/DigitalLibraryPage.tsx';
import { NotificationsPage } from './components/pages/NotificationsPage.tsx';
import type { AppRoute, UserProfile, UserRole } from './shared/types.ts';

const ROUTE_TO_PATH: Record<AppRoute, string> = {
  landing: '/',
  login: '/login',
  signup: '/signup',
  dashboard: '/dashboard',
  materials: '/study-materials',
  'vtu-notes': '/vtu-notes',
  'vtu-handwritten': '/handwritten-notes',
  'vtu-papers': '/question-papers',
  'vtu-cie-papers': '/cie-papers',
  'vtu-see-papers': '/see-papers',
  'vtu-syllabus': '/vtu-syllabus',
  'vtu-qbank': '/question-bank',
  'vtu-lab': '/lab-manuals',
  'vtu-assignments': '/assignments',
  'vtu-additional': '/study-resources',
  'vtu-bookmarks': '/vtu-bookmarks',
  assistant: '/ai-assistant',
  aptitude: '/aptitude',
  interviews: '/mock-interviews',
  internships: '/internships',
  resume: '/resume-builder',
  roadmaps: '/roadmaps',
  analytics: '/analytics',
  announcements: '/announcements',
  faculty: '/faculty',
  admin: '/admin',
  settings: '/settings',
  exams: '/exam-prep',
  revision: '/ai-revision',
  coding: '/coding-practice',
  community: '/community',
  library: '/library',
  notifications: '/notifications',
};

const PATH_TO_ROUTE: Record<string, AppRoute> = Object.fromEntries(
  Object.entries(ROUTE_TO_PATH).map(([r, p]) => [p, r as AppRoute]),
) as Record<string, AppRoute>;

const PUBLIC_VTU_ROUTES = new Set<AppRoute>([
  'vtu-notes',
  'vtu-handwritten',
  'vtu-papers',
  'vtu-cie-papers',
  'vtu-see-papers',
  'vtu-syllabus',
  'vtu-qbank',
  'vtu-lab',
  'vtu-assignments',
  'vtu-additional',
  'materials',
  'library',
  'community',
  'coding',
]);

function readInitialRoute(): AppRoute {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_ROUTE[path] ?? 'landing';
}

function createDemoUser(role: UserRole): UserProfile {
  const names: Record<UserRole, string> = {
    student: 'Aarav Kulkarni',
    faculty: 'Dr. Ramesh Kulkarni',
    admin: 'Campus Administrator',
  };
  return {
    id: 0,
    uid: `demo-${role}`,
    email: `${role}@edunexus-demo.local`,
    fullName: names[role],
    role,
    department: 'Computer Science',
    semester: 6,
    enrollmentId: role === 'student' ? 'DEMO-2026-042' : `DEMO-${role.toUpperCase()}`,
    bio: 'Exploring EduNexus AI in interactive demo preview mode.',
    skills: 'TypeScript, React, SQL, Python',
    avatarUrl: '',
    themePref: 'light',
  };
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => readInitialRoute());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('edunex-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [authReady, setAuthReady] = useState(false);
  const [realUser, setRealUser] = useState<UserProfile | null>(null);
  const [demoRole, setDemoRole] = useState<UserRole | null>(null);
  const [demoUser, setDemoUser] = useState<UserProfile | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('edunex-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setRealUser(null);
        setAuthReady(true);
        return;
      }
      try {
        const res = await apiGet<{ user: UserProfile }>('/api/me');
        setRealUser(res.user);
        setDemoRole(null);
        setDemoUser(null);
        apiGet<{ unreadCount: number }>('/api/ecosystem/notifications')
          .then((n) => setUnreadNotifications(n.unreadCount))
          .catch(() => {});
      } catch (err) {
        console.error('Failed to sync profile:', err);
        setRealUser(null);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (realUser) {
      apiSend('/api/me', 'PATCH', { themePref: next }).catch(() => {});
    }
  };

  const enterDemo = (role: UserRole) => {
    setDemoRole(role);
    setDemoUser(createDemoUser(role));
    if (role === 'faculty') setRoute('faculty');
    else if (role === 'admin') setRoute('admin');
    else setRoute('dashboard');
  };

  const handleSignOut = async () => {
    if (realUser) {
      await logOut();
      setRealUser(null);
    }
    setDemoRole(null);
    setDemoUser(null);
    setRoute('landing');
  };

  useEffect(() => {
    const onPopState = () => setRoute(readInitialRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextRoute: AppRoute) => {
    setRoute(nextRoute);
    const nextPath = ROUTE_TO_PATH[nextRoute] ?? '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ route: nextRoute }, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Allow direct navigation to public VTU study routes in read-only guest mode
  const isPublicVtuView = !realUser && demoRole === null && PUBLIC_VTU_ROUTES.has(route);
  const activeUser = realUser ?? demoUser ?? (isPublicVtuView ? createDemoUser('student') : null);
  const isDemo = !realUser && (demoRole !== null || isPublicVtuView);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 text-sm">
        Loading EduNexus AI...
      </div>
    );
  }

  if (route === 'landing') {
    return (
      <LandingPage
        theme={theme}
        onToggleTheme={toggleTheme}
        onNavigate={navigate}
        onEnterDemo={enterDemo}
        isAuthenticated={Boolean(realUser)}
      />
    );
  }

  if (route === 'login' || route === 'signup') {
    return (
      <AuthPage
        mode={route}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSwitchMode={(m) => setRoute(m)}
        onNavigate={navigate}
        onEnterDemo={enterDemo}
      />
    );
  }

  if (!activeUser) {
    return (
      <AuthPage
        mode="login"
        theme={theme}
        onToggleTheme={toggleTheme}
        onSwitchMode={(m) => setRoute(m)}
        onNavigate={navigate}
        onEnterDemo={enterDemo}
      />
    );
  }

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return <DashboardPage user={activeUser} isDemo={isDemo} onNavigate={navigate} />;
      case 'assistant':
        return <AiAssistantPage isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'materials':
        return <StudyMaterialsPage user={activeUser} isDemo={isDemo} onNavigate={navigate} />;
      case 'aptitude':
        return <AptitudePracticePage isDemo={isDemo} />;
      case 'interviews':
        return <MockInterviewsPage isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'internships':
        return <InternshipTrackerPage isDemo={isDemo} />;
      case 'resume':
        return (
          <ResumeBuilderPage
            user={activeUser}
            isDemo={isDemo}
            onRequestSignIn={() => navigate('login')}
          />
        );
      case 'roadmaps':
        return <LearningRoadmapsPage isDemo={isDemo} />;
      case 'analytics':
        return <AnalyticsPage isDemo={isDemo} />;
      case 'announcements':
        return <AnnouncementsPage user={activeUser} isDemo={isDemo} />;
      case 'faculty':
        if (activeUser.role !== 'faculty' && activeUser.role !== 'admin') {
          return <DashboardPage user={activeUser} isDemo={isDemo} onNavigate={navigate} />;
        }
        return <FacultyDashboardPage user={activeUser} isDemo={isDemo} onNavigate={navigate} />;
      case 'admin':
        if (activeUser.role !== 'admin') {
          return <DashboardPage user={activeUser} isDemo={isDemo} onNavigate={navigate} />;
        }
        return <AdminDashboardPage isDemo={isDemo} />;
      case 'settings':
        return (
          <SettingsPage
            user={activeUser}
            isDemo={isDemo}
            theme={theme}
            onToggleTheme={toggleTheme}
            onUserUpdated={(next) => {
              if (realUser) setRealUser(next);
              else setDemoUser(next);
            }}
            onSignOut={handleSignOut}
          />
        );
      case 'vtu-notes':
        return <VtuNotesPortalPage initialCategory="all" isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'vtu-handwritten':
        return <VtuNotesPortalPage initialCategory="handwritten" isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'vtu-papers':
        return <VtuQuestionPapersPage initialExamType="All" isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'vtu-cie-papers':
        return <VtuQuestionPapersPage initialExamType="CIE" isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'vtu-see-papers':
        return <VtuQuestionPapersPage initialExamType="SEE" isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'vtu-syllabus':
        return <VtuStudyHubPage section="syllabus" isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'vtu-qbank':
        return <VtuStudyHubPage section="question_bank" isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'vtu-lab':
        return <VtuStudyHubPage section="lab" isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'vtu-assignments':
        return <VtuStudyHubPage section="assignments" isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'vtu-additional':
        return <VtuStudyHubPage section="additional" isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'vtu-bookmarks':
        return <VtuStudyHubPage section="bookmarks" isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'exams':
        return <SmartExamPrepPage isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'revision':
        return <AiRevisionPage isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'coding':
        return <CodingPracticePage isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'community':
        return <CommunityPage isDemo={isDemo} onRequestSignIn={() => navigate('login')} />;
      case 'library':
        return <DigitalLibraryPage isDemo={isDemo} />;
      case 'notifications':
        return (
          <NotificationsPage
            user={activeUser}
            isDemo={isDemo}
            onNavigate={navigate}
            onUnreadChange={setUnreadNotifications}
          />
        );
      default:
        return <DashboardPage user={activeUser} isDemo={isDemo} onNavigate={navigate} />;
    }
  };

  return (
    <AppShell
      route={route}
      user={activeUser}
      isDemo={isDemo}
      theme={theme}
      onToggleTheme={toggleTheme}
      onNavigate={navigate}
      onSignOut={handleSignOut}
      onSwitchDemoRole={isDemo ? enterDemo : undefined}
      unreadNotifications={unreadNotifications}
    >
      {renderPage()}
    </AppShell>
  );
}
