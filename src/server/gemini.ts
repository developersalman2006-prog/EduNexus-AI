import { GoogleGenAI } from '@google/genai';

function getClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error('AI assistant key is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function generateAcademicReply(params: {
  history: Array<{ role: string; content: string }>;
  userMessage: string;
  subject: string;
  language?: 'en' | 'hi';
  mode?: 'chat' | 'summary' | 'explain' | 'mcqs' | 'flashcards';
  documentContext?: string;
  documentLabel?: string;
}): Promise<string> {
  const ai = getClient();

  const langRule =
    params.language === 'hi'
      ? 'Respond in clear, natural Hindi (Devanagari script) while keeping technical terms, subject codes, formulas, and code snippets in English.'
      : 'Respond in clear, crisp English.';

  const modeRuleMap: Record<string, string> = {
    summary: 'Provide a structured chapter/topic summary with key definitions, formulas, and exam-ready bullet points.',
    explain: 'Break down the concept step-by-step from fundamentals to an exam-ready worked example.',
    mcqs: 'Generate 5 high-yield multiple-choice questions with options A-D, mark the correct answer, and give a one-line explanation for each.',
    flashcards: 'Generate 6 concise study flashcards formatted clearly as Q / A pairs for rapid revision.',
    chat: 'Answer the student question directly, concisely, and practically for exams, labs, and interviews.',
  };

  const docRule = params.documentContext?.trim()
    ? `You are grounded in the reference document "${params.documentLabel || 'Uploaded Study Material'}". Prioritize facts from this excerpt and cite section/document references when relevant. If the excerpt does not cover part of the question, clearly state that and then supplement with standard university knowledge.`
    : '';

  const systemInstruction = [
    'You are EduNexus AI, a knowledgeable, concise, and supportive university academic assistant specializing in VTU engineering curricula.',
    `Current subject focus: ${params.subject}.`,
    langRule,
    modeRuleMap[params.mode || 'chat'] || modeRuleMap.chat,
    docRule,
    'Use short headings, clean bullet points, and properly formatted code blocks when needed. Do not use emojis.',
  ]
    .filter(Boolean)
    .join(' ');

  const inputBlocks: Array<{
    type: 'user_input' | 'model_output';
    content: Array<{ type: 'text'; text: string }>;
  }> = [];

  for (const msg of params.history.slice(-12)) {
    if (msg.role === 'user') {
      inputBlocks.push({
        type: 'user_input',
        content: [{ type: 'text', text: msg.content }],
      });
    } else if (msg.role === 'assistant') {
      inputBlocks.push({
        type: 'model_output',
        content: [{ type: 'text', text: msg.content }],
      });
    }
  }

  const finalPrompt = params.documentContext?.trim()
    ? `Reference document (${params.documentLabel || 'Study Material'}):\n"""\n${params.documentContext.slice(0, 14000)}\n"""\n\nStudent request:\n${params.userMessage}`
    : params.userMessage;

  inputBlocks.push({
    type: 'user_input',
    content: [{ type: 'text', text: finalPrompt }],
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: inputBlocks,
    system_instruction: systemInstruction,
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('No response was generated. Please try rephrasing your question.');
  }
  return text;
}

export async function generateInterviewQuestion(params: {
  track: 'hr' | 'technical';
  roleFocus: string;
  previousQuestions: string[];
}): Promise<{ question: string; focusArea: string; difficulty: string }> {
  const ai = getClient();

  const avoidList =
    params.previousQuestions.length > 0
      ? `Avoid repeating these earlier questions: ${params.previousQuestions.slice(0, 6).join(' | ')}.`
      : '';

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: `Generate one realistic campus placement ${params.track === 'hr' ? 'HR / behavioral' : 'technical'} interview question for the target role "${params.roleFocus}". ${avoidList}`,
    system_instruction:
      'You are a senior university placement interviewer. Produce clear, practical interview questions suited for final-year students and interns.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          question: { type: 'string', description: 'The interview question to ask the candidate.' },
          focusArea: { type: 'string', description: 'Short 2-3 word competency tested.' },
          difficulty: { type: 'string', description: 'Easy, Medium, or Hard.' },
        },
        required: ['question', 'focusArea', 'difficulty'],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{}';
  return JSON.parse(raw) as { question: string; focusArea: string; difficulty: string };
}

export interface InterviewEvaluation {
  overallScore: number;
  strengths: string[];
  improvements: string[];
  sampleStrongAnswer: string;
  summary: string;
}

