import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Eye,
  FileUp,
  History,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiGet, apiSend, publicGet } from '../../lib/api.ts';
import { PdfViewerModal } from '../ui/PdfViewerModal.tsx';
import type { VtuResourceItem, VtuSource, VtuTaxonomy } from '../../shared/types.ts';

interface PendingRow {
  id: number;
  recordType: 'material' | 'question_paper';
  title: string;
  resourceKind: string;
  materialCategory: string;
  subjectCode: string;
  academicYear?: string;
  sourceName: string;
  sourceUrl: string;
  isOfficial: boolean;
  isDirectPdf: boolean;
  verificationStatus: string;
  createdAt: string;
}

interface ReportRow {
  id: number;
  resourceType: string;
  resourceId: number;
  reason: string;
  status: string;
  createdAt: string;
}

interface CatalogSummaryRow {
  id: number;
  title: string;
  resourceKind?: string;
  materialCategory?: string;
  examType?: string;
  subjectCode: string;
  semesterNumber?: number;
  academicYear?: string;
  isDirectPdf: boolean;
  approvalStatus: string;
  verificationStatus: string;
  sourceName: string;
  sourceUrl?: string;
}

interface SyncLogRow {
  id: number;
  sourceId: number | null;
  sourceName: string;
  sourceUrl: string;
  status: string;
  httpStatus: number | null;
  discoveredCount: number;
  importedCount: number;
  duplicateCount: number;
  updatedCount: number;
  brokenCount: number;
  errorMessage: string;
  notes: string;
  startedAt: string;
  completedAt: string | null;
}

interface VtuAdminOverview {
  stats: {
    sourcesConfigured: number;
    resourcesDiscovered: number;
    resourcesImported: number;
    awaitingApproval: number;
    brokenLinks: number;
    duplicateResources: number;
    materialsTotal: number;
    questionPapersTotal: number;
    syllabusDocsTotal?: number;
    labMaterialsTotal?: number;
    pendingReview: number;
    openReports: number;
    bookmarksTotal: number;
  };
  pending: PendingRow[];
  materials: CatalogSummaryRow[];
  questionPapers: CatalogSummaryRow[];
  sources: VtuSource[];
  reports: ReportRow[];
  syncLogs?: SyncLogRow[];
  importErrors?: SyncLogRow[];
}

type AdminTab = 'sources' | 'pending' | 'imported' | 'history' | 'errors';

