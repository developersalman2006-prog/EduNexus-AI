import express, { type Request, type Response } from 'express';
import { and, count, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  branches,
  chatMessages,
  chatThreads,
  codingProblems,
  codingSubmissions,
  communityPosts,
  communityReplies,
  communityReports,
  examAttempts,
  notifications,
  questionPapers,
  recentlyViewed,
  revisionItems,
  schemes,
  studyGoals,
  studySessions,
  userBookmarks,
  vtuResources,
} from '../db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import {
  evaluateCodeSubmission,
  generateAcademicReply,
  generateExamQuiz,
  generateRevisionBundle,
} from './gemini.ts';
import { ensureEcosystemSeedData } from './ecosystemSeed.ts';
import { logUserActivity } from './seed.ts';

export const ecosystemRouter = express.Router();

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function handleAiError(res: Response, err: unknown, fallback: string) {
  console.error(fallback, err);
  const msg = err instanceof Error ? err.message : fallback;
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    res.status(502).json({ error: 'Please verify your GEMINI_API_KEY in Settings > Secrets.' });
    return;
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    res.status(429).json({ error: 'AI rate limit reached. Please wait a moment and try again.' });
    return;
  }
  if (msg.includes('not configured')) {
    res.status(503).json({ error: 'AI key is not configured on the server.' });
    return;
  }
  res.status(500).json({ error: msg });
}

// ==================================================
// 1. ADVANCED AI ASSISTANT (PDF + VTU NOTES + HI/EN)
// ==================================================

const pdfChatSchema = z.object({
  threadId: z.number().int().positive().nullable().optional(),
  subject: z.string().trim().min(1).max(120).default('General'),
  message: z.string().trim().min(1).max(4000),
  language: z.enum(['en', 'hi']).default('en'),
  mode: z.enum(['chat', 'summary', 'explain', 'mcqs', 'flashcards']).default('chat'),
  documentText: z.string().max(40000).optional(),
  documentLabel: z.string().trim().max(200).optional(),
  resourceType: z.enum(['material', 'question_paper']).optional(),
  resourceId: z.number().int().positive().optional(),
});

ecosystemRouter.post('/assistant/chat', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = pdfChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid prompt and options.' });
    return;
  }

  try {
    const userId = req.dbUser!.id;
    let threadId = parsed.data.threadId ?? null;
    let history: Array<{ role: string; content: string }> = [];
    let documentContext = parsed.data.documentText?.trim() || '';
    let documentLabel = parsed.data.documentLabel?.trim() || '';
    const references: Array<{ title: string; subjectCode: string; sourceUrl: string; sourceName: string }> = [];

    if (parsed.data.resourceId && parsed.data.resourceType) {
      if (parsed.data.resourceType === 'material') {
        const rows = await db.select().from(vtuResources).where(eq(vtuResources.id, parsed.data.resourceId)).limit(1);
        if (rows[0]) {
          const r = rows[0];
          documentLabel = `${r.title} (${r.subjectCode || 'VTU'})`;
          const metaSnippet = `Title: ${r.title}\nSubject: ${r.subjectCode} ${r.subjectName}\nSemester: ${r.semesterNumber}\nModule: ${r.moduleNumber}\nSource: ${r.sourceName} (${r.sourceUrl})\nDescription: ${r.description}\n${r.localContent ? `\nExtracted Text:\n${r.localContent}` : ''}`;
          documentContext = documentContext ? `${metaSnippet}\n\n${documentContext}` : metaSnippet;
          references.push({
            title: r.title,
            subjectCode: r.subjectCode,
            sourceUrl: r.sourceUrl,
            sourceName: r.sourceName,
          });
        }
      } else {
        const rows = await db.select().from(questionPapers).where(eq(questionPapers.id, parsed.data.resourceId)).limit(1);
        if (rows[0]) {
          const q = rows[0];
          documentLabel = `${q.title} (${q.subjectCode || 'VTU'})`;
          const metaSnippet = `Paper: ${q.title}\nSubject: ${q.subjectCode} ${q.subjectName}\nExam Type: ${q.examType}\nYear: ${q.academicYear}\nSource: ${q.sourceName} (${q.sourceUrl})\nDescription: ${q.description}`;
          documentContext = documentContext ? `${metaSnippet}\n\n${documentContext}` : metaSnippet;
          references.push({
            title: q.title,
            subjectCode: q.subjectCode,
            sourceUrl: q.sourceUrl,
            sourceName: q.sourceName,
          });
        }
      }
    }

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
          title: `${parsed.data.mode !== 'chat' ? `[${parsed.data.mode.toUpperCase()}] ` : ''}${parsed.data.message}`.slice(0, 60),
        })
        .returning();
      threadId = created[0].id;
    }

    const reply = await generateAcademicReply({
      history,
      userMessage: parsed.data.message,
      subject: parsed.data.subject,
      language: parsed.data.language,
      mode: parsed.data.mode,
      documentContext: documentContext || undefined,
      documentLabel: documentLabel || undefined,
    });

    await db.insert(chatMessages).values([
      { threadId, role: 'user', content: parsed.data.message },
      { threadId, role: 'assistant', content: reply },
    ]);
    await db.update(chatThreads).set({ updatedAt: new Date() }).where(eq(chatThreads.id, threadId));
    await logUserActivity(userId, 'ai_chat', `AI Study (${parsed.data.language.toUpperCase()}, ${parsed.data.mode}) on ${parsed.data.subject}`);

    res.json({ threadId, reply, references, documentLabel });
  } catch (err) {
    handleAiError(res, err, 'AI assistant request failed.');
  }
});

// ==================================================
// 2. AI NOTES & REVISION PACKS
// ==================================================