export async function evaluateInterviewAnswer(params: {
  track: 'hr' | 'technical';
  roleFocus: string;
  question: string;
  userAnswer: string;
}): Promise<InterviewEvaluation> {
  const ai = getClient();

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: [
      `Track: ${params.track.toUpperCase()}`,
      `Target Role: ${params.roleFocus}`,
      `Question: ${params.question}`,
      `Candidate Answer: ${params.userAnswer}`,
      'Evaluate the candidate answer constructively and return actionable feedback.',
    ].join('\n\n'),
    system_instruction:
      'You are a fair, rigorous campus placement evaluator. Score from 0 to 100 based on clarity, technical accuracy (or STAR structure for HR), depth, and relevance.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          overallScore: { type: 'integer', description: 'Score between 0 and 100.' },
          summary: { type: 'string', description: '2 sentence evaluation summary.' },
          strengths: {
            type: 'array',
            items: { type: 'string' },
            description: '2 to 4 concrete strengths found in the answer.',
          },
          improvements: {
            type: 'array',
            items: { type: 'string' },
            description: '2 to 4 specific improvements to make next time.',
          },
          sampleStrongAnswer: {
            type: 'string',
            description: 'A concise model answer demonstrating strong structure.',
          },
        },
        required: ['overallScore', 'summary', 'strengths', 'improvements', 'sampleStrongAnswer'],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as InterviewEvaluation;
  return {
    ...parsed,
    overallScore: Math.max(0, Math.min(100, Math.round(Number(parsed.overallScore) || 0))),
  };
}

export interface AtsFeedback {
  score: number;
  summary: string;
  strengths: string[];
  gaps: string[];
  actionItems: string[];
  recommendedKeywords: string[];
}

export async function reviewResumeAts(resumeData: {
  fullName: string;
  headline: string;
  summary: string;
  education: Array<{ school: string; degree: string; year: string; gpa: string }>;
  skills: string[];
  projects: Array<{ name: string; stack: string; description: string }>;
  experience: Array<{ role: string; company: string; duration: string; highlights: string }>;
}): Promise<AtsFeedback> {
  const ai = getClient();

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: `Review the following student resume for ATS readiness, clarity, measurable impact, and technical internship competitiveness:\n\n${JSON.stringify(resumeData, null, 2)}`,
    system_instruction:
      'You are an experienced technical recruiter and ATS advisor helping university students land internships and entry-level roles. Be concrete and constructive.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          score: { type: 'integer', description: 'ATS readiness score 0-100.' },
          summary: { type: 'string', description: 'Concise 2 sentence assessment.' },
          strengths: { type: 'array', items: { type: 'string' } },
          gaps: { type: 'array', items: { type: 'string' } },
          actionItems: { type: 'array', items: { type: 'string' } },
          recommendedKeywords: { type: 'array', items: { type: 'string' } },
        },
        required: ['score', 'summary', 'strengths', 'gaps', 'actionItems', 'recommendedKeywords'],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as AtsFeedback;
  return {
    ...parsed,
    score: Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 0))),
  };
}

export interface RevisionBundle {
  title: string;
  summary: string;
  revisionNotes: string;
  flashcards: Array<{ front: string; back: string }>;
  practiceQuestions: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

export async function generateRevisionBundle(params: {
  sourceLabel: string;
  subjectCode?: string;
  content: string;
  language?: 'en' | 'hi';
}): Promise<RevisionBundle> {
  const ai = getClient();
  const langRule =
    params.language === 'hi'
      ? 'Write explanations and summaries in Hindi (Devanagari), keeping technical terms, code, and subject codes in English.'
      : 'Write everything in clear, concise English.';

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: `Create a compact exam revision pack from the following academic source (${params.sourceLabel}${params.subjectCode ? ` - ${params.subjectCode}` : ''}):\n\n${params.content.slice(0, 14000)}`,
    system_instruction: `You are an expert university exam prep tutor. ${langRule} Produce high-yield structured revision notes in clean markdown, 6 concise flashcards, and 4 MCQs. Do not use emojis.`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          revisionNotes: { type: 'string', description: 'Structured markdown revision notes with key points and formulas.' },
          flashcards: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                front: { type: 'string' },
                back: { type: 'string' },
              },
              required: ['front', 'back'],
            },
          },
          practiceQuestions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctIndex: { type: 'integer' },
                explanation: { type: 'string' },
              },
              required: ['question', 'options', 'correctIndex', 'explanation'],
            },
          },
        },
        required: ['title', 'summary', 'revisionNotes', 'flashcards', 'practiceQuestions'],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as RevisionBundle;
  return {
    title: parsed.title || params.sourceLabel,
    summary: parsed.summary || '',
    revisionNotes: parsed.revisionNotes || '',
    flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards.slice(0, 8) : [],
    practiceQuestions: Array.isArray(parsed.practiceQuestions) ? parsed.practiceQuestions.slice(0, 6) : [],
  };
}

export interface GeneratedExamQuestion {
  id: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  difficulty: string;
}

