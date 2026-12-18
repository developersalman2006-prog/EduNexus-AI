import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Code2,
  FileText,
  GraduationCap,
  Layers,
  MessageSquare,
  Mic,
  Pause,
  Play,
  Sparkles,
  Target,
} from 'lucide-react';
import { SafeImage } from './ui/SafeImage.tsx';
import { ThemeToggle } from './ui/ThemeToggle.tsx';
import { publicGet, publicPost } from '../lib/api.ts';
import { useScrollProgress, useScrollReveal } from '../hooks/useScrollReveal.ts';
import type { AppRoute, UserRole } from '../shared/types.ts';

interface LandingPageProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute) => void;
  onEnterDemo: (role: UserRole) => void;
  isAuthenticated: boolean;
}

interface HeroSlide {
  image: string;
  alt: string;
  kicker: string;
  title: string;
  floatingLabel: string;
  floatingSub: string;
  icon: React.ComponentType<{ className?: string }>;
}

const HERO_SLIDES: HeroSlide[] = [
  {
    image: '/src/assets/images/hero_campus_platform_1797610360547.jpg',
    alt: 'Sunlit modern university innovation atrium with glass balconies and collaborative study tables',
    kicker: 'Unified Workspace Preview',
    title: 'From semester notes to placement day — structured around how students actually learn.',
    floatingLabel: 'Smart Campus Hub',
    floatingSub: 'Notes · Exams · Career prep',
    icon: GraduationCap,
  },
  {
    image: '/src/assets/images/ai_study_workspace_1797610360669.jpg',
    alt: 'University student studying with a laptop and notebook in a modern library',
    kicker: 'Bilingual AI Study Tutor',
    title: 'Chat with lecture PDFs, generate revision notes, and solve tough concepts in English or Hindi.',
    floatingLabel: 'Gemini Academic Tutor',
    floatingSub: 'PDF-grounded Q&A & flashcards',
    icon: MessageSquare,
  },
  {
    image: '/src/assets/images/campus_library_archive_1797610359935.jpg',
    alt: 'Contemporary academic library reading hall with tiered oak bookshelves',
    kicker: 'Verified VTU Resource Library',
    title: 'Browse module notes, syllabus PDFs, and previous year question papers sorted by branch and semester.',
    floatingLabel: 'Digital Archive',
    floatingSub: 'Inline PDF reader & bookmarks',
    icon: BookOpen,
  },
  {
    image: '/src/assets/images/career_interview_prep_1797610361479.jpg',
    alt: 'Mock interview practice inside a modern glass university career room',
    kicker: 'Career & Coding Studio',
    title: 'Drill timed aptitude tests, practice coding problems, and refine interviews with instant feedback.',
    floatingLabel: 'Placement Studio',
    floatingSub: 'Mock interviews & ATS resume',
    icon: Briefcase,
  },
];

const CAPABILITY_MARQUEE = [
  { label: 'VTU Module Notes & PYQs', icon: BookOpen },
  { label: 'Gemini PDF Study Tutor', icon: MessageSquare },
  { label: 'Smart Exam Prep & Quizzes', icon: Target },
  { label: 'AI Revision Notes & Flashcards', icon: Sparkles },
  { label: 'Coding Sandbox (5 Languages)', icon: Code2 },
  { label: 'Mock Interview Studio', icon: Mic },
  { label: 'ATS PDF Resume Builder', icon: FileText },
  { label: 'Internship Pipeline Tracker', icon: Briefcase },
  { label: 'Guided Learning Roadmaps', icon: Layers },
];