ecosystemRouter.get('/revision', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const bookmarkedOnly = req.query.bookmarked === 'true';
    const whereClause = bookmarkedOnly
      ? and(eq(revisionItems.userId, req.dbUser!.id), eq(revisionItems.isBookmarked, true))
      : eq(revisionItems.userId, req.dbUser!.id);

    const rows = await db
      .select()
      .from(revisionItems)
      .where(whereClause)
      .orderBy(desc(revisionItems.createdAt))
      .limit(50);

    res.json({
      items: rows.map((r) => ({
        id: r.id,
        title: r.title,
        subjectCode: r.subjectCode,
        sourceLabel: r.sourceLabel,
        language: r.language,
        summary: r.summary,
        revisionNotes: r.revisionNotes,
        flashcards: safeJsonParse(r.flashcardsJson, []),
        practiceQuestions: safeJsonParse(r.practiceQuestionsJson, []),
        isBookmarked: r.isBookmarked,
        createdAt: r.createdAt,
      })),
    });
  } catch (err) {
    console.error('Revision list error:', err);
    res.status(500).json({ error: 'Unable to load revision packs.' });
  }
});

const revisionGenerateSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  subjectCode: z.string().trim().max(30).default(''),
  sourceLabel: z.string().trim().min(2).max(160).default('Uploaded Notes'),
  content: z.string().trim().min(40).max(40000),
  language: z.enum(['en', 'hi']).default('en'),
  sourceResourceType: z.enum(['', 'material', 'question_paper']).default(''),
  sourceResourceId: z.number().int().positive().nullable().optional(),
});

ecosystemRouter.post('/revision/generate', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = revisionGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please paste or extract at least 40 characters of notes.' });
    return;
  }

  try {
    const bundle = await generateRevisionBundle({
      sourceLabel: parsed.data.sourceLabel,
      subjectCode: parsed.data.subjectCode,
      content: parsed.data.content,
      language: parsed.data.language,
    });

    const [created] = await db
      .insert(revisionItems)
      .values({
        userId: req.dbUser!.id,
        title: parsed.data.title || bundle.title,
        subjectCode: parsed.data.subjectCode.toUpperCase(),
        sourceLabel: parsed.data.sourceLabel,
        sourceResourceType: parsed.data.sourceResourceType,
        sourceResourceId: parsed.data.sourceResourceId ?? null,
        language: parsed.data.language,
        summary: bundle.summary,
        revisionNotes: bundle.revisionNotes,
        flashcardsJson: JSON.stringify(bundle.flashcards),
        practiceQuestionsJson: JSON.stringify(bundle.practiceQuestions),
        isBookmarked: false,
      })
      .returning();

    await logUserActivity(req.dbUser!.id, 'revision', `Generated revision pack: ${created.title}`);

    res.status(201).json({
      item: {
        ...created,
        flashcards: bundle.flashcards,
        practiceQuestions: bundle.practiceQuestions,
      },
    });
  } catch (err) {
    handleAiError(res, err, 'Failed to generate revision pack.');
  }
});

ecosystemRouter.patch('/revision/:id/bookmark', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid revision ID.' });
    return;
  }
  try {
    const existing = await db
      .select()
      .from(revisionItems)
      .where(and(eq(revisionItems.id, id), eq(revisionItems.userId, req.dbUser!.id)))
      .limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Revision item not found.' });
      return;
    }
    const [updated] = await db
      .update(revisionItems)
      .set({ isBookmarked: !existing[0].isBookmarked })
      .where(eq(revisionItems.id, id))
      .returning({ id: revisionItems.id, isBookmarked: revisionItems.isBookmarked });
    res.json({ item: updated });
  } catch (err) {
    console.error('Bookmark revision error:', err);
    res.status(500).json({ error: 'Could not update bookmark.' });
  }
});

ecosystemRouter.delete('/revision/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid revision ID.' });
    return;
  }
  try {
    await db
      .delete(revisionItems)
      .where(and(eq(revisionItems.id, id), eq(revisionItems.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete revision error:', err);
    res.status(500).json({ error: 'Could not delete revision item.' });
  }
});

// ==================================================
// 3. SMART EXAM PREPARATION
// ==================================================

const generateExamSchema = z.object({
  examMode: z.enum(['CIE', 'SEE', 'Module Quiz', 'PYQ Practice']),
  subjectCode: z.string().trim().min(2).max(30),
  subjectName: z.string().trim().min(2).max(160),
  moduleNumber: z.number().int().min(0).max(5).default(0),
  questionCount: z.number().int().min(3).max(12).default(5),
});

ecosystemRouter.post('/exams/generate', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = generateExamSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid exam configuration.' });
    return;
  }

  try {
    const contextRows = await db
      .select({ title: vtuResources.title, description: vtuResources.description, moduleNumber: vtuResources.moduleNumber })
      .from(vtuResources)
      .where(
        and(
          eq(vtuResources.approvalStatus, 'approved'),
          ilike(vtuResources.subjectCode, `%${parsed.data.subjectCode}%`),
        ),
      )
      .limit(8);

    const referenceContext = contextRows
      .map((r) => `Module ${r.moduleNumber || 'All'}: ${r.title} ${r.description}`)
      .join('\n');

    const questions = await generateExamQuiz({
      ...parsed.data,
      referenceContext: referenceContext || undefined,
    });

    res.json({
      exam: {
        ...parsed.data,
        questions,
      },
    });
  } catch (err) {
    handleAiError(res, err, 'Unable to generate mock exam.');
  }
});

const submitExamSchema = z.object({
  examMode: z.enum(['CIE', 'SEE', 'Module Quiz', 'PYQ Practice']),
  subjectCode: z.string().trim().min(2).max(30),
  subjectName: z.string().trim().max(160).default(''),
  moduleNumber: z.number().int().min(0).max(5).default(0),
  durationSeconds: z.number().int().min(0).max(10800).default(0),
  questions: z.array(
    z.object({
      id: z.number().int(),
      question: z.string(),
      correctIndex: z.number().int().min(0).max(3),
      topic: z.string().default('General'),
    }),
  ).min(1),
  answers: z.record(z.string(), z.number().int().min(-1).max(3)),
});

