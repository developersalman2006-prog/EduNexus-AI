import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  activityLogs,
  announcements,
  aptitudeAttempts,
  aptitudeQuestions,
  chatMessages,
  chatThreads,
  contactMessages,
  courses,
  departments,
  internshipApplications,
  internships,
  mockInterviews,
  resumes,
  roadmapProgress,
  studyMaterials,
  users,
} from './src/db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import {
  evaluateInterviewAnswer,
  generateAcademicReply,
  generateInterviewQuestion,
  reviewResumeAts,
} from './src/server/gemini.ts';
import { ensureSeedData, logUserActivity } from './src/server/seed.ts';
import { vtuRouter } from './src/server/vtuRoutes.ts';
import { ecosystemRouter } from './src/server/ecosystemRoutes.ts';
import { LEARNING_ROADMAPS } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '14mb' }));

function safeJsonParse<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'material.txt';
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  const msg = error instanceof Error ? error.message : 'AI service request failed.';
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 502,
      message: 'Please verify your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'AI rate limit reached. Please wait a moment and try again.',
    };
  }
  if (msg.includes('not configured')) {
    return { status: 503, message: 'AI assistant key is not configured on the server.' };
  }
  return { status: 500, message: msg };
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'EduNexus AI' });
});

// VTU Study Material, Question Paper & Discovery Router
app.use('/api/vtu', vtuRouter);

// Advanced AI Learning Ecosystem Router
app.use('/api/ecosystem', ecosystemRouter);

// Public campus overview (non-PII counts + public announcements for landing/demo preview)
app.get('/api/public/overview', async (_req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const [[matC], [internC], [deptC], [courseC], publicAnn, publicDepts] = await Promise.all([
      db.select({ value: count() }).from(studyMaterials),
      db.select({ value: count() }).from(internships),
      db.select({ value: count() }).from(departments),
      db.select({ value: count() }).from(courses),
      db.select().from(announcements).orderBy(desc(announcements.pinned), desc(announcements.createdAt)).limit(4),
      db.select().from(departments).orderBy(departments.name),
    ]);
    res.json({
      stats: {
        materials: matC.value,
        internships: internC.value,
        departments: deptC.value,
        courses: courseC.value,
      },
      announcements: publicAnn,
      departments: publicDepts,
    });
  } catch (err) {
    console.error('Public overview error:', err);
    res.status(500).json({ error: 'Unable to load campus overview.' });
  }
});

// Public contact form
const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  role: z.enum(['Student', 'Faculty', 'Administrator', 'Recruiter']).default('Student'),
  message: z.string().trim().min(10).max(2000),
});

app.post('/api/contact', async (req: Request, res: Response) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all contact fields with a valid email address.' });
    return;
  }
  try {
    await db.insert(contactMessages).values(parsed.data);
    res.status(201).json({ ok: true, message: 'Thank you. Your inquiry has been recorded.' });
  } catch (err) {
    console.error('Contact form error:', err);
    res.status(500).json({ error: 'Could not save your message right now.' });
  }
});

