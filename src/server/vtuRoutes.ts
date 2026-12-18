import { Router, type Request, type Response } from 'express';
import { and, count, desc, eq, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  branches,
  brokenLinkReports,
  discoveryRuns,
  downloadHistory,
  labMaterials,
  materialSources,
  modules,
  questionPapers,
  resourceSyncLogs,
  resourceVerifications,
  schemes,
  semesters,
  subjects,
  syllabusDocuments,
  universities,
  userBookmarks,
  vtuResources,
} from '../db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import {
  computeResourceHash,
  recheckStoredLinks,
  runVtuDiscovery,
  syncSingleSource,
  validateSafePublicUrl,
  verifyResourceUrl,
} from './vtuDiscovery.ts';
import { ensureVtuSeedData } from './vtuSeed.ts';

export const vtuRouter = Router();

const MAX_UPLOAD_PDF_BYTES = 8 * 1024 * 1024; // 8 MB binary PDF limit
const MAX_PROXY_PDF_BYTES = 25 * 1024 * 1024; // 25 MB external PDF proxy limit
const PROXY_TIMEOUT_MS = 18000;

function safeFileName(input: string, fallback = 'vtu-document.pdf'): string {
  const cleaned = input.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 90);
  return cleaned || fallback;
}

function isPdfBuffer(buf: Buffer): boolean {
  if (buf.length < 5) return false;
  // Standard PDF header is "%PDF-"
  return buf.subarray(0, 5).toString('ascii') === '%PDF-';
}

// Public filter taxonomy (universities, branches, schemes, semesters, subjects, modules)
vtuRouter.get('/taxonomy', async (_req: Request, res: Response) => {
  try {
    await ensureVtuSeedData();
    const [unis, brs, schs, sems, subjs, mods, sources] = await Promise.all([
      db.select().from(universities).orderBy(universities.name),
      db.select().from(branches).orderBy(branches.code),
      db.select().from(schemes).orderBy(desc(schemes.year)),
      db.select().from(semesters).orderBy(semesters.number),
      db.select().from(subjects).orderBy(subjects.semesterNumber, subjects.code),
      db.select().from(modules).orderBy(modules.subjectId, modules.moduleNumber),
      db.select().from(materialSources).orderBy(materialSources.sourceType, materialSources.name),
    ]);
    res.json({
      universities: unis,
      branches: brs,
      schemes: schs,
      semesters: sems,
      subjects: subjs,
      modules: mods,
      sources,
    });
  } catch (err) {
    console.error('VTU taxonomy error:', err);
    res.status(500).json({ error: 'Unable to load VTU academic catalog.' });
  }
});