ecosystemRouter.post('/exams/submit', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = submitExamSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid exam submission payload.' });
    return;
  }

  try {
    let correct = 0;
    const topicMisses = new Map<string, number>();
    const review = parsed.data.questions.map((q) => {
      const selected = parsed.data.answers[String(q.id)] ?? -1;
      const isCorrect = selected === q.correctIndex;
      if (isCorrect) correct += 1;
      else topicMisses.set(q.topic || parsed.data.subjectCode, (topicMisses.get(q.topic || parsed.data.subjectCode) ?? 0) + 1);
      return { id: q.id, selected, correctIndex: q.correctIndex, isCorrect, topic: q.topic };
    });

    const total = parsed.data.questions.length;
    const scorePercent = Math.round((correct / total) * 100);
    const weakTopics = Array.from(topicMisses.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([topic]) => topic)
      .slice(0, 5);

    const [attempt] = await db
      .insert(examAttempts)
      .values({
        userId: req.dbUser!.id,
        examMode: parsed.data.examMode,
        subjectCode: parsed.data.subjectCode.toUpperCase(),
        subjectName: parsed.data.subjectName,
        moduleNumber: parsed.data.moduleNumber,
        durationSeconds: parsed.data.durationSeconds,
        totalQuestions: total,
        correctAnswers: correct,
        scorePercent,
        weakTopicsJson: JSON.stringify(weakTopics),
        answersJson: JSON.stringify(review),
      })
      .returning();

    await logUserActivity(
      req.dbUser!.id,
      'exam_prep',
      `Completed ${parsed.data.examMode} (${parsed.data.subjectCode}) — ${scorePercent}%`,
    );

    if (scorePercent < 60 && weakTopics.length > 0) {
      await db.insert(notifications).values({
        userId: req.dbUser!.id,
        category: 'exam',
        title: `Review Recommended: ${parsed.data.subjectCode}`,
        message: `You scored ${scorePercent}% on your ${parsed.data.examMode}. Focus on: ${weakTopics.join(', ')}.`,
        linkRoute: 'revision',
        isRead: false,
      });
    }

    res.status(201).json({
      attempt: {
        ...attempt,
        weakTopics,
        review,
      },
    });
  } catch (err) {
    console.error('Exam submit error:', err);
    res.status(500).json({ error: 'Unable to save exam attempt.' });
  }
});

ecosystemRouter.get('/exams/history', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(examAttempts)
      .where(eq(examAttempts.userId, req.dbUser!.id))
      .orderBy(desc(examAttempts.createdAt))
      .limit(30);

    const weakCounter = new Map<string, number>();
    const attempts = rows.map((r) => {
      const weakTopics = safeJsonParse<string[]>(r.weakTopicsJson, []);
      for (const t of weakTopics) weakCounter.set(t, (weakCounter.get(t) ?? 0) + 1);
      return {
        id: r.id,
        examMode: r.examMode,
        subjectCode: r.subjectCode,
        subjectName: r.subjectName,
        moduleNumber: r.moduleNumber,
        durationSeconds: r.durationSeconds,
        totalQuestions: r.totalQuestions,
        correctAnswers: r.correctAnswers,
        scorePercent: r.scorePercent,
        weakTopics,
        createdAt: r.createdAt,
      };
    });

    const topWeakTopics = Array.from(weakCounter.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([topic, misses]) => ({ topic, misses }));

    res.json({ attempts, topWeakTopics });
  } catch (err) {
    console.error('Exam history error:', err);
    res.status(500).json({ error: 'Unable to load exam history.' });
  }
});

// ==================================================
// 4. PERSONALIZED LEARNING DASHBOARD
// ==================================================

ecosystemRouter.get('/learning/summary', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.dbUser!.id;
    const [sessions, goals, exams, subs, [bmCount]] = await Promise.all([
      db.select().from(studySessions).where(eq(studySessions.userId, userId)).orderBy(desc(studySessions.createdAt)).limit(40),
      db.select().from(studyGoals).where(eq(studyGoals.userId, userId)).orderBy(desc(studyGoals.createdAt)).limit(10),
      db.select().from(examAttempts).where(eq(examAttempts.userId, userId)).orderBy(desc(examAttempts.createdAt)).limit(20),
      db.select().from(codingSubmissions).where(eq(codingSubmissions.userId, userId)).orderBy(desc(codingSubmissions.createdAt)).limit(30),
      db.select({ value: count() }).from(userBookmarks).where(eq(userBookmarks.userId, userId)),
    ]);

    const totalStudyMinutes = sessions.reduce((acc, s) => acc + s.minutesSpent, 0);
    const subjectMinutesMap = new Map<string, number>();
    for (const s of sessions) {
      subjectMinutesMap.set(s.subjectCode, (subjectMinutesMap.get(s.subjectCode) ?? 0) + s.minutesSpent);
    }
    const studyBySubject = Array.from(subjectMinutesMap.entries())
      .map(([subjectCode, minutes]) => ({ subjectCode, minutes }))
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 6);

    const solvedProblemIds = new Set(subs.filter((s) => s.status === 'Accepted').map((s) => s.problemId));
    const avgExamScore = exams.length
      ? Math.round(exams.reduce((s, e) => s + e.scorePercent, 0) / exams.length)
      : 0;

    const weakCounter = new Map<string, number>();
    for (const e of exams) {
      for (const t of safeJsonParse<string[]>(e.weakTopicsJson, [])) {
        weakCounter.set(t, (weakCounter.get(t) ?? 0) + 1);
      }
    }
    const topWeak = Array.from(weakCounter.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t);

    const recommendations: string[] = [];
    if (topWeak.length > 0) {
      recommendations.push(`Generate an AI revision pack focused on weak exam topics: ${topWeak.join(', ')}.`);
    }
    if (totalStudyMinutes < 120) {
      recommendations.push('Log focused 30-minute study sessions to build your weekly momentum streak.');
    }
    if (solvedProblemIds.size < 3) {
      recommendations.push('Solve at least 3 coding challenges in C, C++, Python, Java, or SQL this week.');
    }
    if (exams.length === 0) {
      recommendations.push('Take your first timed CIE or Module Quiz in Smart Exam Prep to unlock weak-topic analytics.');
    }

    res.json({
      stats: {
        totalStudyMinutes,
        sessionsCount: sessions.length,
        examsCount: exams.length,
        avgExamScore,
        codingSolved: solvedProblemIds.size,
        codingAttempts: subs.length,
        bookmarksCount: bmCount.value,
      },
      studyBySubject,
      goals,
      recentSessions: sessions.slice(0, 6),
      examScoreTrend: exams.slice(0, 8).reverse().map((e, idx) => ({
        label: `${e.subjectCode} #${idx + 1}`,
        score: e.scorePercent,
      })),
      recommendations,
    });
  } catch (err) {
    console.error('Learning summary error:', err);
    res.status(500).json({ error: 'Unable to load learning summary.' });
  }
});