// Public read-only resources for browse & demo preview
app.get('/api/materials', async (req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const dept = typeof req.query.department === 'string' ? req.query.department.trim() : '';
    const sem = typeof req.query.semester === 'string' ? Number(req.query.semester) : 0;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const rows = await db
      .select({
        id: studyMaterials.id,
        title: studyMaterials.title,
        description: studyMaterials.description,
        subject: studyMaterials.subject,
        department: studyMaterials.department,
        semester: studyMaterials.semester,
        fileType: studyMaterials.fileType,
        fileName: studyMaterials.fileName,
        uploadedByName: studyMaterials.uploadedByName,
        downloadCount: studyMaterials.downloadCount,
        isDemo: studyMaterials.isDemo,
        createdAt: studyMaterials.createdAt,
      })
      .from(studyMaterials)
      .orderBy(desc(studyMaterials.createdAt));

    const filtered = rows.filter((item) => {
      if (dept && dept !== 'All' && item.department !== dept) return false;
      if (sem > 0 && item.semester !== sem) return false;
      if (search) {
        const hay = `${item.title} ${item.subject} ${item.description} ${item.uploadedByName}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    res.json({ materials: filtered });
  } catch (err) {
    console.error('Materials fetch error:', err);
    res.status(500).json({ error: 'Failed to load study materials.' });
  }
});

app.get('/api/materials/:id/file', async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid material ID.' });
    return;
  }
  try {
    const rows = await db.select().from(studyMaterials).where(eq(studyMaterials.id, id)).limit(1);
    if (rows.length === 0) {
      res.status(404).json({ error: 'Study material not found.' });
      return;
    }
    const item = rows[0];
    await db
      .update(studyMaterials)
      .set({ downloadCount: sql`${studyMaterials.downloadCount} + 1` })
      .where(eq(studyMaterials.id, id));

    const fileName = sanitizeFileName(item.fileName);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(
      item.fileContent ||
        `${item.title}\nSubject: ${item.subject}\nDepartment: ${item.department}\nSemester: ${item.semester}\nUploaded by: ${item.uploadedByName}\n\n${item.description}\n`,
    );
  } catch (err) {
    console.error('Material download error:', err);
    res.status(500).json({ error: 'Unable to download file.' });
  }
});

app.get('/api/aptitude/questions', async (req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const rows = category && category !== 'All'
      ? await db.select().from(aptitudeQuestions).where(eq(aptitudeQuestions.category, category))
      : await db.select().from(aptitudeQuestions);

    res.json({
      questions: rows.map((q) => ({
        id: q.id,
        category: q.category,
        questionText: q.questionText,
        options: safeJsonParse<string[]>(q.optionsJson, []),
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        difficulty: q.difficulty,
      })),
    });
  } catch (err) {
    console.error('Aptitude questions error:', err);
    res.status(500).json({ error: 'Failed to load aptitude questions.' });
  }
});

app.get('/api/internships', async (_req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const rows = await db.select().from(internships).orderBy(desc(internships.createdAt));
    res.json({ internships: rows });
  } catch (err) {
    console.error('Internships fetch error:', err);
    res.status(500).json({ error: 'Failed to load internship listings.' });
  }
});

app.get('/api/announcements', async (_req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const rows = await db
      .select()
      .from(announcements)
      .orderBy(desc(announcements.pinned), desc(announcements.createdAt));
    res.json({ announcements: rows });
  } catch (err) {
    console.error('Announcements fetch error:', err);
    res.status(500).json({ error: 'Failed to load announcements.' });
  }
});

// ========================
// AUTHENTICATED ROUTES
// ========================

app.get('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
  res.json({ user: req.dbUser });
});

const updateMeSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  department: z.string().trim().min(2).max(100).optional(),
  semester: z.number().int().min(1).max(8).optional(),
  enrollmentId: z.string().trim().max(50).optional(),
  bio: z.string().trim().max(500).optional(),
  skills: z.string().trim().max(400).optional(),
  themePref: z.enum(['light', 'dark']).optional(),
});

app.patch('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = updateMeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile update fields.' });
    return;
  }
  try {
    const updated = await db
      .update(users)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(users.id, req.dbUser!.id))
      .returning();
    res.json({ user: updated[0] });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Could not update profile.' });
  }
});

// Student Dashboard Summary
app.get('/api/dashboard/summary', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeedData();
    const userId = req.dbUser!.id;

    const [
      attempts,
      interviews,
      apps,
      roadmapRows,
      activities,
      recentAnnouncements,
      upcomingInternships,
      [matCount],
    ] = await Promise.all([
      db.select().from(aptitudeAttempts).where(eq(aptitudeAttempts.userId, userId)).orderBy(desc(aptitudeAttempts.createdAt)),
      db.select().from(mockInterviews).where(eq(mockInterviews.userId, userId)).orderBy(desc(mockInterviews.createdAt)),
      db.select().from(internshipApplications).where(eq(internshipApplications.userId, userId)),
      db.select().from(roadmapProgress).where(and(eq(roadmapProgress.userId, userId), eq(roadmapProgress.completed, true))),
      db.select().from(activityLogs).where(eq(activityLogs.userId, userId)).orderBy(desc(activityLogs.createdAt)).limit(8),
      db.select().from(announcements).orderBy(desc(announcements.pinned), desc(announcements.createdAt)).limit(4),
      db.select().from(internships).orderBy(internships.deadline).limit(3),
      db.select({ value: count() }).from(studyMaterials),
    ]);

    const totalRoadmapSteps = LEARNING_ROADMAPS.reduce((acc, r) => acc + r.steps.length, 0);
    const avgAptitude =
      attempts.length > 0
        ? Math.round(attempts.reduce((s, a) => s + a.scorePercent, 0) / attempts.length)
        : 0;
    const avgInterview =
      interviews.length > 0
        ? Math.round(interviews.reduce((s, i) => s + i.overallScore, 0) / interviews.length)
        : 0;

    res.json({
      stats: {
        materialsAvailable: matCount.value,
        aptitudeAttempts: attempts.length,
        avgAptitudeScore: avgAptitude,
        mockInterviews: interviews.length,
        avgInterviewScore: avgInterview,
        trackedInternships: apps.length,
        roadmapCompletedSteps: roadmapRows.length,
        roadmapTotalSteps: totalRoadmapSteps,
      },
      recentActivities: activities,
      announcements: recentAnnouncements,
      upcomingInternships,
    });
  } catch (err) {
    console.error('Dashboard summary error:', err);
    res.status(500).json({ error: 'Unable to load dashboard summary.' });
  }
});

// Study Materials mutations (Faculty / Admin only)
const createMaterialSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(800).default(''),
  subject: z.string().trim().min(2).max(100),
  department: z.string().trim().min(2).max(100),
  semester: z.number().int().min(1).max(8),
  fileType: z.string().trim().min(2).max(30).default('NOTES'),
  fileName: z.string().trim().min(2).max(100).default('lecture-notes.txt'),
  fileContent: z.string().max(150000).default(''),
});

app.post(
  '/api/materials',
  requireAuth,
  requireRole('faculty', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const parsed = createMaterialSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide valid study material details.' });
      return;
    }
    try {
      const inserted = await db
        .insert(studyMaterials)
        .values({
          ...parsed.data,
          fileName: sanitizeFileName(parsed.data.fileName),
          uploadedByUserId: req.dbUser!.id,
          uploadedByName: req.dbUser!.fullName,
          isDemo: false,
        })
        .returning();
      await logUserActivity(req.dbUser!.id, 'material_upload', `Uploaded "${parsed.data.title}"`);
      res.status(201).json({ material: inserted[0] });
    } catch (err) {
      console.error('Create material error:', err);
      res.status(500).json({ error: 'Failed to publish study material.' });
    }
  },
);

app.delete(
  '/api/materials/:id',
  requireAuth,
  requireRole('faculty', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid material ID.' });
      return;
    }
    try {
      const rows = await db.select().from(studyMaterials).where(eq(studyMaterials.id, id)).limit(1);
      if (rows.length === 0) {
        res.status(404).json({ error: 'Material not found.' });
        return;
      }
      if (
        req.dbUser!.role !== 'admin' &&
        rows[0].uploadedByUserId !== null &&
        rows[0].uploadedByUserId !== req.dbUser!.id
      ) {
        res.status(403).json({ error: 'You can only remove materials you uploaded.' });
        return;
      }
      await db.delete(studyMaterials).where(eq(studyMaterials.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete material error:', err);
      res.status(500).json({ error: 'Failed to remove study material.' });
    }
  },
);

// Announcements mutations (Faculty / Admin only)
const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(5).max(2000),
  category: z.enum(['Academic', 'Placement', 'Event', 'General']).default('Academic'),
  targetRole: z.enum(['all', 'student', 'faculty']).default('all'),
  pinned: z.boolean().default(false),
});

app.post(
  '/api/announcements',
  requireAuth,
  requireRole('faculty', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const parsed = createAnnouncementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid title and announcement body.' });
      return;
    }
    try {
      const inserted = await db
        .insert(announcements)
        .values({
          ...parsed.data,
          authorUserId: req.dbUser!.id,
          authorName: req.dbUser!.fullName,
        })
        .returning();
      await logUserActivity(req.dbUser!.id, 'announcement', `Published "${parsed.data.title}"`);
      res.status(201).json({ announcement: inserted[0] });
    } catch (err) {
      console.error('Announcement create error:', err);
      res.status(500).json({ error: 'Failed to publish announcement.' });
    }
  },
);

app.delete(
  '/api/announcements/:id',
  requireAuth,
  requireRole('faculty', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid announcement ID.' });
      return;
    }
    try {
      await db.delete(announcements).where(eq(announcements.id, id));
      res.json({ ok: true });
    } catch (err) {
      console.error('Delete announcement error:', err);
      res.status(500).json({ error: 'Failed to delete announcement.' });
    }
  },
);

// ========================
// AI ASSISTANT (GEMINI)
// ========================

app.get('/api/ai/threads', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(chatThreads)
      .where(eq(chatThreads.userId, req.dbUser!.id))
      .orderBy(desc(chatThreads.updatedAt));
    res.json({ threads: rows });
  } catch (err) {
    console.error('List threads error:', err);
    res.status(500).json({ error: 'Unable to load chat history.' });
  }
});

app.get('/api/ai/threads/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid conversation ID.' });
    return;
  }
  try {
    const thread = await db
      .select()
      .from(chatThreads)
      .where(and(eq(chatThreads.id, id), eq(chatThreads.userId, req.dbUser!.id)))
      .limit(1);
    if (thread.length === 0) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const messages = await db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.threadId, id))
      .orderBy(chatMessages.createdAt);
    res.json({ thread: thread[0], messages });
  } catch (err) {
    console.error('Load thread error:', err);
    res.status(500).json({ error: 'Unable to load messages.' });
  }
});

app.delete('/api/ai/threads/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid conversation ID.' });
    return;
  }
  try {
    await db
      .delete(chatThreads)
      .where(and(eq(chatThreads.id, id), eq(chatThreads.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete thread error:', err);
    res.status(500).json({ error: 'Unable to delete conversation.' });
  }
});

const aiChatSchema = z.object({
  threadId: z.number().int().positive().nullable().optional(),
  subject: z.string().trim().min(1).max(80).default('General'),
  message: z.string().trim().min(1).max(4000),
});

app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = aiChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid question.' });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    let threadId = parsed.data.threadId ?? null;
    let history: Array<{ role: string; content: string }> = [];

    if (threadId) {
      const existing = await db
        .select()
        .from(chatThreads)
        .where(and(eq(chatThreads.id, threadId), eq(chatThreads.userId, userId)))
        .limit(1);
      if (existing.length === 0) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }
      history = await db
        .select({ role: chatMessages.role, content: chatMessages.content })
        .from(chatMessages)
        .where(eq(chatMessages.threadId, threadId))
        .orderBy(chatMessages.createdAt);
    } else {
      const created = await db
        .insert(chatThreads)
        .values({
          userId,
          subject: parsed.data.subject,
          title: parsed.data.message.slice(0, 56),
        })
        .returning();
      threadId = created[0].id;
    }

    const reply = await generateAcademicReply({
      history,
      userMessage: parsed.data.message,
      subject: parsed.data.subject,
    });

    await db.insert(chatMessages).values([
      { threadId, role: 'user', content: parsed.data.message },
      { threadId, role: 'assistant', content: reply },
    ]);
    await db
      .update(chatThreads)
      .set({ updatedAt: new Date() })
      .where(eq(chatThreads.id, threadId));

    await logUserActivity(userId, 'ai_chat', `Asked AI Assistant (${parsed.data.subject})`);

    res.json({ threadId, reply });
  } catch (err) {
    console.error('AI chat error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ========================
// APTITUDE ATTEMPTS
// ========================

const attemptSchema = z.object({
  category: z.string().trim().min(2).max(80),
  timeSpentSeconds: z.number().int().min(0).max(7200).default(0),
  answers: z.array(
    z.object({
      questionId: z.number().int().positive(),
      selectedIndex: z.number().int().min(-1).max(10),
    }),
  ).min(1),
});

app.post('/api/aptitude/attempts', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = attemptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quiz submission.' });
    return;
  }
  try {
    const allQs = await db.select().from(aptitudeQuestions);
    const qMap = new Map(allQs.map((q) => [q.id, q]));

    let correctCount = 0;
    const review = parsed.data.answers.map((ans) => {
      const q = qMap.get(ans.questionId);
      const isCorrect = q ? ans.selectedIndex === q.correctIndex : false;
      if (isCorrect) correctCount += 1;
      return {
        questionId: ans.questionId,
        selectedIndex: ans.selectedIndex,
        correctIndex: q?.correctIndex ?? -1,
        isCorrect,
      };
    });

    const total = parsed.data.answers.length;
    const scorePercent = Math.round((correctCount / total) * 100);

    const inserted = await db
      .insert(aptitudeAttempts)
      .values({
        userId: req.dbUser!.id,
        category: parsed.data.category,
        totalQuestions: total,
        correctAnswers: correctCount,
        scorePercent,
        timeSpentSeconds: parsed.data.timeSpentSeconds,
        answersJson: JSON.stringify(review),
      })
      .returning();

    await logUserActivity(
      req.dbUser!.id,
      'aptitude',
      `Completed ${parsed.data.category} quiz (${scorePercent}%)`,
    );

    res.status(201).json({ attempt: inserted[0], review });
  } catch (err) {
    console.error('Aptitude submit error:', err);
    res.status(500).json({ error: 'Could not save quiz attempt.' });
  }
});

app.get('/api/aptitude/attempts', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(aptitudeAttempts)
      .where(eq(aptitudeAttempts.userId, req.dbUser!.id))
      .orderBy(desc(aptitudeAttempts.createdAt))
      .limit(25);
    res.json({ attempts: rows });
  } catch (err) {
    console.error('Aptitude history error:', err);
    res.status(500).json({ error: 'Unable to load quiz history.' });
  }
});

// ========================
// MOCK INTERVIEWS (GEMINI)
// ========================

app.get('/api/interviews', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(mockInterviews)
      .where(eq(mockInterviews.userId, req.dbUser!.id))
      .orderBy(desc(mockInterviews.createdAt))
      .limit(20);
    res.json({
      interviews: rows.map((r) => ({
        id: r.id,
        track: r.track,
        roleFocus: r.roleFocus,
        question: r.question,
        userAnswer: r.userAnswer,
        overallScore: r.overallScore,
        feedback: safeJsonParse(r.feedbackJson, {
          overallScore: r.overallScore,
          summary: '',
          strengths: [],
          improvements: [],
          sampleStrongAnswer: '',
        }),
        createdAt: r.createdAt,
      })),
    });
  } catch (err) {
    console.error('Interviews load error:', err);
    res.status(500).json({ error: 'Unable to load interview history.' });
  }
});

const questionGenSchema = z.object({
  track: z.enum(['hr', 'technical']),
  roleFocus: z.string().trim().min(2).max(100),
  previousQuestions: z.array(z.string()).max(10).default([]),
});

app.post('/api/interviews/question', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = questionGenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid interview track or role.' });
    return;
  }
  try {
    const generated = await generateInterviewQuestion(parsed.data);
    res.json(generated);
  } catch (err) {
    console.error('Interview question error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

const evalInterviewSchema = z.object({
  track: z.enum(['hr', 'technical']),
  roleFocus: z.string().trim().min(2).max(100),
  question: z.string().trim().min(5).max(1000),
  userAnswer: z.string().trim().min(10).max(5000),
});

app.post('/api/interviews/evaluate', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = evalInterviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please write a complete answer (at least 10 characters).' });
    return;
  }
  try {
    const evaluation = await evaluateInterviewAnswer(parsed.data);
    const inserted = await db
      .insert(mockInterviews)
      .values({
        userId: req.dbUser!.id,
        track: parsed.data.track,
        roleFocus: parsed.data.roleFocus,
        question: parsed.data.question,
        userAnswer: parsed.data.userAnswer,
        feedbackJson: JSON.stringify(evaluation),
        overallScore: evaluation.overallScore,
      })
      .returning();

    await logUserActivity(
      req.dbUser!.id,
      'interview',
      `Completed ${parsed.data.track.toUpperCase()} mock interview (${evaluation.overallScore}/100)`,
    );

    res.status(201).json({
      interview: {
        ...inserted[0],
        feedback: evaluation,
      },
    });
  } catch (err) {
    console.error('Interview eval error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ========================
// INTERNSHIP TRACKER
// ========================

app.get('/api/internships/applications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(internshipApplications)
      .where(eq(internshipApplications.userId, req.dbUser!.id));
    res.json({ applications: rows });
  } catch (err) {
    console.error('Applications load error:', err);
    res.status(500).json({ error: 'Unable to load your tracked applications.' });
  }
});

const trackInternshipSchema = z.object({
  status: z.enum(['saved', 'planning', 'applied', 'interview', 'selected']),
  notes: z.string().trim().max(1000).default(''),
});

app.post('/api/internships/:id/track', requireAuth, async (req: AuthRequest, res: Response) => {
  const internshipId = Number(req.params.id);
  if (!Number.isInteger(internshipId) || internshipId <= 0) {
    res.status(400).json({ error: 'Invalid internship ID.' });
    return;
  }
  const parsed = trackInternshipSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid application status.' });
    return;
  }
  try {
    const target = await db.select().from(internships).where(eq(internships.id, internshipId)).limit(1);
    if (target.length === 0) {
      res.status(404).json({ error: 'Internship not found.' });
      return;
    }

    const upserted = await db
      .insert(internshipApplications)
      .values({
        userId: req.dbUser!.id,
        internshipId,
        status: parsed.data.status,
        notes: parsed.data.notes,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [internshipApplications.userId, internshipApplications.internshipId],
        set: {
          status: parsed.data.status,
          notes: parsed.data.notes,
          updatedAt: new Date(),
        },
      })
      .returning();

    await logUserActivity(
      req.dbUser!.id,
      'internship',
      `Marked ${target[0].company} as ${parsed.data.status}`,
    );

    res.json({ application: upserted[0] });
  } catch (err) {
    console.error('Track internship error:', err);
    res.status(500).json({ error: 'Could not update application status.' });
  }
});

app.delete('/api/internships/:id/track', requireAuth, async (req: AuthRequest, res: Response) => {
  const internshipId = Number(req.params.id);
  if (!Number.isInteger(internshipId) || internshipId <= 0) {
    res.status(400).json({ error: 'Invalid internship ID.' });
    return;
  }
  try {
    await db
      .delete(internshipApplications)
      .where(
        and(
          eq(internshipApplications.userId, req.dbUser!.id),
          eq(internshipApplications.internshipId, internshipId),
        ),
      );
    res.json({ ok: true });
  } catch (err) {
    console.error('Remove tracked internship error:', err);
    res.status(500).json({ error: 'Could not remove tracked application.' });
  }
});

const createInternshipSchema = z.object({
  company: z.string().trim().min(2).max(120),
  roleTitle: z.string().trim().min(2).max(140),
  location: z.string().trim().min(2).max(100),
  stipend: z.string().trim().max(60).default(''),
  workMode: z.enum(['Remote', 'Hybrid', 'On-site']).default('Hybrid'),
  deadline: z.string().trim().min(4).max(30),
  requiredSkills: z.string().trim().max(240).default(''),
  description: z.string().trim().min(10).max(1500),
  applyUrl: z.string().trim().max(400).default(''),
});

app.post('/api/internships', requireAuth, requireRole('admin', 'faculty'), async (req: AuthRequest, res: Response) => {
  const parsed = createInternshipSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required internship fields.' });
    return;
  }
  try {
    const safeUrl =
      parsed.data.applyUrl && /^https?:\/\//i.test(parsed.data.applyUrl)
        ? parsed.data.applyUrl
        : '';
    const inserted = await db
      .insert(internships)
      .values({ ...parsed.data, applyUrl: safeUrl, isDemo: false })
      .returning();
    res.status(201).json({ internship: inserted[0] });
  } catch (err) {
    console.error('Create internship error:', err);
    res.status(500).json({ error: 'Failed to create internship listing.' });
  }
});

// ========================
// RESUME BUILDER & ATS
// ========================

app.get('/api/resume', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(resumes)
      .where(eq(resumes.userId, req.dbUser!.id))
      .limit(1);

    if (rows.length === 0) {
      res.json({
        resume: {
          fullName: req.dbUser!.fullName,
          email: req.dbUser!.email,
          phone: '',
          location: '',
          headline: `${req.dbUser!.department} Undergraduate`,
          summary: '',
          education: [{ school: '', degree: `B.Tech in ${req.dbUser!.department}`, year: '', gpa: '' }],
          skills: req.dbUser!.skills
            ? req.dbUser!.skills.split(',').map((s) => s.trim()).filter(Boolean)
            : [],
          projects: [],
          experience: [],
          atsFeedback: null,
        },
      });
      return;
    }

    const r = rows[0];
    res.json({
      resume: {
        fullName: r.fullName,
        email: r.email,
        phone: r.phone,
        location: r.location,
        headline: r.headline,
        summary: r.summary,
        education: safeJsonParse(r.educationJson, []),
        skills: safeJsonParse(r.skillsJson, []),
        projects: safeJsonParse(r.projectsJson, []),
        experience: safeJsonParse(r.experienceJson, []),
        atsFeedback: safeJsonParse(r.atsFeedbackJson, null),
      },
    });
  } catch (err) {
    console.error('Resume load error:', err);
    res.status(500).json({ error: 'Could not load resume.' });
  }
});

const resumeSchema = z.object({
  fullName: z.string().trim().max(120),
  email: z.string().trim().max(160),
  phone: z.string().trim().max(40),
  location: z.string().trim().max(100),
  headline: z.string().trim().max(160),
  summary: z.string().trim().max(1200),
  education: z.array(
    z.object({
      school: z.string().max(160),
      degree: z.string().max(160),
      year: z.string().max(30),
      gpa: z.string().max(30),
    }),
  ).max(8),
  skills: z.array(z.string().max(60)).max(40),
  projects: z.array(
    z.object({
      name: z.string().max(140),
      stack: z.string().max(180),
      description: z.string().max(800),
    }),
  ).max(10),
  experience: z.array(
    z.object({
      role: z.string().max(120),
      company: z.string().max(120),
      duration: z.string().max(60),
      highlights: z.string().max(900),
    }),
  ).max(10),
});

app.put('/api/resume', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = resumeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid resume data.' });
    return;
  }
  try {
    const d = parsed.data;
    await db
      .insert(resumes)
      .values({
        userId: req.dbUser!.id,
        fullName: d.fullName,
        email: d.email,
        phone: d.phone,
        location: d.location,
        headline: d.headline,
        summary: d.summary,
        educationJson: JSON.stringify(d.education),
        skillsJson: JSON.stringify(d.skills),
        projectsJson: JSON.stringify(d.projects),
        experienceJson: JSON.stringify(d.experience),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: resumes.userId,
        set: {
          fullName: d.fullName,
          email: d.email,
          phone: d.phone,
          location: d.location,
          headline: d.headline,
          summary: d.summary,
          educationJson: JSON.stringify(d.education),
          skillsJson: JSON.stringify(d.skills),
          projectsJson: JSON.stringify(d.projects),
          experienceJson: JSON.stringify(d.experience),
          updatedAt: new Date(),
        },
      });
    await logUserActivity(req.dbUser!.id, 'resume', 'Saved resume draft');
    res.json({ ok: true });
  } catch (err) {
    console.error('Resume save error:', err);
    res.status(500).json({ error: 'Unable to save resume.' });
  }
});

app.post('/api/resume/ats-review', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = resumeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete your resume details before running ATS feedback.' });
    return;
  }
  try {
    const feedback = await reviewResumeAts(parsed.data);
    await db
      .insert(resumes)
      .values({
        userId: req.dbUser!.id,
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        phone: parsed.data.phone,
        location: parsed.data.location,
        headline: parsed.data.headline,
        summary: parsed.data.summary,
        educationJson: JSON.stringify(parsed.data.education),
        skillsJson: JSON.stringify(parsed.data.skills),
        projectsJson: JSON.stringify(parsed.data.projects),
        experienceJson: JSON.stringify(parsed.data.experience),
        atsFeedbackJson: JSON.stringify(feedback),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: resumes.userId,
        set: {
          atsFeedbackJson: JSON.stringify(feedback),
          updatedAt: new Date(),
        },
      });
    await logUserActivity(req.dbUser!.id, 'resume_ats', `Ran ATS review (${feedback.score}/100)`);
    res.json({ feedback });
  } catch (err) {
    console.error('ATS review error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ========================
// LEARNING ROADMAPS
// ========================

app.get('/api/roadmaps/progress', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(roadmapProgress)
      .where(and(eq(roadmapProgress.userId, req.dbUser!.id), eq(roadmapProgress.completed, true)));
    res.json({
      completedKeys: rows.map((r) => `${r.roadmapSlug}::${r.stepId}`),
    });
  } catch (err) {
    console.error('Roadmap load error:', err);
    res.status(500).json({ error: 'Unable to load roadmap progress.' });
  }
});

const toggleRoadmapSchema = z.object({
  roadmapSlug: z.string().trim().min(2).max(60),
  stepId: z.string().trim().min(2).max(40),
  completed: z.boolean(),
});

app.post('/api/roadmaps/progress', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = toggleRoadmapSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid roadmap step.' });
    return;
  }
  try {
    await db
      .insert(roadmapProgress)
      .values({
        userId: req.dbUser!.id,
        roadmapSlug: parsed.data.roadmapSlug,
        stepId: parsed.data.stepId,
        completed: parsed.data.completed,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [roadmapProgress.userId, roadmapProgress.roadmapSlug, roadmapProgress.stepId],
        set: { completed: parsed.data.completed, updatedAt: new Date() },
      });

    if (parsed.data.completed) {
      await logUserActivity(req.dbUser!.id, 'roadmap', `Completed step ${parsed.data.stepId} in ${parsed.data.roadmapSlug}`);
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Roadmap toggle error:', err);
    res.status(500).json({ error: 'Could not update roadmap progress.' });
  }
});

// ========================
// STUDENT ANALYTICS (REAL USER DATA)
// ========================

app.get('/api/analytics', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.dbUser!.id;
    const [attempts, interviews, apps, progress, activities] = await Promise.all([
      db.select().from(aptitudeAttempts).where(eq(aptitudeAttempts.userId, userId)).orderBy(aptitudeAttempts.createdAt),
      db.select().from(mockInterviews).where(eq(mockInterviews.userId, userId)).orderBy(mockInterviews.createdAt),
      db.select().from(internshipApplications).where(eq(internshipApplications.userId, userId)),
      db.select().from(roadmapProgress).where(and(eq(roadmapProgress.userId, userId), eq(roadmapProgress.completed, true))),
      db.select().from(activityLogs).where(eq(activityLogs.userId, userId)).orderBy(desc(activityLogs.createdAt)).limit(100),
    ]);

    const categoryTotals = new Map<string, { sum: number; count: number }>();
    for (const a of attempts) {
      const prev = categoryTotals.get(a.category) ?? { sum: 0, count: 0 };
      categoryTotals.set(a.category, { sum: prev.sum + a.scorePercent, count: prev.count + 1 });
    }
    const aptitudeByCategory = Array.from(categoryTotals.entries()).map(([category, v]) => ({
      category: category.replace(' Aptitude', '').replace(' Questions', ''),
      average: Math.round(v.sum / v.count),
      attempts: v.count,
    }));

    const roadmapStats = LEARNING_ROADMAPS.map((r) => {
      const done = progress.filter((p) => p.roadmapSlug === r.slug).length;
      return {
        name: r.title,
        completed: done,
        total: r.steps.length,
        percent: Math.round((done / r.steps.length) * 100),
      };
    });

    const funnelStages = ['saved', 'planning', 'applied', 'interview', 'selected'];
    const internshipFunnel = funnelStages.map((stage) => ({
      stage: stage.charAt(0).toUpperCase() + stage.slice(1),
      count: apps.filter((a) => a.status === stage).length,
    }));

    const dayBuckets = new Map<string, number>();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      dayBuckets.set(key, 0);
    }
    for (const act of activities) {
      const key = new Date(act.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      if (dayBuckets.has(key)) {
        dayBuckets.set(key, (dayBuckets.get(key) ?? 0) + 1);
      }
    }
    const activityTrend = Array.from(dayBuckets.entries()).map(([day, count]) => ({ day, count }));

    const interviewTrend = interviews.map((item, idx) => ({
      session: `#${idx + 1}`,
      score: item.overallScore,
      track: item.track.toUpperCase(),
    }));

    res.json({
      totals: {
        attempts: attempts.length,
        interviews: interviews.length,
        applications: apps.length,
        roadmapStepsCompleted: progress.length,
        totalActivities: activities.length,
      },
      aptitudeByCategory,
      roadmapStats,
      internshipFunnel,
      activityTrend,
      interviewTrend,
    });
  } catch (err) {
    console.error('Analytics error:', err);
    res.status(500).json({ error: 'Unable to compute analytics.' });
  }
});