// Unified public browse/search endpoint for approved VTU materials & question papers
vtuRouter.get('/resources', async (req: Request, res: Response) => {
  try {
    await ensureVtuSeedData();
    const kind = typeof req.query.kind === 'string' ? req.query.kind.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const subjectCode = typeof req.query.subjectCode === 'string' ? req.query.subjectCode.trim().toUpperCase() : '';
    const branchId = Number(req.query.branchId || 0);
    const schemeId = Number(req.query.schemeId || 0);
    const semester = Number(req.query.semester || 0);
    const moduleNum = Number(req.query.moduleNumber || 0);
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const examType = typeof req.query.examType === 'string' ? req.query.examType.trim() : '';
    const academicYear = typeof req.query.academicYear === 'string' ? req.query.academicYear.trim() : '';
    const officialOnly = req.query.officialOnly === 'true';

    const [brs, schs] = await Promise.all([
      db.select().from(branches),
      db.select().from(schemes),
    ]);
    const branchMap = new Map(brs.map((b) => [b.id, `${b.name} (${b.code})`]));
    const schemeMap = new Map(schs.map((s) => [s.id, s.name]));

    const includePapers = !kind || kind === 'all' || kind === 'question_paper';
    const includeMaterials = !kind || kind === 'all' || kind !== 'question_paper';

    const matRows = includeMaterials
      ? await db
          .select({
            id: vtuResources.id,
            title: vtuResources.title,
            resourceKind: vtuResources.resourceKind,
            materialCategory: vtuResources.materialCategory,
            branchId: vtuResources.branchId,
            schemeId: vtuResources.schemeId,
            semesterNumber: vtuResources.semesterNumber,
            subjectId: vtuResources.subjectId,
            subjectCode: vtuResources.subjectCode,
            subjectName: vtuResources.subjectName,
            moduleNumber: vtuResources.moduleNumber,
            academicYear: vtuResources.academicYear,
            examType: vtuResources.examType,
            pdfUrl: vtuResources.pdfUrl,
            sourceUrl: vtuResources.sourceUrl,
            sourceName: vtuResources.sourceName,
            isOfficial: vtuResources.isOfficial,
            isDirectPdf: vtuResources.isDirectPdf,
            verificationStatus: vtuResources.verificationStatus,
            fileName: vtuResources.fileName,
            mimeType: vtuResources.mimeType,
            fileSizeBytes: vtuResources.fileSizeBytes,
            hasUploadedPdf: sql<boolean>`length(${vtuResources.fileDataBase64}) > 0`,
            hasLocalText: sql<boolean>`length(${vtuResources.localContent}) > 0`,
            description: vtuResources.description,
            downloadCount: vtuResources.downloadCount,
            brokenReportCount: vtuResources.brokenReportCount,
            lastCheckedAt: vtuResources.lastCheckedAt,
            createdAt: vtuResources.createdAt,
          })
          .from(vtuResources)
          .where(eq(vtuResources.approvalStatus, 'approved'))
          .orderBy(desc(vtuResources.isDirectPdf), desc(vtuResources.createdAt))
      : [];

    const paperRows = includePapers
      ? await db
          .select({
            id: questionPapers.id,
            title: questionPapers.title,
            branchId: questionPapers.branchId,
            schemeId: questionPapers.schemeId,
            semesterNumber: questionPapers.semesterNumber,
            subjectId: questionPapers.subjectId,
            subjectCode: questionPapers.subjectCode,
            subjectName: questionPapers.subjectName,
            academicYear: questionPapers.academicYear,
            examType: questionPapers.examType,
            paperSet: questionPapers.paperSet,
            pdfUrl: questionPapers.pdfUrl,
            sourceUrl: questionPapers.sourceUrl,
            sourceName: questionPapers.sourceName,
            isOfficial: questionPapers.isOfficial,
            isDirectPdf: questionPapers.isDirectPdf,
            verificationStatus: questionPapers.verificationStatus,
            fileName: questionPapers.fileName,
            mimeType: questionPapers.mimeType,
            fileSizeBytes: questionPapers.fileSizeBytes,
            hasUploadedPdf: sql<boolean>`length(${questionPapers.fileDataBase64}) > 0`,
            description: questionPapers.description,
            downloadCount: questionPapers.downloadCount,
            brokenReportCount: questionPapers.brokenReportCount,
            lastCheckedAt: questionPapers.lastCheckedAt,
            createdAt: questionPapers.createdAt,
          })
          .from(questionPapers)
          .where(eq(questionPapers.approvalStatus, 'approved'))
          .orderBy(desc(questionPapers.isDirectPdf), desc(questionPapers.academicYear), questionPapers.subjectCode)
      : [];

    const combined = [
      ...matRows.map((m) => {
        const canProxyPdf = Boolean(m.isDirectPdf || m.hasUploadedPdf);
        return {
          id: m.id,
          recordType: 'material' as const,
          title: m.title,
          resourceKind: m.resourceKind,
          materialCategory: m.materialCategory,
          branchId: m.branchId,
          branchName: m.branchId ? branchMap.get(m.branchId) || '' : '',
          schemeId: m.schemeId,
          schemeName: m.schemeId ? schemeMap.get(m.schemeId) || '' : '',
          semesterNumber: m.semesterNumber,
          subjectId: m.subjectId,
          subjectCode: m.subjectCode,
          subjectName: m.subjectName,
          moduleNumber: m.moduleNumber,
          academicYear: m.academicYear,
          examType: m.examType,
          pdfUrl: m.pdfUrl,
          pdfProxyUrl: canProxyPdf ? `/api/vtu/proxy-pdf?recordType=material&id=${m.id}` : '',
          sourceUrl: m.sourceUrl,
          sourceName: m.sourceName,
          isOfficial: m.isOfficial,
          isDirectPdf: canProxyPdf,
          hasLocalDownload: Boolean(m.hasLocalText || m.hasUploadedPdf),
          hasUploadedPdf: Boolean(m.hasUploadedPdf),
          fileName: m.fileName,
          mimeType: m.mimeType,
          fileSizeBytes: m.fileSizeBytes,
          verificationStatus: m.verificationStatus,
          description: m.description,
          downloadCount: m.downloadCount,
          brokenReportCount: m.brokenReportCount,
          lastCheckedAt: m.lastCheckedAt,
          createdAt: m.createdAt,
        };
      }),
      ...paperRows.map((p) => {
        const canProxyPdf = Boolean(p.isDirectPdf || p.hasUploadedPdf);
        return {
          id: p.id,
          recordType: 'question_paper' as const,
          title: p.title,
          resourceKind: 'question_paper',
          materialCategory: p.examType,
          branchId: p.branchId,
          branchName: p.branchId ? branchMap.get(p.branchId) || '' : '',
          schemeId: p.schemeId,
          schemeName: p.schemeId ? schemeMap.get(p.schemeId) || '' : '',
          semesterNumber: p.semesterNumber,
          subjectId: p.subjectId,
          subjectCode: p.subjectCode,
          subjectName: p.subjectName,
          moduleNumber: 0,
          academicYear: p.academicYear,
          examType: p.examType,
          pdfUrl: p.pdfUrl,
          pdfProxyUrl: canProxyPdf ? `/api/vtu/proxy-pdf?recordType=question_paper&id=${p.id}` : '',
          sourceUrl: p.sourceUrl,
          sourceName: p.sourceName,
          isOfficial: p.isOfficial,
          isDirectPdf: canProxyPdf,
          hasLocalDownload: Boolean(p.hasUploadedPdf),
          hasUploadedPdf: Boolean(p.hasUploadedPdf),
          fileName: p.fileName,
          mimeType: p.mimeType,
          fileSizeBytes: p.fileSizeBytes,
          verificationStatus: p.verificationStatus,
          description: p.description,
          downloadCount: p.downloadCount,
          brokenReportCount: p.brokenReportCount,
          lastCheckedAt: p.lastCheckedAt,
          createdAt: p.createdAt,
        };
      }),
    ];

    const filtered = combined.filter((item) => {
      if (kind && kind !== 'all' && item.resourceKind !== kind) return false;
      if (branchId > 0 && item.branchId !== branchId) return false;
      if (schemeId > 0 && item.schemeId !== schemeId) return false;
      if (semester > 0 && item.semesterNumber !== semester) return false;
      if (moduleNum > 0 && item.moduleNumber !== moduleNum) return false;
      if (subjectCode && item.subjectCode.toUpperCase() !== subjectCode) return false;
      if (category && category !== 'All') {
        if (item.materialCategory.toLowerCase() !== category.toLowerCase()) return false;
      }
      if (examType && examType !== 'All') {
        if (item.examType.toLowerCase() !== examType.toLowerCase()) return false;
      }
      if (academicYear && academicYear !== 'All' && !item.academicYear.includes(academicYear)) return false;
      if (officialOnly && !item.isOfficial) return false;
      if (search) {
        const hay = `${item.title} ${item.subjectCode} ${item.subjectName} ${item.materialCategory} ${item.sourceName} ${item.branchName} ${item.academicYear} ${item.description}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    res.json({ resources: filtered });
  } catch (err) {
    console.error('VTU resources query error:', err);
    res.status(500).json({ error: 'Unable to fetch VTU resources.' });
  }
});

// Secure DB-backed PDF streaming proxy for PDF.js (eliminates X-Frame-Options/CORS blocks without SSRF risk)
vtuRouter.get('/proxy-pdf', async (req: Request, res: Response) => {
  const recordType = req.query.recordType === 'question_paper' ? 'question_paper' : 'material';
  const id = Number(req.query.id);
  const asDownload = req.query.download === '1';

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid document ID.' });
    return;
  }

  try {
    let record: {
      title: string;
      pdfUrl: string;
      sourceUrl: string;
      fileName: string;
      fileDataBase64: string;
      downloadCount: number;
    } | null = null;

    if (recordType === 'question_paper') {
      const [row] = await db
        .select({
          title: questionPapers.title,
          pdfUrl: questionPapers.pdfUrl,
          sourceUrl: questionPapers.sourceUrl,
          fileName: questionPapers.fileName,
          fileDataBase64: questionPapers.fileDataBase64,
          downloadCount: questionPapers.downloadCount,
        })
        .from(questionPapers)
        .where(eq(questionPapers.id, id))
        .limit(1);
      record = row ?? null;
    } else {
      const [row] = await db
        .select({
          title: vtuResources.title,
          pdfUrl: vtuResources.pdfUrl,
          sourceUrl: vtuResources.sourceUrl,
          fileName: vtuResources.fileName,
          fileDataBase64: vtuResources.fileDataBase64,
          downloadCount: vtuResources.downloadCount,
        })
        .from(vtuResources)
        .where(eq(vtuResources.id, id))
        .limit(1);
      record = row ?? null;
    }

    if (!record) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    const downloadName = safeFileName(record.fileName || `${record.title}.pdf`, 'vtu-document.pdf');
    const finalName = downloadName.toLowerCase().endsWith('.pdf') ? downloadName : `${downloadName}.pdf`;

    // 1. Serve locally uploaded PDF directly from PostgreSQL
    if (record.fileDataBase64) {
      const buf = Buffer.from(record.fileDataBase64, 'base64');
      if (asDownload) {
        if (recordType === 'question_paper') {
          await db.update(questionPapers).set({ downloadCount: record.downloadCount + 1 }).where(eq(questionPapers.id, id));
        } else {
          await db.update(vtuResources).set({ downloadCount: record.downloadCount + 1 }).where(eq(vtuResources.id, id));
        }
      }
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('Content-Disposition', `${asDownload ? 'attachment' : 'inline'}; filename="${finalName}"`);
      res.setHeader('Cache-Control', 'private, max-age=1800');
      res.send(buf);
      return;
    }

    // 2. Fetch ONLY the stored approved URL from DB (no arbitrary URL parameter — zero open proxy!)
    const targetUrl = record.pdfUrl || record.sourceUrl;
    const safeUrl = validateSafePublicUrl(targetUrl);
    if (!safeUrl) {
      res.status(400).json({ error: 'Stored URL is not a valid public address.' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);
    let upstream: globalThis.Response;
    try {
      upstream = await fetch(safeUrl.toString(), {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': 'EduNexusAI-PdfViewer/1.0 (+https://vtu.ac.in/)',
          Accept: 'application/pdf,*/*;q=0.8',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    // Guard against redirect to private host
    const finalParsed = validateSafePublicUrl(upstream.url || safeUrl.toString());
    if (!finalParsed) {
      res.status(502).json({ error: 'Upstream redirect rejected for security.' });
      return;
    }

    if (!upstream.ok) {
      res.status(502).json({
        error: `Original source returned HTTP ${upstream.status}. Open the original source link directly.`,
      });
      return;
    }

    const cl = Number(upstream.headers.get('content-length') || 0);
    if (cl > MAX_PROXY_PDF_BYTES) {
      res.status(413).json({ error: 'PDF exceeds inline viewer limit (25 MB). Open the original source directly.' });
      return;
    }

    const arrayBuf = await upstream.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (buf.length > MAX_PROXY_PDF_BYTES) {
      res.status(413).json({ error: 'PDF exceeds inline viewer limit (25 MB). Open the original source directly.' });
      return;
    }

    const ct = (upstream.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('pdf') && !isPdfBuffer(buf)) {
      res.status(415).json({
        error: 'This source returned a webpage instead of a direct PDF file. Click "Open Original Source" to browse it.',
      });
      return;
    }

    if (asDownload) {
      if (recordType === 'question_paper') {
        await db.update(questionPapers).set({ downloadCount: record.downloadCount + 1 }).where(eq(questionPapers.id, id));
      } else {
        await db.update(vtuResources).set({ downloadCount: record.downloadCount + 1 }).where(eq(vtuResources.id, id));
      }
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Content-Disposition', `${asDownload ? 'attachment' : 'inline'}; filename="${finalName}"`);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buf);
  } catch (err) {
    console.error('VTU PDF proxy error:', err);
    res.status(502).json({
      error: 'Unable to fetch the PDF from the source server right now. Try "Open Original Source".',
    });
  }
});

// Download local admin-uploaded file (real PDF or text notes)
vtuRouter.get('/materials/:id/download', async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid resource ID.' });
    return;
  }
  try {
    const [item] = await db.select().from(vtuResources).where(eq(vtuResources.id, id)).limit(1);
    if (!item) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    if (item.fileDataBase64) {
      const buf = Buffer.from(item.fileDataBase64, 'base64');
      await db.update(vtuResources).set({ downloadCount: item.downloadCount + 1 }).where(eq(vtuResources.id, id));
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName(item.fileName || `${item.title}.pdf`)}"`);
      res.send(buf);
      return;
    }
    if (!item.localContent) {
      res.status(404).json({ error: 'No locally hosted file exists for this entry. Use the original source link.' });
      return;
    }
    await db
      .update(vtuResources)
      .set({ downloadCount: item.downloadCount + 1 })
      .where(eq(vtuResources.id, id));
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName(item.fileName || item.title, 'vtu-notes.txt')}"`);
    res.send(item.localContent);
  } catch (err) {
    console.error('VTU local download error:', err);
    res.status(500).json({ error: 'Failed to download document.' });
  }
});

