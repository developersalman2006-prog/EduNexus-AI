import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Bookmark,
  FileUp,
  Loader2,
  RotateCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { apiGet, apiSend } from '../../lib/api.ts';
import { extractPdfTextFromFile } from '../../lib/pdfText.ts';

interface Flashcard {
  front: string;
  back: string;
}

interface PracticeMcq {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface RevisionItem {
  id: number;
  title: string;
  subjectCode: string;
  sourceLabel: string;
  language: string;
  summary: string;
  revisionNotes: string;
  flashcards: Flashcard[];
  practiceQuestions: PracticeMcq[];
  isBookmarked: boolean;
  createdAt: string;
}

interface AiRevisionPageProps {
  isDemo: boolean;
  onRequestSignIn: () => void;
}

export const AiRevisionPage: React.FC<AiRevisionPageProps> = ({ isDemo, onRequestSignIn }) => {
  const [items, setItems] = useState<RevisionItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showBookmarkedOnly, setShowBookmarkedOnly] = useState(false);

  const [title, setTitle] = useState('');
  const [subjectCode, setSubjectCode] = useState('');
  const [sourceLabel, setSourceLabel] = useState('Uploaded Notes');
  const [content, setContent] = useState('');
  const [language, setLanguage] = useState<'en' | 'hi'>('en');

