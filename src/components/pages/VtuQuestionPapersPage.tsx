import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  Search,
} from 'lucide-react';
import { apiGet, apiSend, publicGet, publicPost } from '../../lib/api.ts';
import { PdfViewerModal, extractGoogleDriveFileId } from '../ui/PdfViewerModal.tsx';
import type { VtuResourceItem, VtuTaxonomy } from '../../shared/types.ts';

interface VtuQuestionPapersPageProps {
  initialExamType?: 'All' | 'Model Paper' | 'SEE' | 'CIE' | 'Previous Year';
  isDemo: boolean;
  onRequestSignIn: () => void;
}

const EXAM_TABS: Array<{ id: 'All' | 'Model Paper' | 'SEE' | 'CIE' | 'Previous Year'; label: string }> = [
  { id: 'All', label: 'All Papers' },
  { id: 'Model Paper', label: 'Model Question Papers' },
  { id: 'SEE', label: 'SEE Question Papers' },
  { id: 'CIE', label: 'CIE Question Papers' },
  { id: 'Previous Year', label: 'Previous Year Papers' },
];

export const VtuQuestionPapersPage: React.FC<VtuQuestionPapersPageProps> = ({
  initialExamType = 'All',
  isDemo,
  onRequestSignIn,
}) => {
  const [taxonomy, setTaxonomy] = useState<VtuTaxonomy | null>(null);
  const [papers, setPapers] = useState<VtuResourceItem[]>([]);
  const [bookmarkedKeys, setBookmarkedKeys] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [examTab, setExamTab] = useState(initialExamType);
  const [branchId, setBranchId] = useState('0');
  const [schemeId, setSchemeId] = useState('0');
  const [semester, setSemester] = useState('0');
  const [subjectCode, setSubjectCode] = useState('');
  const [academicYear, setAcademicYear] = useState('All');
  const [search, setSearch] = useState('');
  const [officialOnly, setOfficialOnly] = useState(false);

  const [viewerItem, setViewerItem] = useState<VtuResourceItem | null>(null);

  useEffect(() => {
    setExamTab(initialExamType);
  }, [initialExamType]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      publicGet<VtuTaxonomy>('/api/vtu/taxonomy'),
      publicGet<{ resources: VtuResourceItem[] }>('/api/vtu/resources?kind=question_paper'),
    ])
      .then(([tax, res]) => {
        setTaxonomy(tax);
        setPapers(res.resources);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load question papers.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (isDemo) return;
    apiGet<{ bookmarks: Array<{ resourceType: string; resourceId: number }> }>('/api/vtu/bookmarks')
      .then((res) => {
        setBookmarkedKeys(new Set(res.bookmarks.map((b) => `${b.resourceType}::${b.resourceId}`)));
      })
      .catch(() => {});
  }, [isDemo]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    papers.forEach((p) => {
      if (p.academicYear) years.add(p.academicYear);
    });
    return [...years].sort((a, b) => b.localeCompare(a));
  }, [papers]);

  const availableSubjects = useMemo(() => {
    if (!taxonomy) return [];
    return taxonomy.subjects.filter((s) => {
      if (branchId !== '0' && s.branchId !== Number(branchId)) return false;
      if (schemeId !== '0' && s.schemeId !== Number(schemeId)) return false;
      if (semester !== '0' && s.semesterNumber !== Number(semester)) return false;
      return true;
    });
  }, [taxonomy, branchId, schemeId, semester]);

  const filtered = useMemo(() => {
    return papers.filter((p) => {
      if (examTab !== 'All' && p.examType.toLowerCase() !== examTab.toLowerCase()) return false;
      if (branchId !== '0' && p.branchId !== Number(branchId)) return false;
      if (schemeId !== '0' && p.schemeId !== Number(schemeId)) return false;
      if (semester !== '0' && p.semesterNumber !== Number(semester)) return false;
      if (subjectCode && p.subjectCode.toUpperCase() !== subjectCode.toUpperCase()) return false;
      if (academicYear !== 'All' && p.academicYear !== academicYear) return false;
      if (officialOnly && !p.isOfficial) return false;
      if (search.trim()) {
        const hay = `${p.title} ${p.subjectCode} ${p.subjectName} ${p.academicYear} ${p.examType} ${p.sourceName}`.toLowerCase();
        if (!hay.includes(search.toLowerCase())) return false;
      }
      return true;
    });
  }, [papers, examTab, branchId, schemeId, semester, subjectCode, academicYear, officialOnly, search]);

  // Group filtered papers by Academic Year descending
  const groupedByYear = useMemo(() => {
    const map = new Map<string, VtuResourceItem[]>();
    for (const p of filtered) {
      const yr = p.academicYear || 'Archive';
      const arr = map.get(yr) || [];
      arr.push(p);
      map.set(yr, arr);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const toggleBookmark = async (item: VtuResourceItem) => {
    setError('');
    setNotice('');
    if (isDemo) {
      setError('Sign in with Google to bookmark question papers.');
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
      setError(err instanceof Error ? err.message : 'Unable to update bookmark.');
    }
  };

  const trackOpen = (item: VtuResourceItem) => {
    publicPost('/api/vtu/track-download', {
      resourceType: item.recordType,
      resourceId: item.id,
      title: item.title,
      subjectCode: item.subjectCode,
    }).catch(() => {});
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400 mb-1">
            Visvesvaraya Technological University · Examination Archive
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Question Papers Portal
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Browse verified official VTU model question papers and previous year SEE/CIE archives grouped by academic year and subject. Click &ldquo;View PDF&rdquo; to read inside the built-in viewer.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={officialOnly}
            onChange={(e) => setOfficialOnly(e.target.checked)}
          />
          Official VTU only
        </label>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 w-fit">
        {EXAM_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setExamTab(t.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap transition-colors ${
              examTab === t.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by subject code (e.g. BCS304, BCS403, BAI405D, BEC401) or title..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <select
            aria-label="Filter by scheme"
            value={schemeId}
            onChange={(e) => setSchemeId(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="0">All Schemes</option>
            {taxonomy?.schemes.map((s) => (
              <option key={s.id} value={String(s.id)}>{s.name}</option>
            ))}
          </select>

          <select
            aria-label="Filter by branch"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="0">All Branches</option>
            {taxonomy?.branches.map((b) => (
              <option key={b.id} value={String(b.id)}>{b.code} — {b.name}</option>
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
              <option key={s.id} value={String(s.number)}>{s.label}</option>
            ))}
          </select>

          <select
            aria-label="Filter by subject"
            value={subjectCode}
            onChange={(e) => setSubjectCode(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="">All Subjects</option>
            {availableSubjects.map((s) => (
              <option key={s.id} value={s.code}>{s.code} — {s.name}</option>
            ))}
          </select>

          <select
            aria-label="Filter by academic year"
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="All">All Years</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </section>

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

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-32 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : groupedByYear.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <FileArchive className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="font-semibold text-slate-900 dark:text-white">Material not available yet</p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            No approved {examTab === 'All' ? 'question papers' : `${examTab} papers`} match the selected filters yet. Administrators can upload PDFs from the Admin Dashboard.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByYear.map(([year, list]) => (
            <section key={year} className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <h3 className="text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                  Academic Year {year}
                </h3>
                <span className="text-xs text-slate-500 tabular-nums">
                  {list.length} {list.length === 1 ? 'paper' : 'papers'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {list.map((p) => {
                  const isBookmarked = bookmarkedKeys.has(`${p.recordType}::${p.id}`);
                  const driveId = !p.isDirectPdf
                    ? extractGoogleDriveFileId(p.pdfUrl) || extractGoogleDriveFileId(p.sourceUrl)
                    : null;
                  const canPreviewInline = p.isDirectPdf || Boolean(driveId);
                  const downloadHref = p.isDirectPdf
                    ? `${p.pdfProxyUrl || `/api/vtu/proxy-pdf?recordType=${p.recordType}&id=${p.id}`}&download=1`
                    : driveId
                    ? `https://drive.google.com/uc?export=download&id=${driveId}`
                    : '';
                  const externalHref = p.sourceUrl.startsWith('http') ? p.sourceUrl : p.pdfUrl;

                  return (
                    <article
                      key={`${p.recordType}-${p.id}`}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            <span className={p.isOfficial ? 'text-blue-700 dark:text-blue-400 font-semibold' : 'font-medium text-slate-700 dark:text-slate-300'}>
                              {p.isOfficial ? 'Official VTU Model Paper' : p.hasUploadedPdf ? 'Admin Upload' : 'Third-Party Source'}
                            </span>
                            {' · '}
                            {p.examType}
                            {p.subjectCode ? ` · ${p.subjectCode}` : ''}
                            {p.semesterNumber > 0 ? ` · Sem ${p.semesterNumber}` : ''}
                          </p>
                          <button
                            type="button"
                            onClick={() => toggleBookmark(p)}
                            aria-label="Bookmark question paper"
                            className={`p-1 rounded-lg cursor-pointer ${
                              isBookmarked
                                ? 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60'
                                : 'text-slate-400 hover:text-slate-700'
                            }`}
                          >
                            <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} />
                          </button>
                        </div>

                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                          {p.title}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {p.subjectName} · {p.schemeName || '2022 Scheme'} ·{' '}
                          {p.verificationStatus === 'verified' ? 'Verified' : driveId ? 'External Drive preview' : 'Source portal'}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                        {canPreviewInline && (
                          <button
                            type="button"
                            onClick={() => setViewerItem(p)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{p.isDirectPdf ? 'View PDF' : 'View Paper'}</span>
                          </button>
                        )}
                        {downloadHref && (
                          <a
                            href={downloadHref}
                            target={driveId ? '_blank' : undefined}
                            rel={driveId ? 'noopener noreferrer' : undefined}
                            onClick={() => trackOpen(p)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </a>
                        )}
                        {externalHref && (
                          <a
                            href={externalHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => trackOpen(p)}
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                              canPreviewInline
                                ? 'text-slate-600 dark:text-slate-300 hover:underline px-1.5'
                                : 'px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white'
                            }`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>{canPreviewInline ? 'Original Source' : 'Open Archive'}</span>
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {viewerItem && <PdfViewerModal item={viewerItem} onClose={() => setViewerItem(null)} />}
    </div>
  );
};
