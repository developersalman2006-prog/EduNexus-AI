import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Search,
} from 'lucide-react';
import { apiGet, apiSend, publicGet, publicPost } from '../../lib/api.ts';
import { PdfViewerModal, extractGoogleDriveFileId } from '../ui/PdfViewerModal.tsx';
import type { VtuResourceItem, VtuTaxonomy } from '../../shared/types.ts';

interface VtuNotesPortalPageProps {
  initialCategory?: 'all' | 'handwritten';
  isDemo: boolean;
  onRequestSignIn: () => void;
}

interface SlotDef {
  id: string;
  label: string;
  match: (item: VtuResourceItem) => boolean;
}

const SUBJECT_SLOTS: SlotDef[] = [
  { id: 'mod-1', label: 'Module 1 Notes', match: (r) => r.resourceKind === 'notes' && r.moduleNumber === 1 && !r.materialCategory.toLowerCase().includes('handwritten') },
  { id: 'mod-2', label: 'Module 2 Notes', match: (r) => r.resourceKind === 'notes' && r.moduleNumber === 2 && !r.materialCategory.toLowerCase().includes('handwritten') },
  { id: 'mod-3', label: 'Module 3 Notes', match: (r) => r.resourceKind === 'notes' && r.moduleNumber === 3 && !r.materialCategory.toLowerCase().includes('handwritten') },
  { id: 'mod-4', label: 'Module 4 Notes', match: (r) => r.resourceKind === 'notes' && r.moduleNumber === 4 && !r.materialCategory.toLowerCase().includes('handwritten') },
  { id: 'mod-5', label: 'Module 5 Notes', match: (r) => r.resourceKind === 'notes' && r.moduleNumber === 5 && !r.materialCategory.toLowerCase().includes('handwritten') },
  {
    id: 'complete',
    label: 'Complete Subject Notes',
    match: (r) =>
      r.resourceKind === 'notes' &&
      r.moduleNumber === 0 &&
      !r.materialCategory.toLowerCase().includes('handwritten'),
  },
  {
    id: 'handwritten',
    label: 'Handwritten Notes',
    match: (r) =>
      r.resourceKind === 'notes' &&
      r.materialCategory.toLowerCase().includes('handwritten'),
  },
];

