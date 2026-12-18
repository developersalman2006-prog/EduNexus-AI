import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, Plus } from 'lucide-react';
import { apiGet, apiSend, publicGet } from '../../lib/api.ts';
import type { AppRoute, UserProfile } from '../../shared/types.ts';

interface NotificationItem {
  id: number;
  userId: number | null;
  category: string;
  title: string;
  message: string;
  linkRoute: string;
  isRead: boolean;
  createdAt: string;
}

interface NotificationsPageProps {
  user: UserProfile;
  isDemo: boolean;
  onNavigate: (route: AppRoute) => void;
  onUnreadChange?: (count: number) => void;
}

export const NotificationsPage: React.FC<NotificationsPageProps> = ({
  user,
  isDemo,
  onNavigate,
  onUnreadChange,
}) => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    category: 'goal' as 'notes' | 'papers' | 'announcement' | 'exam' | 'goal',
    title: '',
    message: '',
    broadcast: false,
  });

  const canBroadcast = user.role === 'faculty' || user.role === 'admin';

  const load = () => {
    setLoading(true);
    const req = isDemo
      ? publicGet<{ notifications: NotificationItem[]; unreadCount: number }>('/api/ecosystem/notifications/public')
      : apiGet<{ notifications: NotificationItem[]; unreadCount: number }>('/api/ecosystem/notifications');
    req
      .then((res) => {
        setItems(res.notifications);
        onUnreadChange?.(res.unreadCount);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load notifications.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo]);

  const markRead = async (id: number) => {
    if (isDemo) return;
    try {
      await apiSend(`/api/ecosystem/notifications/${id}/read`, 'PATCH');
      setItems((prev) => {
        const next = prev.map((n) => (n.id === id ? { ...n, isRead: true } : n));
        onUnreadChange?.(next.filter((n) => !n.isRead).length);
        return next;
      });
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    if (isDemo) return;
    try {
      await apiSend('/api/ecosystem/notifications/read-all', 'PATCH');
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      onUnreadChange?.(0);
    } catch {
      // ignore
    }
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      setError('Sign in to create personal reminders or broadcasts.');
      return;
    }
    setError('');
    try {
      await apiSend('/api/ecosystem/notifications', 'POST', form);
      setForm({ category: 'goal', title: '', message: '', broadcast: false });
      setShowForm(false);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save reminder.');
    }
  };

  const visible = unreadOnly ? items.filter((n) => !n.isRead) : items;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Smart Notifications
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Stay updated on newly indexed VTU notes, question papers, faculty announcements, weak-topic alerts, and personal study reminders.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isDemo && (
            <>
              <button
                type="button"
                onClick={() => setShowForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{canBroadcast ? 'New Reminder / Broadcast' : 'Add Reminder'}</span>
              </button>
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                <CheckCheck className="w-4 h-4" />
                <span>Mark all read</span>
              </button>
            </>
          )}
        </div>
      </div>

      {error && <p className="text-sm text-red-700 dark:text-red-400">{error}</p>}

      {showForm && (
        <form
          onSubmit={handleCreateReminder}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as typeof f.category }))}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="goal">Study Goal Reminder</option>
              <option value="exam">Exam Reminder</option>
              <option value="notes">New Notes Alert</option>
              <option value="papers">Question Paper Alert</option>
              <option value="announcement">Announcement</option>
            </select>
            <input
              required
              placeholder="Title..."
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <textarea
            required
            rows={2}
            placeholder="Message or reminder details..."
            value={form.message}
            onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <div className="flex items-center justify-between">
            {canBroadcast ? (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.broadcast}
                  onChange={(e) => setForm((f) => ({ ...f, broadcast: e.target.checked }))}
                />
                <span>Broadcast to all students</span>
              </label>
            ) : <span />}
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white cursor-pointer"
            >
              Save Notification
            </button>
          </div>
        </form>
      )}

      <div className="flex gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 w-fit">
        {[
          { label: 'All', value: false },
          { label: 'Unread', value: true },
        ].map((f) => (
          <button
            key={f.label}
            type="button"
            onClick={() => setUnreadOnly(f.value)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              unreadOnly === f.value
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-40 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
          <Bell className="w-7 h-7 mx-auto text-slate-400" />
          <p className="text-sm text-slate-500">You are all caught up.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {visible.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                !n.isRead ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
              }`}
            >
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-400">
                  {n.category} {n.userId === null ? '· Campus' : '· Personal'}
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{n.title}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {n.linkRoute && (
                  <button
                    type="button"
                    onClick={() => {
                      markRead(n.id);
                      onNavigate(n.linkRoute as AppRoute);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white cursor-pointer"
                  >
                    Open
                  </button>
                )}
                {!n.isRead && !isDemo && (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