const FAQS = [
  {
    q: 'How does the EduNexus AI Academic Assistant work?',
    a: 'Ask questions about any semester subject, paste code snippets for debugging, or request exam-oriented examples. Every prompt runs securely through our server-side Gemini integration and saves to your conversation history.',
  },
  {
    q: 'How are Student, Faculty, and Admin roles separated?',
    a: 'Students access learning tools, quizzes, mock interviews, internships, and resumes. Faculty can upload study materials and publish announcements. Administrators manage departments, courses, and user roles with backend enforcement.',
  },
  {
    q: 'Can I preview the dashboards before signing in?',
    a: 'Yes. Select any Demo Preview option from the login screen to inspect the Student, Faculty, or Admin workspaces with clearly labeled sample campus data before connecting your account.',
  },
  {
    q: 'Does the Resume Builder export real PDF files?',
    a: 'Yes. You can edit personal information, education, skills, projects, and experience, run ATS-oriented AI feedback, and download a formatted PDF resume directly in your browser.',
  },
];

const DEMO_TESTIMONIALS = [
  {
    quote:
      'Having DBMS notes, timed aptitude drills, and Gemini-powered explanations in one workspace cut my exam revision time significantly.',
    name: 'Ananya Deshmukh',
    role: 'Final-Year B.Tech Computer Science',
    context: 'Illustrative demo testimonial',
  },
  {
    quote:
      'Our department publishes lecture summaries and placement updates once, and every student sees them immediately sorted by semester.',
    name: 'Prof. Vivek Joshi',
    role: 'Assistant Professor, Information Technology',
    context: 'Illustrative demo testimonial',
  },
  {
    quote:
      'The mock interview feedback pinpointed weak STAR answers right before my internship panel, and the ATS checklist helped tighten my project descriptions.',
    name: 'Rohan Iyer',
    role: 'Pre-Final Year Data Science & AI',
    context: 'Illustrative demo testimonial',
  },
];

