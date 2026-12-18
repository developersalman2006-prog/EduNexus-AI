import React, { useEffect, useState } from 'react';
import { Briefcase, MapPin, Search } from 'lucide-react';
import { apiGet, apiSend, publicGet } from '../../lib/api.ts';
import type { InternshipItem } from '../../shared/types.ts';

interface InternshipTrackerPageProps {
  isDemo: boolean;
}

type StatusKey = 'saved' | 'planning' | 'applied' | 'interview' | 'selected';

const STATUS_OPTIONS: Array<{ value: StatusKey; label: string }> = [
  { value: 'saved', label: 'Saved' },
  { value: 'planning', label: 'Planning to Apply' },
  { value: 'applied', label: 'Applied' },
  { value: 'interview', label: 'Interview' },
  { value: 'selected', label: 'Selected' },
];

export const InternshipTrackerPage: React.FC<InternshipTrackerPageProps> = ({ isDemo }) => {
  const [internships, setInternships] = useState<InternshipItem[]>([]);
  const [applications, setApplications] = useState<Map<number, { status: StatusKey; notes: string }>>(new Map());
  const [search, setSearch] = useState('');
  const [filterStage, setFilterStage] = useState<'all' | StatusKey>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      publicGet<{ internships: InternshipItem[] }>('/api/internships'),
      isDemo
        ? Promise.resolve({ applications: [] as Array<{ internshipId: number; status: StatusKey; notes: string }> })
        : apiGet<{ applications: Array<{ internshipId: number; status: StatusKey; notes: string }> }>(
            '/api/internships/applications',
          ),
    ])
      .then(([list, apps]) => {
        if (!active) return;
        setInternships(list.internships);
        const map = new Map<number, { status: StatusKey; notes: string }>();
        for (const a of apps.applications) {
          map.set(a.internshipId, { status: a.status, notes: a.notes });
        }
        setApplications(map);
      })
      .catch((err) => active && setError(err instanceof Error ? err.message : 'Unable to load internships.'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [isDemo]);

  const updateStatus = async (internshipId: number, status: StatusKey | '') => {
    setError('');
    setNotice('');
    if (!status) {
      if (!isDemo) {
        try {
          await apiSend(`/api/internships/${internshipId}/track`, 'DELETE');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not remove tracking.');
          return;
        }
      }
      setApplications((prev) => {
        const next = new Map(prev);
        next.delete(internshipId);
        return next;
      });
      setNotice('Removed from your tracker.');
      return;
    }

    const currentNotes = applications.get(internshipId)?.notes ?? '';
    setApplications((prev) => {
      const next = new Map(prev);
      next.set(internshipId, { status, notes: currentNotes });
      return next;
    });

    if (!isDemo) {
      try {
        await apiSend(`/api/internships/${internshipId}/track`, 'POST', { status, notes: currentNotes });
        setNotice('Application status updated.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save status.');
      }
    } else {
      setNotice('Updated locally in Demo Preview.');
    }
  };

  const filtered = internships.filter((item) => {
    const app = applications.get(item.id);
    if (filterStage !== 'all' && app?.status !== filterStage) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return `${item.company} ${item.roleTitle} ${item.location} ${item.requiredSkills}`.toLowerCase().includes(q);
    }
    return true;
  });

  const stageCounts = STATUS_OPTIONS.map((opt) => ({
    ...opt,
    count: Array.from(applications.values()).filter((a) => a.status === opt.value).length,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Internship Tracker
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Browse sample campus opportunities and track every application from saved to selected.
        </p>
      </div>

      {/* Stage Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterStage('all')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
            filterStage === 'all'
              ? 'bg-blue-700 border-blue-700 text-white dark:bg-blue-600 dark:border-blue-600'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
          }`}
        >
          All ({internships.length})
        </button>
        {stageCounts.map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => setFilterStage(s.value)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              filterStage === s.value
                ? 'bg-blue-700 border-blue-700 text-white dark:bg-blue-600 dark:border-blue-600'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {s.label} ({s.count})
          </button>
        ))}
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search company, role, location, or skill..."
          className="w-full pl-10 pr-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
        />
      </div>

      {notice && (
        <p className="text-xs text-emerald-700 dark:text-emerald-400">{notice}</p>
      )}
      {error && (
        <p className="text-xs text-red-700 dark:text-red-400">{error}</p>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <Briefcase className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="font-semibold text-slate-900 dark:text-white">No internships match this view</p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Change the stage filter or clear your search term.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => {
            const current = applications.get(item.id)?.status ?? '';
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
              >
                <div className="space-y-2 max-w-2xl">
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {item.company} · {item.workMode} · Deadline {item.deadline}{' '}
                    {item.isDemo ? '· Sample listing' : ''}
                  </p>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {item.roleTitle}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {item.location}
                    </span>
                    {item.stipend && <span className="tabular-nums">{item.stipend}</span>}
                    {item.requiredSkills && <span>Skills: {item.requiredSkills}</span>}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2 shrink-0 min-w-[200px]">
                  <label htmlFor={`status-${item.id}`} className="text-xs text-slate-500 dark:text-slate-400">
                    Application Stage
                  </label>
                  <select
                    id={`status-${item.id}`}
                    value={current}
                    onChange={(e) => updateStatus(item.id, e.target.value as StatusKey | '')}
                    className="w-full px-3 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="">Not tracked</option>
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
