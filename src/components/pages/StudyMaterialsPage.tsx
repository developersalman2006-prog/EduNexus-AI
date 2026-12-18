import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  Download,
  FileArchive,
  FileCheck2,
  FileText,
  FlaskConical,
  FolderPlus,
  HelpCircle,
  PenTool,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { apiSend, publicGet } from '../../lib/api.ts';
import { DEPARTMENTS_LIST, type AppRoute, type StudyMaterialItem, type UserProfile } from '../../shared/types.ts';

interface StudyMaterialsPageProps {
  user: UserProfile;
  isDemo: boolean;
  onNavigate?: (route: AppRoute) => void;
}

const HUB_CATEGORIES: Array<{ id: AppRoute; title: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'vtu-notes', title: 'VTU Notes', desc: 'Branch, scheme, semester & module 1–5', icon: FileText },
  { id: 'vtu-handwritten', title: 'Handwritten Notes', desc: 'Student & faculty handwritten archives', icon: PenTool },
  { id: 'vtu-papers', title: 'Previous Year Papers', desc: 'Model, SEE & CIE grouped by year', icon: FileArchive },
  { id: 'vtu-cie-papers', title: 'CIE Question Papers', desc: 'Internal assessment question papers', icon: ClipboardList },
  { id: 'vtu-see-papers', title: 'SEE Question Papers', desc: 'Semester-end exam paper archives', icon: FileArchive },
  { id: 'vtu-syllabus', title: 'VTU Syllabus', desc: 'Official 2022 & 2025 scheme PDFs', icon: FileCheck2 },
  { id: 'vtu-qbank', title: 'Question Bank', desc: 'Important exam questions & guides', icon: HelpCircle },
  { id: 'vtu-lab', title: 'Lab Manuals', desc: 'Official lab syllabi & programs', icon: FlaskConical },
  { id: 'vtu-assignments', title: 'Assignments', desc: 'Verified subject assignment sheets', icon: BookOpen },
  { id: 'vtu-additional', title: 'Study Resources', desc: 'University portals & references', icon: FolderPlus },
];

