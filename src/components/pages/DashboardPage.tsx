import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  FileText,
  Layers,
  Library,
  MessageSquare,
  Mic,
  Pause,
  Play,
  Plus,
  Sparkles,
  Target,
  Timer,
} from 'lucide-react';
import { apiGet, apiSend, publicGet } from '../../lib/api.ts';
import { SafeImage } from '../ui/SafeImage.tsx';
import type {
  AnnouncementItem,
  AppRoute,
  InternshipItem,
  UserProfile,
} from '../../shared/types.ts';

interface DashboardSummary {
  stats: {
    materialsAvailable: number;
    aptitudeAttempts: number;
    avgAptitudeScore: number;
    mockInterviews: number;
    avgInterviewScore: number;
    trackedInternships: number;
    roadmapCompletedSteps: number;
    roadmapTotalSteps: number;
  };
  recentActivities: Array<{ id: number; actionType: string; title: string; createdAt: string }>;
  announcements: AnnouncementItem[];
  upcomingInternships: InternshipItem[];
}

interface LearningSummary {
  stats: {
    totalStudyMinutes: number;
    sessionsCount: number;
    examsCount: number;
    avgExamScore: number;
    codingSolved: number;
    codingAttempts: number;
    bookmarksCount: number;
  };
  goals: Array<{
    id: number;
    title: string;
    targetMinutesPerWeek: number;
    completedMinutes: number;
    status: string;
  }>;
  recommendations: string[];
}

interface DashboardPageProps {
  user: UserProfile;
  isDemo: boolean;
  onNavigate: (route: AppRoute) => void;
}

interface SpotlightSlide {
  id: string;
  kicker: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaRoute: AppRoute;
  secondaryLabel: string;
  secondaryRoute: AppRoute;
  image: string;
  alt: string;
}

const DEMO_SUMMARY: DashboardSummary = {
  stats: {
    materialsAvailable: 123,
    aptitudeAttempts: 4,
    avgAptitudeScore: 78,
    mockInterviews: 2,
    avgInterviewScore: 81,
    trackedInternships: 3,
    roadmapCompletedSteps: 7,
    roadmapTotalSteps: 20,
  },
  recentActivities: [
    { id: 1, actionType: 'aptitude', title: 'Completed Quantitative Aptitude quiz (83%)', createdAt: new Date().toISOString() },
    { id: 2, actionType: 'roadmap', title: 'Completed SQL Querying & Joins milestone', createdAt: new Date(Date.now() - 86400000).toISOString() },
    { id: 3, actionType: 'interview', title: 'Completed Technical mock interview (81/100)', createdAt: new Date(Date.now() - 172800000).toISOString() },
  ],
  announcements: [],
  upcomingInternships: [],
};

const MARQUEE_SHORTCUTS: Array<{ route: AppRoute; label: string; meta: string }> = [
  { route: 'assistant', label: 'AI Study Assistant', meta: 'PDF Q&A · EN & HI' },
  { route: 'exams', label: 'Smart Exam Prep', meta: 'CIE · SEE · Module Quizzes' },
  { route: 'revision', label: 'AI Notes & Flashcards', meta: 'Instant Revision Packs' },
  { route: 'coding', label: 'Coding Practice', meta: 'C · C++ · Python · Java · SQL' },
  { route: 'library', label: 'Digital Library', meta: '310+ VTU Resources' },
  { route: 'vtu-papers', label: 'Question Papers', meta: 'Model & PYQ 2023–2026' },
  { route: 'interviews', label: 'Mock Interviews', meta: 'HR & Technical Feedback' },
  { route: 'resume', label: 'Resume Builder', meta: 'PDF Export & ATS Review' },
];

