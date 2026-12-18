import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ExternalLink,
  FileUp,
  Globe,
  Loader2,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { apiGet, apiSend, publicGet } from '../../lib/api.ts';
import { extractPdfTextFromFile } from '../../lib/pdfText.ts';

interface ThreadSummary {
  id: number;
  title: string;
  subject: string;
  updatedAt: string;
}

interface DocReference {
  title: string;
  subjectCode: string;
  sourceUrl: string;
  sourceName: string;
}

interface ChatMessage {
  id: number | string;
  role: 'user' | 'assistant';
  content: string;
  references?: DocReference[];
}

interface VtuLiteItem {
  id: number;
  recordType: 'material' | 'question_paper';
  title: string;
  subjectCode: string;
}

interface AiAssistantPageProps {
  isDemo: boolean;
  onRequestSignIn: () => void;
}

const SUBJECTS = [
  'General',
  'Data Structures & Algorithms',
  'Database Management Systems',
  'Operating Systems',
  'Machine Learning',
  'Deep Learning (BAI702)',
  'Computer Networks',
  'Mathematics & Aptitude',
];

const STUDY_MODES = [
  { id: 'chat', label: 'Ask Tutor' },
  { id: 'summary', label: 'Summarize' },
  { id: 'explain', label: 'Explain Concept' },
  { id: 'mcqs', label: 'Generate MCQs' },
  { id: 'flashcards', label: 'Flashcards' },
] as const;

const STARTER_PROMPTS = [
  'Explain BCNF normalization with a simple student-course example.',
  'Compare BFS and DFS with time complexity and when to use each.',
  'Summarize backpropagation and vanishing gradients for VTU exams.',
  'Explain TCP 3-way handshake in simple exam-ready points.',
];