const sessionSchema = z.object({
  subjectCode: z.string().trim().min(2).max(30).default('GENERAL'),
  minutesSpent: z.number().int().min(5).max(480),
  notes: z.string().trim().max(300).default(''),
  sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

ecosystemRouter.post('/learning/sessions', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = sessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid subject and duration (5–480 minutes).' });
    return;
  }
  try {
    const today = new Date().toISOString().slice(0, 10);
    const [session] = await db
      .insert(studySessions)
      .values({
        userId: req.dbUser!.id,
        subjectCode: parsed.data.subjectCode.toUpperCase(),
        minutesSpent: parsed.data.minutesSpent,
        notes: parsed.data.notes,
        sessionDate: parsed.data.sessionDate || today,
      })
      .returning();

    // Also advance active weekly goals automatically
    await db
      .update(studyGoals)
      .set({ completedMinutes: sql`${studyGoals.completedMinutes} + ${parsed.data.minutesSpent}` })
      .where(and(eq(studyGoals.userId, req.dbUser!.id), eq(studyGoals.status, 'active')));

    await logUserActivity(req.dbUser!.id, 'study_session', `Logged ${parsed.data.minutesSpent} min on ${session.subjectCode}`);
    res.status(201).json({ session });
  } catch (err) {
    console.error('Study session create error:', err);
    res.status(500).json({ error: 'Could not save study session.' });
  }
});

const goalSchema = z.object({
  title: z.string().trim().min(3).max(120),
  targetMinutesPerWeek: z.number().int().min(30).max(3000).default(300),
  targetExams: z.number().int().min(0).max(20).default(2),
  weekLabel: z.string().trim().max(40).default('Current Week'),
});

ecosystemRouter.post('/learning/goals', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = goalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid weekly goal fields.' });
    return;
  }
  try {
    const [goal] = await db
      .insert(studyGoals)
      .values({
        userId: req.dbUser!.id,
        ...parsed.data,
      })
      .returning();
    res.status(201).json({ goal });
  } catch (err) {
    console.error('Goal create error:', err);
    res.status(500).json({ error: 'Could not save goal.' });
  }
});

ecosystemRouter.patch('/learning/goals/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid goal ID.' });
    return;
  }
  try {
    const [existing] = await db
      .select()
      .from(studyGoals)
      .where(and(eq(studyGoals.id, id), eq(studyGoals.userId, req.dbUser!.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Goal not found.' });
      return;
    }
    const nextStatus = existing.status === 'completed' ? 'active' : 'completed';
    const [updated] = await db
      .update(studyGoals)
      .set({ status: nextStatus })
      .where(eq(studyGoals.id, id))
      .returning();
    res.json({ goal: updated });
  } catch (err) {
    console.error('Goal toggle error:', err);
    res.status(500).json({ error: 'Could not update goal.' });
  }
});

// ==================================================
// 5. CODING PRACTICE (AI-EVALUATED SANDBOX)
// ==================================================

ecosystemRouter.get('/coding/problems', async (req: Request, res: Response) => {
  try {
    await ensureEcosystemSeedData();
    const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty.trim() : '';
    const topic = typeof req.query.topic === 'string' ? req.query.topic.trim() : '';

    const rows = await db.select().from(codingProblems).orderBy(codingProblems.id);
    const filtered = rows.filter((p) => {
      if (difficulty && difficulty !== 'All' && p.difficulty !== difficulty) return false;
      if (topic && topic !== 'All' && p.topic !== topic) return false;
      return true;
    });

    res.json({
      problems: filtered.map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        difficulty: p.difficulty,
        topic: p.topic,
        supportedLanguages: safeJsonParse<string[]>(p.supportedLanguagesJson, ['Python']),
        description: p.description,
        sampleInput: p.sampleInput,
        sampleOutput: p.sampleOutput,
        starterCode: safeJsonParse<Record<string, string>>(p.starterCodeJson, {}),
        testCases: safeJsonParse<Array<{ name: string; input: string; expected: string }>>(p.testCasesJson, []),
      })),
    });
  } catch (err) {
    console.error('Coding problems error:', err);
    res.status(500).json({ error: 'Unable to load coding problems.' });
  }
});