export const DashboardPage: React.FC<DashboardPageProps> = ({ user, isDemo, onNavigate }) => {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [learning, setLearning] = useState<LearningSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [slideIdx, setSlideIdx] = useState(0);
  const [autoplay, setAutoplay] = useState(true);

  const [sessionForm, setSessionForm] = useState({ subjectCode: 'BAI702', minutesSpent: 45, notes: '' });
  const [goalTitle, setGoalTitle] = useState('');
  const [savingLog, setSavingLog] = useState(false);

  const firstName = user.fullName.split(' ')[0];

  const slides: SpotlightSlide[] = [
    {
      id: 'welcome',
      kicker: `${user.department} · Semester ${user.semester}${isDemo ? ' · Demo View' : ''}`,
      title: `Welcome back, ${firstName}`,
      subtitle:
        'Pick up your VTU notes, ask the bilingual AI tutor about any uploaded PDF, and keep your weekly study streak moving.',
      ctaLabel: 'Open AI Assistant',
      ctaRoute: 'assistant',
      secondaryLabel: 'Browse Library',
      secondaryRoute: 'library',
      image: '/src/assets/images/ai_study_workspace_1797610360669.jpg',
      alt: 'Student learning workspace with laptop and notes',
    },
    {
      id: 'exams',
      kicker: 'Smart Exam Preparation',
      title: 'Simulate timed CIE & SEE exams',
      subtitle:
        'Practice module-wise quizzes grounded in your subjects, get instant scoring, and spotlight weak topics before finals.',
      ctaLabel: 'Start Mock Exam',
      ctaRoute: 'exams',
      secondaryLabel: 'AI Revision Packs',
      secondaryRoute: 'revision',
      image: '/src/assets/images/hero_campus_platform_1797610360547.jpg',
      alt: 'Modern university innovation atrium',
    },
    {
      id: 'library',
      kicker: 'VTU Digital Library',
      title: 'Module notes, syllabi & model papers',
      subtitle:
        'Search 310+ cataloged notes and previous year papers across 2018–2025 schemes with inline PDF preview and bookmarks.',
      ctaLabel: 'Explore Library',
      ctaRoute: 'library',
      secondaryLabel: 'Question Papers',
      secondaryRoute: 'vtu-papers',
      image: '/src/assets/images/campus_library_archive_1797610359935.jpg',
      alt: 'University library reading room',
    },
    {
      id: 'career',
      kicker: 'Coding & Placement Hub',
      title: 'From DSA practice to interview readiness',
      subtitle:
        'Solve C, C++, Python, Java, and SQL challenges, practice mock interviews, polish your ATS resume, and track internships.',
      ctaLabel: 'Practice Coding',
      ctaRoute: 'coding',
      secondaryLabel: 'Mock Interviews',
      secondaryRoute: 'interviews',
      image: '/src/assets/images/career_interview_prep_1797610361479.jpg',
      alt: 'Student preparing for technical placement interviews',
    },
  ];

  useEffect(() => {
    if (!autoplay) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [autoplay, slides.length]);

  const loadLearning = () => {
    if (isDemo) return;
    apiGet<LearningSummary>('/api/ecosystem/learning/summary')
      .then(setLearning)
      .catch(() => {});
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    if (isDemo) {
      Promise.all([
        publicGet<{ stats: { materials: number }; announcements: AnnouncementItem[] }>('/api/public/overview'),
        publicGet<{ internships: InternshipItem[] }>('/api/internships'),
      ])
        .then(([pub, intern]) => {
          if (!active) return;
          setSummary({
            ...DEMO_SUMMARY,
            stats: { ...DEMO_SUMMARY.stats, materialsAvailable: pub.stats.materials },
            announcements: pub.announcements,
            upcomingInternships: intern.internships.slice(0, 3),
          });
        })
        .catch(() => {
          if (!active) return;
          setSummary(DEMO_SUMMARY);
        })
        .finally(() => active && setLoading(false));
      return () => {
        active = false;
      };
    }

    apiGet<DashboardSummary>('/api/dashboard/summary')
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => active && setLoading(false));

    loadLearning();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo]);

  const handleLogSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) return;
    setSavingLog(true);
    try {
      await apiSend('/api/ecosystem/learning/sessions', 'POST', {
        subjectCode: sessionForm.subjectCode,
        minutesSpent: Number(sessionForm.minutesSpent),
        notes: sessionForm.notes,
      });
      setSessionForm((s) => ({ ...s, notes: '' }));
      loadLearning();
    } catch {
      // ignore
    } finally {
      setSavingLog(false);
    }
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo || !goalTitle.trim()) return;
    try {
      await apiSend('/api/ecosystem/learning/goals', 'POST', {
        title: goalTitle.trim(),
        targetMinutesPerWeek: 300,
      });
      setGoalTitle('');
      loadLearning();
    } catch {
      // ignore
    }
  };

  const handleToggleGoal = async (id: number) => {
    if (isDemo) return;
    try {
      await apiSend(`/api/ecosystem/learning/goals/${id}`, 'PATCH');
      loadLearning();
    } catch {
      // ignore
    }
  };

  const quickModules: Array<{
    id: AppRoute;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'assistant', title: 'AI Study Assistant', desc: 'PDF Q&A in English & Hindi', icon: MessageSquare },
    { id: 'exams', title: 'Smart Exam Prep', desc: 'Timed CIE, SEE & weak topics', icon: Timer },
    { id: 'revision', title: 'AI Notes & Revision', desc: 'Flashcards & summaries', icon: Sparkles },
    { id: 'coding', title: 'Coding Practice', desc: 'C, C++, Python, Java & SQL', icon: Code2 },
    { id: 'library', title: 'Digital Library', desc: 'Search all VTU notes & papers', icon: Library },
    { id: 'community', title: 'Student Community', desc: 'Doubts & peer discussions', icon: BookOpen },
    { id: 'interviews', title: 'Mock Interviews', desc: 'HR & technical AI feedback', icon: Mic },
    { id: 'internships', title: 'Internship Tracker', desc: 'Manage placement pipeline', icon: Briefcase },
    { id: 'resume', title: 'Resume Builder', desc: 'PDF export & ATS review', icon: FileText },
    { id: 'roadmaps', title: 'Learning Roadmaps', desc: 'Guided skill tracks', icon: Layers },
    { id: 'aptitude', title: 'Aptitude Practice', desc: 'Timed quizzes & review', icon: Target },
    { id: 'vtu-notes', title: 'VTU Study Hub', desc: 'Module notes & official papers', icon: BookOpen },
  ];

  const progressPercent =
    summary && summary.stats.roadmapTotalSteps > 0
      ? Math.round((summary.stats.roadmapCompletedSteps / summary.stats.roadmapTotalSteps) * 100)
      : 0;

  const activeSlide = slides[slideIdx];

  return (
    <div className="space-y-7">
      {/* Moving Spotlight Hero Carousel */}
      <section
        className="relative rounded-2xl overflow-hidden bg-slate-950 text-white min-h-[260px] sm:min-h-[290px] flex flex-col justify-between p-6 sm:p-9 shadow-lg shadow-slate-900/10 dark:shadow-slate-950/60 animate-slide-up"
        onMouseEnter={() => setAutoplay(false)}
        onMouseLeave={() => setAutoplay(true)}
      >
        {slides.map((s, idx) => (
          <div
            key={s.id}
            className={`absolute inset-0 transition-opacity duration-700 ${
              idx === slideIdx ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <SafeImage
              src={s.image}
              alt={s.alt}
              className={`w-full h-full object-cover opacity-55 ${idx === slideIdx ? 'animate-ken-burns' : ''}`}
              fallbackTitle="EduNexus AI"
            />
          </div>
        ))}

        {/* Scrim & Ambient Motion Glow */}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/75 to-blue-950/35" />
        <div className="pointer-events-none absolute -top-20 right-16 w-72 h-72 rounded-full bg-blue-500/20 blur-3xl animate-float-slow" />

        {/* Slide Copy */}
        <div key={activeSlide.id} className="relative z-10 max-w-2xl animate-slide-up space-y-3 my-auto">
          <p className="text-xs font-semibold tracking-wide text-blue-300">
            {activeSlide.kicker}
          </p>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
            {activeSlide.title}
          </h2>
          <p className="text-sm sm:text-[15px] text-slate-200/90 leading-relaxed max-w-xl">
            {activeSlide.subtitle}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate(activeSlide.ctaRoute)}
              className="shimmer-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{activeSlide.ctaLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate(activeSlide.secondaryRoute)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 backdrop-blur-md text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{activeSlide.secondaryLabel}</span>
            </button>
          </div>
        </div>

        {/* Slide Controls & Progress Track */}
        <div className="relative z-10 flex items-center justify-between gap-4 pt-6">
          <div className="flex items-center gap-2">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to slide ${idx + 1}: ${s.title}`}
                onClick={() => setSlideIdx(idx)}
                className="h-1.5 w-10 sm:w-14 rounded-full bg-white/25 overflow-hidden cursor-pointer"
              >
                {idx === slideIdx && (
                  <span
                    key={`dash-bar-${slideIdx}-${autoplay ? 'play' : 'pause'}`}
                    className={`block h-full w-full bg-white rounded-full ${autoplay ? 'animate-slide-progress' : ''}`}
                  />
                )}
                {idx < slideIdx && <span className="block h-full w-full bg-white/75 rounded-full" />}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAutoplay((v) => !v)}
              aria-label={autoplay ? 'Pause slideshow' : 'Play slideshow'}
              className="w-8 h-8 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
            >
              {autoplay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length)}
              aria-label="Previous slide"
              className="w-8 h-8 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
              aria-label="Next slide"
              className="w-8 h-8 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Smooth Moving Quick-Jump Marquee Strip (pauses on hover) */}
      <section className="marquee-wrapper overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-3 animate-slide-up stagger-1">
        <div className="animate-marquee gap-3 px-3">
          {[...MARQUEE_SHORTCUTS, ...MARQUEE_SHORTCUTS].map((item, idx) => (
            <button
              key={`${item.route}-${idx}`}
              type="button"
              onClick={() => onNavigate(item.route)}
              className="shrink-0 inline-flex items-center gap-2.5 px-4 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="text-xs font-semibold text-slate-900 dark:text-white">{item.label}</span>
              <span className="text-xs text-slate-400 dark:text-slate-500">·</span>
              <span className="text-xs text-slate-500 dark:text-slate-400">{item.meta}</span>
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden animate-slide-up stagger-2">
        {loading || !summary ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="p-6 animate-pulse">
              <div className="h-3 w-24 bg-slate-200 dark:bg-slate-800 rounded mb-3" />
              <div className="h-7 w-16 bg-slate-200 dark:bg-slate-800 rounded" />
            </div>
          ))
        ) : (
          <>
            <div className="p-6 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Roadmap Progress</p>
              <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {progressPercent}%
              </p>
              <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-700 dark:bg-blue-500 rounded-full transition-all duration-700 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
                {summary.stats.roadmapCompletedSteps} of {summary.stats.roadmapTotalSteps} milestones
              </p>
            </div>
            <div className="p-6 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Study Time Logged</p>
              <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {learning ? `${Math.round((learning.stats.totalStudyMinutes / 60) * 10) / 10} hrs` : '—'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
                {learning ? `${learning.stats.sessionsCount} sessions` : 'Sign in to track time'}
              </p>
            </div>
            <div className="p-6 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Mock Exams &amp; Aptitude</p>
              <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {learning && learning.stats.examsCount > 0
                  ? `${learning.stats.avgExamScore}%`
                  : summary.stats.aptitudeAttempts > 0
                    ? `${summary.stats.avgAptitudeScore}%`
                    : '—'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
                {learning?.stats.examsCount ?? 0} exams · {summary.stats.aptitudeAttempts} quizzes
              </p>
            </div>
            <div className="p-6 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Coding &amp; Bookmarks</p>
              <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {learning ? `${learning.stats.codingSolved} / ${learning.stats.bookmarksCount}` : '—'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                Solved problems · saved PDFs
              </p>
            </div>
          </>
        )}
      </section>

      {/* Personalized Learning Tracker (Authenticated) */}
      {!isDemo && learning && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-slide-up stagger-3">
          <form
            onSubmit={handleLogSession}
            className="card-lift rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3"
          >
            <h3 className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <span>Log Study Session</span>
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                placeholder="Subject (e.g. BAI702)"
                value={sessionForm.subjectCode}
                onChange={(e) => setSessionForm((s) => ({ ...s, subjectCode: e.target.value }))}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                type="number"
                min={5}
                max={480}
                value={sessionForm.minutesSpent}
                onChange={(e) => setSessionForm((s) => ({ ...s, minutesSpent: Number(e.target.value) }))}
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <input
              placeholder="What did you cover? (optional)"
              value={sessionForm.notes}
              onChange={(e) => setSessionForm((s) => ({ ...s, notes: e.target.value }))}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={savingLog}
              className="shimmer-btn w-full py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              {savingLog ? 'Saving...' : 'Add Study Minutes'}
            </button>
          </form>

          <div className="card-lift rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="font-semibold text-slate-900 dark:text-white">Weekly Goals</h3>
            <form onSubmit={handleAddGoal} className="flex gap-2">
              <input
                placeholder="e.g. Finish BAI702 Mod 1–2"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                aria-label="Add goal"
                className="p-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>
            <ul className="space-y-2 max-h-36 overflow-y-auto">
              {learning.goals.length === 0 ? (
                <li className="text-xs text-slate-500">Add a weekly goal to track progress.</li>
              ) : (
                learning.goals.map((g) => (
                  <li key={g.id} className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => handleToggleGoal(g.id)}
                      className="flex items-center gap-2 text-left cursor-pointer"
                    >
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 transition-colors ${
                          g.status === 'completed' ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-700'
                        }`}
                      />
                      <span className={g.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}>
                        {g.title}
                      </span>
                    </button>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {g.completedMinutes}/{g.targetMinutesPerWeek}m
                    </span>
                  </li>
                ))
              )}
            </ul>
          </div>

          <div className="card-lift rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <span>Personalized Recommendations</span>
            </h3>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
              {learning.recommendations.length > 0 ? (
                learning.recommendations.map((rec, i) => <li key={i}>{rec}</li>)
              ) : (
                <li>Great pace! Keep revising weak modules and practicing timed tests.</li>
              )}
            </ul>
          </div>
        </section>
      )}

      {/* Quick Access Modules with Staggered Reveal & Hover Lift */}
      <section className="animate-slide-up stagger-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Ecosystem Modules</h3>
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Open full analytics</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {quickModules.map((mod) => (
            <button
              key={mod.id}
              type="button"
              onClick={() => onNavigate(mod.id)}
              className="card-lift text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-500/70 dark:hover:border-blue-500/70 cursor-pointer group"
            >
              <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center mb-3 transition-transform duration-200 group-hover:scale-110">
                <mod.icon className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              </div>
              <p className="font-semibold text-sm text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                {mod.title}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{mod.desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Activity + Announcements + Internships */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-slide-up stagger-5">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Recent activity</h3>
          {!summary || summary.recentActivities.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No recorded activity yet. Try asking the AI tutor or taking a timed exam.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {summary.recentActivities.map((act) => (
                <li key={act.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm text-slate-800 dark:text-slate-200">{act.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {new Date(act.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <span>Announcements</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('announcements')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
          {!summary || summary.announcements.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No announcements posted yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {summary.announcements.map((a) => (
                <li key={a.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{a.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {a.category} · {a.authorName}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-900 dark:text-white">Upcoming internships</h3>
            <button
              type="button"
              onClick={() => onNavigate('internships')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Open tracker
            </button>
          </div>
          {!summary || summary.upcomingInternships.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No internship listings available.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {summary.upcomingInternships.map((item) => (
                <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{item.roleTitle}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {item.company} · Deadline {item.deadline}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
