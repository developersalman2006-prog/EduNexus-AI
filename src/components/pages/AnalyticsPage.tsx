import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiGet } from '../../lib/api.ts';

interface AnalyticsPayload {
  totals: {
    attempts: number;
    interviews: number;
    applications: number;
    roadmapStepsCompleted: number;
    totalActivities: number;
  };
  aptitudeByCategory: Array<{ category: string; average: number; attempts: number }>;
  roadmapStats: Array<{ name: string; completed: number; total: number; percent: number }>;
  internshipFunnel: Array<{ stage: string; count: number }>;
  activityTrend: Array<{ day: string; count: number }>;
  interviewTrend: Array<{ session: string; score: number; track: string }>;
}

const SAMPLE_DEMO_ANALYTICS: AnalyticsPayload = {
  totals: {
    attempts: 4,
    interviews: 2,
    applications: 3,
    roadmapStepsCompleted: 7,
    totalActivities: 16,
  },
  aptitudeByCategory: [
    { category: 'Quantitative', average: 82, attempts: 1 },
    { category: 'Logical', average: 76, attempts: 1 },
    { category: 'Verbal', average: 74, attempts: 1 },
    { category: 'Technical', average: 85, attempts: 1 },
  ],
  roadmapStats: [
    { name: 'Data Analytics', completed: 3, total: 5, percent: 60 },
    { name: 'Generative AI', completed: 2, total: 5, percent: 40 },
    { name: 'Agentic AI', completed: 0, total: 5, percent: 0 },
    { name: 'Programming & Dev', completed: 2, total: 5, percent: 40 },
  ],
  internshipFunnel: [
    { stage: 'Saved', count: 2 },
    { stage: 'Planning', count: 1 },
    { stage: 'Applied', count: 1 },
    { stage: 'Interview', count: 1 },
    { stage: 'Selected', count: 0 },
  ],
  activityTrend: [
    { day: 'Mon', count: 2 },
    { day: 'Tue', count: 1 },
    { day: 'Wed', count: 4 },
    { day: 'Thu', count: 2 },
    { day: 'Fri', count: 3 },
    { day: 'Sat', count: 2 },
    { day: 'Sun', count: 2 },
  ],
  interviewTrend: [
    { session: '#1', score: 74, track: 'HR' },
    { session: '#2', score: 83, track: 'TECHNICAL' },
  ],
};

interface AnalyticsPageProps {
  isDemo: boolean;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({ isDemo }) => {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isDemo) {
      setData(SAMPLE_DEMO_ANALYTICS);
      setLoading(false);
      return;
    }
    setLoading(true);
    apiGet<AnalyticsPayload>('/api/analytics')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load analytics.'))
      .finally(() => setLoading(false));
  }, [isDemo]);

  if (loading) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-72 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
        ))}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-5 text-sm text-red-700 dark:text-red-300">
        {error || 'No analytics data available.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Student Analytics
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {isDemo
              ? 'Illustrative demo data — sign in to inspect your real recorded progress.'
              : 'Live metrics computed directly from your quizzes, interviews, roadmaps, and internship tracker.'}
          </p>
        </div>
      </div>

      {/* Totals Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
        {[
          { label: 'Aptitude Quizzes', value: data.totals.attempts },
          { label: 'Mock Interviews', value: data.totals.interviews },
          { label: 'Tracked Roles', value: data.totals.applications },
          { label: 'Milestones Done', value: data.totals.roadmapStepsCompleted },
          { label: 'Recorded Actions', value: data.totals.totalActivities },
        ].map((stat) => (
          <div key={stat.label} className="p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
            <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Learning Activity */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-1">7-Day Learning Activity</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">Actions logged across all modules</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.activityTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip />
                <Area type="monotone" dataKey="count" stroke="#1d4ed8" fill="#3b82f6" fillOpacity={0.18} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Aptitude Scores */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-1">Aptitude Score by Category</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">Average percentage across attempts</p>
          {data.aptitudeByCategory.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-500">
              Complete an aptitude quiz to populate this chart.
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.aptitudeByCategory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="average" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Roadmap Progress */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-1">Skill Track Completion</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">Percentage of roadmap milestones finished</p>
          <div className="space-y-4">
            {data.roadmapStats.map((rm) => (
              <div key={rm.name}>
                <div className="flex items-center justify-between text-sm mb-1.5">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{rm.name}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {rm.completed}/{rm.total} ({rm.percent}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full"
                    style={{ width: `${rm.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Internship Funnel */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-1">Internship Pipeline</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">Roles tracked across each career stage</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.internshipFunnel}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="stage" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
};