// Track access/download analytics
vtuRouter.post('/track-download', async (req: Request, res: Response) => {
  const parsed = z
    .object({
      resourceType: z.enum(['material', 'question_paper']),
      resourceId: z.number().int().positive(),
      title: z.string().trim().max(200).default(''),
      subjectCode: z.string().trim().max(40).default(''),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid tracking payload.' });
    return;
  }
  try {
    if (parsed.data.resourceType === 'question_paper') {
      const [row] = await db.select().from(questionPapers).where(eq(questionPapers.id, parsed.data.resourceId)).limit(1);
      if (row) {
        await db.update(questionPapers).set({ downloadCount: row.downloadCount + 1 }).where(eq(questionPapers.id, row.id));
      }
    } else {
      const [row] = await db.select().from(vtuResources).where(eq(vtuResources.id, parsed.data.resourceId)).limit(1);
      if (row) {
        await db.update(vtuResources).set({ downloadCount: row.downloadCount + 1 }).where(eq(vtuResources.id, row.id));
      }
    }
    await db.insert(downloadHistory).values({
      resourceType: parsed.data.resourceType,
      resourceId: parsed.data.resourceId,
      title: parsed.data.title,
      subjectCode: parsed.data.subjectCode,
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Track download error:', err);
    res.status(500).json({ error: 'Could not log download.' });
  }
});

// Authenticated bookmarks
vtuRouter.get('/bookmarks', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(userBookmarks)
      .where(eq(userBookmarks.userId, req.dbUser!.id))
      .orderBy(desc(userBookmarks.createdAt));
    res.json({ bookmarks: rows });
  } catch (err) {
    console.error('Bookmarks load error:', err);
    res.status(500).json({ error: 'Unable to load bookmarks.' });
  }
});

vtuRouter.post('/bookmarks', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = z
    .object({
      resourceType: z.enum(['material', 'question_paper']),
      resourceId: z.number().int().positive(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bookmark payload.' });
    return;
  }
  try {
    const existing = await db
      .select()
      .from(userBookmarks)
      .where(
        and(
          eq(userBookmarks.userId, req.dbUser!.id),
          eq(userBookmarks.resourceType, parsed.data.resourceType),
          eq(userBookmarks.resourceId, parsed.data.resourceId),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      await db.delete(userBookmarks).where(eq(userBookmarks.id, existing[0].id));
      res.json({ bookmarked: false });
      return;
    }

    await db.insert(userBookmarks).values({
      userId: req.dbUser!.id,
      resourceType: parsed.data.resourceType,
      resourceId: parsed.data.resourceId,
    });
    res.status(201).json({ bookmarked: true });
  } catch (err) {
    console.error('Bookmark toggle error:', err);
    res.status(500).json({ error: 'Unable to update bookmark.' });
  }
});

// Report broken link
vtuRouter.post('/report-broken', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = z
    .object({
      resourceType: z.enum(['material', 'question_paper']),
      resourceId: z.number().int().positive(),
      reason: z.string().trim().min(4).max(400),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please describe the broken link issue.' });
    return;
  }
  try {
    await db.insert(brokenLinkReports).values({
      resourceType: parsed.data.resourceType,
      resourceId: parsed.data.resourceId,
      reportedByUserId: req.dbUser!.id,
      reason: parsed.data.reason,
      status: 'open',
    });
    if (parsed.data.resourceType === 'question_paper') {
      const [row] = await db.select().from(questionPapers).where(eq(questionPapers.id, parsed.data.resourceId)).limit(1);
      if (row) {
        await db.update(questionPapers).set({ brokenReportCount: row.brokenReportCount + 1 }).where(eq(questionPapers.id, row.id));
      }
    } else {
      const [row] = await db.select().from(vtuResources).where(eq(vtuResources.id, parsed.data.resourceId)).limit(1);
      if (row) {
        await db.update(vtuResources).set({ brokenReportCount: row.brokenReportCount + 1 }).where(eq(vtuResources.id, row.id));
      }
    }
    res.status(201).json({ ok: true, message: 'Broken link report submitted for admin review.' });
  } catch (err) {
    console.error('Report broken link error:', err);
    res.status(500).json({ error: 'Could not submit report.' });
  }
});

// ========================
// ADMIN RESOURCE MANAGEMENT
// ========================

vtuRouter.get('/admin/overview', requireAuth, requireRole('admin'), async (_req: AuthRequest, res: Response) => {
  try {
    await ensureVtuSeedData();
    const [
      pendingMats,
      pendingPapers,
      allMats,
      allPapers,
      sources,
      verifications,
      reports,
      runs,
      syncLogs,
      [bmCount],
      [matTotalRow],
      [paperTotalRow],
      [matBrokenRow],
      [paperBrokenRow],
      [syllTotalRow],
      [labTotalRow],
      [syncAggRow],
    ] = await Promise.all([
      db
        .select({
          id: vtuResources.id,
          title: vtuResources.title,
          resourceKind: vtuResources.resourceKind,
          materialCategory: vtuResources.materialCategory,
          subjectCode: vtuResources.subjectCode,
          sourceName: vtuResources.sourceName,
          sourceUrl: vtuResources.sourceUrl,
          isOfficial: vtuResources.isOfficial,
          isDirectPdf: vtuResources.isDirectPdf,
          verificationStatus: vtuResources.verificationStatus,
          createdAt: vtuResources.createdAt,
        })
        .from(vtuResources)
        .where(eq(vtuResources.approvalStatus, 'pending'))
        .orderBy(desc(vtuResources.createdAt))
        .limit(150),
      db
        .select({
          id: questionPapers.id,
          title: questionPapers.title,
          examType: questionPapers.examType,
          subjectCode: questionPapers.subjectCode,
          academicYear: questionPapers.academicYear,
          sourceName: questionPapers.sourceName,
          sourceUrl: questionPapers.sourceUrl,
          isOfficial: questionPapers.isOfficial,
          isDirectPdf: questionPapers.isDirectPdf,
          verificationStatus: questionPapers.verificationStatus,
          createdAt: questionPapers.createdAt,
        })
        .from(questionPapers)
        .where(eq(questionPapers.approvalStatus, 'pending'))
        .orderBy(desc(questionPapers.createdAt))
        .limit(150),
      db
        .select({
          id: vtuResources.id,
          title: vtuResources.title,
          resourceKind: vtuResources.resourceKind,
          materialCategory: vtuResources.materialCategory,
          subjectCode: vtuResources.subjectCode,
          semesterNumber: vtuResources.semesterNumber,
          isDirectPdf: vtuResources.isDirectPdf,
          approvalStatus: vtuResources.approvalStatus,
          verificationStatus: vtuResources.verificationStatus,
          sourceName: vtuResources.sourceName,
          sourceUrl: vtuResources.sourceUrl,
        })
        .from(vtuResources)
        .orderBy(desc(vtuResources.createdAt))
        .limit(100),
      db
        .select({
          id: questionPapers.id,
          title: questionPapers.title,
          examType: questionPapers.examType,
          subjectCode: questionPapers.subjectCode,
          academicYear: questionPapers.academicYear,
          isDirectPdf: questionPapers.isDirectPdf,
          approvalStatus: questionPapers.approvalStatus,
          verificationStatus: questionPapers.verificationStatus,
          sourceName: questionPapers.sourceName,
          sourceUrl: questionPapers.sourceUrl,
        })
        .from(questionPapers)
        .orderBy(desc(questionPapers.createdAt))
        .limit(100),
      db.select().from(materialSources).orderBy(materialSources.sourceType, materialSources.name),
      db.select().from(resourceVerifications).orderBy(desc(resourceVerifications.checkedAt)).limit(40),
      db.select().from(brokenLinkReports).orderBy(desc(brokenLinkReports.createdAt)).limit(30),
      db.select().from(discoveryRuns).orderBy(desc(discoveryRuns.createdAt)).limit(15),
      db.select().from(resourceSyncLogs).orderBy(desc(resourceSyncLogs.startedAt)).limit(50),
      db.select({ value: count() }).from(userBookmarks),
      db.select({ value: count() }).from(vtuResources),
      db.select({ value: count() }).from(questionPapers),
      db.select({ value: count() }).from(vtuResources).where(eq(vtuResources.verificationStatus, 'broken')),
      db.select({ value: count() }).from(questionPapers).where(eq(questionPapers.verificationStatus, 'broken')),
      db.select({ value: count() }).from(syllabusDocuments),
      db.select({ value: count() }).from(labMaterials),
      db
        .select({
          discoveredSum: sql<number>`coalesce(sum(${resourceSyncLogs.discoveredCount}), 0)::int`,
          duplicateSum: sql<number>`coalesce(sum(${resourceSyncLogs.duplicateCount}), 0)::int`,
        })
        .from(resourceSyncLogs),
    ]);

    const materialsTotal = matTotalRow?.value ?? 0;
    const questionPapersTotal = paperTotalRow?.value ?? 0;
    const brokenLinks = (matBrokenRow?.value ?? 0) + (paperBrokenRow?.value ?? 0);
    const awaitingApproval = pendingMats.length + pendingPapers.length;
    const importErrors = syncLogs.filter((l) => Boolean(l.errorMessage));

    res.json({
      stats: {
        sourcesConfigured: sources.length,
        resourcesDiscovered: Math.max(syncAggRow?.discoveredSum ?? 0, materialsTotal + questionPapersTotal),
        resourcesImported: materialsTotal + questionPapersTotal,
        awaitingApproval,
        brokenLinks,
        duplicateResources: syncAggRow?.duplicateSum ?? 0,
        materialsTotal,
        questionPapersTotal,
        syllabusDocsTotal: syllTotalRow?.value ?? 0,
        labMaterialsTotal: labTotalRow?.value ?? 0,
        pendingReview: awaitingApproval,
        openReports: reports.filter((r) => r.status === 'open').length,
        bookmarksTotal: bmCount.value,
      },
      pending: [
        ...pendingMats.map((m) => ({ ...m, recordType: 'material' as const })),
        ...pendingPapers.map((p) => ({
          ...p,
          recordType: 'question_paper' as const,
          resourceKind: 'question_paper',
          materialCategory: p.examType,
        })),
      ],
      materials: allMats,
      questionPapers: allPapers,
      sources,
      verifications,
      reports,
      runs,
      syncLogs,
      importErrors,
    });
  } catch (err) {
    console.error('VTU admin overview error:', err);
    res.status(500).json({ error: 'Unable to load VTU admin management data.' });
  }
});

// Trigger real robots.txt-respecting discovery & sync across all configured sources
vtuRouter.post('/admin/discover', requireAuth, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  try {
    await ensureVtuSeedData();
    const result = await runVtuDiscovery(req.dbUser!.id);
    res.json(result);
  } catch (err) {
    console.error('VTU discovery run error:', err);
    res.status(500).json({ error: 'Discovery run failed. Please inspect source status.' });
  }
});

vtuRouter.post('/admin/sync-all', requireAuth, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  try {
    await ensureVtuSeedData();
    const result = await runVtuDiscovery(req.dbUser!.id);
    res.json(result);
  } catch (err) {
    console.error('VTU sync-all error:', err);
    res.status(500).json({ error: 'Sync across all sources failed.' });
  }
});

// Sync a single configured source and log exact result
vtuRouter.post('/admin/sources/:id/sync', requireAuth, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  const sourceId = Number(req.params.id);
  if (!Number.isInteger(sourceId) || sourceId <= 0) {
    res.status(400).json({ error: 'Invalid source ID.' });
    return;
  }
  try {
    await ensureVtuSeedData();
    const result = await syncSingleSource(sourceId, req.dbUser!.id);
    res.json({ result });
  } catch (err) {
    console.error('VTU single source sync error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Single source sync failed.' });
  }
});