function useCountUp(target: number, duration = 650): number {
  const [value, setValue] = useState(target);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || target <= 0) {
      setValue(target);
      return;
    }

    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) {
        frame = window.requestAnimationFrame(tick);
      }
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  theme,
  onToggleTheme,
  onNavigate,
  onEnterDemo,
  isAuthenticated,
}) => {
  const [stats, setStats] = useState({ materials: 6, internships: 5, departments: 5, courses: 6 });
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [contact, setContact] = useState({ name: '', email: '', role: 'Student', message: '' });
  const [contactState, setContactState] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [contactMsg, setContactMsg] = useState('');
  const [slideIdx, setSlideIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const scrollProgress = useScrollProgress();
  useScrollReveal([]);

  const animMaterials = useCountUp(stats.materials);
  const animDepartments = useCountUp(stats.departments);
  const animCourses = useCountUp(stats.courses);
  const animInternships = useCountUp(stats.internships);

  useEffect(() => {
    publicGet<{ stats: typeof stats }>('/api/public/overview')
      .then((data) => setStats(data.stats))
      .catch(() => {
        // Keep calm initial defaults if offline
      });
  }, []);

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  const currentSlide = HERO_SLIDES[slideIdx];
  const FloatingIcon = currentSlide.icon;

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactState('submitting');
    setContactMsg('');
    try {
      const res = await publicPost<{ message: string }>('/api/contact', contact);
      setContactState('success');
      setContactMsg(res.message);
      setContact({ name: '', email: '', role: 'Student', message: '' });
    } catch (err) {
      setContactState('error');
      setContactMsg(err instanceof Error ? err.message : 'Unable to send your message.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 relative overflow-x-clip">
      {/* Strict 3-Zone Top Bar Contract with Scroll Progress Hairline */}
      <header className="sticky top-0 z-40 bg-white/85 dark:bg-slate-950/85 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 transition-colors">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#home"
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
          >
            EduNexus AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#home"
              className="nav-link-underline hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Home
            </a>
            <a
              href="#features"
              className="nav-link-underline hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#about"
              className="nav-link-underline hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              About
            </a>
            <a
              href="#contact"
              className="nav-link-underline hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onNavigate(isAuthenticated ? 'dashboard' : 'login')}
            className="shimmer-btn px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAuthenticated ? 'Open Workspace' : 'Sign In'}
          </button>
        </div>

        {/* Compositor-only scroll progress indicator */}
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-blue-600 via-indigo-500 to-sky-500 origin-left pointer-events-none"
          style={{ transform: `scaleX(${scrollProgress})` }}
        />
      </header>

      <main>
        {/* Hero Section with Subtle Animated Architectural Grid + Moving Showcase Slides */}
        <section id="home" className="relative overflow-hidden">
          {/* Drifting Architectural Grid & Soft Ambient Light */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-arch-grid animate-grid-drift opacity-70 [mask-image:linear-gradient(to_bottom,black_55%,transparent)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full bg-blue-500/12 dark:bg-blue-600/18 blur-3xl animate-float-slow"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-12 -right-24 w-[28rem] h-[28rem] rounded-full bg-indigo-500/12 dark:bg-indigo-500/18 blur-3xl animate-float-slower"
          />

          <div className="relative z-10 max-w-7xl mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="animate-slide-up stagger-1 text-xs font-semibold text-blue-700 dark:text-blue-400 tracking-wide mb-4">
                  Smart Campus Platform · Academic, Skill &amp; Career Hub
                </p>
                <h1 className="animate-slide-up stagger-2 text-4xl sm:text-5xl lg:text-[3.4rem] font-bold leading-[1.08] tracking-tight text-slate-900 dark:text-white mb-5">
                  Learn Smarter.{' '}
                  <span className="hero-word-shine">Prepare Better.</span>{' '}
                  Grow Together.
                </h1>
                <p className="animate-slide-up stagger-3 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl mb-8">
                  EduNexus AI connects university study materials, an AI academic tutor, timed aptitude practice,
                  mock interviews, resume building, internship tracking, and role-based campus analytics in one cohesive workspace.
                </p>

                <div className="animate-slide-up stagger-4 flex flex-wrap items-center gap-3 mb-8">
                  <button
                    type="button"
                    onClick={() => onNavigate(isAuthenticated ? 'dashboard' : 'signup')}
                    className="shimmer-btn group inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-all shadow-lg shadow-blue-700/15 dark:shadow-blue-900/30 cursor-pointer whitespace-nowrap"
                  >
                    <span>Get Started</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </button>
                  <a
                    href="#features"
                    className="card-lift inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 backdrop-blur text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all whitespace-nowrap"
                  >
                    Explore Features
                  </a>
                  <button
                    type="button"
                    onClick={() => onEnterDemo('student')}
                    className="nav-link-underline text-sm font-semibold text-blue-700 dark:text-blue-400 px-2 py-2 cursor-pointer whitespace-nowrap"
                  >
                    Try Demo Preview
                  </button>
                </div>

                <div className="animate-slide-up stagger-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Role-based access: Student · Faculty · Admin</span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="hover:text-slate-900 dark:hover:text-white underline cursor-pointer"
                  >
                    Switch to {theme === 'dark' ? 'light' : 'dark'} theme
                  </button>
                </div>
              </div>

              {/* Right Auto-Advancing Cinematic Showcase Carousel */}
              <div
                className="animate-scale-pop stagger-2 lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 min-h-[340px] lg:min-h-[450px] bg-slate-950 shadow-2xl shadow-slate-900/10 dark:shadow-slate-950/60"
                onMouseEnter={() => setIsPaused(true)}
                onMouseLeave={() => setIsPaused(false)}
              >
                {HERO_SLIDES.map((slide, idx) => (
                  <div
                    key={slide.image}
                    className={`absolute inset-0 transition-opacity duration-700 ${
                      idx === slideIdx ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                  >
                    <SafeImage
                      src={slide.image}
                      alt={slide.alt}
                      className={`w-full h-full object-cover ${idx === slideIdx ? 'animate-ken-burns' : ''}`}
                      fallbackTitle="EduNexus AI Smart Campus"
                    />
                  </div>
                ))}

                {/* Measured Contrast Scrim */}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/15" />

                {/* Top Controls + Gently Floating Active Feature Card */}
                <div className="relative z-10 p-5 flex items-start justify-between gap-4">
                  <div
                    key={`float-${slideIdx}`}
                    className="animate-float-gentle flex items-center gap-3 rounded-xl border border-white/20 bg-slate-950/55 backdrop-blur-md px-3.5 py-2.5 text-white shadow-lg"
                  >
                    <div className="w-8 h-8 rounded-lg bg-blue-500/25 border border-blue-300/30 flex items-center justify-center shrink-0">
                      <FloatingIcon className="w-4 h-4 text-blue-200" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold leading-tight text-white whitespace-nowrap">
                        {currentSlide.floatingLabel}
                      </p>
                      <p className="text-[11px] text-slate-200/90 leading-tight whitespace-nowrap">
                        {currentSlide.floatingSub}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsPaused((p) => !p)}
                      aria-label={isPaused ? 'Resume slideshow' : 'Pause slideshow'}
                      className="w-8 h-8 rounded-lg border border-white/20 bg-slate-950/45 hover:bg-slate-950/70 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlideIdx((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
                      aria-label="Previous slide"
                      className="w-8 h-8 rounded-lg border border-white/20 bg-slate-950/45 hover:bg-slate-950/70 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length)}
                      aria-label="Next slide"
                      className="w-8 h-8 rounded-lg border border-white/20 bg-slate-950/45 hover:bg-slate-950/70 backdrop-blur-md text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Bottom Caption & Segmented Animated Progress Bars */}
                <div className="absolute bottom-0 left-0 right-0 z-10 p-6 text-white">
                  <div key={`caption-${slideIdx}`} className="animate-slide-up space-y-1.5 mb-5">
                    <p className="text-xs font-semibold text-blue-200 tracking-wide">
                      {currentSlide.kicker}
                    </p>
                    <p className="text-lg font-semibold leading-snug max-w-md">
                      {currentSlide.title}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {HERO_SLIDES.map((s, idx) => (
                      <button
                        key={s.kicker}
                        type="button"
                        aria-label={`Show slide ${idx + 1}: ${s.kicker}`}
                        onClick={() => setSlideIdx(idx)}
                        className="h-1.5 flex-1 rounded-full bg-white/25 overflow-hidden cursor-pointer"
                      >
                        {idx === slideIdx && (
                          <span
                            key={`hero-bar-${slideIdx}-${isPaused ? 'p' : 'r'}`}
                            className={`block h-full w-full bg-white rounded-full ${
                              isPaused ? 'opacity-90' : 'animate-slide-progress'
                            }`}
                          />
                        )}
                        {idx < slideIdx && (
                          <span className="block h-full w-full bg-white/75 rounded-full" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Full-width Animated Metric Strip below the split */}
            <div className="reveal-on-scroll mt-12 rounded-2xl grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 bg-white/90 dark:bg-slate-900/70 backdrop-blur overflow-hidden">
              <div className="p-6 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Study Resources</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{animMaterials}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Department &amp; semester notes</p>
              </div>
              <div className="p-6 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Departments &amp; Courses</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {animDepartments} / {animCourses}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Structured academic catalog</p>
              </div>
              <div className="p-6 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Aptitude Tracks</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">5</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Timed quizzes with answer review</p>
              </div>
              <div className="p-6 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Open Sample Internships</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{animInternships}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Tracked through 5 pipeline stages</p>
              </div>
            </div>
          </div>
        </section>

        {/* Smooth Infinite Moving Capability Marquee Strip (pauses on hover) */}
        <section
          aria-label="Platform capabilities ticker"
          className="marquee-wrapper border-t border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/50 py-4 overflow-hidden"
        >
          <div className="animate-marquee items-center gap-8 pr-8">
            {[...CAPABILITY_MARQUEE, ...CAPABILITY_MARQUEE].map((item, i) => {
              const Icon = item.icon;
              return (
                <a
                  key={`${item.label}-${i}`}
                  href="#features"
                  className="group inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <Icon className="w-4 h-4 text-blue-600 dark:text-blue-400 transition-transform duration-200 group-hover:scale-110" />
                  <span>{item.label}</span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 ml-4">
                    ·
                  </span>
                </a>
              );
            })}
          </div>
        </section>

        {/* Core Capabilities Bento Grid */}
        <section id="features" className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
          <div className="reveal-on-scroll max-w-2xl mb-12">
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-2">Platform Modules</p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-4">
              Every campus workflow connected in one place
            </h2>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Replace scattered PDF drives, generic chat tabs, and spreadsheet trackers with purpose-built tools shared across students, faculty, and administrators.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Wide Feature Card 1: AI Assistant */}
            <article className="reveal-on-scroll reveal-delay-1 card-lift lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden grid grid-cols-1 md:grid-cols-2 group">
              <div className="p-8 flex flex-col justify-between">
                <div>
                  <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center mb-5 transition-transform duration-200 group-hover:scale-110">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">
                    01. Gemini Academic Assistant
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
                    Ask subject questions, break down complex proofs into simple language, generate worked examples, and debug programming assignments with full multi-turn thread history.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterDemo('student')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline w-fit cursor-pointer"
                >
                  <span>Preview assistant workspace</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                </button>
              </div>
              <div className="img-zoom-wrap min-h-[240px]">
                <SafeImage
                  src="/src/assets/images/ai_study_workspace_1797610360669.jpg"
                  alt="University student studying with a laptop and notebook in a modern library"
                  className="w-full h-full object-cover"
                  fallbackTitle="AI Academic Assistant"
                />
              </div>
            </article>

            {/* Feature Card 2: Study Materials */}
            <article className="reveal-on-scroll reveal-delay-2 card-lift group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center mb-5 transition-transform duration-200 group-hover:scale-110">
                  <BookOpen className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">
                  02. Study Materials Library
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Filter curated lecture notes by department, semester, and subject. Search instantly, track downloads, and let faculty publish new revision packs directly.
                </p>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-6">
                Department · Semester · Live search
              </p>
            </article>

            {/* Feature Card 3: Aptitude Practice */}
            <article className="reveal-on-scroll reveal-delay-2 card-lift group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 flex items-center justify-center mb-5 transition-transform duration-200 group-hover:scale-110">
                  <Target className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">
                  03. Timed Aptitude Practice
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Drill Quantitative Aptitude, Logical Reasoning, Verbal Ability, Technical Questions, and Data Interpretation with live timers, score tracking, and full answer reviews.
                </p>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-6">
                5 categories · Automatic grading
              </p>
            </article>

            {/* Wide Feature Card 4: Mock Interviews */}
            <article className="reveal-on-scroll reveal-delay-3 card-lift group lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden grid grid-cols-1 md:grid-cols-2">
              <div className="img-zoom-wrap min-h-[240px] order-2 md:order-1">
                <SafeImage
                  src="/src/assets/images/career_interview_prep_1797610361479.jpg"
                  alt="Mock interview practice inside a modern glass university career room"
                  className="w-full h-full object-cover"
                  fallbackTitle="Mock Interview Studio"
                />
              </div>
              <div className="p-8 flex flex-col justify-between order-1 md:order-2">
                <div>
                  <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center mb-5 transition-transform duration-200 group-hover:scale-110">
                    <Mic className="w-5 h-5" />
                  </div>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">
                    04. Mock Interviews &amp; Career Hub
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
                    Practice HR and technical interview questions with structured Gemini feedback, build ATS-checked PDF resumes, follow guided learning roadmaps, and track internship applications end to end.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> PDF Resume</span>
                  <span className="inline-flex items-center gap-1"><Briefcase className="w-3.5 h-3.5" /> Internship Tracker</span>
                  <span className="inline-flex items-center gap-1"><Layers className="w-3.5 h-3.5" /> 4 Roadmaps</span>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* How It Works + About */}
        <section id="about" className="bg-white dark:bg-slate-900 border-t border-b border-slate-200 dark:border-slate-800 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 right-0 w-96 h-96 rounded-full bg-blue-500/5 dark:bg-blue-500/10 blur-3xl animate-float-slow"
          />
          <div className="relative z-10 max-w-7xl mx-auto px-6 py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
              <div className="reveal-on-scroll lg:col-span-5">
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-2">How It Works</p>
                <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-4">
                  Built on role-aware architecture for real campuses
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
                  EduNexus AI separates academic operations, student preparation, and platform administration behind verified server routes and persistent PostgreSQL storage — never exposing API keys to the browser.
                </p>
                <div className="img-zoom-wrap rounded-xl border border-slate-200 dark:border-slate-800 h-56">
                  <SafeImage
                    src="/src/assets/images/campus_library_archive_1797610359935.jpg"
                    alt="Contemporary academic library reading hall with tiered oak bookshelves"
                    className="w-full h-full object-cover"
                    fallbackTitle="Academic Architecture"
                  />
                </div>
              </div>

              <div className="lg:col-span-7 divide-y divide-slate-200 dark:divide-slate-800">
                {[
                  {
                    num: '01',
                    title: 'Sign in with your role-based account',
                    desc: 'Authenticate securely with Google Sign-In or preview the platform in Student, Faculty, or Admin demo mode.',
                  },
                  {
                    num: '02',
                    title: 'Learn from curated notes & the AI tutor',
                    desc: 'Search faculty-published study materials by semester and ask Gemini for step-by-step explanations and coding help.',
                  },
                  {
                    num: '03',
                    title: 'Practice aptitude & simulated interviews',
                    desc: 'Take timed quizzes across five placement categories and submit answers for actionable HR and technical critiques.',
                  },
                  {
                    num: '04',
                    title: 'Track internships, resumes, and analytics',
                    desc: 'Export polished PDF resumes, complete structured learning roadmaps, and monitor your verified progress in Recharts dashboards.',
                  },
                ].map((step, i) => (
                  <div
                    key={step.num}
                    className={`reveal-on-scroll reveal-delay-${Math.min(i + 1, 4)} py-6 first:pt-0 flex items-start gap-6 transition-transform duration-200 hover:translate-x-1.5`}
                  >
                    <span className="font-mono text-sm font-semibold text-blue-700 dark:text-blue-400 tabular-nums mt-0.5 shrink-0">
                      {step.num}.
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-1">{step.title}</h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{step.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Role Preview Launchers */}
            <div className="mt-14 pt-10 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  icon: GraduationCap,
                  role: 'student' as UserRole,
                  title: 'Student Workspace',
                  desc: 'Dashboard, AI tutor, aptitude drills, mock interviews, resume builder, roadmaps, and internship pipeline.',
                },
                {
                  icon: BookOpen,
                  role: 'faculty' as UserRole,
                  title: 'Faculty Portal',
                  desc: 'Publish study materials, maintain course notes, post announcements, and track student activity.',
                },
                {
                  icon: BarChart3,
                  role: 'admin' as UserRole,
                  title: 'Admin Console',
                  desc: 'Manage departments, courses, user roles, platform resources, and campus-wide overview metrics.',
                },
              ].map((card, idx) => (
                <div
                  key={card.role}
                  className={`reveal-on-scroll reveal-delay-${idx + 1} card-lift group rounded-xl border border-slate-200 dark:border-slate-800 p-6 bg-slate-50 dark:bg-slate-950/60 flex flex-col justify-between`}
                >
                  <div>
                    <card.icon className="w-5 h-5 text-blue-700 dark:text-blue-400 mb-3 transition-transform duration-200 group-hover:scale-110" />
                    <h3 className="font-semibold text-slate-900 dark:text-white mb-1.5">{card.title}</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">{card.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onEnterDemo(card.role)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer w-fit"
                  >
                    <span>Explore demo view</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Testimonials (Clearly labeled demo content) */}
        <section className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
          <div className="reveal-on-scroll mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-2">Campus Perspectives</p>
              <h2 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Designed for daily student and faculty workflows
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sample demo content for presentation preview
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {DEMO_TESTIMONIALS.map((t, idx) => (
              <figure
                key={t.name}
                className={`reveal-on-scroll reveal-delay-${idx + 1} card-lift rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 flex flex-col justify-between`}
              >
                <blockquote className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed mb-6">
                  “{t.quote}”
                </blockquote>
                <figcaption className="border-t border-slate-100 dark:border-slate-800 pt-4">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{t.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.role} · {t.context}
                  </p>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* FAQ & Contact */}
        <section className="max-w-7xl mx-auto px-6 pb-20 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="reveal-on-scroll lg:col-span-6">
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-2">FAQ</p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-6">
              Common questions
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full py-4 flex items-center justify-between gap-4 text-left font-medium text-slate-900 dark:text-white cursor-pointer hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
                    >
                      <span className="text-sm sm:text-base">{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-slate-500 transition-transform duration-300 ${
                          isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                        }`}
                      />
                    </button>
                    <div
                      className={`grid transition-all duration-300 ease-out ${
                        isOpen ? 'grid-rows-[1fr] opacity-100 pb-4' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {item.a}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div id="contact" className="reveal-on-scroll reveal-delay-2 lg:col-span-6">
            <div className="auth-card-shell shadow-xl shadow-slate-900/5 dark:shadow-slate-950/50">
              <div className="rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl p-8">
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-2">Contact</p>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
                  Get in touch with EduNexus AI
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
                  Have a question about campus onboarding, faculty access, or project collaboration? Send a message directly to the team.
                </p>
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        minLength={2}
                        value={contact.name}
                        onChange={(e) => setContact((c) => ({ ...c, name: e.target.value }))}
                        placeholder="Your name"
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 transition-shadow"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Email Address
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        value={contact.email}
                        onChange={(e) => setContact((c) => ({ ...c, email: e.target.value }))}
                        placeholder="you@university.edu"
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 transition-shadow"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="contact-role" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Role
                    </label>
                    <select
                      id="contact-role"
                      value={contact.role}
                      onChange={(e) => setContact((c) => ({ ...c, role: e.target.value }))}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 transition-shadow"
                    >
                      <option>Student</option>
                      <option>Faculty</option>
                      <option>Administrator</option>
                      <option>Recruiter</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="contact-msg" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Message
                    </label>
                    <textarea
                      id="contact-msg"
                      rows={3}
                      required
                      minLength={10}
                      value={contact.message}
                      onChange={(e) => setContact((c) => ({ ...c, message: e.target.value }))}
                      placeholder="How can we help your campus or department?"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 transition-shadow"
                    />
                  </div>

                  {contactState === 'success' && (
                    <p className="text-sm text-emerald-700 dark:text-emerald-400 animate-fade-in">{contactMsg}</p>
                  )}
                  {contactState === 'error' && (
                    <p className="text-sm text-red-700 dark:text-red-400 animate-fade-in">{contactMsg}</p>
                  )}

                  <button
                    type="submit"
                    disabled={contactState === 'submitting'}
                    className="shimmer-btn w-full py-2.5 px-4 text-sm font-semibold rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {contactState === 'submitting' ? 'Sending...' : 'Send Message'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-6 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="font-bold text-slate-900 dark:text-white">EduNexus AI</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Learn Smarter. Prepare Better. Grow Together.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600 dark:text-slate-400">
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white transition-colors">Features</a>
            <a href="#about" className="hover:text-slate-900 dark:hover:text-white transition-colors">About</a>
            <a href="#contact" className="hover:text-slate-900 dark:hover:text-white transition-colors">Contact</a>
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Sign In
            </button>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </div>
      </footer>
    </div>
  );
};
