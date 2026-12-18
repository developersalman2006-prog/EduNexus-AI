import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Download,
  ExternalLink,
  Eye,
  Flag,
  Search,
} from 'lucide-react';
import { apiGet, apiSend, publicGet, publicPost } from '../../lib/api.ts';
import { PdfViewerModal } from '../ui/PdfViewerModal.tsx';
import type { VtuResourceItem, VtuTaxonomy } from '../../shared/types.ts';

export type VtuHubSection =
  | 'notes'
  | 'question_paper'
  | 'syllabus'
  | 'question_bank'
  | 'lab'
  | 'assignments'
  | 'additional'
  | 'bookmarks';

interface VtuStudyHubPageProps {
  section: VtuHubSection;
  isDemo: boolean;
  onRequestSignIn: () => void;
}

const SECTION_COPY: Record<VtuHubSection, { title: string; subtitle: string; categories: string[] }> = {
  notes: {
    title: 'VTU Notes',
    subtitle: 'Subject-wise, module-wise, faculty, and handwritten notes attributed to verified public sources.',
    categories: ['All', 'Module Notes', 'Handwritten Notes', 'Complete Subject Notes', 'Faculty Notes'],
  },
  question_paper: {
    title: 'Previous Year Question Papers',
    subtitle: 'Official VTU model question papers alongside SEE and CIE previous year paper archives.',
    categories: ['All', 'Model Paper', 'SEE', 'CIE', 'Previous Year'],
  },
  syllabus: {
    title: 'VTU Syllabus',
    subtitle: 'Official 2025 and 2022 scheme directories and direct syllabus PDFs from vtu.ac.in across AIML, CSE, ISE, ECE, ME, and Civil.',
    categories: ['All', 'Syllabus PDF'],
  },
  question_bank: {
    title: 'Question Bank',
    subtitle: 'Important exam questions, module-wise question banks, and practice collections.',
    categories: ['All', 'Question Bank', 'Important Questions'],
  },
  lab: {
    title: 'Lab Manuals',
    subtitle: 'Official VTU laboratory syllabus PDFs, program references, practical guides, and viva preparation links.',
    categories: ['All', 'Lab Manual', 'Programs', 'Viva Questions'],
  },
  assignments: {
    title: 'Assignments',
    subtitle: 'Verified subject assignments, internal assessment sheets, and practice problem sets uploaded by administrators.',
    categories: ['All', 'Assignment'],
  },
  additional: {
    title: 'Study Resources',
    subtitle: 'Official VTU portals, academic reference materials, e-Learning initiatives, and project guides.',
    categories: ['All', 'Study Resource', 'Video Lectures', 'Reference Material', 'Seminar Report', 'Project Resource'],
  },
  bookmarks: {
    title: 'Bookmarked VTU Resources',
    subtitle: 'Quick access to notes, syllabi, and question papers you saved for revision.',
    categories: ['All'],
  },
};