// View sync history & import errors
vtuRouter.get('/admin/sync-logs', requireAuth, requireRole('admin'), async (_req: AuthRequest, res: Response) => {
  try {
    const logs = await db
      .select()
      .from(resourceSyncLogs)
      .orderBy(desc(resourceSyncLogs.startedAt))
      .limit(100);
    res.json({
      logs,
      errors: logs.filter((l) => Boolean(l.errorMessage)),
    });
  } catch (err) {
    console.error('VTU sync logs error:', err);
    res.status(500).json({ error: 'Unable to fetch sync history.' });
  }
});

// Bulk approve pending reachable resources
vtuRouter.post('/admin/pending/bulk-approve', requireAuth, requireRole('admin'), async (_req: AuthRequest, res: Response) => {
  try {
    const [mats, papers] = await Promise.all([
      db
        .update(vtuResources)
        .set({ approvalStatus: 'approved', updatedAt: new Date() })
        .where(and(eq(vtuResources.approvalStatus, 'pending'), or(eq(vtuResources.verificationStatus, 'verified'), eq(vtuResources.verificationStatus, 'pending'))))
        .returning({ id: vtuResources.id, sourceUrl: vtuResources.sourceUrl }),
      db
        .update(questionPapers)
        .set({ approvalStatus: 'approved', updatedAt: new Date() })
        .where(and(eq(questionPapers.approvalStatus, 'pending'), or(eq(questionPapers.verificationStatus, 'verified'), eq(questionPapers.verificationStatus, 'pending'))))
        .returning({ id: questionPapers.id }),
    ]);

    for (const m of mats) {
      await db.update(syllabusDocuments).set({ approvalStatus: 'approved', updatedAt: new Date() }).where(eq(syllabusDocuments.sourceUrl, m.sourceUrl));
      await db.update(labMaterials).set({ approvalStatus: 'approved', updatedAt: new Date() }).where(eq(labMaterials.sourceUrl, m.sourceUrl));
    }

    res.json({ approvedMaterials: mats.length, approvedPapers: papers.length });
  } catch (err) {
    console.error('Bulk approve error:', err);
    res.status(500).json({ error: 'Could not bulk approve pending resources.' });
  }
});