export const AiAssistantPage: React.FC<AiAssistantPageProps> = ({ isDemo, onRequestSignIn }) => {
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [subject, setSubject] = useState('General');
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [mode, setMode] = useState<'chat' | 'summary' | 'explain' | 'mcqs' | 'flashcards'>('chat');

  const [vtuDocs, setVtuDocs] = useState<VtuLiteItem[]>([]);
  const [selectedDocKey, setSelectedDocKey] = useState('');
  const [uploadedDocLabel, setUploadedDocLabel] = useState('');
  const [uploadedDocText, setUploadedDocText] = useState('');
  const [extractingPdf, setExtractingPdf] = useState(false);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingThreads, setLoadingThreads] = useState(!isDemo);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  useEffect(() => {
    publicGet<{ items: VtuLiteItem[] }>('/api/ecosystem/search?pageSize=40&kind=notes')
      .then((res) => setVtuDocs(res.items.slice(0, 40)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isDemo) return;
    setLoadingThreads(true);
    apiGet<{ threads: ThreadSummary[] }>('/api/ai/threads')
      .then((res) => setThreads(res.threads))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load chat history.'))
      .finally(() => setLoadingThreads(false));
  }, [isDemo]);

  const loadThread = async (threadId: number) => {
    setError('');
    try {
      const res = await apiGet<{ thread: ThreadSummary; messages: ChatMessage[] }>(
        `/api/ai/threads/${threadId}`,
      );
      setActiveThreadId(res.thread.id);
      setSubject(res.thread.subject);
      setMessages(res.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open conversation.');
    }
  };

  const handleDeleteThread = async (threadId: number) => {
    try {
      await apiSend(`/api/ai/threads/${threadId}`, 'DELETE');
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
      if (activeThreadId === threadId) {
        setActiveThreadId(null);
        setMessages([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete conversation.');
    }
  };

  const startNewChat = () => {
    setActiveThreadId(null);
    setMessages([]);
    setError('');
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setExtractingPdf(true);
    try {
      const extracted = await extractPdfTextFromFile(file, 10, 22000);
      if (!extracted.text.trim()) {
        setError('Could not extract selectable text from this PDF (it may be scanned).');
      } else {
        setUploadedDocLabel(`${file.name} (${extracted.pagesRead}/${extracted.pageCount} pages)`);
        setUploadedDocText(extracted.text);
        setSelectedDocKey('');
      }
    } catch {
      setError('Could not read the selected PDF file.');
    } finally {
      setExtractingPdf(false);
      e.target.value = '';
    }
  };

  const sendMessage = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;

    if (isDemo) {
      setError('Sign in with Google to use the live Gemini AI Academic Assistant and save conversation history.');
      return;
    }

    setError('');
    setInput('');
    setSending(true);
    const optimisticId = `temp-${Date.now()}`;
    setMessages((prev) => [...prev, { id: optimisticId, role: 'user', content: text }]);

    let resourceType: 'material' | 'question_paper' | undefined;
    let resourceId: number | undefined;
    if (selectedDocKey) {
      const [rt, idStr] = selectedDocKey.split(':');
      if ((rt === 'material' || rt === 'question_paper') && Number(idStr) > 0) {
        resourceType = rt;
        resourceId = Number(idStr);
      }
    }

    try {
      const res = await apiSend<{ threadId: number; reply: string; references?: DocReference[] }>(
        '/api/ecosystem/assistant/chat',
        'POST',
        {
          threadId: activeThreadId,
          subject,
          message: text,
          language,
          mode,
          documentText: uploadedDocText || undefined,
          documentLabel: uploadedDocLabel || undefined,
          resourceType,
          resourceId,
        },
      );
      setActiveThreadId(res.threadId);
      setMessages((prev) => [
        ...prev,
        {
          id: `reply-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          references: res.references,
        },
      ]);
      const list = await apiGet<{ threads: ThreadSummary[] }>('/api/ai/threads');
      setThreads(list.threads);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setInput(text);
      setError(err instanceof Error ? err.message : 'AI request failed. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[calc(100vh-10rem)]">
      {/* Conversation History */}
      <aside className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col">
        <button
          type="button"
          onClick={startNewChat}
          className="w-full mb-4 py-2.5 px-3 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Conversation</span>
        </button>

        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 px-1 mb-2">
          Saved threads
        </p>

        <div className="flex-1 overflow-y-auto space-y-1 max-h-64 lg:max-h-none">
          {isDemo ? (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-2">
              <p>Live Gemini chat, PDF Q&amp;A, Hindi support, and thread history are enabled when signed in.</p>
              <button
                type="button"
                onClick={onRequestSignIn}
                className="text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
              >
                Sign in to start chatting
              </button>
            </div>
          ) : loadingThreads ? (
            <p className="text-xs text-slate-500 px-2 py-3">Loading history...</p>
          ) : threads.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 px-2 py-3">
              Your conversations will appear here after your first question.
            </p>
          ) : (
            threads.map((t) => (
              <div
                key={t.id}
                className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                  activeThreadId === t.id
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 font-medium'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => loadThread(t.id)}
                  className="flex-1 text-left truncate cursor-pointer"
                >
                  <p className="truncate text-xs font-medium">{t.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {t.subject}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteThread(t.id)}
                  aria-label="Delete conversation"
                  className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Chat Panel */}
      <section className="lg:col-span-9 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden">
        {/* Controls Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-sm text-slate-900 dark:text-white">
                AI Study Assistant
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chat with uploaded PDFs or VTU notes in English &amp; Hindi
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-xs">
                <Globe className="w-3.5 h-3.5 text-slate-500" />
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'en' | 'hi')}
                  aria-label="Response language"
                  className="bg-transparent text-slate-900 dark:text-white focus:outline-none font-medium"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                </select>
              </div>

              <select
                aria-label="Subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {SUBJECTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {STUDY_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  mode === m.id
                    ? 'bg-blue-700 text-white dark:bg-blue-600'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {m.label}
              </button>
            ))}

            <div className="ml-auto flex flex-wrap items-center gap-2">
              <select
                value={selectedDocKey}
                onChange={(e) => {
                  setSelectedDocKey(e.target.value);
                  if (e.target.value) {
                    setUploadedDocLabel('');
                    setUploadedDocText('');
                  }
                }}
                aria-label="Reference VTU note"
                className="max-w-[200px] px-2.5 py-1 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="">No VTU note attached</option>
                {vtuDocs.map((d) => (
                  <option key={`${d.recordType}:${d.id}`} value={`${d.recordType}:${d.id}`}>
                    {d.subjectCode ? `[${d.subjectCode}] ` : ''}{d.title.slice(0, 36)}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap">
                {extractingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
                <span>{extractingPdf ? 'Reading PDF' : 'Upload PDF'}</span>
                <input type="file" accept="application/pdf" className="hidden" onChange={handlePdfUpload} />
              </label>
            </div>
          </div>

          {uploadedDocLabel && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 text-xs text-blue-800 dark:text-blue-200">
              <span className="truncate">Attached PDF: {uploadedDocLabel}</span>
              <button
                type="button"
                onClick={() => {
                  setUploadedDocLabel('');
                  setUploadedDocText('');
                }}
                aria-label="Remove attached PDF"
                className="p-0.5 hover:text-red-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-8 text-center">
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                What are you studying today?
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-8">
                Attach a PDF or VTU note above, choose English or Hindi, and generate chapter summaries, MCQs, or flashcards.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                {STARTER_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => sendMessage(p)}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 bg-slate-50 dark:bg-slate-950/60 text-sm text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div className="max-w-[88%] sm:max-w-[80%] space-y-1.5">
                  <div
                    className={`rounded-2xl px-4 py-3 text-sm ${
                      msg.role === 'user'
                        ? 'bg-blue-700 dark:bg-blue-600 text-white whitespace-pre-wrap'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 edunex-prose'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      msg.content
                    ) : (
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                    )}
                  </div>
                  {msg.references && msg.references.length > 0 && (
                    <div className="flex flex-wrap gap-2 pl-1">
                      {msg.references.map((ref, ri) => (
                        <a
                          key={ri}
                          href={ref.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Ref: {ref.subjectCode || ref.sourceName}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Preparing response...</span>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-end gap-3"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder={
              language === 'hi'
                ? 'अपना प्रश्न पूछें या किसी PDF/विषय का सारांश मांगें...'
                : 'Ask a question, summarize an attached PDF, or request MCQs...'
            }
            className="flex-1 resize-none px-4 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send message"
            className="h-11 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </section>
    </div>
  );
};
