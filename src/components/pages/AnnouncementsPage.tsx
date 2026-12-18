import React, { useEffect, useState } from 'react';
import { Bell, Plus, Trash2 } from 'lucide-react';
import { apiSend, publicGet } from '../../lib/api.ts';
import type { AnnouncementItem, UserProfile } from '../../shared/types.ts';

interface AnnouncementsPageProps {
  user: UserProfile;
  isDemo: boolean;
}

export const AnnouncementsPage: React.FC<AnnouncementsPageProps> = ({ user, isDemo }) => {
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    title: '',
    body: '',
    category: 'Academic' as 'Academic' | 'Placement' | 'Event' | 'General',
    targetRole: 'all' as 'all' | 'student' | 'faculty',
    pinned: false,
  });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const canManage = user.role === 'faculty' || user.role === 'admin';

  const load = async () => {
    try {
      const res = await publicGet<{ announcements: AnnouncementItem[] }>('/api/announcements');
      setItems(res.announcements);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load announcements.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (isDemo) {
      setError('Sign in with a Faculty or Admin account to publish announcements.');
      return;
    }
    try {
      await apiSend('/api/announcements', 'POST', form);
      setNotice('Announcement published.');
      setShowForm(false);
      setForm({ title: '', body: '', category: 'Academic', targetRole: 'all', pinned: false });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish announcement.');
    }
  };

  const handleDelete = async (id: number) => {
    if (isDemo) return;
    try {
      await apiSend(`/api/announcements/${id}`, 'DELETE');
      setItems((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete announcement.');
    }
  };

  const filtered =
    categoryFilter === 'All' ? items : items.filter((a) => a.category === categoryFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Announcements
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Official academic updates, placement drives, and campus event notices.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{showForm ? 'Close' : 'New Announcement'}</span>
          </button>
        )}
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-700 dark:text-red-400">{error}</p>}

      {canManage && showForm && (
        <form
          onSubmit={handlePublish}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <input
            type="text"
            required
            minLength={3}
            placeholder="Announcement title"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <textarea
            rows={3}
            required
            minLength={5}
            placeholder="Write the announcement message..."
            value={form.body}
            onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as typeof f.category }))}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option>Academic</option>
                <option>Placement</option>
                <option>Event</option>
                <option>General</option>
              </select>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.pinned}
                  onChange={(e) => setForm((f) => ({ ...f, pinned: e.target.checked }))}
                />
                Pin to top
              </label>
            </div>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
            >
              Publish
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        {['All', 'Academic', 'Placement', 'Event', 'General'].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              categoryFilter === cat
                ? 'bg-blue-700 border-blue-700 text-white'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <Bell className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="font-semibold text-slate-900 dark:text-white">No announcements in this category</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((a) => (
            <article
              key={a.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex items-start justify-between gap-4"
            >
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                  {a.category} · {a.authorName}
                  {a.pinned ? ' · Pinned' : ''}
                  {' · '}
                  {new Date(a.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                </p>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1.5">
                  {a.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {a.body}
                </p>
              </div>
              {canManage && !isDemo && (
                <button
                  type="button"
                  onClick={() => handleDelete(a.id)}
                  aria-label="Delete announcement"
                  className="p-2 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
