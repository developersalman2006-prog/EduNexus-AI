import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GraduationCap,
  MessageSquare,
  Pause,
  Play,
  ShieldCheck,
} from 'lucide-react';
import {
  registerWithEmail,
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase.ts';
import { SafeImage } from './ui/SafeImage.tsx';
import { ThemeToggle } from './ui/ThemeToggle.tsx';
import type { AppRoute, UserRole } from '../shared/types.ts';

interface AuthPageProps {
  mode: 'login' | 'signup';
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSwitchMode: (mode: 'login' | 'signup') => void;
  onNavigate: (route: AppRoute) => void;
  onEnterDemo: (role: UserRole) => void;
}

interface AuthSlide {
  image: string;
  alt: string;
  kicker: string;
  headline: string;
  description: string;
  statLabel: string;
  statValue: string;
  previewTitle: string;
  previewSub: string;
  icon: React.ComponentType<{ className?: string }>;
}

const AUTH_SLIDES: AuthSlide[] = [
  {
    image: '/src/assets/images/hero_campus_platform_1797610360547.jpg',
    alt: 'Modern university innovation atrium with glass balconies',
    kicker: 'EduNexus AI Workspace',
    headline: 'Your entire semester, study plan, and placement prep in sync.',
    description:
      'Access verified VTU module notes, previous year papers, smart exam simulations, and live campus announcements from one calm workspace.',
    statValue: '310+',
    statLabel: 'Approved VTU notes & papers indexed',
    previewTitle: 'Learn Smarter. Grow Together.',
    previewSub: 'Student · Faculty · Admin workspace',
    icon: GraduationCap,
  },
  {
    image: '/src/assets/images/ai_study_workspace_1797610360669.jpg',
    alt: 'Student studying on a laptop in a quiet sunlit workspace',
    kicker: 'PDF-Grounded AI Tutor',
    headline: 'Chat with lecture PDFs in English or Hindi, anytime.',
    description:
      'Upload chapter PDFs or attach VTU notes to generate concise revision sheets, interactive flashcards, worked examples, and exam MCQs.',
    statValue: 'EN · HI',
    statLabel: 'Bilingual academic explanations',
    previewTitle: 'Gemini Study Assistant',
    previewSub: 'Summaries, flashcards & step-by-step Q&A',
    icon: MessageSquare,
  },
  {
    image: '/src/assets/images/campus_library_archive_1797610359935.jpg',
    alt: 'Architectural university library reading hall',
    kicker: 'Digital Library & Search',
    headline: 'Find the exact module PDF and model paper in seconds.',
    description:
      'Filter across scheme, branch, semester, and module with inline PDF preview, direct downloads, bookmarks, and recently viewed tracking.',
    statValue: '8 Branches',
    statLabel: '2018 to 2025 VTU schemes organized',
    previewTitle: 'VTU Resource Archive',
    previewSub: 'Inline PDF reader & instant bookmarks',
    icon: BookOpen,
  },
  {
    image: '/src/assets/images/career_interview_prep_1797610361479.jpg',
    alt: 'University student preparing for technical placement interviews',
    kicker: 'Career & Coding Hub',
    headline: 'Sharpen DSA, SQL, resumes, and mock interviews together.',
    description:
      'Practice C, C++, Python, Java, and SQL problems, run AI interview feedback, check ATS resume readiness, and track internship deadlines.',
    statValue: '5 Languages',
    statLabel: 'AI-graded coding sandbox challenges',
    previewTitle: 'Placement Prep Studio',
    previewSub: 'Coding drills, interviews & ATS resumes',
    icon: Briefcase,
  },
];

function mapFirebaseError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  if (code.includes('popup-closed-by-user')) {
    return 'Sign-in popup was closed before completing login.';
  }
  if (code.includes('operation-not-allowed')) {
    return 'Email/password sign-in is not yet enabled in Firebase Console. Please use Google Sign-In or Demo Preview.';
  }
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'Incorrect email or password. Please verify your credentials.';
  }
  if (code.includes('email-already-in-use')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code.includes('weak-password')) {
    return 'Password should be at least 6 characters long.';
  }
  return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
}

