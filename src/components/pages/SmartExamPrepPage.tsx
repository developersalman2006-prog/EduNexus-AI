import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Play,
  RotateCcw,
  Target,
  XCircle,
} from 'lucide-react';
import { apiGet, apiSend, publicGet } from '../../lib/api.ts';
import type { VtuTaxonomy } from '../../shared/types.ts';

interface ExamQuestion {
  id: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  difficulty: string;
}

interface ExamAttemptRow {
  id: number;
  examMode: string;
  subjectCode: string;
  subjectName: string;
  moduleNumber: number;
  durationSeconds: number;
  totalQuestions: number;
  correctAnswers: number;
  scorePercent: number;
  weakTopics: string[];
  createdAt: string;
}

interface SmartExamPrepPageProps {
  isDemo: boolean;
  onRequestSignIn: () => void;
}

const EXAM_MODES = ['CIE', 'SEE', 'Module Quiz', 'PYQ Practice'] as const;

export const SmartExamPrepPage: React.FC<SmartExamPrepPageProps> = ({ isDemo, onRequestSignIn }) => {
  const [taxonomy, setTaxonomy] = useState<VtuTaxonomy | null>(null);
  const [examMode, setExamMode] = useState<(typeof EXAM_MODES)[number]>('CIE');
  const [subjectCode, setSubjectCode] = useState('BAI702');
  const [subjectName, setSubjectName] = useState('Deep Learning');
  const [moduleNumber, setModuleNumber] = useState(0);
  const [questionCount, setQuestionCount] = useState(5);

  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [activeQuestions, setActiveQuestions] = useState<ExamQuestion[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [result, setResult] = useState<{
    scorePercent: number;
    correctAnswers: number;
    totalQuestions: number;
    weakTopics: string[];
  } | null>(null);

  const [history, setHistory] = useState<ExamAttemptRow[]>([]);
  const [weakTopics, setWeakTopics] = useState<Array<{ topic: string; misses: number }>>([]);
  const [tab, setTab] = useState<'practice' | 'analytics'>('practice');

  const loadHistory = () => {
    if (isDemo) return;
    apiGet<{ attempts: ExamAttemptRow[]; topWeakTopics: Array<{ topic: string; misses: number }> }>(
      '/api/ecosystem/exams/history',
    )
      .then((res) => {
        setHistory(res.attempts);
        setWeakTopics(res.topWeakTopics);
      })
      .catch(() => {});
  };

  useEffect(() => {
    publicGet<VtuTaxonomy>('/api/vtu/taxonomy')
      .then((t) => {
        setTaxonomy(t);
        if (t.subjects.length > 0 && !t.subjects.some((s) => s.code === 'BAI702')) {
          setSubjectCode(t.subjects[0].code);
          setSubjectName(t.subjects[0].name);
        }
      })
      .catch(() => {});
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo]);

  useEffect(() => {
    if (!activeQuestions || result) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((e) => e + 1);
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeQuestions, result]);

  const handleSubjectPick = (code: string) => {
    setSubjectCode(code);
    const found = taxonomy?.subjects.find((s) => s.code === code);
    if (found) setSubjectName(found.name);
  };

  const handleStartExam = async () => {
    if (isDemo) {
      setError('Sign in to generate live timed CIE/SEE mock tests and save your performance history.');
      return;
    }
    setError('');
    setResult(null);
    setAnswers({});
    setGenerating(true);
    try {
      const res = await apiSend<{ exam: { questions: ExamQuestion[] } }>(
        '/api/ecosystem/exams/generate',
        'POST',
        {
          examMode,
          subjectCode: subjectCode.trim(),
          subjectName: subjectName.trim() || subjectCode.trim(),
          moduleNumber,
          questionCount,
        },
      );
      setActiveQuestions(res.exam.questions);
      setSecondsLeft(res.exam.questions.length * 90);
      setElapsedSeconds(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate mock exam.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitExam = async () => {
    if (!activeQuestions || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await apiSend<{
        attempt: {
          scorePercent: number;
          correctAnswers: number;
          totalQuestions: number;
          weakTopics: string[];
        };
      }>('/api/ecosystem/exams/submit', 'POST', {
        examMode,
        subjectCode,
        subjectName,
        moduleNumber,
        durationSeconds: elapsedSeconds,
        questions: activeQuestions.map((q) => ({
          id: q.id,
          question: q.question,
          correctIndex: q.correctIndex,
          topic: q.topic,
        })),
        answers,
      });
      setResult(res.attempt);
      loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to evaluate exam.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const avgScore = history.length
    ? Math.round(history.reduce((acc, a) => acc + a.scorePercent, 0) / history.length)
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Smart Exam Preparation
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Timed CIE, SEE, module quizzes, and PYQ-style practice grounded in your VTU subjects with automatic weak-topic detection.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 w-fit">
          {([
            { id: 'practice', label: 'Mock Tests' },
            { id: 'analytics', label: 'History & Weak Topics' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {isDemo && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-800 dark:text-amber-300">
          <span>Demo preview mode — sign in to generate live AI mock exams and track your weak topics.</span>
          <button
            type="button"
            onClick={onRequestSignIn}
            className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
          >
            Sign in
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {tab === 'practice' && !activeQuestions && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Exam Mode</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {EXAM_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setExamMode(m)}
                  className={`px-4 py-3 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                    examMode === m
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                VTU Subject
              </label>
              <select
                value={subjectCode}
                onChange={(e) => handleSubjectPick(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {taxonomy?.subjects.length ? (
                  taxonomy.subjects.map((s) => (
                    <option key={s.id} value={s.code}>
                      {s.code} — {s.name}
                    </option>
                  ))
                ) : (
                  <option value="BAI702">BAI702 — Deep Learning</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Module Focus
              </label>
              <select
                value={moduleNumber}
                onChange={(e) => setModuleNumber(Number(e.target.value))}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value={0}>All Modules (Mixed)</option>
                {[1, 2, 3, 4, 5].map((m) => (
                  <option key={m} value={m}>
                    Module {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Questions (90 sec each)
              </label>
              <select
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {[5, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} Questions ({Math.round(n * 1.5)} min)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Questions are freshly generated against your selected subject and VTU resource metadata.
            </p>
            <button
              type="button"
              onClick={handleStartExam}
              disabled={generating}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              <span>{generating ? 'Generating Test...' : 'Start Timed Exam'}</span>
            </button>
          </div>
        </section>
      )}

      {tab === 'practice' && activeQuestions && (
        <section className="space-y-5">
          <div className="sticky top-20 z-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {examMode} · {subjectCode} {moduleNumber > 0 ? `Module ${moduleNumber}` : 'All Modules'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {Object.keys(answers).length} of {activeQuestions.length} answered
              </p>
            </div>
            <div className="flex items-center gap-3">
              {!result && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                  <Clock className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  <span>{formatTimer(secondsLeft)}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveQuestions(null);
                  setResult(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>New Test</span>
              </button>
            </div>
          </div>

          {result && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Exam Result</p>
                  <p className="text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {result.scorePercent}%
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                    {result.correctAnswers} correct out of {result.totalQuestions} · {formatTimer(elapsedSeconds)} taken
                  </p>
                </div>
                {result.weakTopics.length > 0 && (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-4 max-w-md">
                    <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5 mb-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Topics to Revise</span>
                    </p>
                    <p className="text-xs text-amber-700 dark:text-amber-200">
                      {result.weakTopics.join(' · ')}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="space-y-4">
            {activeQuestions.map((q, idx) => {
              const chosen = answers[String(q.id)];
              const isCorrect = result && chosen === q.correctIndex;
              return (
                <div
                  key={q.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm sm:text-base font-medium text-slate-900 dark:text-white">
                      <span className="text-blue-700 dark:text-blue-400 font-semibold mr-2 tabular-nums">
                        Q{idx + 1}.
                      </span>
                      {q.question}
                    </p>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {q.topic} · {q.difficulty}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, optIdx) => {
                      const selected = chosen === optIdx;
                      let stateClass =
                        'border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 text-slate-700 dark:text-slate-200';
                      if (result) {
                        if (optIdx === q.correctIndex) {
                          stateClass =
                            'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                        } else if (selected && optIdx !== q.correctIndex) {
                          stateClass =
                            'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                        }
                      } else if (selected) {
                        stateClass =
                          'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200';
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={Boolean(result)}
                          onClick={() => setAnswers((prev) => ({ ...prev, [String(q.id)]: optIdx }))}
                          className={`text-left px-4 py-3 rounded-xl border text-sm transition-colors cursor-pointer disabled:cursor-default ${stateClass}`}
                        >
                          <span className="font-semibold mr-2">{String.fromCharCode(65 + optIdx)}.</span>
                          {opt}
                        </button>
                      );
                    })}
                  </div>

                  {result && (
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2">
                      {isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="font-semibold mb-0.5">{isCorrect ? 'Correct' : 'Explanation'}</p>
                        <p>{q.explanation}</p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!result && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSubmitExam}
                disabled={submitting}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Target className="w-4 h-4" />}
                <span>{submitting ? 'Evaluating...' : 'Submit & Evaluate'}</span>
              </button>
            </div>
          )}
        </section>
      )}

      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="p-6">
              <p className="text-xs text-slate-500 dark:text-slate-400">Mock Exams Taken</p>
              <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {history.length}
              </p>
            </div>
            <div className="p-6">
              <p className="text-xs text-slate-500 dark:text-slate-400">Average Score</p>
              <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {history.length > 0 ? `${avgScore}%` : '—'}
              </p>
            </div>
            <div className="p-6">
              <p className="text-xs text-slate-500 dark:text-slate-400">Top Weak Area</p>
              <p className="text-lg font-bold text-slate-900 dark:text-white mt-1 truncate">
                {weakTopics[0]?.topic || 'None flagged'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Score History</h3>
              {history.length === 0 ? (
                <p className="text-sm text-slate-500">Complete a mock test to plot your progress.</p>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={history.slice(0, 8).reverse().map((h) => ({ label: h.subjectCode, score: h.scorePercent }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                      <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} />
                      <Tooltip />
                      <Bar dataKey="score" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Recent Attempts</h3>
              {history.length === 0 ? (
                <p className="text-sm text-slate-500">No exam attempts recorded yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {history.slice(0, 6).map((a) => (
                    <li key={a.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {a.subjectCode} · {a.examMode}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {a.correctAnswers}/{a.totalQuestions} correct · {new Date(a.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                        </p>
                      </div>
                      <span className="text-sm font-bold tabular-nums text-blue-700 dark:text-blue-400">
                        {a.scorePercent}%
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