// ========================
// FACULTY DASHBOARD
// ========================

app.get(
  '/api/faculty/overview',
  requireAuth,
  requireRole('faculty', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      await ensureSeedData();
      const [mats, anns, recentActivities, [studentCount]] = await Promise.all([
        db
          .select({
            id: studyMaterials.id,
            title: studyMaterials.title,
            subject: studyMaterials.subject,
            department: studyMaterials.department,
            semester: studyMaterials.semester,
            downloadCount: studyMaterials.downloadCount,
            uploadedByName: studyMaterials.uploadedByName,
            createdAt: studyMaterials.createdAt,
          })
          .from(studyMaterials)
          .orderBy(desc(studyMaterials.createdAt)),
        db.select().from(announcements).orderBy(desc(announcements.createdAt)).limit(10),
        db
          .select({
            id: activityLogs.id,
            actionType: activityLogs.actionType,
            title: activityLogs.title,
            createdAt: activityLogs.createdAt,
            userName: users.fullName,
            department: users.department,
          })
          .from(activityLogs)
          .innerJoin(users, eq(activityLogs.userId, users.id))
          .orderBy(desc(activityLogs.createdAt))
          .limit(15),
        db.select({ value: count() }).from(users).where(eq(users.role, 'student')),
      ]);

      const totalDownloads = mats.reduce((s, m) => s + m.downloadCount, 0);
      res.json({
        stats: {
          materialsCount: mats.length,
          totalDownloads,
          announcementsCount: anns.length,
          studentsCount: studentCount.value,
        },
        materials: mats,
        announcements: anns,
        recentActivities,
      });
    } catch (err) {
      console.error('Faculty overview error:', err);
      res.status(500).json({ error: 'Unable to load faculty dashboard.' });
    }
  },
);

