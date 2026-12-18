import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Plus, Trash2 } from 'lucide-react';
import { apiGet, apiSend, publicGet } from '../../lib/api.ts';
import { VtuAdminManager } from './VtuAdminManager.tsx';
import type { CourseItem, DepartmentItem, UserRole } from '../../shared/types.ts';

interface AdminUserRow {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  department: string;
  semester: number;
}

interface AdminOverview {
  stats: {
    users: number;
    departments: number;
    courses: number;
    materials: number;
    announcements: number;
    internships: number;
    attempts: number;
  };
  roleBreakdown: Array<{ role: string; count: number }>;
}

interface AdminDashboardPageProps {
  isDemo: boolean;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ isDemo }) => {
  const [tab, setTab] = useState<'overview' | 'users' | 'departments' | 'courses' | 'vtu' | 'community'>('overview');
  const [pendingPosts, setPendingPosts] = useState<Array<{ id: number; title: string; authorName: string; subjectCode: string; category: string; resourceUrl: string; reportCount: number }>>([]);
  const [reportedPosts, setReportedPosts] = useState<Array<{ id: number; title: string; authorName: string; subjectCode: string; category: string; resourceUrl: string; reportCount: number }>>([]);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [newDept, setNewDept] = useState({ name: '', code: '', headName: '' });
  const [newCourse, setNewCourse] = useState({ title: '', code: '', departmentId: 0, semester: 4, description: '' });

  const loadAll = async () => {
    setError('');
    if (isDemo) {
      try {
        const pub = await publicGet<{
          stats: { materials: number; internships: number; departments: number; courses: number };
          departments: DepartmentItem[];
          announcements: unknown[];
        }>('/api/public/overview');
        setOverview({
          stats: {
            users: 12,
            departments: pub.stats.departments,
            courses: pub.stats.courses,
            materials: pub.stats.materials,
            announcements: pub.announcements.length,
            internships: pub.stats.internships,
            attempts: 24,
          },
          roleBreakdown: [
            { role: 'Student', count: 9 },
            { role: 'Faculty', count: 2 },
            { role: 'Admin', count: 1 },
          ],
        });
        setDepartments(pub.departments);
        setUsers([
          { id: 1, fullName: 'Sample Student', email: 'student@campus.edu', role: 'student', department: 'Computer Science', semester: 6 },
          { id: 2, fullName: 'Sample Faculty', email: 'faculty@campus.edu', role: 'faculty', department: 'Computer Science', semester: 0 },
        ]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load preview.');
      }
      return;
    }

    try {
      const [ov, u, d, c] = await Promise.all([
        apiGet<AdminOverview>('/api/admin/overview'),
        apiGet<{ users: AdminUserRow[] }>('/api/admin/users'),
        apiGet<{ departments: DepartmentItem[] }>('/api/admin/departments'),
        apiGet<{ courses: CourseItem[] }>('/api/admin/courses'),
      ]);
      setOverview(ov);
      setUsers(u.users);
      setDepartments(d.departments);
      setCourses(c.courses);
      if (d.departments.length > 0 && newCourse.departmentId === 0) {
        setNewCourse((prev) => ({ ...prev, departmentId: d.departments[0].id }));
      }
      apiGet<{ pendingPosts: typeof pendingPosts; reportedPosts: typeof reportedPosts }>('/api/ecosystem/admin/community/pending')
        .then((mod) => {
          setPendingPosts(mod.pendingPosts);
          setReportedPosts(mod.reportedPosts);
        })
        .catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin console.');
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo]);

  const handleRoleChange = async (userId: number, role: UserRole) => {
    if (isDemo) {
      setError('Sign in with an Admin account to modify user roles.');
      return;
    }
    setNotice('');
    setError('');
    try {
      await apiSend(`/api/admin/users/${userId}/role`, 'PATCH', { role });
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
      setNotice('User role updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role.');
    }
  };

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      setError('Sign in as Admin to add departments.');
      return;
    }
    setError('');
    setNotice('');
    try {
      await apiSend('/api/admin/departments', 'POST', newDept);
      setNewDept({ name: '', code: '', headName: '' });
      setNotice('Department added.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add department.');
    }
  };

  const handleDeleteDept = async (id: number) => {
    if (isDemo) return;
    try {
      await apiSend(`/api/admin/departments/${id}`, 'DELETE');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete department.');
    }
  };

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      setError('Sign in as Admin to add courses.');
      return;
    }
    setError('');
    setNotice('');
    try {
      await apiSend('/api/admin/courses', 'POST', {
        ...newCourse,
        departmentId: Number(newCourse.departmentId),
        semester: Number(newCourse.semester),
      });
      setNewCourse((c) => ({ ...c, title: '', code: '', description: '' }));
      setNotice('Course added.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add course.');
    }
  };

  const handleDeleteCourse = async (id: number) => {
    if (isDemo) return;
    try {
      await apiSend(`/api/admin/courses/${id}`, 'DELETE');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete course.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Admin Dashboard
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {isDemo
              ? 'Demo preview mode — sign in as Admin to manage real users, departments, and courses.'
              : 'Manage campus accounts, roles, departments, courses, and platform metrics.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 w-fit">
          {([
            { id: 'overview', label: 'Overview' },
            { id: 'users', label: 'Users' },
            { id: 'departments', label: 'Departments' },
            { id: 'courses', label: 'Courses' },
            { id: 'vtu', label: 'VTU Resources' },
            { id: 'community', label: `Community (${pendingPosts.length + reportedPosts.length})` },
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

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-700 dark:text-red-400">{error}</p>}

      {tab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
            {[
              { label: isDemo ? 'Users (Sample)' : 'Registered Users', value: overview.stats.users },
              { label: 'Departments', value: overview.stats.departments },
              { label: 'Courses', value: overview.stats.courses },
              { label: 'Study Materials', value: overview.stats.materials },
            ].map((s) => (
              <div key={s.label} className="p-6">
                <p className="text-xs text-slate-500 dark:text-slate-400">{s.label}</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                  {s.value}
                </p>
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Users by role</h3>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.roleBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="role" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {tab === 'users' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Name</th>
                <th className="py-2.5 pr-4 font-medium">Email</th>
                <th className="py-2.5 pr-4 font-medium">Department</th>
                <th className="py-2.5 font-medium">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">{u.fullName}</td>
                  <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">{u.email}</td>
                  <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">{u.department}</td>
                  <td className="py-3">
                    <select
                      value={u.role}
                      disabled={isDemo}
                      onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      <option value="student">Student</option>
                      <option value="faculty">Faculty</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {tab === 'departments' && (
        <div className="space-y-6">
          {!isDemo && (
            <form
              onSubmit={handleAddDept}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-4 gap-3"
            >
              <input
                required
                placeholder="Department Name"
                value={newDept.name}
                onChange={(e) => setNewDept((d) => ({ ...d, name: e.target.value }))}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                required
                placeholder="Code (e.g. CIV)"
                value={newDept.code}
                onChange={(e) => setNewDept((d) => ({ ...d, code: e.target.value }))}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                placeholder="Head of Department"
                value={newDept.headName}
                onChange={(e) => setNewDept((d) => ({ ...d, headName: e.target.value }))}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Department</span>
              </button>
            </form>
          )}

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 divide-y divide-slate-100 dark:divide-slate-800">
            {departments.map((d) => (
              <div key={d.id} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">
                    {d.name} <span className="text-xs font-mono text-slate-500">({d.code})</span>
                  </p>
                  <p className="text-xs text-slate-500">{d.headName || 'Department Head TBD'}</p>
                </div>
                {!isDemo && (
                  <button
                    type="button"
                    aria-label="Delete department"
                    onClick={() => handleDeleteDept(d.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </section>
        </div>
      )}

      {tab === 'courses' && (
        <div className="space-y-6">
          {!isDemo && (
            <form
              onSubmit={handleAddCourse}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-5 gap-3"
            >
              <input
                required
                placeholder="Course Title"
                value={newCourse.title}
                onChange={(e) => setNewCourse((c) => ({ ...c, title: e.target.value }))}
                className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                required
                placeholder="Code (e.g. CS505)"
                value={newCourse.code}
                onChange={(e) => setNewCourse((c) => ({ ...c, code: e.target.value }))}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <select
                value={newCourse.departmentId}
                onChange={(e) => setNewCourse((c) => ({ ...c, departmentId: Number(e.target.value) }))}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.code}</option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </form>
          )}

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 divide-y divide-slate-100 dark:divide-slate-800">
            {courses.length === 0 ? (
              <p className="text-sm text-slate-500">Sign in as Admin to inspect and edit the full course catalog.</p>
            ) : (
              courses.map((c) => (
                <div key={c.id} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">
                      {c.title} <span className="text-xs font-mono text-slate-500">({c.code})</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {c.departmentName} · Semester {c.semester}
                    </p>
                  </div>
                  {!isDemo && (
                    <button
                      type="button"
                      aria-label="Delete course"
                      onClick={() => handleDeleteCourse(c.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {tab === 'vtu' && <VtuAdminManager isDemo={isDemo} />}

      {tab === 'community' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="font-semibold text-slate-900 dark:text-white">Pending Shared Resources</h3>
            {pendingPosts.length === 0 ? (
              <p className="text-sm text-slate-500">No community resources awaiting approval.</p>
            ) : (
              pendingPosts.map((p) => (
                <div key={p.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <p className="font-semibold text-sm text-slate-900 dark:text-white">{p.title}</p>
                  <p className="text-xs text-slate-500">{p.authorName} · {p.subjectCode}</p>
                  {p.resourceUrl && (
                    <a href={p.resourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline block truncate">
                      {p.resourceUrl}
                    </a>
                  )}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => apiSend(`/api/ecosystem/admin/community/${p.id}/moderate`, 'PATCH', { status: 'approved' }).then(loadAll)}
                      className="px-3 py-1 text-xs font-semibold rounded-lg bg-emerald-700 text-white cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => apiSend(`/api/ecosystem/admin/community/${p.id}/moderate`, 'PATCH', { status: 'removed' }).then(loadAll)}
                      className="px-3 py-1 text-xs font-semibold rounded-lg border border-red-300 text-red-700 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="font-semibold text-slate-900 dark:text-white">Reported Posts</h3>
            {reportedPosts.length === 0 ? (
              <p className="text-sm text-slate-500">No reported posts in the queue.</p>
            ) : (
              reportedPosts.map((p) => (
                <div key={p.id} className="rounded-xl border border-amber-200 dark:border-amber-900/60 p-4 space-y-2">
                  <p className="font-semibold text-sm text-slate-900 dark:text-white">{p.title}</p>
                  <p className="text-xs text-slate-500">{p.authorName} · {p.reportCount} report(s)</p>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => apiSend(`/api/ecosystem/admin/community/${p.id}/moderate`, 'PATCH', { status: 'approved' }).then(loadAll)}
                      className="px-3 py-1 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                    >
                      Keep
                    </button>
                    <button
                      type="button"
                      onClick={() => apiSend(`/api/ecosystem/admin/community/${p.id}/moderate`, 'PATCH', { status: 'removed' }).then(loadAll)}
                      className="px-3 py-1 text-xs font-semibold rounded-lg bg-red-700 text-white cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
};