export const StudyMaterialsPage: React.FC<StudyMaterialsPageProps> = ({ user, isDemo, onNavigate }) => {
  const [materials, setMaterials] = useState<StudyMaterialItem[]>([]);
  const [department, setDepartment] = useState('All');
  const [semester, setSemester] = useState('0');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showUpload, setShowUpload] = useState(false);

  const [form, setForm] = useState({
    title: '',
    subject: '',
    department: user.department || 'Computer Science',
    semester: 4,
    fileType: 'PDF NOTES',
    description: '',
    fileContent: '',
  });
  const [uploading, setUploading] = useState(false);

  const canManage = user.role === 'faculty' || user.role === 'admin';

  const loadMaterials = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (department !== 'All') qs.set('department', department);
      if (semester !== '0') qs.set('semester', semester);
      if (search.trim()) qs.set('search', search.trim());
      const res = await publicGet<{ materials: StudyMaterialItem[] }>(
        `/api/materials?${qs.toString()}`,
      );
      setMaterials(res.materials);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load study materials.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadMaterials();
    }, 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [department, semester, search]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    setError('');
    if (isDemo) {
      setError('Sign in with a Faculty or Admin account to publish new study materials.');
      return;
    }
    setUploading(true);
    try {
      const safeName = `${form.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}.txt`;
      await apiSend('/api/materials', 'POST', {
        ...form,
        fileName: safeName,
        semester: Number(form.semester),
      });
      setNotice('Study material published successfully.');
      setShowUpload(false);
      setForm({
        title: '',
        subject: '',
        department: user.department || 'Computer Science',
        semester: 4,
        fileType: 'PDF NOTES',
        description: '',
        fileContent: '',
      });
      await loadMaterials();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (isDemo) {
      setError('Sign in to manage materials.');
      return;
    }
    try {
      await apiSend(`/api/materials/${id}`, 'DELETE');
      setMaterials((prev) => prev.filter((m) => m.id !== id));
      setNotice('Material removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete material.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Study Materials
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Search and download department notes, revision packs, and lecture summaries.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowUpload((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{showUpload ? 'Close Form' : 'Upload Notes'}</span>
          </button>
        )}
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {onNavigate && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              VTU University Resource Sections
            </h3>
            <span className="text-xs text-slate-500">Click any category to open its dedicated page</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {HUB_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => onNavigate(cat.id)}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-blue-500 dark:hover:border-blue-500 transition-colors cursor-pointer group flex flex-col justify-between gap-2"
              >
                <div>
                  <cat.icon className="w-4 h-4 text-blue-700 dark:text-blue-400 mb-2" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">{cat.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{cat.desc}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 group-hover:translate-x-0.5 transition-transform">
                  Open <ArrowRight className="w-3 h-3" />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Upload Form (Faculty/Admin) */}
      {canManage && showUpload && (
        <form
          onSubmit={handleUpload}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <h3 className="font-semibold text-slate-900 dark:text-white">Publish New Resource</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              type="text"
              required
              minLength={3}
              placeholder="Title (e.g. Compiler Design Unit 2 Notes)"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <input
              type="text"
              required
              minLength={2}
              placeholder="Subject name"
              value={form.subject}
              onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
            <select
              value={form.department}
              onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              {DEPARTMENTS_LIST.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={form.semester}
                onChange={(e) => setForm((f) => ({ ...f, semester: Number(e.target.value) }))}
                className="px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={s}>Semester {s}</option>
                ))}
              </select>
              <select
                value={form.fileType}
                onChange={(e) => setForm((f) => ({ ...f, fileType: e.target.value }))}
                className="px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="PDF NOTES">Notes</option>
                <option value="STUDY GUIDE">Study Guide</option>
                <option value="CHEAT SHEET">Cheat Sheet</option>
                <option value="REVISION PACK">Revision Pack</option>
              </select>
            </div>
          </div>
          <input
            type="text"
            placeholder="Short description for students"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <textarea
            rows={4}
            placeholder="Paste lecture notes or summary content so students can download it immediately..."
            value={form.fileContent}
            onChange={(e) => setForm((f) => ({ ...f, fileContent: e.target.value }))}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowUpload(false)}
              className="px-4 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="px-5 py-2 text-sm font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer disabled:opacity-60"
            >
              {uploading ? 'Publishing...' : 'Publish Material'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, subject, or faculty..."
            className="w-full pl-10 pr-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
        </div>
        <select
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          className="md:col-span-3 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
        >
          <option value="All">All Departments</option>
          {DEPARTMENTS_LIST.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
        <select
          value={semester}
          onChange={(e) => setSemester(e.target.value)}
          className="md:col-span-3 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
        >
          <option value="0">All Semesters</option>
          {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
            <option key={s} value={String(s)}>Semester {s}</option>
          ))}
        </select>
      </div>

      {/* Materials List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-44 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse p-5" />
          ))}
        </div>
      ) : materials.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <FileText className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="font-semibold text-slate-900 dark:text-white">No study materials match your filter</p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Try clearing your search or selecting a different department or semester.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {materials.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between"
            >
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                  {item.fileType} · Sem {item.semester} {item.isDemo ? '· Sample Note' : ''}
                </p>
                <h3 className="font-semibold text-slate-900 dark:text-white leading-snug mb-1.5">
                  {item.title}
                </h3>
                <p className="text-xs font-medium text-blue-700 dark:text-blue-400 mb-2">
                  {item.subject} · {item.department}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
                  {item.description}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                  {item.uploadedByName} · {item.downloadCount} downloads
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={`/api/materials/${item.id}/file`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-700 hover:text-white dark:hover:bg-blue-600 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                  {canManage && !isDemo && (
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      aria-label="Remove material"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