ecosystemRouter.get('/coding/submissions', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: codingSubmissions.id,
        problemId: codingSubmissions.problemId,
        problemTitle: codingProblems.title,
        language: codingSubmissions.language,
        passedCount: codingSubmissions.passedCount,
        totalCount: codingSubmissions.totalCount,
        scorePercent: codingSubmissions.scorePercent,
        status: codingSubmissions.status,
        feedbackJson: codingSubmissions.feedbackJson,
        createdAt: codingSubmissions.createdAt,
      })
      .from(codingSubmissions)
      .innerJoin(codingProblems, eq(codingSubmissions.problemId, codingProblems.id))
      .where(eq(codingSubmissions.userId, req.dbUser!.id))
      .orderBy(desc(codingSubmissions.createdAt))
      .limit(25);

    res.json({
      submissions: rows.map((r) => ({
        id: r.id,
        problemId: r.problemId,
        problemTitle: r.problemTitle,
        language: r.language,
        passedCount: r.passedCount,
        totalCount: r.totalCount,
        scorePercent: r.scorePercent,
        status: r.status,
        feedback: safeJsonParse(r.feedbackJson, {}),
        createdAt: r.createdAt,
      })),
    });
  } catch (err) {
    console.error('Coding submissions error:', err);
    res.status(500).json({ error: 'Unable to load submissions.' });
  }
});

const evaluateCodeSchema = z.object({
  problemId: z.number().int().positive(),
  language: z.enum(['C', 'C++', 'Python', 'Java', 'SQL']),
  code: z.string().trim().min(10).max(12000),
});

ecosystemRouter.post('/coding/evaluate', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = evaluateCodeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please write at least 10 characters of code before evaluating.' });
    return;
  }

  try {
    await ensureEcosystemSeedData();
    const [problem] = await db
      .select()
      .from(codingProblems)
      .where(eq(codingProblems.id, parsed.data.problemId))
      .limit(1);
    if (!problem) {
      res.status(404).json({ error: 'Coding problem not found.' });
      return;
    }

    const testCases = safeJsonParse<Array<{ name: string; input: string; expected: string }>>(problem.testCasesJson, []);
    const evaluation = await evaluateCodeSubmission({
      problemTitle: problem.title,
      description: problem.description,
      language: parsed.data.language,
      code: parsed.data.code,
      testCases,
    });

    const [submission] = await db
      .insert(codingSubmissions)
      .values({
        userId: req.dbUser!.id,
        problemId: problem.id,
        language: parsed.data.language,
        code: parsed.data.code,
        passedCount: evaluation.passedCount,
        totalCount: evaluation.totalCount,
        scorePercent: evaluation.scorePercent,
        status: evaluation.status,
        feedbackJson: JSON.stringify(evaluation),
      })
      .returning();

    await logUserActivity(
      req.dbUser!.id,
      'coding',
      `Evaluated ${problem.title} (${parsed.data.language}) — ${evaluation.status}`,
    );

    res.status(201).json({ submissionId: submission.id, evaluation });
  } catch (err) {
    handleAiError(res, err, 'Code evaluation failed.');
  }
});

// ==================================================
// 6. STUDENT COMMUNITY & MODERATION
// ==================================================

ecosystemRouter.get('/community/posts', async (req: Request, res: Response) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const subjectCode = typeof req.query.subjectCode === 'string' ? req.query.subjectCode.trim().toUpperCase() : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(30, Math.max(5, Number(req.query.pageSize) || 15));

    const conditions = [eq(communityPosts.status, 'approved')];
    if (category && category !== 'All') conditions.push(eq(communityPosts.category, category));
    if (subjectCode) conditions.push(ilike(communityPosts.subjectCode, `%${subjectCode}%`));

    const whereExpr = and(...conditions);
    const [[totalRow], posts] = await Promise.all([
      db.select({ value: count() }).from(communityPosts).where(whereExpr),
      db
        .select()
        .from(communityPosts)
        .where(whereExpr)
        .orderBy(desc(communityPosts.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
    ]);

    const repliesAll = posts.length
      ? await db
          .select()
          .from(communityReplies)
          .orderBy(communityReplies.createdAt)
      : [];

    const replyMap = new Map<number, typeof repliesAll>();
    for (const r of repliesAll) {
      const list = replyMap.get(r.postId) ?? [];
      list.push(r);
      replyMap.set(r.postId, list);
    }

    res.json({
      posts: posts.map((p) => ({
        ...p,
        replies: replyMap.get(p.id) ?? [],
      })),
      total: totalRow.value,
      page,
      pageSize,
    });
  } catch (err) {
    console.error('Community posts error:', err);
    res.status(500).json({ error: 'Unable to load community discussions.' });
  }
});

const createPostSchema = z.object({
  title: z.string().trim().min(5).max(160),
  body: z.string().trim().min(10).max(3000),
  subjectCode: z.string().trim().min(2).max(30).default('GENERAL'),
  category: z.enum(['Doubt', 'Discussion', 'Resource Share']).default('Doubt'),
  resourceUrl: z.string().trim().max(400).default(''),
});

ecosystemRouter.post('/community/posts', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = createPostSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a clear title (5+ chars) and body (10+ chars).' });
    return;
  }
  try {
    const safeUrl =
      parsed.data.resourceUrl && /^https?:\/\//i.test(parsed.data.resourceUrl)
        ? parsed.data.resourceUrl
        : '';
    // Resource shares require faculty/admin approval unless posted by faculty/admin
    const isPrivileged = req.dbUser!.role === 'faculty' || req.dbUser!.role === 'admin';
    const initialStatus = parsed.data.category === 'Resource Share' && !isPrivileged ? 'pending' : 'approved';

    const [post] = await db
      .insert(communityPosts)
      .values({
        userId: req.dbUser!.id,
        authorName: req.dbUser!.fullName,
        authorRole: req.dbUser!.role,
        subjectCode: parsed.data.subjectCode.toUpperCase(),
        category: parsed.data.category,
        title: parsed.data.title,
        body: parsed.data.body,
        resourceUrl: safeUrl,
        status: initialStatus,
      })
      .returning();

    res.status(201).json({
      post: { ...post, replies: [] },
      pendingApproval: initialStatus === 'pending',
    });
  } catch (err) {
    console.error('Create community post error:', err);
    res.status(500).json({ error: 'Unable to publish post.' });
  }
});

const replySchema = z.object({
  body: z.string().trim().min(2).max(1500),
});