// ========================
// ADMIN DASHBOARD
// ========================

app.get('/api/admin/overview', requireAuth, requireRole('admin'), async (_req: AuthRequest, res: Response) => {
  try {
    await ensureSeedData();
    const [[uCount], [deptCount], [courseCount], [matCount], [annCount], [internCount], [attemptCount]] =
      await Promise.all([
        db.select({ value: count() }).from(users),
        db.select({ value: count() }).from(departments),
        db.select({ value: count() }).from(courses),
        db.select({ value: count() }).from(studyMaterials),
        db.select({ value: count() }).from(announcements),
        db.select({ value: count() }).from(internships),
        db.select({ value: count() }).from(aptitudeAttempts),
      ]);

    const roleRows = await db.select({ role: users.role }).from(users);
    const roleBreakdown = ['student', 'faculty', 'admin'].map((role) => ({
      role: role.charAt(0).toUpperCase() + role.slice(1),
      count: roleRows.filter((r) => r.role === role).length,
    }));

    res.json({
      stats: {
        users: uCount.value,
        departments: deptCount.value,
        courses: courseCount.value,
        materials: matCount.value,
        announcements: annCount.value,
        internships: internCount.value,
        attempts: attemptCount.value,
      },
      roleBreakdown,
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Unable to load admin overview.' });
  }
});

app.get('/api/admin/users', requireAuth, requireRole('admin'), async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        department: users.department,
        semester: users.semester,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
    res.json({ users: rows });
  } catch (err) {
    console.error('Admin users error:', err);
    res.status(500).json({ error: 'Unable to load users.' });
  }
});