export const VtuNotesPortalPage: React.FC<VtuNotesPortalPageProps> = ({
  initialCategory = 'all',
  isDemo,
  onRequestSignIn,
}) => {
  const [taxonomy, setTaxonomy] = useState<VtuTaxonomy | null>(null);
  const [allResources, setAllResources] = useState<VtuResourceItem[]>([]);
  const [bookmarkedKeys, setBookmarkedKeys] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Guided selectors
  const [branchId, setBranchId] = useState('0');
  const [schemeId, setSchemeId] = useState('0');
  const [semester, setSemester] = useState('0');
  const [subjectCode, setSubjectCode] = useState('');
  const [search, setSearch] = useState('');

  const [viewerItem, setViewerItem] = useState<VtuResourceItem | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      publicGet<VtuTaxonomy>('/api/vtu/taxonomy'),
      publicGet<{ resources: VtuResourceItem[] }>('/api/vtu/resources'),
    ])
      .then(([tax, res]) => {
        setTaxonomy(tax);
        setAllResources(res.resources);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load VTU notes catalog.');
      })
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

  // Available subjects filtered by Scheme, Branch, Semester — ONLY subjects with real data in DB
  const subjectResourceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of allResources) {
      if (r.subjectCode) {
        const key = r.subjectCode.toUpperCase();
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    return counts;
  }, [allResources]);

  const availableSubjects = useMemo(() => {
    if (!taxonomy) return [];
    return taxonomy.subjects.filter((s) => {
      if (schemeId !== '0' && s.schemeId !== Number(schemeId)) return false;
      if (branchId !== '0' && s.branchId !== Number(branchId)) return false;
      if (semester !== '0' && s.semesterNumber !== Number(semester)) return false;
      return (subjectResourceCounts.get(s.code.toUpperCase()) || 0) > 0;
    });
  }, [taxonomy, schemeId, branchId, semester, subjectResourceCounts]);

  const selectedSubject = useMemo(
    () => taxonomy?.subjects.find((s) => s.code === subjectCode) ?? null,
    [taxonomy, subjectCode],
  );

  // Reset subject if it no longer belongs to selected filters
  useEffect(() => {
    if (subjectCode && !availableSubjects.some((s) => s.code === subjectCode)) {
      setSubjectCode('');
    }
  }, [availableSubjects, subjectCode]);

  const notesResources = useMemo(() => {
    return allResources.filter((r) => {
      if (initialCategory === 'handwritten') {
        if (r.resourceKind !== 'notes' || !r.materialCategory.toLowerCase().includes('handwritten')) {
          return false;
        }
      } else if (r.resourceKind !== 'notes') {
        return false;
      }
      if (branchId !== '0' && r.branchId !== Number(branchId)) return false;
      if (schemeId !== '0' && r.schemeId !== Number(schemeId)) return false;
      if (semester !== '0' && r.semesterNumber !== Number(semester)) return false;
      if (search.trim()) {
        const hay = `${r.title} ${r.subjectCode} ${r.subjectName} ${r.materialCategory} ${r.sourceName}`.toLowerCase();
        if (!hay.includes(search.toLowerCase())) return false;
      }
      return true;
    });
  }, [allResources, initialCategory, branchId, schemeId, semester, search]);

  // Subject-matched notes (also gracefully includes branch/semester note directories when exact subject code isn't uploaded yet)
  const subjectNotes = useMemo(() => {
    if (!selectedSubject) return [];
    return allResources.filter(
      (r) =>
        r.resourceKind === 'notes' &&
        (r.subjectCode.toUpperCase() === selectedSubject.code.toUpperCase() ||
          r.subjectId === selectedSubject.id),
    );
  }, [allResources, selectedSubject]);

  // Related official syllabus & model QP PDFs for the selected subject / branch / semester
  const relatedOfficialPdfs = useMemo(() => {
    if (!selectedSubject) {
      return allResources.filter((r) => {
        if (!r.isDirectPdf) return false;
        if (r.resourceKind !== 'syllabus' && r.resourceKind !== 'question_paper' && r.resourceKind !== 'lab') {
          return false;
        }
        if (branchId !== '0' && r.branchId !== Number(branchId)) return false;
        if (schemeId !== '0' && r.schemeId !== Number(schemeId)) return false;
        if (semester !== '0' && r.semesterNumber !== Number(semester)) return false;
        if (search.trim()) {
          const hay = `${r.title} ${r.subjectCode} ${r.subjectName}`.toLowerCase();
          if (!hay.includes(search.toLowerCase())) return false;
        }
        return true;
      });
    }

    return allResources.filter(
      (r) =>
        r.isDirectPdf &&
        r.resourceKind !== 'notes' &&
        (r.subjectCode.toUpperCase() === selectedSubject.code.toUpperCase() ||
          (r.branchId === selectedSubject.branchId &&
            r.semesterNumber === selectedSubject.semesterNumber)),
    );
  }, [allResources, selectedSubject, branchId, schemeId, semester, search]);

  const toggleBookmark = async (item: VtuResourceItem) => {
    setError('');
    setNotice('');
    if (isDemo) {
      setError('Sign in with Google to save bookmarks to your account.');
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

  const renderDocActions = (item: VtuResourceItem) => {
    const isBookmarked = bookmarkedKeys.has(`${item.recordType}::${item.id}`);
    const driveId = !item.isDirectPdf
      ? extractGoogleDriveFileId(item.pdfUrl) || extractGoogleDriveFileId(item.sourceUrl)
      : null;
    const canPreviewInline = item.isDirectPdf || Boolean(driveId);
    const downloadHref = item.isDirectPdf
      ? `${item.pdfProxyUrl || `/api/vtu/proxy-pdf?recordType=${item.recordType}&id=${item.id}`}&download=1`
      : driveId
      ? `https://drive.google.com/uc?export=download&id=${driveId}`
      : item.hasLocalDownload
      ? `/api/vtu/materials/${item.id}/download`
      : '';
    const externalHref = item.sourceUrl.startsWith('http') ? item.sourceUrl : item.pdfUrl;

    return (
      <div className="flex flex-wrap items-center gap-2">
        {canPreviewInline && (
          <button
            type="button"
            onClick={() => setViewerItem(item)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>View PDF</span>
          </button>
        )}

        {downloadHref && (
          <a
            href={downloadHref}
            target={driveId ? '_blank' : undefined}
            rel={driveId ? 'noopener noreferrer' : undefined}
            onClick={() => trackOpen(item)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </a>
        )}

        {externalHref && (
          <a
            href={externalHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackOpen(item)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium ${
              canPreviewInline
                ? 'text-slate-600 dark:text-slate-300 hover:underline px-1.5'
                : 'bg-blue-700 hover:bg-blue-800 text-white'
            }`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{canPreviewInline ? 'Original Source' : 'Open Original Source'}</span>
          </a>
        )}

        <button
          type="button"
          onClick={() => toggleBookmark(item)}
          aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark document'}
          className={`p-1.5 rounded-lg cursor-pointer ${
            isBookmarked
              ? 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60'
              : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
          }`}
        >
          <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} />
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400 mb-1">
            Visvesvaraya Technological University · Structured Course Portal
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {initialCategory === 'handwritten' ? 'Handwritten Notes' : 'VTU Notes'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            {initialCategory === 'handwritten'
              ? 'Verified handwritten notes uploaded by administrators or attributed to public VTU repositories.'
              : 'Select Scheme, Branch, Semester, and Subject to access Module 1–5 notes, complete subject notes, handwritten notes, and official syllabus/model paper PDFs. Only subjects with linked records are listed.'}
          </p>
        </div>
      </div>

      {/* Step-by-Step Selector Panel */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              1. Select Scheme
            </label>
            <select
              aria-label="Select Scheme"
              value={schemeId}
              onChange={(e) => setSchemeId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="0">All Schemes</option>
              {taxonomy?.schemes.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              2. Select Branch
            </label>
            <select
              aria-label="Select Branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="0">All Branches</option>
              {taxonomy?.branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              3. Select Semester
            </label>
            <select
              aria-label="Select Semester"
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="0">All Semesters</option>
              {taxonomy?.semesters.map((s) => (
                <option key={s.id} value={String(s.number)}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              4. Select Subject
            </label>
            <select
              aria-label="Select Subject"
              value={subjectCode}
              onChange={(e) => setSubjectCode(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="">All Available Subjects ({availableSubjects.length})</option>
              {availableSubjects.map((s) => (
                <option key={s.id} value={s.code}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Quick search by subject code (e.g. BAI304, BCS403, BCS304, BMATS101)..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          {(schemeId !== '0' || branchId !== '0' || semester !== '0' || subjectCode || search) && (
            <button
              type="button"
              onClick={() => {
                setSchemeId('0');
                setBranchId('0');
                setSemester('0');
                setSubjectCode('');
                setSearch('');
              }}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          )}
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-36 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : selectedSubject ? (
        /* Structured Module 1-5 + Complete Subject + Handwritten Notes View */
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-mono font-semibold text-blue-700 dark:text-blue-400">
                {selectedSubject.code} · Semester {selectedSubject.semesterNumber} · {selectedSubject.credits} Credits
              </p>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {selectedSubject.name}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setSubjectCode('')}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
            >
              Change subject
            </button>
          </div>

          {(() => {
            const populatedSlots = SUBJECT_SLOTS.map((slot) => ({
              slot,
              matches: subjectNotes.filter(slot.match),
            })).filter((entry) => entry.matches.length > 0);

            if (populatedSlots.length === 0) {
              return (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-600 dark:text-slate-400">
                  No approved module-wise note PDFs are linked directly to <span className="font-mono font-semibold text-slate-900 dark:text-white">{selectedSubject.code}</span> yet. Check the official VTU syllabus and question paper PDFs below, or check back after the administrator reviews newly discovered sources.
                </div>
              );
            }

            return (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {populatedSlots.map(({ slot, matches }) => (
                  <section
                    key={slot.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                        <FileText className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                        <span>{slot.label}</span>
                      </h4>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {matches.length} {matches.length === 1 ? 'document' : 'documents'}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                      {matches.map((doc) => (
                        <div key={`${doc.recordType}-${doc.id}`} className="py-3 first:pt-3 last:pb-0 space-y-2">
                          <div>
                            <p className="text-sm font-medium text-slate-900 dark:text-white">{doc.title}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {doc.subjectCode} · {doc.schemeName || '2022 Scheme'} ·{' '}
                              {doc.verificationStatus === 'verified' ? 'Verified' : doc.verificationStatus} ·{' '}
                              {doc.sourceName}
                            </p>
                          </div>
                          {renderDocActions(doc)}
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            );
          })()}

          {/* Official VTU Syllabus / Model Paper PDFs for this Subject */}
          <section className="space-y-3 pt-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Verified Official VTU Syllabus &amp; Question Paper PDFs ({relatedOfficialPdfs.length})
            </h3>
            {relatedOfficialPdfs.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No direct official PDF mapped to this exact subject yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {relatedOfficialPdfs.map((doc) => (
                  <article
                    key={`${doc.recordType}-${doc.id}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-blue-700 dark:text-blue-400">Official VTU</span>
                        {' · '}
                        {doc.materialCategory}
                        {doc.subjectCode ? ` · ${doc.subjectCode}` : ''}
                        {doc.schemeName ? ` · ${doc.schemeName}` : ''}
                      </p>
                      <h4 className="font-semibold text-sm text-slate-900 dark:text-white mt-1">
                        {doc.title}
                      </h4>
                      <p className="text-xs text-slate-500 mt-1">
                        Status: {doc.verificationStatus === 'verified' ? 'Verified PDF' : doc.verificationStatus}
                      </p>
                    </div>
                    {renderDocActions(doc)}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Unselected Subject View: Show Subject Cards + Notes Directories + Direct Official PDFs */
        <div className="space-y-8">
          {availableSubjects.length > 0 && initialCategory !== 'handwritten' && (
            <section className="space-y-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Select a Subject to View Modules 1–5 ({availableSubjects.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {availableSubjects.map((s) => {
                  const directCount = allResources.filter(
                    (r) => r.subjectCode === s.code && (r.isDirectPdf || r.resourceKind === 'notes'),
                  ).length;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSubjectCode(s.code)}
                      className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-blue-500 dark:hover:border-blue-500 transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {s.code} · Sem {s.semesterNumber}
                      </p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 line-clamp-1">
                        {s.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
                        {directCount > 0 ? `${directCount} linked resource${directCount === 1 ? '' : 's'}` : 'Open module slots'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {initialCategory === 'handwritten' ? 'Handwritten Notes Archives' : 'Notes & Study Directories'} ({notesResources.length})
            </h3>
            {notesResources.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
                <BookOpen className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                <p className="font-semibold text-sm text-slate-900 dark:text-white">Material not available yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Try clearing filters or ask an admin to upload a verified PDF.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {notesResources.map((doc) => (
                  <article
                    key={`${doc.recordType}-${doc.id}`}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <span className={doc.isOfficial ? 'text-blue-700 dark:text-blue-400 font-semibold' : 'font-medium text-slate-700 dark:text-slate-300'}>
                          {doc.isOfficial ? 'Official VTU' : doc.hasUploadedPdf ? 'Admin Upload' : 'Third-Party Source'}
                        </span>
                        {' · '}
                        {doc.materialCategory}
                        {doc.subjectCode ? ` · ${doc.subjectCode}` : ''}
                        {doc.semesterNumber > 0 ? ` · Sem ${doc.semesterNumber}` : ''}
                      </p>
                      <h4 className="text-base font-semibold text-slate-900 dark:text-white">{doc.title}</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{doc.description}</p>
                      <p className="text-xs text-slate-500 pt-1">
                        Source: {doc.sourceName} · {doc.verificationStatus === 'verified' ? 'Verified' : 'Source portal link'}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800">{renderDocActions(doc)}</div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {initialCategory !== 'handwritten' && relatedOfficialPdfs.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Verified Direct Official VTU PDFs Ready to View ({relatedOfficialPdfs.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {relatedOfficialPdfs.slice(0, 12).map((doc) => (
                  <article
                    key={`${doc.recordType}-${doc.id}`}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-blue-700 dark:text-blue-400">Official VTU</span>
                        {' · '}
                        {doc.materialCategory}
                        {doc.subjectCode ? ` · ${doc.subjectCode}` : ''}
                        {doc.semesterNumber > 0 ? ` · Sem ${doc.semesterNumber}` : ''}
                      </p>
                      <h4 className="font-semibold text-sm text-slate-900 dark:text-white mt-1">{doc.title}</h4>
                    </div>
                    {renderDocActions(doc)}
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {viewerItem && <PdfViewerModal item={viewerItem} onClose={() => setViewerItem(null)} />}
    </div>
  );
};