export const AuthPage: React.FC<AuthPageProps> = ({
  mode,
  theme,
  onToggleTheme,
  onSwitchMode,
  onNavigate,
  onEnterDemo,
}) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % AUTH_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  const currentSlide = AUTH_SLIDES[slideIdx];
  const PreviewIcon = currentSlide.icon;

  const handleGoogle = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await signInWithGoogle();
      onNavigate('dashboard');
    } catch (err) {
      setError(mapFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (forgotMode) {
      setBusy(true);
      try {
        await requestPasswordReset(email.trim());
        setNotice('If an account exists for that email, a password reset link has been sent.');
      } catch (err) {
        setError(mapFirebaseError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        if (name.trim().length < 2) {
          setError('Please enter your full name.');
          setBusy(false);
          return;
        }
        await registerWithEmail(name, email.trim(), password);
      } else {
        await signInWithEmail(email.trim(), password);
      }
      onNavigate('dashboard');
    } catch (err) {
      setError(mapFirebaseError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-slate-50 dark:bg-slate-950 relative overflow-hidden">
      {/* Left Animated Showcase Carousel (Desktop) */}
      <div
        className="hidden lg:flex lg:col-span-6 relative flex-col justify-between p-10 xl:p-12 bg-slate-950 text-white overflow-hidden"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        {AUTH_SLIDES.map((s, idx) => (
          <div
            key={s.image}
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

        {/* Atmospheric Color Scrim + Subtle Architectural Grid + Ambient Light */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-blue-950/45" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-arch-grid-light animate-grid-drift opacity-45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-20 w-80 h-80 rounded-full bg-blue-600/25 blur-3xl animate-float-slow"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-indigo-500/25 blur-3xl animate-float-slower"
        />

        {/* Brand + Slide Controls */}
        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="text-xl font-bold tracking-tight text-white cursor-pointer hover:opacity-90 transition-opacity"
          >
            EduNexus AI
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              aria-label={isPaused ? 'Resume slideshow' : 'Pause slideshow'}
              className="w-9 h-9 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
            >
              {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx((prev) => (prev - 1 + AUTH_SLIDES.length) % AUTH_SLIDES.length)}
              aria-label="Previous slide"
              className="w-9 h-9 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSlideIdx((prev) => (prev + 1) % AUTH_SLIDES.length)}
              aria-label="Next slide"
              className="w-9 h-9 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Floating Frosted Highlight Card */}
        <div className="relative z-10 my-auto py-8">
          <div
            key={`preview-${slideIdx}`}
            className="animate-float-gentle max-w-sm rounded-2xl border border-white/20 bg-white/10 backdrop-blur-xl p-4 shadow-2xl shadow-slate-950/50 flex items-center gap-3.5"
          >
            <div className="w-11 h-11 rounded-xl bg-blue-500/30 border border-blue-300/35 flex items-center justify-center shrink-0">
              <PreviewIcon className="w-5 h-5 text-blue-100" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{currentSlide.previewTitle}</p>
              <p className="text-xs text-slate-200/90 truncate">{currentSlide.previewSub}</p>
            </div>
          </div>
        </div>

        {/* Animated Slide Copy + Stat Glass Strip */}
        <div className="relative z-10 space-y-6">
          <div key={slideIdx} className="max-w-lg animate-slide-up space-y-3">
            <p className="text-xs font-semibold tracking-wide text-blue-300">
              {currentSlide.kicker}
            </p>
            <h1 className="text-3xl xl:text-4xl font-bold leading-tight tracking-tight text-white">
              {currentSlide.headline}
            </h1>
            <p className="text-sm text-slate-200/90 leading-relaxed">
              {currentSlide.description}
            </p>
          </div>

          <div className="flex items-end justify-between gap-6 pt-5 border-t border-white/15">
            <div key={`stat-${slideIdx}`} className="animate-fade-in">
              <p className="text-2xl font-bold tabular-nums text-white">{currentSlide.statValue}</p>
              <p className="text-xs text-slate-300 mt-0.5">{currentSlide.statLabel}</p>
            </div>

            {/* Segmented Moving Slide Progress Bars */}
            <div className="flex items-center gap-2 pb-1">
              {AUTH_SLIDES.map((s, idx) => (
                <button
                  key={s.kicker}
                  type="button"
                  aria-label={`Show slide ${idx + 1}: ${s.kicker}`}
                  onClick={() => setSlideIdx(idx)}
                  className="h-1.5 w-10 rounded-full bg-white/25 overflow-hidden cursor-pointer"
                >
                  {idx === slideIdx && (
                    <span
                      key={`bar-${slideIdx}-${isPaused ? 'p' : 'r'}`}
                      className={`block h-full w-full bg-white rounded-full ${
                        isPaused ? 'opacity-90' : 'animate-slide-progress'
                      }`}
                    />
                  )}
                  {idx < slideIdx && <span className="block h-full w-full bg-white/75 rounded-full" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right Aesthetic Frosted Auth Panel */}
      <div className="lg:col-span-6 relative flex flex-col p-6 sm:p-10 overflow-hidden">
        {/* Soft Ambient Grid & Gradient Backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-arch-grid animate-grid-drift opacity-55 [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_85%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 w-96 h-96 rounded-full bg-blue-500/12 dark:bg-blue-600/18 blur-3xl animate-float-slow"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 w-80 h-80 rounded-full bg-indigo-500/12 dark:bg-indigo-500/18 blur-3xl animate-float-slower"
        />

        <div className="relative z-10 flex items-center justify-between mb-6">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="group inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-1" />
            <span>Back to home</span>
          </button>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} compact />
        </div>

        <div className="relative z-10 max-w-md w-full mx-auto my-auto animate-scale-pop">
          {/* Mobile Mini Animated Slide Banner */}
          <div className="lg:hidden relative h-32 rounded-2xl overflow-hidden mb-5 border border-slate-200/80 dark:border-slate-800 bg-slate-950">
            {AUTH_SLIDES.map((s, idx) => (
              <div
                key={`mob-${s.image}`}
                className={`absolute inset-0 transition-opacity duration-700 ${
                  idx === slideIdx ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              >
                <SafeImage
                  src={s.image}
                  alt={s.alt}
                  className={`w-full h-full object-cover opacity-60 ${idx === slideIdx ? 'animate-ken-burns' : ''}`}
                  fallbackTitle="EduNexus AI"
                />
              </div>
            ))}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent" />
            <div className="relative z-10 h-full p-4 flex flex-col justify-end text-white">
              <p className="text-[11px] font-semibold text-blue-200">{currentSlide.kicker}</p>
              <p className="text-sm font-bold leading-snug line-clamp-2">{currentSlide.previewTitle}</p>
            </div>
          </div>

          {/* Frosted Glass Form Card inside Subtle Animated Hairline Gradient Border */}
          <div className="auth-card-shell shadow-2xl shadow-slate-900/8 dark:shadow-slate-950/60">
            <div className="rounded-2xl bg-white/90 dark:bg-slate-900/85 backdrop-blur-xl p-7 sm:p-8">
              {/* Sliding Segmented Mode Switcher */}
              {!forgotMode && (
                <div className="relative grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 mb-6">
                  <span
                    aria-hidden="true"
                    className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-white dark:bg-slate-950 shadow-sm transition-transform duration-300 ease-out ${
                      mode === 'signup' ? 'translate-x-full' : 'translate-x-0'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onSwitchMode('login');
                      setError('');
                      setNotice('');
                    }}
                    className={`relative z-10 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      mode === 'login'
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSwitchMode('signup');
                      setError('');
                      setNotice('');
                    }}
                    className={`relative z-10 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      mode === 'signup'
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              <div key={forgotMode ? 'hdr-forgot' : `hdr-${mode}`} className="mb-6 animate-fade-in">
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-1.5">
                  {forgotMode ? 'Account recovery' : mode === 'signup' ? 'Start learning smarter' : 'Welcome back'}
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {forgotMode
                    ? 'Reset your password'
                    : mode === 'signup'
                    ? 'Create your account'
                    : 'Sign in to EduNexus AI'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                  {forgotMode
                    ? 'Enter your email address to receive a password reset link.'
                    : mode === 'signup'
                    ? 'Join students, faculty, and placement mentors.'
                    : 'Continue your notes, exam prep, and placement journey.'}
                </p>
              </div>

              {!forgotMode && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogle}
                    className="card-lift w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                    </svg>
                    <span>Continue with Google</span>
                  </button>

                  <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                    <span>or continue with email</span>
                    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  </div>
                </>
              )}

              <form
                key={forgotMode ? 'form-forgot' : `form-${mode}`}
                onSubmit={handleSubmit}
                className="space-y-4 animate-fade-in"
              >
                {mode === 'signup' && !forgotMode && (
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      required
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 transition-shadow"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@university.edu"
                    required
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 transition-shadow"
                  />
                </div>

                {!forgotMode && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Password
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setForgotMode(true);
                            setError('');
                            setNotice('');
                          }}
                          className="text-xs text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        required
                        className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 transition-shadow"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {error && (
                  <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-3.5 py-2.5 animate-fade-in">
                    {error}
                  </p>
                )}
                {notice && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 rounded-xl px-3.5 py-2.5 animate-fade-in">
                    {notice}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="shimmer-btn group w-full py-2.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-lg shadow-blue-700/15 dark:shadow-blue-900/30"
                >
                  <span>
                    {busy
                      ? 'Please wait...'
                      : forgotMode
                      ? 'Send Reset Link'
                      : mode === 'signup'
                      ? 'Create Account'
                      : 'Sign In'}
                  </span>
                  {!busy && (
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                  )}
                </button>
              </form>

              {forgotMode && (
                <div className="mt-5 text-center text-xs text-slate-600 dark:text-slate-400">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(false);
                      setError('');
                      setNotice('');
                    }}
                    className="text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                  >
                    Back to sign in
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Demo Preview Role Selector */}
          <div className="mt-6">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-2.5 text-center">
              Quick Demo Preview — explore without signing in
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => onEnterDemo('student')}
                className="card-lift group py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/75 backdrop-blur text-xs font-semibold text-slate-800 dark:text-slate-100 flex flex-col items-center gap-1 cursor-pointer"
              >
                <GraduationCap className="w-4 h-4 text-blue-700 dark:text-blue-400 transition-transform duration-200 group-hover:scale-110" />
                <span>Student</span>
              </button>
              <button
                type="button"
                onClick={() => onEnterDemo('faculty')}
                className="card-lift group py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/75 backdrop-blur text-xs font-semibold text-slate-800 dark:text-slate-100 flex flex-col items-center gap-1 cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400 transition-transform duration-200 group-hover:scale-110" />
                <span>Faculty</span>
              </button>
              <button
                type="button"
                onClick={() => onEnterDemo('admin')}
                className="card-lift group py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/75 backdrop-blur text-xs font-semibold text-slate-800 dark:text-slate-100 flex flex-col items-center gap-1 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-slate-700 dark:text-slate-300 transition-transform duration-200 group-hover:scale-110" />
                <span>Admin</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