ecosystemRouter.post('/community/posts/:id/replies', requireAuth, async (req: AuthRequest, res: Response) => {
  const postId = Number(req.params.id);
  if (!Number.isInteger(postId) || postId <= 0) {
    res.status(400).json({ error: 'Invalid post ID.' });
    return;
  }
  const parsed = replySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Reply cannot be empty.' });
    return;
  }
  try {
    const [exists] = await db.select().from(communityPosts).where(eq(communityPosts.id, postId)).limit(1);
    if (!exists || exists.status === 'removed') {
      res.status(404).json({ error: 'Discussion post not found.' });
      return;
    }
    const [reply] = await db
      .insert(communityReplies)
      .values({
        postId,
        userId: req.dbUser!.id,
        authorName: req.dbUser!.fullName,
        authorRole: req.dbUser!.role,
        body: parsed.data.body,
      })
      .returning();
    res.status(201).json({ reply });
  } catch (err) {
    console.error('Community reply error:', err);
    res.status(500).json({ error: 'Unable to post reply.' });
  }
});

ecosystemRouter.post('/community/posts/:id/like', requireAuth, async (req: AuthRequest, res: Response) => {
  const postId = Number(req.params.id);
  if (!Number.isInteger(postId) || postId <= 0) {
    res.status(400).json({ error: 'Invalid post ID.' });
    return;
  }
  try {
    const [updated] = await db
      .update(communityPosts)
      .set({ likesCount: sql`${communityPosts.likesCount} + 1` })
      .where(eq(communityPosts.id, postId))
      .returning({ id: communityPosts.id, likesCount: communityPosts.likesCount });
    if (!updated) {
      res.status(404).json({ error: 'Post not found.' });
      return;
    }
    res.json({ post: updated });
  } catch (err) {
    console.error('Like post error:', err);
    res.status(500).json({ error: 'Unable to update like count.' });
  }
});

const reportSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

ecosystemRouter.post('/community/posts/:id/report', requireAuth, async (req: AuthRequest, res: Response) => {
  const postId = Number(req.params.id);
  if (!Number.isInteger(postId) || postId <= 0) {
    res.status(400).json({ error: 'Invalid post ID.' });
    return;
  }
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please explain why you are reporting this post.' });
    return;
  }
  try {
    await db.insert(communityReports).values({
      postId,
      reportedByUserId: req.dbUser!.id,
      reason: parsed.data.reason,
    });
    await db
      .update(communityPosts)
      .set({ reportCount: sql`${communityPosts.reportCount} + 1` })
      .where(eq(communityPosts.id, postId));
    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('Report post error:', err);
    res.status(500).json({ error: 'Unable to submit report.' });
  }
});

// Faculty/Admin community moderation
ecosystemRouter.get(
  '/admin/community/pending',
  requireAuth,
  requireRole('faculty', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const [pendingPosts, reportedPosts] = await Promise.all([
        db
          .select()
          .from(communityPosts)
          .where(eq(communityPosts.status, 'pending'))
          .orderBy(desc(communityPosts.createdAt)),
        db
          .select()
          .from(communityPosts)
          .where(sql`${communityPosts.reportCount} > 0`)
          .orderBy(desc(communityPosts.reportCount)),
      ]);
      res.json({ pendingPosts, reportedPosts });
    } catch (err) {
      console.error('Moderation queue error:', err);
      res.status(500).json({ error: 'Unable to load moderation queue.' });
    }
  },
);

const moderateSchema = z.object({
  status: z.enum(['approved', 'removed']),
});

ecosystemRouter.patch(
  '/admin/community/:id/moderate',
  requireAuth,
  requireRole('faculty', 'admin'),
  async (req: AuthRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid post ID.' });
      return;
    }
    const parsed = moderateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid moderation status.' });
      return;
    }
    try {
      const [updated] = await db
        .update(communityPosts)
        .set({ status: parsed.data.status })
        .where(eq(communityPosts.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Post not found.' });
        return;
      }
      if (parsed.data.status === 'approved' && updated.category === 'Resource Share') {
        await db.insert(notifications).values({
          userId: null,
          category: 'community',
          title: `Community Resource Approved: ${updated.subjectCode}`,
          message: updated.title,
          linkRoute: 'community',
          isRead: false,
        });
      }
      res.json({ post: updated });
    } catch (err) {
      console.error('Moderation action error:', err);
      res.status(500).json({ error: 'Could not moderate post.' });
    }
  },
);

// ==================================================
// 7. SMART NOTIFICATIONS
// ==================================================

ecosystemRouter.get('/notifications/public', async (_req: Request, res: Response) => {
  try {
    await ensureEcosystemSeedData();
    const rows = await db
      .select()
      .from(notifications)
      .where(isNull(notifications.userId))
      .orderBy(desc(notifications.createdAt))
      .limit(20);
    res.json({ notifications: rows, unreadCount: rows.filter((r) => !r.isRead).length });
  } catch (err) {
    console.error('Public notifications error:', err);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

ecosystemRouter.get('/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureEcosystemSeedData();
    const rows = await db
      .select()
      .from(notifications)
      .where(or(isNull(notifications.userId), eq(notifications.userId, req.dbUser!.id)))
      .orderBy(desc(notifications.createdAt))
      .limit(40);
    res.json({ notifications: rows, unreadCount: rows.filter((r) => !r.isRead).length });
  } catch (err) {
    console.error('Notifications load error:', err);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

const createNotificationSchema = z.object({
  category: z.enum(['notes', 'papers', 'announcement', 'exam', 'goal', 'community']).default('goal'),
  title: z.string().trim().min(3).max(140),
  message: z.string().trim().min(5).max(500),
  linkRoute: z.string().trim().max(40).default(''),
  broadcast: z.boolean().default(false),
});

ecosystemRouter.post('/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = createNotificationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid notification details.' });
    return;
  }
  const canBroadcast = req.dbUser!.role === 'faculty' || req.dbUser!.role === 'admin';
  const targetUserId = parsed.data.broadcast && canBroadcast ? null : req.dbUser!.id;
  try {
    const [created] = await db
      .insert(notifications)
      .values({
        userId: targetUserId,
        category: parsed.data.category,
        title: parsed.data.title,
        message: parsed.data.message,
        linkRoute: parsed.data.linkRoute,
        isRead: false,
      })
      .returning();
    res.status(201).json({ notification: created });
  } catch (err) {
    console.error('Notification create error:', err);
    res.status(500).json({ error: 'Unable to save notification.' });
  }
});