export const VtuStudyHubPage: React.FC<VtuStudyHubPageProps> = ({
  section,
  isDemo,
  onRequestSignIn,
}) => {
  const [taxonomy, setTaxonomy] = useState<VtuTaxonomy | null>(null);
  const [items, setItems] = useState<VtuResourceItem[]>([]);
  const [bookmarkedKeys, setBookmarkedKeys] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [branchId, setBranchId] = useState('0');
  const [schemeId, setSchemeId] = useState('0');
  const [semester, setSemester] = useState('0');
  const [moduleNum, setModuleNum] = useState('0');
  const [category, setCategory] = useState('All');
  const [examType, setExamType] = useState('All');
  const [officialOnly, setOfficialOnly] = useState(false);

  // Modals
  const [previewItem, setPreviewItem] = useState<VtuResourceItem | null>(null);
  const [reportItem, setReportItem] = useState<VtuResourceItem | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);

  const meta = SECTION_COPY[section];

  useEffect(() => {
    setCategory('All');
    setExamType('All');
  }, [section]);

  useEffect(() => {
    publicGet<VtuTaxonomy>('/api/vtu/taxonomy')
      .then(setTaxonomy)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isDemo) return;
    apiGet<{ bookmarks: Array<{ resourceType: string; resourceId: number }> }>('/api/vtu/bookmarks')
      .then((res) => {
        setBookmarkedKeys(new Set(res.bookmarks.map((b) => `${b.resourceType}::${b.resourceId}`)));
      })
      .catch(() => {});
  }, [isDemo]);

  const loadResources = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (section !== 'bookmarks') qs.set('kind', section);
      if (search.trim()) qs.set('search', search.trim());
      if (branchId !== '0') qs.set('branchId', branchId);
      if (schemeId !== '0') qs.set('schemeId', schemeId);
      if (semester !== '0') qs.set('semester', semester);
      if (moduleNum !== '0') qs.set('moduleNumber', moduleNum);
      if (category !== 'All' && section !== 'question_paper') qs.set('category', category);
      if (section === 'question_paper' && category !== 'All') qs.set('examType', category);
      if (examType !== 'All') qs.set('examType', examType);
      if (officialOnly) qs.set('officialOnly', 'true');

      const res = await publicGet<{ resources: VtuResourceItem[] }>(`/api/vtu/resources?${qs.toString()}`);
      setItems(res.resources);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load VTU resources.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      loadResources();
    }, 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, search, branchId, schemeId, semester, moduleNum, category, examType, officialOnly]);

  const toggleBookmark = async (item: VtuResourceItem) => {
    setError('');
    setNotice('');
    if (isDemo) {
      setError('Sign in with Google to bookmark VTU notes and question papers to your account.');
      return;
    }
    const key = `${item.recordType}::${item.id}`;
    try {
      const res = await apiSend<{ bookmarked: boolean }>('/api/vtu/bookmarks', 'POST', {
        resourceType: item.recordType,
        resourceId: item.id,
      });
      setBookmarkedKeys((prev) => {
        const next = new Set(prev);
        if (res.bookmarked) next.add(key);
        else next.delete(key);
        return next;
      });
      setNotice(res.bookmarked ? 'Saved to bookmarks.' : 'Removed from bookmarks.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update bookmark.');
    }
  };

  const handleOpenExternal = (item: VtuResourceItem) => {
    publicPost('/api/vtu/track-download', {
      resourceType: item.recordType,
      resourceId: item.id,
      title: item.title,
      subjectCode: item.subjectCode,
    }).catch(() => {});
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportItem || !reportReason.trim()) return;
    if (isDemo) {
      setError('Sign in to report broken links.');
      setReportItem(null);
      return;
    }
    setReporting(true);
    try {
      const res = await apiSend<{ message: string }>('/api/vtu/report-broken', 'POST', {
        resourceType: reportItem.recordType,
        resourceId: reportItem.id,
        reason: reportReason.trim(),
      });
      setNotice(res.message);
      setReportItem(null);
      setReportReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit broken link report.');
    } finally {
      setReporting(false);
    }
  };

  const visibleItems =
    section === 'bookmarks'
      ? items.filter((item) => bookmarkedKeys.has(`${item.recordType}::${item.id}`))
      : items;

  const filteredSubjects =
    taxonomy && section === 'syllabus'
      ? taxonomy.subjects.filter((s) => {
          if (branchId !== '0' && s.branchId !== Number(branchId)) return false;
          if (schemeId !== '0' && s.schemeId !== Number(schemeId)) return false;
          if (semester !== '0' && s.semesterNumber !== Number(semester)) return false;
          if (search.trim()) {
            return `${s.code} ${s.name}`.toLowerCase().includes(search.toLowerCase());
          }
          return true;
        })
      : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400 mb-1">
            Visvesvaraya Technological University · Public Resource Hub
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {meta.title}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            {meta.subtitle}
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={officialOnly}
            onChange={(e) => setOfficialOnly(e.target.checked)}
          />
          Official VTU sources only
        </label>
      </div>

      {/* Global Search & Multi-Dimensional Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by subject code (e.g. BCS403, BCS301), title, or source..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <select
            aria-label="Filter by branch"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="0">All Branches</option>
            {taxonomy?.branches.map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by scheme"
            value={schemeId}
            onChange={(e) => setSchemeId(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="0">All Schemes</option>
            {taxonomy?.schemes.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by semester"
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="0">All Semesters</option>
            {taxonomy?.semesters.map((s) => (
              <option key={s.id} value={String(s.number)}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by module"
            value={moduleNum}
            onChange={(e) => setModuleNum(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="0">All Modules</option>
            {[1, 2, 3, 4, 5].map((m) => (
              <option key={m} value={String(m)}>
                Module {m}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            {meta.categories.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Categories' : c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {notice && <p className="text-xs text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          {isDemo && (
            <button type="button" onClick={onRequestSignIn} className="font-semibold underline cursor-pointer">
              Sign in
            </button>
          )}
        </div>
      )}

      {/* Resource Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-44 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="font-semibold text-slate-900 dark:text-white">
            {section === 'bookmarks'
              ? 'No bookmarked resources yet'
              : 'Material not available yet'}
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {section === 'bookmarks'
              ? 'Save any verified note, syllabus, or question paper for quick exam access.'
              : 'No approved resources match your filters yet. Administrators can upload a PDF or run source discovery.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {visibleItems.map((item) => {
            const isBookmarked = bookmarkedKeys.has(`${item.recordType}::${item.id}`);
            const targetUrl = item.pdfUrl || item.sourceUrl;
            return (
              <article
                key={`${item.recordType}-${item.id}`}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      <span className={item.isOfficial ? 'text-blue-700 dark:text-blue-400 font-semibold' : 'font-medium text-slate-700 dark:text-slate-300'}>
                        {item.isOfficial ? 'Official VTU' : 'Third-Party Source'}
                      </span>
                      {' · '}
                      <span>{item.materialCategory}</span>
                      {item.subjectCode ? ` · ${item.subjectCode}` : ''}
                      {item.semesterNumber > 0 ? ` · Sem ${item.semesterNumber}` : ''}
                      {item.academicYear ? ` · ${item.academicYear}` : ''}
                    </p>
                    <button
                      type="button"
                      onClick={() => toggleBookmark(item)}
                      aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark resource'}
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                        isBookmarked
                          ? 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} />
                    </button>
                  </div>

                  <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                    {item.title}
                  </h3>

                  {item.subjectName && (
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {item.subjectName}
                      {item.schemeName ? ` · ${item.schemeName}` : ''}
                    </p>
                  )}

                  {item.description && (
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {item.description}
                    </p>
                  )}

                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                    Source: {item.sourceName} · Status:{' '}
                    <span
                      className={
                        item.verificationStatus === 'broken'
                          ? 'text-red-600 dark:text-red-400 font-medium'
                          : item.verificationStatus === 'verified'
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                          : 'text-slate-600 dark:text-slate-300'
                      }
                    >
                      {item.verificationStatus === 'verified'
                        ? 'Reachable'
                        : item.verificationStatus === 'broken'
                        ? 'Broken / Check Source'
                        : 'Link ready (not re-checked yet)'}
                    </span>
                    {item.lastCheckedAt
                      ? ` · Checked ${new Date(item.lastCheckedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                      : ''}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.isDirectPdf && (
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View PDF</span>
                      </button>
                    )}

                    {(item.isDirectPdf || item.hasLocalDownload) && (
                      <a
                        href={
                          item.isDirectPdf
                            ? `${item.pdfProxyUrl || `/api/vtu/proxy-pdf?recordType=${item.recordType}&id=${item.id}`}&download=1`
                            : `/api/vtu/materials/${item.id}/download`
                        }
                        onClick={() => handleOpenExternal(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </a>
                    )}

                    {targetUrl && targetUrl.startsWith('http') && (
                      <a
                        href={targetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleOpenExternal(item)}
                        className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
                          item.isDirectPdf
                            ? 'text-slate-600 dark:text-slate-300 hover:underline px-1.5'
                            : 'px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white'
                        }`}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{item.isDirectPdf ? 'Original Source' : 'Open Original Source'}</span>
                      </a>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setReportItem(item)}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  >
                    <Flag className="w-3 h-3" />
                    <span>Report link</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Structured Subject & Module Outline on Syllabus Page */}
      {section === 'syllabus' && filteredSubjects.length > 0 && (
        <section className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              VTU 2022 Scheme Subject &amp; Module Directory
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Subject codes mapped to their 5-module structure. Verify exact exam syllabus details in the official vtu.ac.in links above.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSubjects.map((subj) => (
              <div
                key={subj.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
              >
                <p className="text-xs font-mono font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                  {subj.code} · Sem {subj.semesterNumber} · {subj.credits} Credits
                </p>
                <h4 className="font-semibold text-sm text-slate-900 dark:text-white mt-1 mb-2">
                  {subj.name}
                </h4>
                <button
                  type="button"
                  onClick={() => setSearch(subj.code)}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Filter resources for {subj.code}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* PDF.js Integrated Viewer Modal */}
      {previewItem && (
        <PdfViewerModal item={previewItem} onClose={() => setPreviewItem(null)} />
      )}

      {/* Broken Link Report Modal */}
      {reportItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <h3 className="font-semibold text-slate-900 dark:text-white">Report Broken or Incorrect Link</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">{reportItem.title}</p>
            <textarea
              rows={3}
              required
              minLength={4}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="e.g. 404 page not found, wrong semester, or outdated syllabus..."
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportItem(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reporting}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white cursor-pointer disabled:opacity-60"
              >
                {reporting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
