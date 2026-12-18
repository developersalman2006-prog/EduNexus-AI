import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';
import { apiGet, apiSend, publicGet } from '../../lib/api.ts';
import {
  APTITUDE_CATEGORIES,
  type AptitudeAttemptItem,
  type AptitudeQuestionItem,
} from '../../shared/types.ts';

interface AptitudePracticePageProps {
  isDemo: boolean;
}

export const AptitudePracticePage: React.FC<AptitudePracticePageProps> = ({ isDemo }) => {
  const [selectedCategory, setSelectedCategory] = useState<string>(APTITUDE_CATEGORIES[0]);
  const [questions, setQuestions] = useState<AptitudeQuestionItem[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [started, setStarted] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(180);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [history, setHistory] = useState<AptitudeAttemptItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastResult, setLastResult] = useState<{ scorePercent: number; correctAnswers: number; totalQuestions: number } | null>(null);

  useEffect(() => {
    if (isDemo) return;
    apiGet<{ attempts: AptitudeAttemptItem[] }>('/api/aptitude/attempts')
      .then((res) => setHistory(res.attempts))
      .catch(() => {});
  }, [isDemo]);

  useEffect(() => {
    if (!started || submitted) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [started, submitted]);

  const startQuiz = async (category: string) => {
    setSelectedCategory(category);
    setLoading(true);
    setError('');
    setSubmitted(false);
    setLastResult(null);
    setAnswers({});
    try {
      const res = await publicGet<{ questions: AptitudeQuestionItem[] }>(
        `/api/aptitude/questions?category=${encodeURIComponent(category)}`,
      );
      setQuestions(res.questions);
      setSecondsLeft(Math.max(120, res.questions.length * 60));
      setElapsedSeconds(0);
      setStarted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load quiz questions.');
    } finally {
      setLoading(false);
    }
  };

  const submitQuiz = async () => {
    if (questions.length === 0) return;
    const payload = questions.map((q) => ({
      questionId: q.id,
      selectedIndex: answers[q.id] ?? -1,
    }));

    let localCorrect = 0;
    for (const q of questions) {
      if (answers[q.id] === q.correctIndex) localCorrect += 1;
    }
    const localScore = Math.round((localCorrect / questions.length) * 100);

    setSubmitted(true);
    setLastResult({
      scorePercent: localScore,
      correctAnswers: localCorrect,
      totalQuestions: questions.length,
    });

    if (!isDemo) {
      try {
        await apiSend('/api/aptitude/attempts', 'POST', {
          category: selectedCategory,
          timeSpentSeconds: elapsedSeconds,
          answers: payload,
        });
        const hist = await apiGet<{ attempts: AptitudeAttemptItem[] }>('/api/aptitude/attempts');
        setHistory(hist.attempts);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save quiz score.');
      }
    }
  };

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Aptitude Practice
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Timed multiple-choice drills across five placement categories with instant answer explanations.
        </p>
      </div>

      {/* Category Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {APTITUDE_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              disabled={loading}
              onClick={() => startQuiz(cat)}
              className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                active && started
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-100'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-600 text-slate-900 dark:text-white'
              }`}
            >
              <p className="text-sm font-semibold leading-snug">{cat}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Start timed quiz</p>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Active Quiz / Review */}
      {started && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{selectedCategory}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {questions.length} questions · {Object.keys(answers).length} answered
              </p>
            </div>
            <div className="flex items-center gap-3">
              {!submitted && (
                <div className="inline-flex items-center gap-1.5 text-sm font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                  <Clock className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  <span>{formatTime(secondsLeft)}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => startQuiz(selectedCategory)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restart</span>
              </button>
            </div>
          </div>

          {submitted && lastResult && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                  Quiz Result {isDemo ? '· Demo session (not saved to cloud)' : '· Saved to analytics'}
                </p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {lastResult.scorePercent}% ({lastResult.correctAnswers}/{lastResult.totalQuestions} correct)
                </p>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Time taken: {formatTime(elapsedSeconds)}
              </p>
            </div>
          )}

          <div className="space-y-6">
            {questions.map((q, idx) => {
              const selected = answers[q.id];
              return (
                <div
                  key={q.id}
                  className="pb-6 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0"
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5 tabular-nums">
                    Question {idx + 1} · {q.difficulty}
                  </p>
                  <p className="text-sm sm:text-base font-medium text-slate-900 dark:text-white mb-4">
                    {q.questionText}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, optIdx) => {
                      const isPicked = selected === optIdx;
                      const isCorrectOpt = q.correctIndex === optIdx;

                      let cls =
                        'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-blue-400';
                      if (!submitted && isPicked) {
                        cls =
                          'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-100 font-medium';
                      } else if (submitted) {
                        if (isCorrectOpt) {
                          cls =
                            'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-medium';
                        } else if (isPicked && !isCorrectOpt) {
                          cls =
                            'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                        }
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={submitted}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                          className={`px-4 py-3 text-left text-sm rounded-lg border transition-colors flex items-center justify-between gap-2 ${
                            submitted ? 'cursor-default' : 'cursor-pointer'
                          } ${cls}`}
                        >
                          <span>{opt}</span>
                          {submitted && isCorrectOpt && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                          {submitted && isPicked && !isCorrectOpt && (
                            <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {submitted && (
                    <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 rounded-lg px-3.5 py-2.5">
                      <span className="font-semibold">Explanation:</span> {q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {!submitted && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={submitQuiz}
                className="px-6 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Submit &amp; Review Answers
              </button>
            </div>
          )}
        </section>
      )}

      {/* History Table */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Attempt history</h3>
        {isDemo ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Sign in to save your timed quiz scores and track category improvement over time.
          </p>
        ) : history.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No completed quizzes yet. Pick a category above to start your first drill.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Category</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Score</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Correct</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Time</th>
                  <th className="py-2.5 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">{h.category}</td>
                    <td className="py-3 pr-4 text-right tabular-nums font-semibold">{h.scorePercent}%</td>
                    <td className="py-3 pr-4 text-right tabular-nums text-slate-600 dark:text-slate-300">
                      {h.correctAnswers}/{h.totalQuestions}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums text-slate-600 dark:text-slate-300">
                      {formatTime(h.timeSpentSeconds)}
                    </td>
                    <td className="py-3 text-right tabular-nums text-slate-500 dark:text-slate-400">
                      {new Date(h.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