// Admin-triggered link recheck
vtuRouter.post('/admin/recheck-links', requireAuth, requireRole('admin'), async (_req: AuthRequest, res: Response) => {
  try {
    const result = await recheckStoredLinks('admin');
    res.json(result);
  } catch (err) {
    console.error('VTU link recheck error:', err);
    res.status(500).json({ error: 'Link verification check failed.' });
  }
});

// Upload REAL PDF file (stored safely in PostgreSQL, validated by %PDF- magic bytes)
const uploadPdfSchema = z.object({
  title: z.string().trim().min(3).max(180),
  resourceKind: z.enum(['notes', 'question_paper', 'syllabus', 'question_bank', 'lab', 'assignments', 'additional']),
  materialCategory: z.string().trim().min(2).max(60),
  branchId: z.number().int().positive().nullable().optional(),
  schemeId: z.number().int().positive().nullable().optional(),
  semesterNumber: z.number().int().min(0).max(8).default(0),
  subjectCode: z.string().trim().max(24).default(''),
  subjectName: z.string().trim().max(120).default(''),
  moduleNumber: z.number().int().min(0).max(5).default(0),
  academicYear: z.string().trim().max(30).default('2024-25'),
  examType: z.string().trim().max(40).default(''),
  fileName: z.string().trim().min(4).max(120),
  pdfBase64: z.string().min(20),
  description: z.string().trim().max(1000).default(''),
  approveImmediately: z.boolean().default(true),
});

