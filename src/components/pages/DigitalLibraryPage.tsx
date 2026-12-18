import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  Search,
} from 'lucide-react';
import { apiGet, apiSend, publicGet } from '../../lib/api.ts';
import { PdfViewerModal } from '../ui/PdfViewerModal.tsx';
import type { VtuResourceItem, VtuTaxonomy } from '../../shared/types.ts';

interface RecentItem {
  id: number;
  resourceType: 'material' | 'question_paper';
  resourceId: number;
  title: string;
  subjectCode: string;
  viewedAt: string;
}

interface RelatedItem {
  id: number;
  recordType: 'material' | 'question_paper';
  title: string;
  subjectCode: string;
  resourceKind: string;
  sourceName: string;
  sourceUrl: string;
  isOfficial: boolean;
}

interface DigitalLibraryPageProps {
  isDemo: boolean;
}

export const DigitalLibraryPage: React.FC<DigitalLibraryPageProps> = ({ isDemo }) => {
  const [taxonomy, setTaxonomy] = useState<VtuTaxonomy | null>(null);
  const [q, setQ] = useState('');
  const [branchId, setBranchId] = useState(0);
  const [schemeId, setSchemeId] = useState(0);
  const [semester, setSemester] = useState(0);
  const [moduleNumber, setModuleNumber] = useState(0);
  const [kind, setKind] = useState('all');
  const [officialOnly, setOfficialOnly] = useState(false);

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [items, setItems] = useState<VtuResourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [recent, setRecent] = useState<RecentItem[]>([]);
  const [viewerItem, setViewerItem] = useState<VtuResourceItem | null>(null);
  const [related, setRelated] = useState<RelatedItem[]>([]);

  useEffect(() => {
    publicGet<VtuTaxonomy>('/api/vtu/taxonomy').then(setTaxonomy).catch(() => {});
    if (!isDemo) {
      apiGet<{ items: RecentItem[] }>('/api/ecosystem/library/recent')
        .then((res) => setRecent(res.items))
        .catch(() => {});
    }
  }, [isDemo]);

  const runSearch = (nextPage = 1) => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(nextPage), pageSize: '18', kind });
    if (q.trim()) params.set('q', q.trim());
    if (branchId > 0) params.set('branchId', String(branchId));
    if (schemeId > 0) params.set('schemeId', String(schemeId));
    if (semester > 0) params.set('semester', String(semester));
    if (moduleNumber > 0) params.set('moduleNumber', String(moduleNumber));
    if (officialOnly) params.set('officialOnly', 'true');

    publicGet<{ items: VtuResourceItem[]; total: number; page: number; totalPages: number }>(
      `/api/ecosystem/search?${params.toString()}`,
    )
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
        setPage(res.page);
        setTotalPages(res.totalPages);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to search library.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    runSearch(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, schemeId, semester, moduleNumber, kind, officialOnly]);

  const openDocument = (item: VtuResourceItem) => {
    setViewerItem(item);
    if (item.subjectCode) {
      publicGet<{ items: RelatedItem[] }>(
        `/api/ecosystem/library/related?subjectCode=${encodeURIComponent(item.subjectCode)}&excludeId=${item.id}`,
      )
        .then((res) => setRelated(res.items))
        .catch(() => setRelated([]));
    }
    if (!isDemo) {
      apiSend('/api/ecosystem/library/recent', 'POST', {
        resourceType: item.recordType,
        resourceId: item.id,
        title: item.title,
        subjectCode: item.subjectCode || '',
      })
        .then(() => apiGet<{ items: RecentItem[] }>('/api/ecosystem/library/recent'))
        .then((res) => setRecent(res.items))
        .catch(() => {});
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Digital Library &amp; Advanced Search
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Search every approved VTU note PDF, syllabus document, lab manual, and question paper across branch, scheme, semester, and module.
        </p>
      </div>

      {/* Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch(1);
        }}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by subject code (e.g. BAI702), topic, title, or source..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            Search Library
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value="all">All Types</option>
            <option value="notes">Notes PDFs</option>
            <option value="question_paper">Question Papers</option>
            <option value="syllabus">Syllabus</option>
            <option value="lab">Lab Manuals</option>
          </select>

          <select
            value={schemeId}
            onChange={(e) => setSchemeId(Number(e.target.value))}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value={0}>All Schemes</option>
            {taxonomy?.schemes.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          <select
            value={branchId}
            onChange={(e) => setBranchId(Number(e.target.value))}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value={0}>All Branches</option>
            {taxonomy?.branches.map((b) => (
              <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
            ))}
          </select>

          <select
            value={semester}
            onChange={(e) => setSemester(Number(e.target.value))}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value={0}>All Semesters</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
              <option key={s} value={s}>Semester {s}</option>
            ))}
          </select>

          <select
            value={moduleNumber}
            onChange={(e) => setModuleNumber(Number(e.target.value))}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          >
            <option value={0}>All Modules</option>
            {[1, 2, 3, 4, 5].map((m) => (
              <option key={m} value={m}>Module {m}</option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={officialOnly}
              onChange={(e) => setOfficialOnly(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Official VTU only</span>
          </label>
        </div>
      </form>

      {/* Recently Viewed */}
      {recent.length > 0 && (
        <section className="space-y-2.5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>Recently Viewed</span>
          </p>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {recent.slice(0, 6).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setQ(r.subjectCode || r.title.slice(0, 20));
                  runSearch(1);
                }}
                className="shrink-0 text-left px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 max-w-[220px] cursor-pointer"
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{r.title}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{r.subjectCode || r.resourceType}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
        <span>{total} approved documents found</span>
        <span>Page {page} of {totalPages}</span>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-36 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500">
          No resources match those filters. Try clearing one filter or searching by subject code.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <div
              key={`${item.recordType}-${item.id}`}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {item.subjectCode || 'VTU'} · {item.materialCategory}
                  {item.moduleNumber > 0 ? ` · Mod ${item.moduleNumber}` : ''}
                </p>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {item.sourceName} · {item.isOfficial ? 'Official VTU' : 'Third-Party'} · {item.verificationStatus}
                </p>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openDocument(item)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>View PDF</span>
                </button>
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="Open Original Source"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => runSearch(page - 1)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Prev</span>
          </button>
          <span className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            Page {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => runSearch(page + 1)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Related Resources Drawer Strip when viewer opens */}
      {related.length > 0 && viewerItem && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
            Related Resources for {viewerItem.subjectCode}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {related.slice(0, 6).map((rel) => (
              <a
                key={`${rel.recordType}-${rel.id}`}
                href={rel.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-400"
              >
                <p className="font-semibold text-slate-900 dark:text-white line-clamp-1">{rel.title}</p>
                <p className="text-slate-500 mt-0.5">{rel.sourceName} · {rel.resourceKind}</p>
              </a>
            ))}
          </div>
        </div>
      )}

      {viewerItem && (
        <PdfViewerModal item={viewerItem} onClose={() => setViewerItem(null)} />
      )}
    </div>
  );
};
