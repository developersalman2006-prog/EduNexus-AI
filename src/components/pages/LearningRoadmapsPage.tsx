import React, { useEffect, useState } from 'react';
import { CheckSquare, Square } from 'lucide-react';
import { apiGet, apiSend } from '../../lib/api.ts';
import { LEARNING_ROADMAPS } from '../../shared/types.ts';

interface LearningRoadmapsPageProps {
  isDemo: boolean;
}

export const LearningRoadmapsPage: React.FC<LearningRoadmapsPageProps> = ({ isDemo }) => {
  const [activeSlug, setActiveSlug] = useState(LEARNING_ROADMAPS[0].slug);
  const [completed, setCompleted] = useState<Set<string>>(
    () => (isDemo ? new Set(['data-analytics::da-1', 'data-analytics::da-2', 'programming-development::pd-1']) : new Set()),
  );
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (isDemo) return;
    apiGet<{ completedKeys: string[] }>('/api/roadmaps/progress')
      .then((res) => setCompleted(new Set(res.completedKeys)))
      .catch(() => {});
  }, [isDemo]);

  const toggleStep = async (roadmapSlug: string, stepId: string) => {
    const key = `${roadmapSlug}::${stepId}`;
    const nextCompleted = !completed.has(key);
    setCompleted((prev) => {
      const next = new Set(prev);
      if (nextCompleted) next.add(key);
      else next.delete(key);
      return next;
    });

    if (!isDemo) {
      try {
        await apiSend('/api/roadmaps/progress', 'POST', {
          roadmapSlug,
          stepId,
          completed: nextCompleted,
        });
        setNotice(nextCompleted ? 'Milestone marked complete.' : 'Milestone unchecked.');
      } catch {
        setNotice('Could not save roadmap update.');
      }
    }
  };

  const activeRoadmap =
    LEARNING_ROADMAPS.find((r) => r.slug === activeSlug) ?? LEARNING_ROADMAPS[0];

  const activeDoneCount = activeRoadmap.steps.filter((s) =>
    completed.has(`${activeRoadmap.slug}::${s.id}`),
  ).length;
  const activePct = Math.round((activeDoneCount / activeRoadmap.steps.length) * 100);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Learning Roadmaps
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Structured career learning paths with checkable milestones synced to your analytics.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {LEARNING_ROADMAPS.map((rm) => {
          const done = rm.steps.filter((s) => completed.has(`${rm.slug}::${s.id}`)).length;
          const pct = Math.round((done / rm.steps.length) * 100);
          const isActive = rm.slug === activeSlug;
          return (
            <button
              key={rm.slug}
              type="button"
              onClick={() => setActiveSlug(rm.slug)}
              className={`text-left rounded-xl border p-5 transition-colors cursor-pointer ${
                isActive
                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400'
              }`}
            >
              <p className="font-semibold text-sm text-slate-900 dark:text-white">{rm.title}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {rm.totalWeeks} weeks · {done}/{rm.steps.length} done
              </p>
              <div className="mt-3 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-blue-700 dark:bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
              </div>
            </button>
          );
        })}
      </div>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs font-medium text-blue-700 dark:text-blue-400 mb-1">
              {activeRoadmap.level} · {activeRoadmap.totalWeeks} weeks
            </p>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
              {activeRoadmap.title}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 max-w-2xl">
              {activeRoadmap.subtitle}
            </p>
          </div>
          <div className="text-left sm:text-right shrink-0">
            <p className="text-3xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
              {activePct}%
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {activeDoneCount} of {activeRoadmap.steps.length} completed
            </p>
          </div>
        </div>

        {notice && <p className="mt-4 text-xs text-emerald-700 dark:text-emerald-400">{notice}</p>}

        <ol className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {activeRoadmap.steps.map((step, idx) => {
            const isDone = completed.has(`${activeRoadmap.slug}::${step.id}`);
            return (
              <li key={step.id} className="py-4">
                <button
                  type="button"
                  onClick={() => toggleStep(activeRoadmap.slug, step.id)}
                  className="w-full flex items-start gap-4 text-left cursor-pointer group"
                >
                  <span className="mt-0.5 text-blue-700 dark:text-blue-400 shrink-0">
                    {isDone ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5 text-slate-400" />}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p
                        className={`text-sm sm:text-base font-semibold ${
                          isDone
                            ? 'text-slate-500 dark:text-slate-400 line-through'
                            : 'text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-400'
                        }`}
                      >
                        0{idx + 1}. {step.title}
                      </p>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {step.duration}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
};