ecosystemRouter.patch('/notifications/read-all', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(or(isNull(notifications.userId), eq(notifications.userId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (err) {
    console.error('Mark all read error:', err);
    res.status(500).json({ error: 'Could not update notifications.' });
  }
});

ecosystemRouter.patch('/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), or(isNull(notifications.userId), eq(notifications.userId, req.dbUser!.id))));
    res.json({ ok: true });
  } catch (err) {
    console.error('Mark read error:', err);
    res.status(500).json({ error: 'Could not mark notification read.' });
  }
});

// ==================================================
// 8. ADVANCED SEARCH & DIGITAL LIBRARY
// ==================================================

ecosystemRouter.get('/search', async (req: Request, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const branchId = Number(req.query.branchId) || 0;
    const schemeId = Number(req.query.schemeId) || 0;
    const semester = Number(req.query.semester) || 0;
    const moduleNumber = Number(req.query.moduleNumber) || 0;
    const kind = typeof req.query.kind === 'string' ? req.query.kind.trim() : 'all'; // all | notes | syllabus | lab | question_paper
    const officialOnly = req.query.officialOnly === 'true';
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(48, Math.max(6, Number(req.query.pageSize) || 18));

    const [branchList, schemeList] = await Promise.all([
      db.select({ id: branches.id, name: branches.name, code: branches.code }).from(branches),
      db.select({ id: schemes.id, name: schemes.name }).from(schemes),
    ]);
    const branchMap = new Map(branchList.map((b) => [b.id, `${b.code} - ${b.name}`]));
    const schemeMap = new Map(schemeList.map((s) => [s.id, s.name]));

    const combined: Array<{
      id: number;
      recordType: 'material' | 'question_paper';
      title: string;
      resourceKind: string;
      materialCategory: string;
      branchId: number | null;
      branchName: string;
      schemeId: number | null;
      schemeName: string;
      semesterNumber: number;
      subjectId: number | null;
      subjectCode: string;
      subjectName: string;
      moduleNumber: number;
      academicYear: string;
      examType: string;
      pdfUrl: string;
      pdfProxyUrl: string;
      sourceUrl: string;
      sourceName: string;
      isOfficial: boolean;
      isDirectPdf: boolean;
      hasLocalDownload: boolean;
      hasUploadedPdf: boolean;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      verificationStatus: string;
      description: string;
      downloadCount: number;
      brokenReportCount: number;
      lastCheckedAt: string | null;
      createdAt: string;
    }> = [];

    if (kind !== 'question_paper') {
      const conds = [eq(vtuResources.approvalStatus, 'approved')];
      if (branchId > 0) conds.push(eq(vtuResources.branchId, branchId));
      if (schemeId > 0) conds.push(eq(vtuResources.schemeId, schemeId));
      if (semester > 0) conds.push(eq(vtuResources.semesterNumber, semester));
      if (moduleNumber > 0) conds.push(eq(vtuResources.moduleNumber, moduleNumber));
      if (kind && kind !== 'all') conds.push(eq(vtuResources.resourceKind, kind));
      if (officialOnly) conds.push(eq(vtuResources.isOfficial, true));
      if (q) {
        const pattern = `%${q}%`;
        conds.push(
          or(
            ilike(vtuResources.title, pattern),
            ilike(vtuResources.subjectCode, pattern),
            ilike(vtuResources.subjectName, pattern),
            ilike(vtuResources.sourceName, pattern),
          )!,
        );
      }

      const matRows = await db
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
          fileName: vtuResources.fileName,
          mimeType: vtuResources.mimeType,
          fileSizeBytes: vtuResources.fileSizeBytes,
          hasUploadedPdf: sql<boolean>`length(${vtuResources.fileDataBase64}) > 0`,
          hasLocalDownload: sql<boolean>`length(${vtuResources.localContent}) > 0`,
          verificationStatus: vtuResources.verificationStatus,
          description: vtuResources.description,
          downloadCount: vtuResources.downloadCount,
          brokenReportCount: vtuResources.brokenReportCount,
          lastCheckedAt: vtuResources.lastCheckedAt,
          createdAt: vtuResources.createdAt,
        })
        .from(vtuResources)
        .where(and(...conds))
        .orderBy(desc(vtuResources.isOfficial), desc(vtuResources.createdAt));

      for (const r of matRows) {
        combined.push({
          ...r,
          recordType: 'material',
          branchName: r.branchId ? branchMap.get(r.branchId) || '' : '',
          schemeName: r.schemeId ? schemeMap.get(r.schemeId) || '' : '',
          pdfProxyUrl: `/api/vtu/proxy-pdf?type=material&id=${r.id}`,
          hasLocalDownload: Boolean(r.hasLocalDownload),
          hasUploadedPdf: Boolean(r.hasUploadedPdf),
          lastCheckedAt: r.lastCheckedAt ? r.lastCheckedAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        });
      }
    }

    if (kind === 'all' || kind === 'question_paper') {
      const conds = [eq(questionPapers.approvalStatus, 'approved')];
      if (branchId > 0) conds.push(eq(questionPapers.branchId, branchId));
      if (schemeId > 0) conds.push(eq(questionPapers.schemeId, schemeId));
      if (semester > 0) conds.push(eq(questionPapers.semesterNumber, semester));
      if (officialOnly) conds.push(eq(questionPapers.isOfficial, true));
      if (moduleNumber === 0) {
        if (q) {
          const pattern = `%${q}%`;
          conds.push(
            or(
              ilike(questionPapers.title, pattern),
              ilike(questionPapers.subjectCode, pattern),
              ilike(questionPapers.subjectName, pattern),
              ilike(questionPapers.sourceName, pattern),
              ilike(questionPapers.academicYear, pattern),
            )!,
          );
        }

        const qpRows = await db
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
            pdfUrl: questionPapers.pdfUrl,
            sourceUrl: questionPapers.sourceUrl,
            sourceName: questionPapers.sourceName,
            isOfficial: questionPapers.isOfficial,
            isDirectPdf: questionPapers.isDirectPdf,
            fileName: questionPapers.fileName,
            mimeType: questionPapers.mimeType,
            fileSizeBytes: questionPapers.fileSizeBytes,
            hasUploadedPdf: sql<boolean>`length(${questionPapers.fileDataBase64}) > 0`,
            verificationStatus: questionPapers.verificationStatus,
            description: questionPapers.description,
            downloadCount: questionPapers.downloadCount,
            brokenReportCount: questionPapers.brokenReportCount,
            lastCheckedAt: questionPapers.lastCheckedAt,
            createdAt: questionPapers.createdAt,
          })
          .from(questionPapers)
          .where(and(...conds))
          .orderBy(desc(questionPapers.isOfficial), desc(questionPapers.academicYear));

        for (const r of qpRows) {
          combined.push({
            ...r,
            recordType: 'question_paper',
            resourceKind: 'question_paper',
            materialCategory: r.examType || 'Question Paper',
            moduleNumber: 0,
            branchName: r.branchId ? branchMap.get(r.branchId) || '' : '',
            schemeName: r.schemeId ? schemeMap.get(r.schemeId) || '' : '',
            pdfProxyUrl: `/api/vtu/proxy-pdf?type=question_paper&id=${r.id}`,
            hasLocalDownload: false,
            hasUploadedPdf: Boolean(r.hasUploadedPdf),
            lastCheckedAt: r.lastCheckedAt ? r.lastCheckedAt.toISOString() : null,
            createdAt: r.createdAt.toISOString(),
          });
        }
      }
    }

    const total = combined.length;
    const start = (page - 1) * pageSize;
    const items = combined.slice(start, start + pageSize);

    res.json({
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch (err) {
    console.error('Unified search error:', err);
    res.status(500).json({ error: 'Search failed. Please try again.' });
  }
});