  const [extracting, setExtracting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'notes' | 'flashcards' | 'quiz'>('notes');
  const [flippedIdx, setFlippedIdx] = useState<number | null>(null);
  const [revealedQuiz, setRevealedQuiz] = useState<Record<number, boolean>>({});

  const loadItems = () => {
    if (isDemo) return;
    apiGet<{ items: RevisionItem[] }>(
      `/api/ecosystem/revision${showBookmarkedOnly ? '?bookmarked=true' : ''}`,
    )
      .then((res) => {
        setItems(res.items);
        if (!selectedId && res.items.length > 0) setSelectedId(res.items[0].id);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo, showBookmarkedOnly]);

  const activeItem = items.find((i) => i.id === selectedId) ?? null;

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setExtracting(true);
    try {
      const extracted = await extractPdfTextFromFile(file, 10, 24000);
      if (!extracted.text.trim()) {
        setError('Could not read selectable text from this PDF (it may be scanned as an image).');
      } else {
        setContent(extracted.text);
        setSourceLabel(`${file.name} (${extracted.pagesRead}/${extracted.pageCount} pages)`);
        if (!title) setTitle(file.name.replace(/\.pdf$/i, ''));
      }
    } catch {
      setError('Failed to parse PDF file.');
    } finally {
      setExtracting(false);
      e.target.value = '';
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      setError('Sign in to generate and save AI revision packs, flashcards, and quizzes.');
      return;
    }
    if (content.trim().length < 40) {
      setError('Paste or upload at least 40 characters of lecture notes.');
      return;
    }
    setError('');
    setGenerating(true);
    try {
      const res = await apiSend<{ item: RevisionItem }>('/api/ecosystem/revision/generate', 'POST', {
        title: title.trim() || undefined,
        subjectCode: subjectCode.trim(),
        sourceLabel: sourceLabel.trim() || 'Uploaded Notes',
        content: content.trim(),
        language,
      });
      setItems((prev) => [res.item, ...prev]);
      setSelectedId(res.item.id);
      setActiveTab('notes');
      setFlippedIdx(null);
      setRevealedQuiz({});
      setContent('');
      setTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate revision pack.');
    } finally {
      setGenerating(false);
    }
  };

  const toggleBookmark = async (id: number) => {
    try {
      const res = await apiSend<{ item: { id: number; isBookmarked: boolean } }>(
        `/api/ecosystem/revision/${id}/bookmark`,
        'PATCH',
      );
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, isBookmarked: res.item.isBookmarked } : it)));
    } catch {
      // ignore
    }
  };

  const deleteItem = async (id: number) => {
    try {
      await apiSend(`/api/ecosystem/revision/${id}`, 'DELETE');
      setItems((prev) => prev.filter((it) => it.id !== id));
      if (selectedId === id) setSelectedId(null);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          AI Notes &amp; Revision
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Upload a PDF or paste chapter notes to generate concise revision sheets, interactive flashcards, and practice MCQs in English or Hindi.
        </p>
      </div>

      {isDemo && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-800 dark:text-amber-300">
          <span>Demo preview mode — sign in to save your revision packs and bookmarks.</span>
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

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            placeholder="Pack title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <input
            placeholder="Subject code (e.g. BAI702)"
            value={subjectCode}
            onChange={(e) => setSubjectCode(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
            className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="en">English</option>
            <option value="hi">Hindi (हिन्दी)</option>
          </select>
        </div>

        <textarea
          rows={5}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Paste lecture notes, syllabus bullets, or upload a PDF below..."
          className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white resize-y"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
            {extracting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
            <span>{extracting ? 'Reading PDF...' : 'Extract Text from PDF'}</span>
            <input type="file" accept="application/pdf" className="hidden" onChange={handlePdfUpload} />
          </label>

          <button
            type="submit"
            disabled={generating || extracting}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{generating ? 'Generating Pack...' : 'Generate Revision Pack'}</span>
          </button>
        </div>
      </form>

      {/* Saved Packs + Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Saved Packs</h3>
            <button
              type="button"
              onClick={() => setShowBookmarkedOnly((v) => !v)}
              className={`text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                showBookmarkedOnly ? 'text-blue-700 dark:text-blue-400' : 'text-slate-500'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{showBookmarkedOnly ? 'Bookmarked' : 'All'}</span>
            </button>
          </div>

          {items.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Generated revision packs will appear here.
            </p>
          ) : (
            <div className="space-y-2 max-h-[520px] overflow-y-auto">
              {items.map((it) => (
                <div
                  key={it.id}
                  onClick={() => {
                    setSelectedId(it.id);
                    setFlippedIdx(null);
                    setRevealedQuiz({});
                  }}
                  className={`p-3 rounded-xl border transition-colors cursor-pointer ${
                    selectedId === it.id
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-white line-clamp-2">
                      {it.title}
                    </p>
                    <button
                      type="button"
                      aria-label="Toggle bookmark"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleBookmark(it.id);
                      }}
                      className={`p-1 shrink-0 cursor-pointer ${
                        it.isBookmarked ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'
                      }`}
                    >
                      <Bookmark className="w-3.5 h-3.5" fill={it.isBookmarked ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {it.subjectCode || 'GENERAL'} · {it.language.toUpperCase()} · {it.flashcards.length} cards
                  </p>
                </div>
              ))}
            </div>
          )}
        </aside>

        <section className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          {!activeItem ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Select a revision pack or generate one above to review notes, flashcards, and practice questions.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{activeItem.title}</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {activeItem.sourceLabel} · {activeItem.subjectCode || 'General'} · {activeItem.language === 'hi' ? 'Hindi' : 'English'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleBookmark(activeItem.id)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <Bookmark className="w-4 h-4" fill={activeItem.isBookmarked ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteItem(activeItem.id)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
                {([
                  { id: 'notes', label: 'Revision Notes' },
                  { id: 'flashcards', label: `Flashcards (${activeItem.flashcards.length})` },
                  { id: 'quiz', label: `Practice MCQs (${activeItem.practiceQuestions.length})` },
                ] as const).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                      activeTab === t.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {activeTab === 'notes' && (
                <div className="space-y-4">
                  {activeItem.summary && (
                    <div className="rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 p-4 text-sm text-blue-900 dark:text-blue-200">
                      <p className="text-xs font-semibold mb-1">Topic Summary</p>
                      <p>{activeItem.summary}</p>
                    </div>
                  )}
                  <div className="edunex-prose text-sm text-slate-800 dark:text-slate-200">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeItem.revisionNotes}</ReactMarkdown>
                  </div>
                </div>
              )}

              {activeTab === 'flashcards' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {activeItem.flashcards.map((fc, idx) => {
                    const flipped = flippedIdx === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setFlippedIdx(flipped ? null : idx)}
                        className="text-left min-h-[140px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5 flex flex-col justify-between hover:border-blue-400 dark:hover:border-blue-600 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold text-blue-700 dark:text-blue-400 mb-2">
                          <span>{flipped ? 'ANSWER' : `CARD ${idx + 1} · QUESTION`}</span>
                          <RotateCw className="w-3.5 h-3.5" />
                        </div>
                        <p className="text-sm text-slate-900 dark:text-white leading-relaxed">
                          {flipped ? fc.back : fc.front}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTab === 'quiz' && (
                <div className="space-y-4">
                  {activeItem.practiceQuestions.map((q, idx) => {
                    const shown = revealedQuiz[idx];
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                      >
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          {idx + 1}. {q.question}
                        </p>
                        <ul className="space-y-1.5 text-sm">
                          {q.options.map((opt, oi) => (
                            <li
                              key={oi}
                              className={`px-3 py-2 rounded-lg border ${
                                shown && oi === q.correctIndex
                                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200 font-medium'
                                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {String.fromCharCode(65 + oi)}. {opt}
                            </li>
                          ))}
                        </ul>
                        <button
                          type="button"
                          onClick={() => setRevealedQuiz((p) => ({ ...p, [idx]: !p[idx] }))}
                          className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          {shown ? 'Hide answer' : 'Reveal answer & explanation'}
                        </button>
                        {shown && <p className="text-xs text-slate-600 dark:text-slate-400">{q.explanation}</p>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