vtuRouter.post('/admin/upload-pdf', requireAuth, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  const parsed = uploadPdfSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required fields and choose a valid PDF file.' });
    return;
  }

  const rawBase64 = parsed.data.pdfBase64.replace(/^data:application\/pdf;base64,/i, '').trim();
  const buf = Buffer.from(rawBase64, 'base64');

  if (buf.length === 0 || buf.length > MAX_UPLOAD_PDF_BYTES) {
    res.status(413).json({ error: 'PDF file must be non-empty and under 8 MB.' });
    return;
  }
  if (!isPdfBuffer(buf)) {
    res.status(400).json({ error: 'Uploaded file is not a valid PDF document (%PDF- header missing).' });
    return;
  }

  const cleanedName = safeFileName(parsed.data.fileName, 'uploaded-vtu.pdf');
  const finalName = cleanedName.toLowerCase().endsWith('.pdf') ? cleanedName : `${cleanedName}.pdf`;
  const hash = computeResourceHash(
    `local-upload://${Date.now()}-${finalName}-${buf.length}`,
    `${parsed.data.resourceKind}-${parsed.data.subjectCode}`,
  );
  const approvalStatus = parsed.data.approveImmediately ? 'approved' : 'pending';

  try {
    const [defaultUni] = await db.select().from(universities).limit(1);
    const matchedSubjects = parsed.data.subjectCode
      ? await db.select().from(subjects).where(eq(subjects.code, parsed.data.subjectCode.toUpperCase())).limit(1)
      : [];
    const matchedSubj = matchedSubjects[0] ?? null;

    if (parsed.data.resourceKind === 'question_paper') {
      const [inserted] = await db
        .insert(questionPapers)
        .values({
          title: parsed.data.title,
          universityId: defaultUni?.id ?? null,
          branchId: parsed.data.branchId ?? matchedSubj?.branchId ?? null,
          schemeId: parsed.data.schemeId ?? matchedSubj?.schemeId ?? null,
          semesterNumber: parsed.data.semesterNumber || matchedSubj?.semesterNumber || 0,
          subjectId: matchedSubj?.id ?? null,
          subjectCode: parsed.data.subjectCode.toUpperCase(),
          subjectName: parsed.data.subjectName || matchedSubj?.name || '',
          academicYear: parsed.data.academicYear || '2025',
          examType: parsed.data.examType || parsed.data.materialCategory || 'SEE',
          paperSet: 'Uploaded PDF',
          pdfUrl: '',
          sourceUrl: 'local://admin-upload',
          sourceName: `EduNexus Admin Upload (${req.dbUser?.fullName || 'Admin'})`,
          isOfficial: false,
          isDirectPdf: true,
          verificationStatus: 'verified',
          approvalStatus,
          fileName: finalName,
          mimeType: 'application/pdf',
          fileSizeBytes: buf.length,
          fileDataBase64: rawBase64,
          description: parsed.data.description,
          contentHash: hash,
          lastCheckedAt: new Date(),
        })
        .returning({ id: questionPapers.id, title: questionPapers.title, approvalStatus: questionPapers.approvalStatus });

      res.status(201).json({ resource: inserted, recordType: 'question_paper' });
      return;
    }

    const [inserted] = await db
      .insert(vtuResources)
      .values({
        title: parsed.data.title,
        resourceKind: parsed.data.resourceKind,
        materialCategory: parsed.data.materialCategory,
        universityId: defaultUni?.id ?? null,
        branchId: parsed.data.branchId ?? matchedSubj?.branchId ?? null,
        schemeId: parsed.data.schemeId ?? matchedSubj?.schemeId ?? null,
        semesterNumber: parsed.data.semesterNumber || matchedSubj?.semesterNumber || 0,
        subjectId: matchedSubj?.id ?? null,
        subjectCode: parsed.data.subjectCode.toUpperCase(),
        subjectName: parsed.data.subjectName || matchedSubj?.name || '',
        moduleNumber: parsed.data.moduleNumber,
        academicYear: parsed.data.academicYear || '2024-25',
        examType: parsed.data.examType,
        pdfUrl: '',
        sourceUrl: 'local://admin-upload',
        sourceName: `EduNexus Admin Upload (${req.dbUser?.fullName || 'Admin'})`,
        isOfficial: false,
        isDirectPdf: true,
        verificationStatus: 'verified',
        approvalStatus,
        fileName: finalName,
        mimeType: 'application/pdf',
        fileSizeBytes: buf.length,
        fileDataBase64: rawBase64,
        description: parsed.data.description,
        contentHash: hash,
        lastCheckedAt: new Date(),
        createdByUserId: req.dbUser!.id,
      })
      .returning({ id: vtuResources.id, title: vtuResources.title, approvalStatus: vtuResources.approvalStatus });

    res.status(201).json({ resource: inserted, recordType: 'material' });
  } catch (err) {
    console.error('Admin PDF upload error:', err);
    res.status(500).json({ error: 'Failed to store uploaded PDF document.' });
  }
});