const roleUpdateSchema = z.object({
  role: z.enum(['student', 'faculty', 'admin']),
});

app.patch('/api/admin/users/:id/role', requireAuth, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }
  const parsed = roleUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid role specified.' });
    return;
  }
  try {
    const updated = await db
      .update(users)
      .set({ role: parsed.data.role, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
      });
    if (updated.length === 0) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: updated[0] });
  } catch (err) {
    console.error('Update role error:', err);
    res.status(500).json({ error: 'Could not update user role.' });
  }
});

app.get('/api/admin/departments', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    await ensureSeedData();
    const rows = await db.select().from(departments).orderBy(departments.name);
    res.json({ departments: rows });
  } catch (err) {
    console.error('Departments list error:', err);
    res.status(500).json({ error: 'Unable to load departments.' });
  }
});

const deptSchema = z.object({
  name: z.string().trim().min(2).max(100),
  code: z.string().trim().min(2).max(12).toUpperCase(),
  headName: z.string().trim().max(120).default(''),
});

app.post('/api/admin/departments', requireAuth, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  const parsed = deptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid department name and code.' });
    return;
  }
  try {
    const inserted = await db.insert(departments).values(parsed.data).returning();
    res.status(201).json({ department: inserted[0] });
  } catch (err) {
    console.error('Create department error:', err);
    res.status(409).json({ error: 'Department name or code already exists.' });
  }
});