export async function generateExamQuiz(params: {
  examMode: 'CIE' | 'SEE' | 'Module Quiz' | 'PYQ Practice';
  subjectCode: string;
  subjectName: string;
  moduleNumber: number;
  questionCount: number;
  referenceContext?: string;
}): Promise<GeneratedExamQuestion[]> {
  const ai = getClient();
  const count = Math.max(3, Math.min(12, Math.round(params.questionCount)));
  const moduleClause = params.moduleNumber > 0 ? `focused specifically on Module ${params.moduleNumber}` : 'covering core modules evenly';
  const refClause = params.referenceContext?.trim()
    ? `\n\nUse this syllabus/topic context:\n${params.referenceContext.slice(0, 6000)}`
    : '';

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: `Generate ${count} realistic university ${params.examMode} multiple-choice questions for "${params.subjectCode} - ${params.subjectName}", ${moduleClause}.${refClause}`,
    system_instruction:
      'You are a VTU engineering exam setter. Create accurate, unambiguous MCQs with exactly 4 options each, a zero-based correctIndex (0-3), a concise explanation, a short topic label, and difficulty (Easy/Medium/Hard). No emojis.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctIndex: { type: 'integer' },
                explanation: { type: 'string' },
                topic: { type: 'string' },
                difficulty: { type: 'string' },
              },
              required: ['question', 'options', 'correctIndex', 'explanation', 'topic', 'difficulty'],
            },
          },
        },
        required: ['questions'],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{"questions":[]}';
  const parsed = JSON.parse(raw) as { questions?: Array<Omit<GeneratedExamQuestion, 'id'>> };
  const list = Array.isArray(parsed.questions) ? parsed.questions : [];
  return list.slice(0, count).map((q, idx) => ({
    id: idx + 1,
    question: q.question,
    options: Array.isArray(q.options) ? q.options.slice(0, 4) : ['A', 'B', 'C', 'D'],
    correctIndex: Math.max(0, Math.min(3, Math.round(Number(q.correctIndex) || 0))),
    explanation: q.explanation || '',
    topic: q.topic || params.subjectCode,
    difficulty: q.difficulty || 'Medium',
  }));
}

export interface CodeEvaluationResult {
  passedCount: number;
  totalCount: number;
  scorePercent: number;
  status: 'Accepted' | 'Partial' | 'Needs Fix';
  timeComplexity: string;
  spaceComplexity: string;
  summary: string;
  caseResults: Array<{
    name: string;
    input: string;
    expected: string;
    estimatedOutput: string;
    passed: boolean;
    note: string;
  }>;
  hints: string[];
  improvedSnippet: string;
}

export async function evaluateCodeSubmission(params: {
  problemTitle: string;
  description: string;
  language: string;
  code: string;
  testCases: Array<{ name: string; input: string; expected: string }>;
}): Promise<CodeEvaluationResult> {
  const ai = getClient();

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: [
      `Problem: ${params.problemTitle}`,
      `Description: ${params.description}`,
      `Language: ${params.language}`,
      `Test Cases:\n${JSON.stringify(params.testCases, null, 2)}`,
      `Student Code:\n\`\`\`${params.language.toLowerCase()}\n${params.code.slice(0, 12000)}\n\`\`\``,
      'Trace the code mentally against each test case carefully and honestly. Flag syntax errors, edge-case bugs, or wrong SQL clauses.',
    ].join('\n\n'),
    system_instruction:
      'You are a strict university programming grader evaluating code submissions WITHOUT executing them on a host OS. Return exact per-test-case dry-run trace results, honest pass/fail verdicts, Big-O complexity, hints, and a clean improved snippet if needed.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          timeComplexity: { type: 'string' },
          spaceComplexity: { type: 'string' },
          summary: { type: 'string' },
          caseResults: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                input: { type: 'string' },
                expected: { type: 'string' },
                estimatedOutput: { type: 'string' },
                passed: { type: 'boolean' },
                note: { type: 'string' },
              },
              required: ['name', 'input', 'expected', 'estimatedOutput', 'passed', 'note'],
            },
          },
          hints: { type: 'array', items: { type: 'string' } },
          improvedSnippet: { type: 'string' },
        },
        required: ['timeComplexity', 'spaceComplexity', 'summary', 'caseResults', 'hints', 'improvedSnippet'],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as Omit<CodeEvaluationResult, 'passedCount' | 'totalCount' | 'scorePercent' | 'status'>;
  const cases = Array.isArray(parsed.caseResults) ? parsed.caseResults : [];
  const totalCount = cases.length || params.testCases.length || 1;
  const passedCount = cases.filter((c) => c.passed).length;
  const scorePercent = Math.round((passedCount / totalCount) * 100);
  const status: CodeEvaluationResult['status'] =
    passedCount === totalCount && totalCount > 0 ? 'Accepted' : passedCount > 0 ? 'Partial' : 'Needs Fix';

  return {
    passedCount,
    totalCount,
    scorePercent,
    status,
    timeComplexity: parsed.timeComplexity || '—',
    spaceComplexity: parsed.spaceComplexity || '—',
    summary: parsed.summary || '',
    caseResults: cases,
    hints: Array.isArray(parsed.hints) ? parsed.hints : [],
    improvedSnippet: parsed.improvedSnippet || '',
  };
}

