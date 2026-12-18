import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  code: text('code').notNull().unique(),
  headName: text('head_name').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const courses = pgTable('courses', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  code: text('code').notNull().unique(),
  departmentId: integer('department_id')
    .references(() => departments.id, { onDelete: 'cascade' })
    .notNull(),
  semester: integer('semester').notNull().default(1),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default('Campus Member'),
  role: text('role').notNull().default('student'), // 'student' | 'faculty' | 'admin'
  department: text('department').notNull().default('Computer Science'),
  semester: integer('semester').notNull().default(4),
  enrollmentId: text('enrollment_id').notNull().default(''),
  bio: text('bio').notNull().default(''),
  skills: text('skills').notNull().default(''),
  avatarUrl: text('avatar_url').notNull().default(''),
  themePref: text('theme_pref').notNull().default('light'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const studyMaterials = pgTable('study_materials', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  subject: text('subject').notNull(),
  department: text('department').notNull(),
  semester: integer('semester').notNull().default(1),
  fileType: text('file_type').notNull().default('NOTES'),
  fileName: text('file_name').notNull().default('notes.txt'),
  fileContent: text('file_content').notNull().default(''),
  uploadedByUserId: integer('uploaded_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  uploadedByName: text('uploaded_by_name').notNull().default('Faculty'),
  downloadCount: integer('download_count').notNull().default(0),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  category: text('category').notNull().default('Academic'),
  targetRole: text('target_role').notNull().default('all'),
  authorUserId: integer('author_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  authorName: text('author_name').notNull().default('Campus Administration'),
  pinned: boolean('pinned').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chatThreads = pgTable('chat_threads', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull().default('New Study Session'),
  subject: text('subject').notNull().default('General'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const chatMessages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  threadId: integer('thread_id')
    .references(() => chatThreads.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(), // 'user' | 'assistant'
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aptitudeQuestions = pgTable('aptitude_questions', {
  id: serial('id').primaryKey(),
  category: text('category').notNull(),
  questionText: text('question_text').notNull(),
  optionsJson: text('options_json').notNull(),
  correctIndex: integer('correct_index').notNull(),
  explanation: text('explanation').notNull(),
  difficulty: text('difficulty').notNull().default('Medium'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aptitudeAttempts = pgTable('aptitude_attempts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull(),
  totalQuestions: integer('total_questions').notNull(),
  correctAnswers: integer('correct_answers').notNull(),
  scorePercent: integer('score_percent').notNull(),
  timeSpentSeconds: integer('time_spent_seconds').notNull().default(0),
  answersJson: text('answers_json').notNull().default('[]'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const mockInterviews = pgTable('mock_interviews', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  track: text('track').notNull(), // 'hr' | 'technical'
  roleFocus: text('role_focus').notNull().default('Software Engineer Intern'),
  question: text('question').notNull(),
  userAnswer: text('user_answer').notNull(),
  feedbackJson: text('feedback_json').notNull().default('{}'),
  overallScore: integer('overall_score').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const internships = pgTable('internships', {
  id: serial('id').primaryKey(),
  company: text('company').notNull(),
  roleTitle: text('role_title').notNull(),
  location: text('location').notNull(),
  stipend: text('stipend').notNull().default(''),
  workMode: text('work_mode').notNull().default('Hybrid'),
  deadline: text('deadline').notNull(),
  requiredSkills: text('required_skills').notNull().default(''),
  description: text('description').notNull(),
  applyUrl: text('apply_url').notNull().default(''),
  isDemo: boolean('is_demo').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const internshipApplications = pgTable(
  'internship_applications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    internshipId: integer('internship_id')
      .references(() => internships.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull().default('saved'), // 'saved' | 'planning' | 'applied' | 'interview' | 'selected'
    notes: text('notes').notNull().default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_internship_unique_idx').on(table.userId, table.internshipId)],
);

export const resumes = pgTable('resumes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  fullName: text('full_name').notNull().default(''),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  location: text('location').notNull().default(''),
  headline: text('headline').notNull().default(''),
  summary: text('summary').notNull().default(''),
  educationJson: text('education_json').notNull().default('[]'),
  skillsJson: text('skills_json').notNull().default('[]'),
  projectsJson: text('projects_json').notNull().default('[]'),
  experienceJson: text('experience_json').notNull().default('[]'),
  atsFeedbackJson: text('ats_feedback_json').notNull().default('null'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const roadmapProgress = pgTable(
  'roadmap_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    roadmapSlug: text('roadmap_slug').notNull(),
    stepId: text('step_id').notNull(),
    completed: boolean('completed').notNull().default(true),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_roadmap_step_unique_idx').on(table.userId, table.roadmapSlug, table.stepId)],
);

export const activityLogs = pgTable('activity_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  actionType: text('action_type').notNull(),
  title: text('title').notNull(),
  metadataJson: text('metadata_json').notNull().default('{}'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  role: text('role').notNull().default('Student'),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ==================================================
// VTU STUDY MATERIAL & QUESTION PAPER DATABASE
// ==================================================

export const universities = pgTable('universities', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  code: text('code').notNull().unique(),
  websiteUrl: text('website_url').notNull(),
  location: text('location').notNull().default('Belagavi, Karnataka'),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const branches = pgTable('branches', {
  id: serial('id').primaryKey(),
  universityId: integer('university_id')
    .references(() => universities.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const schemes = pgTable('schemes', {
  id: serial('id').primaryKey(),
  universityId: integer('university_id')
    .references(() => universities.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull().unique(),
  year: integer('year').notNull(),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const semesters = pgTable('semesters', {
  id: serial('id').primaryKey(),
  number: integer('number').notNull().unique(),
  label: text('label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  branchId: integer('branch_id')
    .references(() => branches.id, { onDelete: 'cascade' })
    .notNull(),
  schemeId: integer('scheme_id')
    .references(() => schemes.id, { onDelete: 'cascade' })
    .notNull(),
  semesterNumber: integer('semester_number').notNull(),
  credits: integer('credits').notNull().default(3),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const modules = pgTable(
  'modules',
  {
    id: serial('id').primaryKey(),
    subjectId: integer('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    moduleNumber: integer('module_number').notNull(),
    title: text('title').notNull(),
    syllabusSummary: text('syllabus_summary').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('subject_module_unique_idx').on(table.subjectId, table.moduleNumber)],
);

export const materialSources = pgTable('material_sources', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  baseUrl: text('base_url').notNull().unique(),
  domain: text('domain').notNull(),
  sourceType: text('source_type').notNull().default('third_party'), // 'official_vtu' | 'affiliated_college' | 'third_party'
  robotsAllowed: boolean('robots_allowed').notNull().default(true),
  discoveryEnabled: boolean('discovery_enabled').notNull().default(true),
  description: text('description').notNull().default(''),
  lastCrawledAt: timestamp('last_crawled_at'),
  lastStatus: text('last_status').notNull().default('Not checked yet'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const vtuResources = pgTable('vtu_resources', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  resourceKind: text('resource_kind').notNull().default('notes'), // 'notes' | 'syllabus' | 'question_bank' | 'lab' | 'additional'
  materialCategory: text('material_category').notNull().default('Module Notes'),
  universityId: integer('university_id').references(() => universities.id, { onDelete: 'set null' }),
  branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
  schemeId: integer('scheme_id').references(() => schemes.id, { onDelete: 'set null' }),
  semesterNumber: integer('semester_number').notNull().default(0),
  subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  subjectCode: text('subject_code').notNull().default(''),
  subjectName: text('subject_name').notNull().default(''),
  moduleNumber: integer('module_number').notNull().default(0),
  academicYear: text('academic_year').notNull().default(''),
  examType: text('exam_type').notNull().default(''),
  pdfUrl: text('pdf_url').notNull().default(''),
  sourceUrl: text('source_url').notNull(),
  sourceId: integer('source_id').references(() => materialSources.id, { onDelete: 'set null' }),
  sourceName: text('source_name').notNull(),
  isOfficial: boolean('is_official').notNull().default(false),
  isDirectPdf: boolean('is_direct_pdf').notNull().default(false),
  verificationStatus: text('verification_status').notNull().default('pending'), // 'pending' | 'verified' | 'broken' | 'unverified'
  approvalStatus: text('approval_status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected'
  fileName: text('file_name').notNull().default(''),
  mimeType: text('mime_type').notNull().default(''),
  fileSizeBytes: integer('file_size_bytes').notNull().default(0),
  fileDataBase64: text('file_data_base64').notNull().default(''),
  localContent: text('local_content').notNull().default(''),
  description: text('description').notNull().default(''),
  downloadCount: integer('download_count').notNull().default(0),
  viewCount: integer('view_count').notNull().default(0),
  brokenReportCount: integer('broken_report_count').notNull().default(0),
  contentHash: text('content_hash').notNull().unique(),
  lastCheckedAt: timestamp('last_checked_at'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const questionPapers = pgTable('question_papers', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  universityId: integer('university_id').references(() => universities.id, { onDelete: 'set null' }),
  branchId: integer('branch_id').references(() => branches.id, { onDelete: 'set null' }),
  schemeId: integer('scheme_id').references(() => schemes.id, { onDelete: 'set null' }),
  semesterNumber: integer('semester_number').notNull().default(0),
  subjectId: integer('subject_id').references(() => subjects.id, { onDelete: 'set null' }),
  subjectCode: text('subject_code').notNull().default(''),
  subjectName: text('subject_name').notNull().default(''),
  academicYear: text('academic_year').notNull().default(''),
  examType: text('exam_type').notNull().default('Model Paper'), // 'SEE' | 'CIE' | 'Model Paper'
  paperSet: text('paper_set').notNull().default(''),
  pdfUrl: text('pdf_url').notNull().default(''),
  sourceUrl: text('source_url').notNull(),
  sourceId: integer('source_id').references(() => materialSources.id, { onDelete: 'set null' }),
  sourceName: text('source_name').notNull(),
  isOfficial: boolean('is_official').notNull().default(false),
  isDirectPdf: boolean('is_direct_pdf').notNull().default(false),
  verificationStatus: text('verification_status').notNull().default('pending'),
  approvalStatus: text('approval_status').notNull().default('pending'),
  fileName: text('file_name').notNull().default(''),
  mimeType: text('mime_type').notNull().default(''),
  fileSizeBytes: integer('file_size_bytes').notNull().default(0),
  fileDataBase64: text('file_data_base64').notNull().default(''),
  downloadCount: integer('download_count').notNull().default(0),
  brokenReportCount: integer('broken_report_count').notNull().default(0),
  contentHash: text('content_hash').notNull().unique(),
  lastCheckedAt: timestamp('last_checked_at'),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const resourceVerifications = pgTable('resource_verifications', {
  id: serial('id').primaryKey(),
  resourceType: text('resource_type').notNull(), // 'material' | 'question_paper' | 'source'
  resourceId: integer('resource_id').notNull(),
  checkedUrl: text('checked_url').notNull(),
  httpStatus: integer('http_status'),
  contentType: text('content_type').notNull().default(''),
  isReachable: boolean('is_reachable').notNull().default(false),
  isPdf: boolean('is_pdf').notNull().default(false),
  errorMessage: text('error_message').notNull().default(''),
  checkedBy: text('checked_by').notNull().default('admin'),
  checkedAt: timestamp('checked_at').defaultNow().notNull(),
});

export const userBookmarks = pgTable(
  'user_bookmarks',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    resourceType: text('resource_type').notNull(), // 'material' | 'question_paper'
    resourceId: integer('resource_id').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_bookmark_unique_idx').on(table.userId, table.resourceType, table.resourceId)],
);

export const downloadHistory = pgTable('download_history', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  resourceType: text('resource_type').notNull(), // 'material' | 'question_paper'
  resourceId: integer('resource_id').notNull(),
  title: text('title').notNull(),
  subjectCode: text('subject_code').notNull().default(''),
  downloadedAt: timestamp('downloaded_at').defaultNow().notNull(),
});

export const brokenLinkReports = pgTable('broken_link_reports', {
  id: serial('id').primaryKey(),
  resourceType: text('resource_type').notNull(),
  resourceId: integer('resource_id').notNull(),
  reportedByUserId: integer('reported_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('open'), // 'open' | 'resolved'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const discoveryRuns = pgTable('discovery_runs', {
  id: serial('id').primaryKey(),
  triggeredByUserId: integer('triggered_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  sourcesScanned: integer('sources_scanned').notNull().default(0),
  urlsDiscovered: integer('urls_discovered').notNull().default(0),
  duplicatesSkipped: integer('duplicates_skipped').notNull().default(0),
  pendingAdded: integer('pending_added').notNull().default(0),
  brokenDetected: integer('broken_detected').notNull().default(0),
  summaryJson: text('summary_json').notNull().default('{}'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const syllabusDocuments = pgTable('syllabus_documents', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  subjectName: text('subject_name').notNull().default(''),
  subjectCode: text('subject_code').notNull().default(''),
  branch: text('branch').notNull().default(''),
  scheme: text('scheme').notNull().default(''),
  semester: integer('semester').notNull().default(0),
  academicYear: text('academic_year').notNull().default(''),
  sourceId: integer('source_id').references(() => materialSources.id, { onDelete: 'set null' }),
  sourceName: text('source_name').notNull(),
  sourceUrl: text('source_url').notNull(),
  documentUrl: text('document_url').notNull().default(''),
  storagePath: text('storage_path').notNull().default(''),
  isOfficial: boolean('is_official').notNull().default(false),
  isDirectPdf: boolean('is_direct_pdf').notNull().default(false),
  verificationStatus: text('verification_status').notNull().default('pending'),
  approvalStatus: text('approval_status').notNull().default('pending'),
  contentHash: text('content_hash').notNull().unique(),
  lastCheckedAt: timestamp('last_checked_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const labMaterials = pgTable('lab_materials', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  subjectName: text('subject_name').notNull().default(''),
  subjectCode: text('subject_code').notNull().default(''),
  branch: text('branch').notNull().default(''),
  scheme: text('scheme').notNull().default(''),
  semester: integer('semester').notNull().default(0),
  category: text('category').notNull().default('Lab Manual'),
  academicYear: text('academic_year').notNull().default(''),
  sourceId: integer('source_id').references(() => materialSources.id, { onDelete: 'set null' }),
  sourceName: text('source_name').notNull(),
  sourceUrl: text('source_url').notNull(),
  documentUrl: text('document_url').notNull().default(''),
  storagePath: text('storage_path').notNull().default(''),
  isOfficial: boolean('is_official').notNull().default(false),
  isDirectPdf: boolean('is_direct_pdf').notNull().default(false),
  verificationStatus: text('verification_status').notNull().default('pending'),
  approvalStatus: text('approval_status').notNull().default('pending'),
  contentHash: text('content_hash').notNull().unique(),
  lastCheckedAt: timestamp('last_checked_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const resourceSyncLogs = pgTable('resource_sync_logs', {
  id: serial('id').primaryKey(),
  sourceId: integer('source_id').references(() => materialSources.id, { onDelete: 'set null' }),
  sourceName: text('source_name').notNull(),
  sourceUrl: text('source_url').notNull(),
  triggeredByUserId: integer('triggered_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  status: text('status').notNull().default('running'), // 'success' | 'partial' | 'blocked' | 'failed'
  httpStatus: integer('http_status'),
  discoveredCount: integer('discovered_count').notNull().default(0),
  importedCount: integer('imported_count').notNull().default(0),
  duplicateCount: integer('duplicate_count').notNull().default(0),
  updatedCount: integer('updated_count').notNull().default(0),
  brokenCount: integer('broken_count').notNull().default(0),
  errorMessage: text('error_message').notNull().default(''),
  notes: text('notes').notNull().default(''),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
});

// ==================================================
// PHASE 4: ADVANCED AI LEARNING ECOSYSTEM TABLES
// ==================================================

export const revisionItems = pgTable('revision_items', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  subjectCode: text('subject_code').notNull().default(''),
  sourceLabel: text('source_label').notNull().default('Uploaded Notes'),
  sourceResourceType: text('source_resource_type').notNull().default(''),
  sourceResourceId: integer('source_resource_id'),
  language: text('language').notNull().default('en'),
  summary: text('summary').notNull().default(''),
  revisionNotes: text('revision_notes').notNull().default(''),
  flashcardsJson: text('flashcards_json').notNull().default('[]'),
  practiceQuestionsJson: text('practice_questions_json').notNull().default('[]'),
  isBookmarked: boolean('is_bookmarked').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const examAttempts = pgTable('exam_attempts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  examMode: text('exam_mode').notNull().default('CIE'), // 'CIE' | 'SEE' | 'Module Quiz' | 'PYQ Practice'
  subjectCode: text('subject_code').notNull().default('GENERAL'),
  subjectName: text('subject_name').notNull().default(''),
  moduleNumber: integer('module_number').notNull().default(0),
  durationSeconds: integer('duration_seconds').notNull().default(0),
  totalQuestions: integer('total_questions').notNull(),
  correctAnswers: integer('correct_answers').notNull(),
  scorePercent: integer('score_percent').notNull(),
  weakTopicsJson: text('weak_topics_json').notNull().default('[]'),
  answersJson: text('answers_json').notNull().default('[]'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const studySessions = pgTable('study_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  subjectCode: text('subject_code').notNull().default('GENERAL'),
  minutesSpent: integer('minutes_spent').notNull(),
  notes: text('notes').notNull().default(''),
  sessionDate: text('session_date').notNull(), // YYYY-MM-DD
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const studyGoals = pgTable('study_goals', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  targetMinutesPerWeek: integer('target_minutes_per_week').notNull().default(300),
  completedMinutes: integer('completed_minutes').notNull().default(0),
  targetExams: integer('target_exams').notNull().default(2),
  weekLabel: text('week_label').notNull().default('Current Week'),
  status: text('status').notNull().default('active'), // 'active' | 'completed'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const codingProblems = pgTable('coding_problems', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  difficulty: text('difficulty').notNull().default('Easy'), // 'Easy' | 'Medium' | 'Hard'
  topic: text('topic').notNull().default('Arrays'),
  supportedLanguagesJson: text('supported_languages_json').notNull().default('["C","C++","Python","Java"]'),
  description: text('description').notNull(),
  sampleInput: text('sample_input').notNull().default(''),
  sampleOutput: text('sample_output').notNull().default(''),
  starterCodeJson: text('starter_code_json').notNull().default('{}'),
  testCasesJson: text('test_cases_json').notNull().default('[]'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const codingSubmissions = pgTable('coding_submissions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  problemId: integer('problem_id')
    .references(() => codingProblems.id, { onDelete: 'cascade' })
    .notNull(),
  language: text('language').notNull(), // 'C' | 'C++' | 'Python' | 'Java' | 'SQL'
  code: text('code').notNull(),
  passedCount: integer('passed_count').notNull().default(0),
  totalCount: integer('total_count').notNull().default(0),
  scorePercent: integer('score_percent').notNull().default(0),
  status: text('status').notNull().default('Needs Fix'), // 'Accepted' | 'Partial' | 'Needs Fix'
  feedbackJson: text('feedback_json').notNull().default('{}'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communityPosts = pgTable('community_posts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  authorName: text('author_name').notNull(),
  authorRole: text('author_role').notNull().default('student'),
  subjectCode: text('subject_code').notNull().default('GENERAL'),
  category: text('category').notNull().default('Doubt'), // 'Doubt' | 'Discussion' | 'Resource Share'
  title: text('title').notNull(),
  body: text('body').notNull(),
  resourceUrl: text('resource_url').notNull().default(''),
  status: text('status').notNull().default('approved'), // 'approved' | 'pending' | 'removed'
  reportCount: integer('report_count').notNull().default(0),
  likesCount: integer('likes_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communityReplies = pgTable('community_replies', {
  id: serial('id').primaryKey(),
  postId: integer('post_id')
    .references(() => communityPosts.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  authorName: text('author_name').notNull(),
  authorRole: text('author_role').notNull().default('student'),
  body: text('body').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communityReports = pgTable('community_reports', {
  id: serial('id').primaryKey(),
  postId: integer('post_id')
    .references(() => communityPosts.id, { onDelete: 'cascade' })
    .notNull(),
  reportedByUserId: integer('reported_by_user_id')
    .references(() => users.id, { onDelete: 'set null' }),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('open'), // 'open' | 'resolved'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }), // null = broadcast to all
  category: text('category').notNull().default('announcement'), // 'notes' | 'papers' | 'announcement' | 'exam' | 'goal' | 'community'
  title: text('title').notNull(),
  message: text('message').notNull(),
  linkRoute: text('link_route').notNull().default(''),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const recentlyViewed = pgTable(
  'recently_viewed',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    resourceType: text('resource_type').notNull(), // 'material' | 'question_paper'
    resourceId: integer('resource_id').notNull(),
    title: text('title').notNull(),
    subjectCode: text('subject_code').notNull().default(''),
    viewedAt: timestamp('viewed_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_recent_resource_unique_idx').on(table.userId, table.resourceType, table.resourceId)],
);
