import React, { useEffect, useState } from 'react';
import {
  Flag,
  MessageSquare,
  Plus,
  Send,
  ThumbsUp,
} from 'lucide-react';
import { apiSend, publicGet } from '../../lib/api.ts';

interface ReplyItem {
  id: number;
  authorName: string;
  authorRole: string;
  body: string;
  createdAt: string;
}

interface CommunityPost {
  id: number;
  authorName: string;
  authorRole: string;
  subjectCode: string;
  category: 'Doubt' | 'Discussion' | 'Resource Share';
  title: string;
  body: string;
  resourceUrl: string;
  likesCount: number;
  createdAt: string;
  replies: ReplyItem[];
}

interface CommunityPageProps {
  isDemo: boolean;
  onRequestSignIn: () => void;
}

export const CommunityPage: React.FC<CommunityPageProps> = ({ isDemo, onRequestSignIn }) => {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [category, setCategory] = useState('All');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [composerOpen, setComposerOpen] = useState(false);
  const [newPost, setNewPost] = useState({
    title: '',
    body: '',
    subjectCode: 'GENERAL',
    category: 'Doubt' as 'Doubt' | 'Discussion' | 'Resource Share',
    resourceUrl: '',
  });
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

  const loadPosts = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (category !== 'All') params.set('category', category);
    if (subjectFilter.trim()) params.set('subjectCode', subjectFilter.trim());
    publicGet<{ posts: CommunityPost[] }>(`/api/ecosystem/community/posts?${params.toString()}`)
      .then((res) => setPosts(res.posts))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load discussions.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPosts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      setError('Sign in to ask doubts, share study links, or reply to peers.');
      return;
    }
    setError('');
    setNotice('');
    try {
      const res = await apiSend<{ post: CommunityPost; pendingApproval: boolean }>(
        '/api/ecosystem/community/posts',
        'POST',
        newPost,
      );
      setNewPost({ title: '', body: '', subjectCode: 'GENERAL', category: 'Doubt', resourceUrl: '' });
      setComposerOpen(false);
      if (res.pendingApproval) {
        setNotice('Resource submitted for faculty/admin approval before appearing publicly.');
      } else {
        setPosts((prev) => [res.post, ...prev]);
        setNotice('Post published to the community.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish post.');
    }
  };

  const handleReply = async (postId: number) => {
    const body = (replyDrafts[postId] || '').trim();
    if (!body) return;
    if (isDemo) {
      setError('Sign in to post replies.');
      return;
    }
    try {
      const res = await apiSend<{ reply: ReplyItem }>(
        `/api/ecosystem/community/posts/${postId}/replies`,
        'POST',
        { body },
      );
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, replies: [...p.replies, res.reply] } : p)),
      );
      setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post reply.');
    }
  };

  const handleLike = async (postId: number) => {
    if (isDemo) return;
    try {
      const res = await apiSend<{ post: { id: number; likesCount: number } }>(
        `/api/ecosystem/community/posts/${postId}/like`,
        'POST',
      );
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, likesCount: res.post.likesCount } : p)),
      );
    } catch {
      // ignore
    }
  };

  const handleReport = async (postId: number) => {
    if (isDemo) {
      setError('Sign in to report inappropriate content.');
      return;
    }
    try {
      await apiSend(`/api/ecosystem/community/posts/${postId}/report`, 'POST', {
        reason: 'Flagged by student for faculty/admin review.',
      });
      setNotice('Thank you. This post has been flagged for moderator review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to report post.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Student Community
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Ask subject doubts, discuss exam strategies, and share verified study resources. Shared resources enter faculty/admin review before publishing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (isDemo ? onRequestSignIn() : setComposerOpen((o) => !o))}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>New Post</span>
        </button>
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-700 dark:text-red-400">{error}</p>}

      {composerOpen && (
        <form
          onSubmit={handleCreatePost}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={newPost.category}
              onChange={(e) => setNewPost((p) => ({ ...p, category: e.target.value as typeof p.category }))}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="Doubt">Doubt</option>
              <option value="Discussion">Discussion</option>
              <option value="Resource Share">Resource Share (Moderated)</option>
            </select>
            <input
              placeholder="Subject Code (e.g. BCS304)"
              value={newPost.subjectCode}
              onChange={(e) => setNewPost((p) => ({ ...p, subjectCode: e.target.value }))}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <input
              placeholder="Resource URL (optional, https://...)"
              value={newPost.resourceUrl}
              onChange={(e) => setNewPost((p) => ({ ...p, resourceUrl: e.target.value }))}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <input
            required
            placeholder="Title of your doubt or discussion..."
            value={newPost.title}
            onChange={(e) => setNewPost((p) => ({ ...p, title: e.target.value }))}
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <textarea
            required
            rows={4}
            placeholder="Describe your question, solution notes, or context clearly..."
            value={newPost.body}
            onChange={(e) => setNewPost((p) => ({ ...p, body: e.target.value }))}
            className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
            >
              Publish
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          {['All', 'Doubt', 'Discussion', 'Resource Share'].map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                category === c
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadPosts();
          }}
          className="flex items-center gap-2"
        >
          <input
            placeholder="Filter by subject code..."
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
          >
            Apply
          </button>
        </form>
      </div>

      {/* Posts Feed */}
      {loading ? (
        <div className="h-48 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
          <MessageSquare className="w-8 h-8 mx-auto text-slate-400" />
          <p className="text-sm font-medium text-slate-900 dark:text-white">No discussions yet</p>
          <p className="text-xs text-slate-500">Be the first to ask a doubt or start a subject thread.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => (
            <article
              key={post.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {post.category} · <span className="font-mono">{post.subjectCode}</span> · {post.authorName} ({post.authorRole})
                  </p>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">{post.title}</h3>
                </div>
                <span className="text-xs text-slate-400 tabular-nums">
                  {new Date(post.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </span>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{post.body}</p>

              {post.resourceUrl && (
                <a
                  href={post.resourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Open shared resource
                </a>
              )}

              <div className="flex items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                <button
                  type="button"
                  onClick={() => handleLike(post.id)}
                  className="inline-flex items-center gap-1.5 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span className="tabular-nums">{post.likesCount}</span>
                </button>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{post.replies.length} replies</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleReport(post.id)}
                  className="ml-auto inline-flex items-center gap-1 hover:text-red-600 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Report</span>
                </button>
              </div>

              {post.replies.length > 0 && (
                <div className="space-y-2 pl-4 border-l-2 border-slate-200 dark:border-slate-800">
                  {post.replies.map((r) => (
                    <div key={r.id} className="text-xs">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {r.authorName} <span className="font-normal text-slate-500 capitalize">({r.authorRole})</span>
                      </p>
                      <p className="text-slate-700 dark:text-slate-300 mt-0.5">{r.body}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  placeholder="Write a helpful reply..."
                  value={replyDrafts[post.id] || ''}
                  onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))}
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => handleReply(post.id)}
                  className="p-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white cursor-pointer"
                  aria-label="Send reply"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
