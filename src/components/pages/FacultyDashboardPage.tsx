import React, { useEffect, useState } from 'react';
import { BookOpen, Bell, Trash2 } from 'lucide-react';
import { apiGet, apiSend, publicGet } from '../../lib/api.ts';
import type { AnnouncementItem, AppRoute, StudyMaterialItem, UserProfile } from '../../shared/types.ts';

interface FacultyOverview {
  stats: {
    materialsCount: number;
    totalDownloads: number;
    announcementsCount: number;
    studentsCount: number;
  };
  materials: Array<{
    id: number;
    title: string;
    subject: string;
    department: string;
    semester: number;
    downloadCount: number;
    uploadedByName: string;
  }>;
  announcements: AnnouncementItem[];
  recentActivities: Array<{
    id: number;
    title: string;
    userName: string;
    department: string;
    createdAt: string;
  }>;
}

interface FacultyDashboardPageProps {
  user: UserProfile;
  isDemo: boolean;
  onNavigate: (route: AppRoute) => void;
}

export const FacultyDashboardPage: React.FC<FacultyDashboardPageProps> = ({
  isDemo,
  onNavigate,
}) => {
  const [data, setData] = useState<FacultyOverview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError('');
    if (isDemo) {
      try {
        const [mats, anns] = await Promise.all([
          publicGet<{ materials: StudyMaterialItem[] }>('/api/materials'),
          publicGet<{ announcements: AnnouncementItem[] }>('/api/announcements'),
        ]);
        setData({
          stats: {
            materialsCount: mats.materials.length,
            totalDownloads: mats.materials.reduce((s, m) => s + m.downloadCount, 0),
            announcementsCount: anns.announcements.length,
            studentsCount: 48,
          },
          materials: mats.materials,
          announcements: anns.announcements,
          recentActivities: [
            { id: 1, title: 'Completed Quantitative Aptitude quiz (83%)', userName: 'Sample Student', department: 'Computer Science', createdAt: new Date().toISOString() },
            { id: 2, title: 'Downloaded DBMS Normalization Guide', userName: 'Sample Student', department: 'Computer Science', createdAt: new Date(Date.now() - 7200000).toISOString() },
          ],
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load preview.');
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const res = await apiGet<FacultyOverview>('/api/faculty/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load faculty dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo]);

  const removeMaterial = async (id: number) => {
    if (isDemo) return;
    try {
      await apiSend(`/api/materials/${id}`, 'DELETE');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete material.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Faculty Dashboard
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {isDemo
              ? 'Demo preview mode — sign in with a Faculty or Admin account to publish changes.'
              : 'Manage department study notes, publish announcements, and monitor student engagement.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('materials')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>Upload Notes</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('announcements')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            <span>Post Announcement</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('notifications')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <span>Broadcast Alert</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('community')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <span>Community</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="h-64 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
            {[
              { label: 'Published Resources', value: data.stats.materialsCount },
              { label: 'Total Downloads', value: data.stats.totalDownloads },
              { label: 'Announcements', value: data.stats.announcementsCount },
              { label: isDemo ? 'Students (Sample)' : 'Registered Students', value: data.stats.studentsCount },
            ].map((s) => (
              <div key={s.label} className="p-6">
                <p className="text-xs text-slate-500 dark:text-slate-400">{s.label}</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                  {s.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Academic Resources</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                      <th className="py-2 pr-3 font-medium">Title</th>
                      <th className="py-2 pr-3 font-medium">Department</th>
                      <th className="py-2 pr-3 font-medium text-right">Downloads</th>
                      <th className="py-2 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.materials.map((m) => (
                      <tr key={m.id}>
                        <td className="py-3 pr-3">
                          <p className="font-medium text-slate-900 dark:text-white">{m.title}</p>
                          <p className="text-xs text-slate-500">{m.subject} · Sem {m.semester}</p>
                        </td>
                        <td className="py-3 pr-3 text-xs text-slate-600 dark:text-slate-300">{m.department}</td>
                        <td className="py-3 pr-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {m.downloadCount}
                        </td>
                        <td className="py-3 text-right">
                          {!isDemo && (
                            <button
                              type="button"
                              onClick={() => removeMaterial(m.id)}
                              aria-label="Delete material"
                              className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Recent Student Activity</h3>
              {data.recentActivities.length === 0 ? (
                <p className="text-sm text-slate-500">No student activity logged yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.recentActivities.map((act) => (
                    <li key={act.id} className="py-3 first:pt-0 last:pb-0">
                      <p className="text-sm text-slate-900 dark:text-white">{act.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {act.userName} · {act.department}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
};