export const VtuAdminManager: React.FC<{ isDemo: boolean }> = ({ isDemo }) => {
  const [data, setData] = useState<VtuAdminOverview | null>(null);
  const [taxonomy, setTaxonomy] = useState<VtuTaxonomy | null>(null);
  const [loading, setLoading] = useState(!isDemo);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncingSourceId, setSyncingSourceId] = useState<number | null>(null);
  const [rechecking, setRechecking] = useState(false);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('sources');
  const [previewSearch, setPreviewSearch] = useState('');
  const [viewerItem, setViewerItem] = useState<VtuResourceItem | null>(null);

  const [mode, setMode] = useState<'none' | 'upload' | 'url'>('none');
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [uploadForm, setUploadForm] = useState({
    title: '',
    resourceKind: 'notes' as 'notes' | 'question_paper' | 'syllabus' | 'question_bank' | 'lab' | 'assignments' | 'additional',
    materialCategory: 'Module Notes',
    branchId: 0,
    schemeId: 0,
    semesterNumber: 3,
    subjectCode: '',
    subjectName: '',
    moduleNumber: 1,
    academicYear: '2024-25',
    examType: 'SEE',
    description: '',
    approveImmediately: true,
  });
  const [pdfFile, setPdfFile] = useState<File | null>(null);

  const [urlForm, setUrlForm] = useState({
    title: '',
    resourceKind: 'notes' as 'notes' | 'question_paper' | 'syllabus' | 'question_bank' | 'lab' | 'assignments' | 'additional',
    materialCategory: 'Module Notes',
    branchId: 0,
    schemeId: 0,
    semesterNumber: 4,
    subjectCode: '',
    subjectName: '',
    moduleNumber: 0,
    academicYear: '2024-25',
    examType: 'SEE',
    sourceUrl: '',
    sourceName: '',
    isOfficial: false,
    description: '',
    approveImmediately: true,
  });

  const load = async () => {
    if (isDemo) return;
    setLoading(true);
    setError('');
    try {
      const [res, tax] = await Promise.all([
        apiGet<VtuAdminOverview>('/api/vtu/admin/overview'),
        publicGet<VtuTaxonomy>('/api/vtu/taxonomy'),
      ]);
      setData(res);
      setTaxonomy(tax);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load VTU resource sync manager.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo]);

  const handleSyncAll = async () => {
    if (isDemo) return;
    setSyncingAll(true);
    setError('');
    setNotice('');
    try {
      const res = await apiSend<{
        run: { sourcesScanned: number; urlsDiscovered: number; duplicatesSkipped: number; pendingAdded: number; brokenDetected: number };
      }>('/api/vtu/admin/sync-all', 'POST');
      setNotice(
        `Synced ${res.run.sourcesScanned} sources · Discovered ${res.run.urlsDiscovered} links · ${res.run.duplicatesSkipped} duplicates skipped · ${res.run.pendingAdded} new pending · ${res.run.brokenDetected} unreachable.`,
      );
      await load();
      setActiveTab(res.run.pendingAdded > 0 ? 'pending' : 'history');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync across all sources failed.');
    } finally {
      setSyncingAll(false);
    }
  };

  const handleSyncSingle = async (src: VtuSource) => {
    if (isDemo) return;
    setSyncingSourceId(src.id);
    setError('');
    setNotice('');
    try {
      const res = await apiSend<{ result: SyncLogRow }>(`/api/vtu/admin/sources/${src.id}/sync`, 'POST');
      const r = res.result;
      if (r.errorMessage) {
        setError(`${src.name}: ${r.errorMessage}`);
      } else {
        setNotice(
          `${src.name}: discovered ${r.discoveredCount}, imported ${r.importedCount} new pending, skipped ${r.duplicateCount} duplicates.`,
        );
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not sync ${src.name}.`);
    } finally {
      setSyncingSourceId(null);
    }
  };

  const handleRecheck = async () => {
    if (isDemo) return;
    setRechecking(true);
    setError('');
    setNotice('');
    try {
      const res = await apiSend<{ checked: number; reachable: number; broken: number }>(
        '/api/vtu/admin/recheck-links',
        'POST',
      );
      setNotice(`Rechecked ${res.checked} links · ${res.reachable} reachable · ${res.broken} broken/restricted.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Link recheck failed.');
    } finally {
      setRechecking(false);
    }
  };

  const handleBulkApprove = async () => {
    if (isDemo) return;
    setBulkApproving(true);
    setError('');
    setNotice('');
    try {
      const res = await apiSend<{ approvedMaterials: number; approvedPapers: number }>(
        '/api/vtu/admin/pending/bulk-approve',
        'POST',
      );
      setNotice(`Approved ${res.approvedMaterials} materials and ${res.approvedPapers} question papers for students.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk approve failed.');
    } finally {
      setBulkApproving(false);
    }
  };

  const handleApproval = async (row: PendingRow, status: 'approved' | 'rejected') => {
    try {
      await apiSend(`/api/vtu/admin/resources/${row.id}/approval`, 'PATCH', {
        resourceType: row.recordType,
        status,
      });
      setNotice(`Marked "${row.title}" as ${status}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update approval.');
    }
  };

  const handleDelete = async (type: 'material' | 'question_paper', id: number) => {
    try {
      await apiSend(`/api/vtu/admin/resources/${type}/${id}`, 'DELETE');
      setNotice('Resource removed.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const openPreview = (row: {
    id: number;
    recordType: 'material' | 'question_paper';
    title: string;
    subjectCode: string;
    sourceName: string;
    sourceUrl?: string;
    isDirectPdf: boolean;
    verificationStatus: string;
    resourceKind?: string;
    materialCategory?: string;
    academicYear?: string;
    examType?: string;
  }) => {
    if (row.isDirectPdf) {
      setViewerItem({
        id: row.id,
        recordType: row.recordType,
        title: row.title,
        resourceKind: row.resourceKind || (row.recordType === 'question_paper' ? 'question_paper' : 'notes'),
        materialCategory: row.materialCategory || row.examType || '',
        branchId: null,
        branchName: '',
        schemeId: null,
        schemeName: '',
        semesterNumber: 0,
        subjectId: null,
        subjectCode: row.subjectCode,
        subjectName: '',
        moduleNumber: 0,
        academicYear: row.academicYear || '',
        examType: row.examType || '',
        pdfUrl: row.sourceUrl || '',
        pdfProxyUrl: `/api/vtu/proxy-pdf?recordType=${row.recordType}&id=${row.id}`,
        sourceUrl: row.sourceUrl || '',
        sourceName: row.sourceName,
        isOfficial: row.sourceName.toLowerCase().includes('vtu official'),
        isDirectPdf: true,
        hasLocalDownload: false,
        hasUploadedPdf: false,
        fileName: '',
        mimeType: 'application/pdf',
        fileSizeBytes: 0,
        verificationStatus: row.verificationStatus,
        description: '',
        downloadCount: 0,
        brokenReportCount: 0,
        lastCheckedAt: null,
        createdAt: '',
      });
    } else if (row.sourceUrl?.startsWith('http')) {
      const a = document.createElement('a');
      a.href = row.sourceUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  const handleUploadPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!pdfFile) {
      setError('Please select a PDF file (.pdf) to upload.');
      return;
    }
    if (pdfFile.size > 8 * 1024 * 1024) {
      setError('PDF must be 8 MB or smaller.');
      return;
    }

    setUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read the selected PDF file.'));
        reader.readAsDataURL(pdfFile);
      });

      await apiSend('/api/vtu/admin/upload-pdf', 'POST', {
        ...uploadForm,
        branchId: uploadForm.branchId > 0 ? uploadForm.branchId : null,
        schemeId: uploadForm.schemeId > 0 ? uploadForm.schemeId : null,
        semesterNumber: Number(uploadForm.semesterNumber),
        moduleNumber: Number(uploadForm.moduleNumber),
        fileName: pdfFile.name,
        pdfBase64: base64,
      });

      setNotice(`PDF "${pdfFile.name}" uploaded and ${uploadForm.approveImmediately ? 'published immediately' : 'queued for review'}.`);
      setPdfFile(null);
      setMode('none');
      setUploadForm((f) => ({ ...f, title: '', description: '' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleAddExternal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiSend('/api/vtu/admin/resources', 'POST', {
        ...urlForm,
        branchId: urlForm.branchId > 0 ? urlForm.branchId : null,
        schemeId: urlForm.schemeId > 0 ? urlForm.schemeId : null,
        semesterNumber: Number(urlForm.semesterNumber),
        moduleNumber: Number(urlForm.moduleNumber),
      });
      setNotice('External resource verified and saved.');
      setMode('none');
      setUrlForm((f) => ({ ...f, title: '', sourceUrl: '', sourceName: '', description: '' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add external resource.');
    }
  };

  const resolveReport = async (id: number) => {
    try {
      await apiSend(`/api/vtu/admin/reports/${id}/resolve`, 'PATCH');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resolve report.');
    }
  };

  if (isDemo) {
    return (
      <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-6 text-sm text-amber-900 dark:text-amber-200">
        Sign in with an Administrator account to sync VTU sources, review pending imports, upload PDFs, recheck broken links, and view sync logs.
      </div>
    );
  }

  const syncLogs = data?.syncLogs ?? [];
  const importErrors = data?.importErrors ?? [];
  const importedCombined = [
    ...(data?.materials ?? []).map((m) => ({ ...m, recordType: 'material' as const })),
    ...(data?.questionPapers ?? []).map((p) => ({ ...p, recordType: 'question_paper' as const })),
  ].filter((item) => {
    if (!previewSearch.trim()) return true;
    const q = previewSearch.toLowerCase();
    return `${item.title} ${item.subjectCode} ${item.sourceName} ${item.approvalStatus} ${item.materialCategory || item.examType || ''}`
      .toLowerCase()
      .includes(q);
  });

  const openReports = (data?.reports ?? []).filter((r) => r.status === 'open');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
            VTU Resource Sync &amp; Verification Panel
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live database counts from PostgreSQL. Sync runs on demand respecting robots.txt and rate limits (no background cron active in this host).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMode(mode === 'upload' ? 'none' : 'upload')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>Upload PDF</span>
          </button>
          <button
            type="button"
            onClick={() => setMode(mode === 'url' ? 'none' : 'url')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add URL</span>
          </button>
          <button
            type="button"
            disabled={syncingAll}
            onClick={handleSyncAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-blue-600 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 cursor-pointer disabled:opacity-60"
          >
            {syncingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>{syncingAll ? 'Syncing All...' : 'Sync All Sources'}</span>
          </button>
          <button
            type="button"
            disabled={rechecking}
            onClick={handleRecheck}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 cursor-pointer disabled:opacity-60"
          >
            {rechecking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>Recheck Links</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* REAL PDF UPLOAD FORM */}
      {mode === 'upload' && (
        <form
          onSubmit={handleUploadPdf}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">Upload Real PDF Document</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="Document Title (e.g. BAI304 Module 1 Notes)"
              value={uploadForm.title}
              onChange={(e) => setUploadForm((f) => ({ ...f, title: e.target.value }))}
              className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <select
              value={uploadForm.resourceKind}
              onChange={(e) => setUploadForm((f) => ({ ...f, resourceKind: e.target.value as typeof f.resourceKind }))}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="notes">VTU Notes</option>
              <option value="question_paper">Question Paper</option>
              <option value="syllabus">Syllabus</option>
              <option value="question_bank">Question Bank</option>
              <option value="lab">Lab Manual</option>
              <option value="assignments">Assignment</option>
              <option value="additional">Study Resource</option>
            </select>
            <select
              value={uploadForm.schemeId}
              onChange={(e) => setUploadForm((f) => ({ ...f, schemeId: Number(e.target.value) }))}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value={0}>Select Scheme</option>
              {taxonomy?.schemes.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <select
              value={uploadForm.branchId}
              onChange={(e) => setUploadForm((f) => ({ ...f, branchId: Number(e.target.value) }))}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value={0}>Select Branch</option>
              {taxonomy?.branches.map((b) => (
                <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
              ))}
            </select>
            <select
              value={uploadForm.semesterNumber}
              onChange={(e) => setUploadForm((f) => ({ ...f, semesterNumber: Number(e.target.value) }))}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={s}>Semester {s}</option>
              ))}
            </select>
            <input
              placeholder="Subject Code (e.g. BAI304)"
              value={uploadForm.subjectCode}
              onChange={(e) => setUploadForm((f) => ({ ...f, subjectCode: e.target.value.toUpperCase() }))}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <select
              value={uploadForm.moduleNumber}
              onChange={(e) => setUploadForm((f) => ({ ...f, moduleNumber: Number(e.target.value) }))}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value={0}>Complete Subject / General</option>
              {[1, 2, 3, 4, 5].map((m) => (
                <option key={m} value={m}>Module {m}</option>
              ))}
            </select>
            <input
              type="file"
              accept="application/pdf,.pdf"
              required
              onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={uploadForm.approveImmediately}
                onChange={(e) => setUploadForm((f) => ({ ...f, approveImmediately: e.target.checked }))}
              />
              Publish immediately to students
            </label>
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white cursor-pointer disabled:opacity-60"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
              <span>{uploading ? 'Uploading...' : 'Upload PDF'}</span>
            </button>
          </div>
        </form>
      )}

      {/* EXTERNAL URL FORM */}
      {mode === 'url' && (
        <form
          onSubmit={handleAddExternal}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">Add Verified External Resource URL</h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="Resource Title"
              value={urlForm.title}
              onChange={(e) => setUrlForm((f) => ({ ...f, title: e.target.value }))}
              className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <select
              value={urlForm.resourceKind}
              onChange={(e) => setUrlForm((f) => ({ ...f, resourceKind: e.target.value as typeof f.resourceKind }))}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="notes">VTU Notes</option>
              <option value="question_paper">Question Paper</option>
              <option value="syllabus">Syllabus</option>
              <option value="question_bank">Question Bank</option>
              <option value="lab">Lab Manual</option>
              <option value="assignments">Assignment</option>
              <option value="additional">Study Resource</option>
            </select>
            <input
              required
              type="url"
              placeholder="https://... (Direct PDF or source URL)"
              value={urlForm.sourceUrl}
              onChange={(e) => setUrlForm((f) => ({ ...f, sourceUrl: e.target.value }))}
              className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <input
              required
              placeholder="Source Name"
              value={urlForm.sourceName}
              onChange={(e) => setUrlForm((f) => ({ ...f, sourceName: e.target.value }))}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={urlForm.approveImmediately}
                onChange={(e) => setUrlForm((f) => ({ ...f, approveImmediately: e.target.checked }))}
              />
              Approve &amp; publish immediately
            </label>
            <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white cursor-pointer">
              Verify &amp; Save
            </button>
          </div>
        </form>
      )}

      {loading || !data ? (
        <div className="h-48 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
      ) : (
        <>
          {/* 6 REAL DB-DERIVED KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
            {[
              { label: 'Sources Configured', value: data.stats.sourcesConfigured },
              { label: 'Resources Discovered', value: data.stats.resourcesDiscovered },
              { label: 'Resources Imported', value: data.stats.resourcesImported },
              { label: 'Awaiting Approval', value: data.stats.awaitingApproval },
              { label: 'Broken Links', value: data.stats.brokenLinks },
              { label: 'Duplicates Skipped', value: data.stats.duplicateResources },
            ].map((s) => (
              <div key={s.label} className="p-4">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{s.label}</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">{s.value}</p>
              </div>
            ))}
          </div>

          {/* SECTION TABS */}
          <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 w-fit">
            {[
              { id: 'sources' as const, label: `Sources (${data.sources.length})` },
              { id: 'pending' as const, label: `Pending Queue (${data.pending.length})` },
              { id: 'imported' as const, label: `Preview Imported (${data.stats.resourcesImported})` },
              { id: 'history' as const, label: `Sync History (${syncLogs.length})` },
              { id: 'errors' as const, label: `Errors & Reports (${importErrors.length + openReports.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* SOURCES TAB */}
          {activeTab === 'sources' && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  Registered VTU Resource Sources ({data.sources.length})
                </h4>
                <span className="text-xs text-slate-500">
                  Syllabus rows: {data.stats.syllabusDocsTotal ?? 0} · Lab rows: {data.stats.labMaterialsTotal ?? 0}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {data.sources.map((src) => {
                  const isBlocked = src.lastStatus.toLowerCase().includes('403') || !src.robotsAllowed;
                  const isSyncingThis = syncingSourceId === src.id;
                  return (
                    <div key={src.id} className="py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-white">
                          {src.name}{' '}
                          <span className="text-xs font-normal text-slate-500">
                            · {src.sourceType === 'official_vtu' ? 'Official VTU' : src.sourceType === 'affiliated_college' ? 'Affiliated College' : 'Third-Party'}
                          </span>
                        </p>
                        <a
                          href={src.baseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-blue-700 dark:text-blue-400 hover:underline break-all"
                        >
                          {src.baseUrl}
                        </a>
                        <p className={`text-xs mt-0.5 tabular-nums ${isBlocked ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>
                          {src.lastStatus}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isSyncingThis || syncingAll}
                        onClick={() => handleSyncSingle(src)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        {isSyncingThis ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                        <span>{isSyncingThis ? 'Syncing...' : 'Sync Source'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* PENDING QUEUE TAB */}
          {activeTab === 'pending' && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  Pending Approval Queue ({data.pending.length})
                </h4>
                {data.pending.length > 0 && (
                  <button
                    type="button"
                    disabled={bulkApproving}
                    onClick={handleBulkApprove}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer disabled:opacity-60"
                  >
                    {bulkApproving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>Approve Reachable Pending</span>
                  </button>
                )}
              </div>
              {data.pending.length === 0 ? (
                <p className="text-sm text-slate-500">No pending resources awaiting verification.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.pending.map((row) => (
                    <div key={`${row.recordType}-${row.id}`} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{row.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {row.isOfficial ? 'Official VTU' : 'Third-Party'} · {row.sourceName} · {row.materialCategory}
                          {row.subjectCode ? ` · ${row.subjectCode}` : ''}
                          {row.academicYear ? ` · ${row.academicYear}` : ''} · {row.verificationStatus}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openPreview(row)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                          title="Preview document"
                        >
                          {row.isDirectPdf ? <Eye className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproval(row, 'approved')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-700 text-white cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproval(row, 'rejected')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(row.recordType, row.id)}
                          aria-label="Delete pending resource"
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* IMPORTED PREVIEW TAB */}
          {activeTab === 'imported' && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  Preview Imported Resources (showing latest {importedCombined.length} of {data.stats.resourcesImported})
                </h4>
                <input
                  type="text"
                  value={previewSearch}
                  onChange={(e) => setPreviewSearch(e.target.value)}
                  placeholder="Filter by code, source, title..."
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white w-60"
                />
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
                {importedCombined.map((item) => (
                  <div key={`${item.recordType}-${item.id}`} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{item.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {item.recordType === 'question_paper' ? item.examType : item.materialCategory}
                        {item.subjectCode ? ` · ${item.subjectCode}` : ''}
                        {' · '}
                        {item.sourceName} · {item.approvalStatus} · {item.verificationStatus}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openPreview(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        {item.isDirectPdf ? <Eye className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                        <span>{item.isDirectPdf ? 'Preview' : 'Open'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.recordType, item.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Delete resource"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* SYNC HISTORY TAB */}
          {activeTab === 'history' && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h4 className="font-semibold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <History className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>Sync History ({syncLogs.length})</span>
              </h4>
              {syncLogs.length === 0 ? (
                <p className="text-sm text-slate-500">No sync runs logged yet. Click &ldquo;Sync All Sources&rdquo; or sync any individual source above.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Source</th>
                        <th className="py-2 pr-3 font-medium">Status</th>
                        <th className="py-2 pr-3 font-medium tabular-nums">HTTP</th>
                        <th className="py-2 pr-3 font-medium tabular-nums">Found</th>
                        <th className="py-2 pr-3 font-medium tabular-nums">Imported</th>
                        <th className="py-2 pr-3 font-medium tabular-nums">Duplicates</th>
                        <th className="py-2 pr-3 font-medium tabular-nums">Broken</th>
                        <th className="py-2 font-medium">Notes / Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {syncLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">{log.sourceName}</td>
                          <td className="py-2.5 pr-3 capitalize">{log.status}</td>
                          <td className="py-2.5 pr-3 tabular-nums">{log.httpStatus ?? '—'}</td>
                          <td className="py-2.5 pr-3 tabular-nums">{log.discoveredCount}</td>
                          <td className="py-2.5 pr-3 tabular-nums">{log.importedCount}</td>
                          <td className="py-2.5 pr-3 tabular-nums">{log.duplicateCount}</td>
                          <td className="py-2.5 pr-3 tabular-nums">{log.brokenCount}</td>
                          <td className={`py-2.5 max-w-xs truncate ${log.errorMessage ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}>
                            {log.errorMessage || log.notes || 'OK'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* ERRORS & REPORTS TAB */}
          {activeTab === 'errors' && (
            <div className="space-y-4">
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <h4 className="font-semibold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Import Errors ({importErrors.length})</span>
                </h4>
                {importErrors.length === 0 ? (
                  <p className="text-sm text-slate-500">No sync import errors recorded yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {importErrors.map((errLog) => (
                      <div key={errLog.id} className="py-3 space-y-0.5">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {errLog.sourceName} {errLog.httpStatus ? `(HTTP ${errLog.httpStatus})` : ''}
                        </p>
                        <p className="text-red-600 dark:text-red-400">{errLog.errorMessage}</p>
                        <p className="text-slate-500 break-all">{errLog.sourceUrl}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <h4 className="font-semibold text-slate-900 dark:text-white mb-4">
                  Open User Broken Link Reports ({openReports.length})
                </h4>
                {openReports.length === 0 ? (
                  <p className="text-sm text-slate-500">No open broken link reports.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {openReports.map((rep) => (
                      <div key={rep.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                        <div>
                          <p className="text-slate-900 dark:text-white">{rep.reason}</p>
                          <p className="text-xs text-slate-500">{rep.resourceType} #{rep.resourceId}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => resolveReport(rep.id)}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                        >
                          Mark Resolved
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}

      {viewerItem && <PdfViewerModal item={viewerItem} onClose={() => setViewerItem(null)} />}
    </div>
  );
};