// Approve / Reject pending resource
const approvalSchema = z.object({
  resourceType: z.enum(['material', 'question_paper']),
  status: z.enum(['approved', 'rejected', 'pending']),
});

vtuRouter.patch('/admin/resources/:id/approval', requireAuth, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);
  const parsed = approvalSchema.safeParse(req.body);
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
    res.status(400).json({ error: 'Invalid approval request.' });
    return;
  }
  try {
    if (parsed.data.resourceType === 'question_paper') {
      await db.update(questionPapers).set({ approvalStatus: parsed.data.status, updatedAt: new Date() }).where(eq(questionPapers.id, id));
    } else {
      await db.update(vtuResources).set({ approvalStatus: parsed.data.status, updatedAt: new Date() }).where(eq(vtuResources.id, id));
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Approval update error:', err);
    res.status(500).json({ error: 'Could not update approval status.' });
  }
});

// Add external verified resource URL
const addResourceSchema = z.object({
  title: z.string().trim().min(3).max(180),
  resourceKind: z.enum(['notes', 'question_paper', 'syllabus', 'question_bank', 'lab', 'assignments', 'additional']),
  materialCategory: z.string().trim().min(2).max(60),
  branchId: z.number().int().positive().nullable().optional(),
  schemeId: z.number().int().positive().nullable().optional(),
  semesterNumber: z.number().int().min(0).max(8).default(0),
  subjectCode: z.string().trim().max(24).default(''),
  subjectName: z.string().trim().max(120).default(''),
  moduleNumber: z.number().int().min(0).max(5).default(0),
  academicYear: z.string().trim().max(30).default(''),
  examType: z.string().trim().max(40).default(''),
  sourceUrl: z.string().trim().min(8).max(600),
  sourceName: z.string().trim().min(2).max(120),
  isOfficial: z.boolean().default(false),
  description: z.string().trim().max(1000).default(''),
  approveImmediately: z.boolean().default(false),
});

