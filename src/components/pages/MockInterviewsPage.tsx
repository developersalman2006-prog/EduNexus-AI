import React, { useEffect, useState } from 'react';
import { Loader2, Mic, RefreshCw } from 'lucide-react';
import { apiGet, apiSend } from '../../lib/api.ts';
import type { MockInterviewItem } from '../../shared/types.ts';

interface MockInterviewsPageProps {
  isDemo: boolean;
  onRequestSignIn: () => void;
}

const FALLBACK_QUESTIONS: Record<'hr' | 'technical', string[]> = {
  hr: [
    'Tell me about a time a group project fell behind schedule and what specific actions you took to get it back on track.',
    'Why are you interested in this internship role, and what strength will help you contribute in your first month?',
  ],
  technical: [
    'Explain the difference between a process and a thread, and describe when you would choose multithreading over multiprocessing.',
    'How would you design database indexes for an application that frequently filters orders by user ID and creation date?',
  ],
};

export const MockInterviewsPage: React.FC<MockInterviewsPageProps> = ({
  isDemo,
  onRequestSignIn,
}) => {
  const [track, setTrack] = useState<'hr' | 'technical'>('technical');
  const [roleFocus, setRoleFocus] = useState('Software Engineer Intern');
  const [question, setQuestion] = useState(FALLBACK_QUESTIONS.technical[0]);
  const [focusArea, setFocusArea] = useState('Systems & Concurrency');
  const [answer, setAnswer] = useState('');
  const [generating, setGenerating] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<MockInterviewItem[]>([]);
  const [latestFeedback, setLatestFeedback] = useState<MockInterviewItem | null>(null);

  useEffect(() => {
    if (isDemo) return;
    apiGet<{ interviews: MockInterviewItem[] }>('/api/interviews')
      .then((res) => setHistory(res.interviews))
      .catch(() => {});
  }, [isDemo]);

  const handleNewQuestion = async () => {
    setError('');
    setLatestFeedback(null);
    setAnswer('');

    if (isDemo) {
      const bank = FALLBACK_QUESTIONS[track];
      const next = bank.find((q) => q !== question) ?? bank[0];
      setQuestion(next);
      setFocusArea(track === 'hr' ? 'Behavioral STAR' : 'Core Engineering');
      return;
    }

    setGenerating(true);
    try {
      const res = await apiSend<{ question: string; focusArea: string; difficulty: string }>(
        '/api/interviews/question',
        'POST',
        {
          track,
          roleFocus,
          previousQuestions: history.map((h) => h.question).slice(0, 6),
        },
      );
      setQuestion(res.question);
      setFocusArea(`${res.focusArea} · ${res.difficulty}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate question.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (isDemo) {
      setError('Sign in with Google to receive live Gemini interview scoring and save your practice history.');
      return;
    }
    if (answer.trim().length < 15) {
      setError('Please write a fuller answer (at least 15 characters) for meaningful feedback.');
      return;
    }
    setEvaluating(true);
    try {
      const res = await apiSend<{ interview: MockInterviewItem }>('/api/interviews/evaluate', 'POST', {
        track,
        roleFocus,
        question,
        userAnswer: answer.trim(),
      });
      setLatestFeedback(res.interview);
      setHistory((prev) => [res.interview, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not evaluate answer.');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Mock Interviews
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Practice HR and technical questions with structured scoring, strengths, and model answers.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 w-fit">
          {(['technical', 'hr'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTrack(t);
                setQuestion(FALLBACK_QUESTIONS[t][0]);
                setLatestFeedback(null);
                setAnswer('');
              }}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                track === t
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t === 'hr' ? 'HR Interview' : 'Technical Interview'}
            </button>
          ))}
        </div>
      </div>

      {isDemo && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-800 dark:text-amber-200 flex items-center justify-between gap-4">
          <span>Demo preview shows sample questions. Sign in to generate fresh Gemini questions and receive AI evaluation.</span>
          <button
            type="button"
            onClick={onRequestSignIn}
            className="font-semibold underline whitespace-nowrap cursor-pointer"
          >
            Sign in
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex-1">
              <label htmlFor="interview-role" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Target Role
              </label>
              <input
                id="interview-role"
                type="text"
                value={roleFocus}
                onChange={(e) => setRoleFocus(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="button"
              disabled={generating}
              onClick={handleNewQuestion}
              className="sm:mt-5 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 cursor-pointer shrink-0"
            >
              {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>New Question</span>
            </button>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5">
            <p className="text-xs text-blue-700 dark:text-blue-400 font-medium mb-1.5">
              {track === 'hr' ? 'HR Question' : 'Technical Question'} · {focusArea}
            </p>
            <p className="text-base font-medium text-slate-900 dark:text-white leading-relaxed">
              {question}
            </p>
          </div>

          <form onSubmit={handleSubmitAnswer} className="space-y-4">
            <div>
              <label htmlFor="interview-answer" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Your Response
              </label>
              <textarea
                id="interview-answer"
                rows={6}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder={
                  track === 'hr'
                    ? 'Structure your response using Situation, Task, Action, and Result...'
                    : 'Explain core concepts, trade-offs, complexity, and a concrete example...'
                }
                className="w-full px-4 py-3 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {error && (
              <p className="text-xs text-red-700 dark:text-red-400">{error}</p>
            )}

            <button
              type="submit"
              disabled={evaluating || !answer.trim()}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {evaluating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Evaluating response...</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>Submit for Feedback</span>
                </>
              )}
            </button>
          </form>
        </section>

        {/* Feedback Panel */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Evaluation feedback</h3>
          {!latestFeedback ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Submit your answer to receive a structured score out of 100, concrete strengths, targeted improvements, and a model answer.
            </p>
          ) : (
            <div className="space-y-5 text-sm">
              <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">Overall score</p>
                <p className="text-3xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
                  {latestFeedback.overallScore}/100
                </p>
                <p className="text-slate-600 dark:text-slate-300 mt-2">{latestFeedback.feedback.summary}</p>
              </div>

              <div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-1.5">Strengths</p>
                <ul className="space-y-1.5 list-disc list-inside text-slate-700 dark:text-slate-300">
                  {latestFeedback.feedback.strengths.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-1.5">Areas to improve</p>
                <ul className="space-y-1.5 list-disc list-inside text-slate-700 dark:text-slate-300">
                  {latestFeedback.feedback.improvements.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-4 border border-slate-200 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-900 dark:text-white mb-1">Model answer</p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {latestFeedback.feedback.sampleStrongAnswer}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Interview History */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Practice history</h3>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No saved mock interviews yet.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {history.map((item) => (
              <li
                key={item.id}
                onClick={() => setLatestFeedback(item)}
                className="py-3.5 flex items-start justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 -mx-2 px-2 rounded-lg cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {item.question}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 uppercase">
                    {item.track} · {item.roleFocus}
                  </p>
                </div>
                <span className="text-sm font-bold tabular-nums text-blue-700 dark:text-blue-400 shrink-0">
                  {item.overallScore}/100
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
