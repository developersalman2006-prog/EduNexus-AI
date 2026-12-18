import React, { useEffect, useState } from 'react';
import { CheckCircle2, Code2, Loader2, Play, XCircle } from 'lucide-react';
import { apiGet, apiSend, publicGet } from '../../lib/api.ts';

interface CodingProblem {
  id: number;
  slug: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  topic: string;
  supportedLanguages: string[];
  description: string;
  sampleInput: string;
  sampleOutput: string;
  starterCode: Record<string, string>;
  testCases: Array<{ name: string; input: string; expected: string }>;
}

interface EvaluationResult {
  passedCount: number;
  totalCount: number;
  scorePercent: number;
  status: 'Accepted' | 'Partial' | 'Needs Fix';
  timeComplexity: string;
  spaceComplexity: string;
  summary: string;
  caseResults: Array<{
    name: string;
    input: string;
    expected: string;
    estimatedOutput: string;
    passed: boolean;
    note: string;
  }>;
  hints: string[];
  improvedSnippet: string;
}

interface SubmissionRow {
  id: number;
  problemId: number;
  problemTitle: string;
  language: string;
  passedCount: number;
  totalCount: number;
  scorePercent: number;
  status: string;
  createdAt: string;
}

interface CodingPracticePageProps {
  isDemo: boolean;
  onRequestSignIn: () => void;
}

export const CodingPracticePage: React.FC<CodingPracticePageProps> = ({ isDemo, onRequestSignIn }) => {
  const [problems, setProblems] = useState<CodingProblem[]>([]);
  const [difficultyFilter, setDifficultyFilter] = useState('All');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [language, setLanguage] = useState('Python');
  const [code, setCode] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    publicGet<{ problems: CodingProblem[] }>('/api/ecosystem/coding/problems')
      .then((res) => {
        setProblems(res.problems);
        if (res.problems.length > 0) {
          const first = res.problems[0];
          setSelectedId(first.id);
          const lang = first.supportedLanguages[0] || 'Python';
          setLanguage(lang);
          setCode(first.starterCode[lang] || '');
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load problems.'));
  }, []);

  const loadSubmissions = () => {
    if (isDemo) return;
    apiGet<{ submissions: SubmissionRow[] }>('/api/ecosystem/coding/submissions')
      .then((res) => setSubmissions(res.submissions))
      .catch(() => {});
  };

  useEffect(() => {
    loadSubmissions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo]);

  const filtered = problems.filter((p) => difficultyFilter === 'All' || p.difficulty === difficultyFilter);
  const activeProblem = problems.find((p) => p.id === selectedId) ?? null;
  const solvedIds = new Set(submissions.filter((s) => s.status === 'Accepted').map((s) => s.problemId));

  const selectProblem = (p: CodingProblem) => {
    setSelectedId(p.id);
    const nextLang = p.supportedLanguages.includes(language) ? language : p.supportedLanguages[0] || 'Python';
    setLanguage(nextLang);
    setCode(p.starterCode[nextLang] || '');
    setEvaluation(null);
    setError('');
  };

  const changeLanguage = (nextLang: string) => {
    setLanguage(nextLang);
    if (activeProblem) {
      setCode(activeProblem.starterCode[nextLang] || '');
    }
    setEvaluation(null);
  };

  const handleEvaluate = async () => {
    if (!activeProblem) return;
    if (isDemo) {
      setError('Sign in to evaluate your code against test cases and track solved problems.');
      return;
    }
    setError('');
    setEvaluating(true);
    setEvaluation(null);
    try {
      const res = await apiSend<{ evaluation: EvaluationResult }>('/api/ecosystem/coding/evaluate', 'POST', {
        problemId: activeProblem.id,
        language,
        code,
      });
      setEvaluation(res.evaluation);
      loadSubmissions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const diffBadge = (d: string) =>
    d === 'Easy'
      ? 'text-emerald-700 dark:text-emerald-400'
      : d === 'Medium'
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-red-700 dark:text-red-400';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Coding Practice
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Practice DSA and SQL in C, C++, Python, Java, and SQL. Submissions are traced in an AI-evaluated sandbox for safety (no host OS execution).
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
          <Code2 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
          <span>{solvedIds.size} of {problems.length} solved</span>
        </div>
      </div>

      {isDemo && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-800 dark:text-amber-300">
          <span>Demo preview mode — sign in to run AI test-case evaluation and save submissions.</span>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Problem List */}
        <aside className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {['All', 'Easy', 'Medium', 'Hard'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDifficultyFilter(d)}
                className={`flex-1 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  difficultyFilter === d
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          <div className="space-y-1.5 max-h-[560px] overflow-y-auto">
            {filtered.map((p) => {
              const solved = solvedIds.has(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => selectProblem(p)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    selectedId === p.id
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{p.title}</p>
                    {solved && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    <span className={`font-semibold ${diffBadge(p.difficulty)}`}>{p.difficulty}</span>
                    {' · '}
                    {p.topic}
                  </p>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Editor & Evaluation */}
        <section className="lg:col-span-8 space-y-5">
          {!activeProblem ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500">
              Select a coding challenge to begin.
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{activeProblem.title}</h3>
                  <span className={`text-xs font-semibold ${diffBadge(activeProblem.difficulty)}`}>
                    {activeProblem.difficulty} · {activeProblem.topic}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {activeProblem.description}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                    <p className="font-sans font-semibold text-slate-500 mb-1">Sample Input</p>
                    <p className="text-slate-900 dark:text-slate-100">{activeProblem.sampleInput}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3">
                    <p className="font-sans font-semibold text-slate-500 mb-1">Sample Output</p>
                    <p className="text-slate-900 dark:text-slate-100">{activeProblem.sampleOutput}</p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-medium text-slate-500">Language</label>
                    <select
                      value={language}
                      onChange={(e) => changeLanguage(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      {activeProblem.supportedLanguages.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                    <span className="text-[11px] text-slate-400">AI-Evaluated Sandbox</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleEvaluate}
                    disabled={evaluating}
                    className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {evaluating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{evaluating ? 'Tracing Test Cases...' : 'Run & Evaluate'}</span>
                  </button>
                </div>

                <textarea
                  rows={12}
                  spellCheck={false}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full p-4 font-mono text-xs sm:text-sm bg-slate-950 text-slate-100 focus:outline-none resize-y"
                />
              </div>

              {evaluation && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {evaluation.status} · {evaluation.passedCount}/{evaluation.totalCount} test cases ({evaluation.scorePercent}%)
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">{evaluation.summary}</p>
                    </div>
                    <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                      Time: {evaluation.timeComplexity} · Space: {evaluation.spaceComplexity}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {evaluation.caseResults.map((c, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs flex items-start gap-2.5"
                      >
                        {c.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="font-semibold text-slate-900 dark:text-white">{c.name}</p>
                          <p className="font-mono text-slate-500 truncate">
                            In: {c.input} · Expected: {c.expected} · Estimated: {c.estimatedOutput}
                          </p>
                          {c.note && <p className="text-slate-600 dark:text-slate-400">{c.note}</p>}
                        </div>
                      </div>
                    ))}
                  </div>

                  {evaluation.hints.length > 0 && (
                    <div className="text-xs text-slate-700 dark:text-slate-300">
                      <p className="font-semibold mb-1">Hints</p>
                      <ul className="list-disc pl-5 space-y-1">
                        {evaluation.hints.map((h, i) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {evaluation.improvedSnippet && evaluation.status !== 'Accepted' && (
                    <div>
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Suggested Reference Approach
                      </p>
                      <pre className="p-3 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto">
                        {evaluation.improvedSnippet}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