vtuRouter.post('/admin/resources', requireAuth, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  const parsed = addResourceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required resource fields.' });
    return;
  }
  const safe = validateSafePublicUrl(parsed.data.sourceUrl);
  if (!safe) {
    res.status(400).json({ error: 'Source URL must be a valid public http:// or https:// address.' });
    return;
  }

  const actuallyOfficial =
    parsed.data.isOfficial &&
    (safe.hostname === 'vtu.ac.in' || safe.hostname.endsWith('.vtu.ac.in'));

  try {
    const check = await verifyResourceUrl(safe.toString());
    const hash = computeResourceHash(safe.toString(), `${parsed.data.resourceKind}-${parsed.data.subjectCode}`);
    const approvalStatus = parsed.data.approveImmediately ? 'approved' : 'pending';
    const verificationStatus = check.isReachable ? 'verified' : 'broken';
    const [defaultUni] = await db.select().from(universities).limit(1);
    const matchedSubjects = parsed.data.subjectCode
      ? await db.select().from(subjects).where(eq(subjects.code, parsed.data.subjectCode.toUpperCase())).limit(1)
      : [];
    const matchedSubj = matchedSubjects[0] ?? null;

    if (parsed.data.resourceKind === 'question_paper') {
      const existing = await db
        .select({ id: questionPapers.id })
        .from(questionPapers)
        .where(or(eq(questionPapers.contentHash, hash), eq(questionPapers.sourceUrl, safe.toString())))
        .limit(1);
      if (existing.length > 0) {
        res.status(409).json({ error: 'Duplicate question paper URL already exists in database.' });
        return;
      }
      const [inserted] = await db
        .insert(questionPapers)
        .values({
          title: parsed.data.title,
          universityId: defaultUni?.id ?? null,
          branchId: parsed.data.branchId ?? matchedSubj?.branchId ?? null,
          schemeId: parsed.data.schemeId ?? matchedSubj?.schemeId ?? null,
          semesterNumber: parsed.data.semesterNumber || matchedSubj?.semesterNumber || 0,
          subjectId: matchedSubj?.id ?? null,
          subjectCode: parsed.data.subjectCode.toUpperCase(),
          subjectName: parsed.data.subjectName || matchedSubj?.name || '',
          academicYear: parsed.data.academicYear,
          examType: parsed.data.examType || 'Model Paper',
          pdfUrl: check.isPdf ? safe.toString() : '',
          sourceUrl: safe.toString(),
          sourceName: parsed.data.sourceName,
          isOfficial: actuallyOfficial,
          isDirectPdf: check.isPdf,
          mimeType: check.isPdf ? 'application/pdf' : '',
          fileName: check.isPdf ? safeFileName(safe.pathname.split('/').pop() || 'paper.pdf') : '',
          verificationStatus,
          approvalStatus,
          description: parsed.data.description,
          contentHash: hash,
          lastCheckedAt: new Date(),
        })
        .returning();

      res.status(201).json({ resource: inserted, verification: check });
      return;
    }

    const existing = await db
      .select({ id: vtuResources.id })
      .from(vtuResources)
      .where(or(eq(vtuResources.contentHash, hash), eq(vtuResources.sourceUrl, safe.toString())))
      .limit(1);
    if (existing.length > 0) {
      res.status(409).json({ error: 'Duplicate resource URL already exists in database.' });
      return;
    }

    const [inserted] = await db
      .insert(vtuResources)
      .values({
        title: parsed.data.title,
        resourceKind: parsed.data.resourceKind,
        materialCategory: parsed.data.materialCategory,
        universityId: defaultUni?.id ?? null,
        branchId: parsed.data.branchId ?? matchedSubj?.branchId ?? null,
        schemeId: parsed.data.schemeId ?? matchedSubj?.schemeId ?? null,
        semesterNumber: parsed.data.semesterNumber || matchedSubj?.semesterNumber || 0,
        subjectId: matchedSubj?.id ?? null,
        subjectCode: parsed.data.subjectCode.toUpperCase(),
        subjectName: parsed.data.subjectName || matchedSubj?.name || '',
        moduleNumber: parsed.data.moduleNumber,
        academicYear: parsed.data.academicYear,
        examType: parsed.data.examType,
        pdfUrl: check.isPdf ? safe.toString() : '',
        sourceUrl: safe.toString(),
        sourceName: parsed.data.sourceName,
        isOfficial: actuallyOfficial,
        isDirectPdf: check.isPdf,
        mimeType: check.isPdf ? 'application/pdf' : '',
        fileName: check.isPdf ? safeFileName(safe.pathname.split('/').pop() || 'document.pdf') : '',
        verificationStatus,
        approvalStatus,
        description: parsed.data.description,
        contentHash: hash,
        lastCheckedAt: new Date(),
        createdByUserId: req.dbUser!.id,
      })
      .returning();

    res.status(201).json({ resource: inserted, verification: check });
  } catch (err) {
    console.error('Admin add VTU resource error:', err);
    res.status(500).json({ error: 'Could not add VTU resource.' });
  }
});

// Delete resource
vtuRouter.delete('/admin/resources/:type/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);
  const type = req.params.type;
  if (!Number.isInteger(id) || id <= 0 || (type !== 'material' && type !== 'question_paper')) {
    res.status(400).json({ error: 'Invalid delete target.' });
    return;
  }
  try {
    if (type === 'question_paper') {
      await db.delete(questionPapers).where(eq(questionPapers.id, id));
    } else {
      await db.delete(vtuResources).where(eq(vtuResources.id, id));
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete VTU resource error:', err);
    res.status(500).json({ error: 'Failed to remove resource.' });
  }
});

vtuRouter.patch('/admin/reports/:id/resolve', requireAuth, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid report ID.' });
    return;
  }
  try {
    await db.update(brokenLinkReports).set({ status: 'resolved' }).where(eq(brokenLinkReports.id, id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Resolve report error:', err);
    res.status(500).json({ error: 'Could not resolve report.' });
  }
});
