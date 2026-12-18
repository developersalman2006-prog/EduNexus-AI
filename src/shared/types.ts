export type UserRole = 'student' | 'faculty' | 'admin';

export type AppRoute =
  | 'landing'
  | 'login'
  | 'signup'
  | 'dashboard'
  | 'vtu-notes'
  | 'vtu-handwritten'
  | 'vtu-papers'
  | 'vtu-cie-papers'
  | 'vtu-see-papers'
  | 'vtu-syllabus'
  | 'vtu-qbank'
  | 'vtu-lab'
  | 'vtu-assignments'
  | 'vtu-additional'
  | 'vtu-bookmarks'
  | 'assistant'
  | 'materials'
  | 'aptitude'
  | 'interviews'
  | 'internships'
  | 'resume'
  | 'roadmaps'
  | 'analytics'
  | 'announcements'
  | 'faculty'
  | 'admin'
  | 'settings'
  | 'exams'
  | 'revision'
  | 'coding'
  | 'community'
  | 'library'
  | 'notifications';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  department: string;
  semester: number;
  enrollmentId: string;
  bio: string;
  skills: string;
  avatarUrl: string;
  themePref: 'light' | 'dark';
}

export interface DepartmentItem {
  id: number;
  name: string;
  code: string;
  headName: string;
}

export interface CourseItem {
  id: number;
  title: string;
  code: string;
  departmentId: number;
  departmentName?: string;
  semester: number;
  description: string;
}

export interface StudyMaterialItem {
  id: number;
  title: string;
  description: string;
  subject: string;
  department: string;
  semester: number;
  fileType: string;
  fileName: string;
  uploadedByName: string;
  downloadCount: number;
  isDemo: boolean;
  createdAt: string;
}

export interface AnnouncementItem {
  id: number;
  title: string;
  body: string;
  category: string;
  targetRole: string;
  authorName: string;
  pinned: boolean;
  createdAt: string;
}

export interface AptitudeQuestionItem {
  id: number;
  category: string;
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  difficulty: string;
}

export interface AptitudeAttemptItem {
  id: number;
  category: string;
  totalQuestions: number;
  correctAnswers: number;
  scorePercent: number;
  timeSpentSeconds: number;
  createdAt: string;
}

export interface MockInterviewItem {
  id: number;
  track: 'hr' | 'technical';
  roleFocus: string;
  question: string;
  userAnswer: string;
  feedback: {
    overallScore: number;
    summary: string;
    strengths: string[];
    improvements: string[];
    sampleStrongAnswer: string;
  };
  overallScore: number;
  createdAt: string;
}

export interface InternshipItem {
  id: number;
  company: string;
  roleTitle: string;
  location: string;
  stipend: string;
  workMode: string;
  deadline: string;
  requiredSkills: string;
  description: string;
  applyUrl: string;
  isDemo: boolean;
  applicationStatus?: 'saved' | 'planning' | 'applied' | 'interview' | 'selected' | null;
  applicationNotes?: string;
}

export interface ResumeData {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  headline: string;
  summary: string;
  education: Array<{ school: string; degree: string; year: string; gpa: string }>;
  skills: string[];
  projects: Array<{ name: string; stack: string; description: string }>;
  experience: Array<{ role: string; company: string; duration: string; highlights: string }>;
  atsFeedback: {
    score: number;
    summary: string;
    strengths: string[];
    gaps: string[];
    actionItems: string[];
    recommendedKeywords: string[];
  } | null;
}

export interface RoadmapStep {
  id: string;
  title: string;
  description: string;
  duration: string;
}

export interface RoadmapDefinition {
  slug: string;
  title: string;
  subtitle: string;
  totalWeeks: number;
  level: string;
  steps: RoadmapStep[];
}