app.delete('/api/admin/departments/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid department ID.' });
    return;
  }
  try {
    await db.delete(departments).where(eq(departments.id, id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete department error:', err);
    res.status(500).json({ error: 'Could not delete department.' });
  }
});

app.get('/api/admin/courses', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    await ensureSeedData();
    const rows = await db
      .select({
        id: courses.id,
        title: courses.title,
        code: courses.code,
        departmentId: courses.departmentId,
        departmentName: departments.name,
        semester: courses.semester,
        description: courses.description,
      })
      .from(courses)
      .innerJoin(departments, eq(courses.departmentId, departments.id))
      .orderBy(courses.code);
    res.json({ courses: rows });
  } catch (err) {
    console.error('Courses list error:', err);
    res.status(500).json({ error: 'Unable to load courses.' });
  }
});

const courseSchema = z.object({
  title: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(20).toUpperCase(),
  departmentId: z.number().int().positive(),
  semester: z.number().int().min(1).max(8),
  description: z.string().trim().max(500).default(''),
});

app.post('/api/admin/courses', requireAuth, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  const parsed = courseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid course details.' });
    return;
  }
  try {
    const inserted = await db.insert(courses).values(parsed.data).returning();
    res.status(201).json({ course: inserted[0] });
  } catch (err) {
    console.error('Create course error:', err);
    res.status(409).json({ error: 'Course code already exists or department is invalid.' });
  }
});

app.delete('/api/admin/courses/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid course ID.' });
    return;
  }
  try {
    await db.delete(courses).where(eq(courses.id, id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete course error:', err);
    res.status(500).json({ error: 'Could not delete course.' });
  }
});

// ========================
// VITE DEV / STATIC PROD
// ========================

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`EduNexus AI server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EduNexus AI server:', err);
  process.exit(1);
});