ecosystemRouter.get('/library/recent', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(recentlyViewed)
      .where(eq(recentlyViewed.userId, req.dbUser!.id))
      .orderBy(desc(recentlyViewed.viewedAt))
      .limit(10);
    res.json({ items: rows });
  } catch (err) {
    console.error('Recently viewed error:', err);
    res.status(500).json({ error: 'Unable to load recently viewed items.' });
  }
});

const trackViewSchema = z.object({
  resourceType: z.enum(['material', 'question_paper']),
  resourceId: z.number().int().positive(),
  title: z.string().trim().min(1).max(200),
  subjectCode: z.string().trim().max(30).default(''),
});

ecosystemRouter.post('/library/recent', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = trackViewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid resource view payload.' });
    return;
  }
  try {
    await db
      .insert(recentlyViewed)
      .values({
        userId: req.dbUser!.id,
        ...parsed.data,
        viewedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [recentlyViewed.userId, recentlyViewed.resourceType, recentlyViewed.resourceId],
        set: { title: parsed.data.title, subjectCode: parsed.data.subjectCode, viewedAt: new Date() },
      });
    res.json({ ok: true });
  } catch (err) {
    console.error('Track view error:', err);
    res.status(500).json({ error: 'Unable to record view.' });
  }
});

ecosystemRouter.get('/library/related', async (req: Request, res: Response) => {
  try {
    const subjectCode = typeof req.query.subjectCode === 'string' ? req.query.subjectCode.trim() : '';
    const excludeId = Number(req.query.excludeId) || 0;
    if (!subjectCode) {
      res.json({ items: [] });
      return;
    }

    const [mats, qps] = await Promise.all([
      db
        .select({
          id: vtuResources.id,
          title: vtuResources.title,
          subjectCode: vtuResources.subjectCode,
          resourceKind: vtuResources.resourceKind,
          sourceName: vtuResources.sourceName,
          pdfUrl: vtuResources.pdfUrl,
          sourceUrl: vtuResources.sourceUrl,
          isOfficial: vtuResources.isOfficial,
        })
        .from(vtuResources)
        .where(and(eq(vtuResources.approvalStatus, 'approved'), ilike(vtuResources.subjectCode, `%${subjectCode}%`)))
        .limit(8),
      db
        .select({
          id: questionPapers.id,
          title: questionPapers.title,
          subjectCode: questionPapers.subjectCode,
          examType: questionPapers.examType,
          sourceName: questionPapers.sourceName,
          pdfUrl: questionPapers.pdfUrl,
          sourceUrl: questionPapers.sourceUrl,
          isOfficial: questionPapers.isOfficial,
        })
        .from(questionPapers)
        .where(and(eq(questionPapers.approvalStatus, 'approved'), ilike(questionPapers.subjectCode, `%${subjectCode}%`)))
        .limit(6),
    ]);

    const items = [
      ...mats.filter((m) => m.id !== excludeId).map((m) => ({ ...m, recordType: 'material' as const })),
      ...qps.map((q) => ({ ...q, resourceKind: q.examType || 'question_paper', recordType: 'question_paper' as const })),
    ].slice(0, 10);

    res.json({ items });
  } catch (err) {
    console.error('Related resources error:', err);
    res.status(500).json({ error: 'Unable to load related resources.' });
  }
});