export const LEARNING_ROADMAPS: RoadmapDefinition[] = [
  {
    slug: 'data-analytics',
    title: 'Data Analytics',
    subtitle: 'From spreadsheet modeling and SQL querying to BI dashboards and statistical storytelling.',
    totalWeeks: 10,
    level: 'Beginner to Placement Ready',
    steps: [
      { id: 'da-1', title: 'Excel & Analytical Modeling', description: 'Master pivot tables, lookup formulas, conditional logic, and clean KPI reporting sheets.', duration: '2 weeks' },
      { id: 'da-2', title: 'SQL Querying & Joins', description: 'Write SELECT, GROUP BY, JOIN, CTE, and window function queries on relational schemas.', duration: '2 weeks' },
      { id: 'da-3', title: 'Python for Data Analysis', description: 'Work with Pandas, NumPy, missing-value cleaning, and exploratory data analysis notebooks.', duration: '2 weeks' },
      { id: 'da-4', title: 'Statistics & Hypothesis Testing', description: 'Distributions, confidence intervals, A/B test evaluation, and correlation analysis.', duration: '2 weeks' },
      { id: 'da-5', title: 'BI Dashboards & Capstone Story', description: 'Build an executive dashboard in Power BI or Tableau with written decision recommendations.', duration: '2 weeks' },
    ],
  },
  {
    slug: 'generative-ai',
    title: 'Generative AI',
    subtitle: 'Understand foundation models, prompting, embeddings, RAG architectures, and evaluation.',
    totalWeeks: 12,
    level: 'Intermediate',
    steps: [
      { id: 'gai-1', title: 'Transformer & LLM Fundamentals', description: 'Tokenization, self-attention, context windows, and model capability trade-offs.', duration: '2 weeks' },
      { id: 'gai-2', title: 'Structured Prompt Engineering', description: 'System instructions, few-shot examples, and strict JSON schema output design.', duration: '2 weeks' },
      { id: 'gai-3', title: 'Vector Embeddings & Semantic Search', description: 'Generate embeddings, chunk documents effectively, and index similarity retrieval.', duration: '3 weeks' },
      { id: 'gai-4', title: 'Retrieval-Augmented Generation (RAG)', description: 'Ground model answers in campus PDFs and docs with inline source attribution.', duration: '3 weeks' },
      { id: 'gai-5', title: 'Evaluation, Safety & Deployment', description: 'Measure faithfulness, handle rate limits gracefully, and deploy behind server routes.', duration: '2 weeks' },
    ],
  },
  {
    slug: 'agentic-ai',
    title: 'Agentic AI',
    subtitle: 'Design tool-calling workflows, multi-step planning systems, memory, and human-in-the-loop checks.',
    totalWeeks: 10,
    level: 'Advanced',
    steps: [
      { id: 'aai-1', title: 'Function & Tool Calling Loops', description: 'Define strict tool schemas, parse model tool requests, and return structured results.', duration: '2 weeks' },
      { id: 'aai-2', title: 'Planning & Task Decomposition', description: 'Break complex user goals into verifiable steps with retry and fallback rules.', duration: '2 weeks' },
      { id: 'aai-3', title: 'Short-Term & Persistent Memory', description: 'Manage conversation state, retrieval memory, and user-isolated session histories.', duration: '2 weeks' },
      { id: 'aai-4', title: 'Verification & Guardrails', description: 'Add approval checkpoints, output validation, and clear error propagation.', duration: '2 weeks' },
      { id: 'aai-5', title: 'Autonomous Campus Workflow Project', description: 'Ship a working agent that queries real APIs and completes structured student tasks.', duration: '2 weeks' },
    ],
  },
  {
    slug: 'programming-development',
    title: 'Programming & Development',
    subtitle: 'Core CS problem solving, TypeScript full-stack engineering, databases, and deployment.',
    totalWeeks: 14,
    level: 'Core Engineering Track',
    steps: [
      { id: 'pd-1', title: 'Data Structures & Algorithms', description: 'Arrays, hash maps, trees, graphs, sorting, and Big-O complexity drills.', duration: '4 weeks' },
      { id: 'pd-2', title: 'Modern TypeScript & React UI', description: 'Components, hooks, accessible layouts, forms, and state management patterns.', duration: '3 weeks' },
      { id: 'pd-3', title: 'Node.js & REST API Design', description: 'Express routing, input validation, auth middleware, and clean error handling.', duration: '3 weeks' },
      { id: 'pd-4', title: 'Relational Databases & ORM', description: 'Schema normalization, indexes, foreign keys, and parameterized queries in PostgreSQL.', duration: '2 weeks' },
      { id: 'pd-5', title: 'Git, Testing & Production Deploy', description: 'Pull requests, build checks, environment secrets, and cloud hosting workflows.', duration: '2 weeks' },
    ],
  },
];

export const DEPARTMENTS_LIST = [
  'Computer Science',
  'Information Technology',
  'Data Science & AI',
  'Electronics & Communication',
  'Mechanical Engineering',
];

export const APTITUDE_CATEGORIES = [
  'Quantitative Aptitude',
  'Logical Reasoning',
  'Verbal Ability',
  'Technical Questions',
  'Data Interpretation',
] as const;

export interface VtuUniversity {
  id: number;
  name: string;
  code: string;
  websiteUrl: string;
}

export interface VtuBranch {
  id: number;
  universityId: number;
  name: string;
  code: string;
  description: string;
}

export interface VtuScheme {
  id: number;
  universityId: number;
  name: string;
  year: number;
  description: string;
}

export interface VtuSemester {
  id: number;
  number: number;
  label: string;
}

export interface VtuSubject {
  id: number;
  code: string;
  name: string;
  branchId: number;
  schemeId: number;
  semesterNumber: number;
  credits: number;
}

export interface VtuModule {
  id: number;
  subjectId: number;
  moduleNumber: number;
  title: string;
  syllabusSummary: string;
}

export interface VtuSource {
  id: number;
  name: string;
  baseUrl: string;
  domain: string;
  sourceType: 'official_vtu' | 'affiliated_college' | 'third_party';
  robotsAllowed: boolean;
  discoveryEnabled: boolean;
  description: string;
  lastCrawledAt: string | null;
  lastStatus: string;
}

export interface VtuTaxonomy {
  universities: VtuUniversity[];
  branches: VtuBranch[];
  schemes: VtuScheme[];
  semesters: VtuSemester[];
  subjects: VtuSubject[];
  modules: VtuModule[];
  sources: VtuSource[];
}

export interface VtuResourceItem {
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
}

