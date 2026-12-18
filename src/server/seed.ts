import { count, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  announcements,
  aptitudeQuestions,
  courses,
  departments,
  internships,
  studyMaterials,
} from '../db/schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeedData(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = runSeed().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

async function runSeed(): Promise<void> {
  // 1. Departments
  const [{ value: deptCount }] = await db.select({ value: count() }).from(departments);
  if (deptCount === 0) {
    await db
      .insert(departments)
      .values([
        { name: 'Computer Science', code: 'CSE', headName: 'Dr. Ramesh Kulkarni' },
        { name: 'Information Technology', code: 'IT', headName: 'Dr. Meera Nair' },
        { name: 'Data Science & AI', code: 'DSAI', headName: 'Dr. Arvind Menon' },
        { name: 'Electronics & Communication', code: 'ECE', headName: 'Dr. Kavita Sharma' },
        { name: 'Mechanical Engineering', code: 'ME', headName: 'Dr. Suresh Rao' },
      ])
      .onConflictDoNothing();
  }

  // 2. Courses
  const [{ value: courseCount }] = await db.select({ value: count() }).from(courses);
  if (courseCount === 0) {
    const allDepts = await db.select().from(departments);
    const deptByCode = new Map(allDepts.map((d) => [d.code, d.id]));
    const cseId = deptByCode.get('CSE');
    const dsaiId = deptByCode.get('DSAI');
    const itId = deptByCode.get('IT');
    const eceId = deptByCode.get('ECE');

    if (cseId && dsaiId && itId && eceId) {
      await db
        .insert(courses)
        .values([
          { title: 'Data Structures & Algorithms', code: 'CS301', departmentId: cseId, semester: 3, description: 'Trees, graphs, dynamic programming, and asymptotic analysis.' },
          { title: 'Database Management Systems', code: 'CS401', departmentId: cseId, semester: 4, description: 'Relational algebra, normalization, indexing, SQL, and transactions.' },
          { title: 'Operating Systems', code: 'CS402', departmentId: cseId, semester: 4, description: 'Scheduling, deadlocks, memory management, and file systems.' },
          { title: 'Machine Learning Foundations', code: 'AI501', departmentId: dsaiId, semester: 5, description: 'Supervised and unsupervised learning, model evaluation, and regularization.' },
          { title: 'Computer Networks', code: 'IT502', departmentId: itId, semester: 5, description: 'TCP/IP stack, HTTP, routing algorithms, DNS, and network security basics.' },
          { title: 'Digital Signal Processing', code: 'EC403', departmentId: eceId, semester: 4, description: 'Discrete-time signals, FFT, FIR and IIR filter design.' },
        ])
        .onConflictDoNothing();
    }
  }

  // 3. Study Materials (clearly labeled sample notes)
  const [{ value: matCount }] = await db.select({ value: count() }).from(studyMaterials);
  if (matCount === 0) {
    await db.insert(studyMaterials).values([
      {
        title: 'DBMS Normalization & ACID Transactions Guide',
        description: 'Complete exam-ready notes covering 1NF through BCNF, canonical cover, serializability, and two-phase locking.',
        subject: 'Database Management Systems',
        department: 'Computer Science',
        semester: 4,
        fileType: 'PDF NOTES',
        fileName: 'dbms-normalization-acid-guide.txt',
        fileContent: `DBMS NORMALIZATION & ACID TRANSACTIONS GUIDE (EduNexus AI Sample Note)\n\n1. Normal Forms\n- 1NF: Atomic column values, no repeating groups.\n- 2NF: In 1NF and no partial dependency on part of a composite candidate key.\n- 3NF: In 2NF and no transitive dependency of non-prime attributes.\n- BCNF: For every non-trivial FD X -> Y, X is a super key.\n\n2. ACID Properties\n- Atomicity: All operations succeed or none take effect.\n- Consistency: Preserves schema constraints and business invariants.\n- Isolation: Concurrent transactions execute as if serialized.\n- Durability: Committed changes survive crashes via WAL.\n`,
        uploadedByName: 'Dr. Ramesh Kulkarni',
        downloadCount: 42,
        isDemo: true,
      },
      {
        title: 'Data Structures: Graph Traversal & Shortest Paths',
        description: 'BFS, DFS, Dijkstra, Bellman-Ford, and topological sort with complexity tables and pseudocode.',
        subject: 'Data Structures & Algorithms',
        department: 'Computer Science',
        semester: 3,
        fileType: 'STUDY GUIDE',
        fileName: 'dsa-graphs-shortest-paths.txt',
        fileContent: `GRAPH TRAVERSAL & SHORTEST PATHS (EduNexus AI Sample Note)\n\n- BFS: Queue-based, O(V + E), finds shortest path in unweighted graphs.\n- DFS: Stack/recursion, O(V + E), cycle detection and topological ordering.\n- Dijkstra: Priority queue, O((V + E) log V), non-negative edge weights only.\n- Bellman-Ford: O(VE), supports negative weights and detects negative cycles.\n`,
        uploadedByName: 'Dr. Ramesh Kulkarni',
        downloadCount: 68,
        isDemo: true,
      },
      {
        title: 'Operating Systems: Process Scheduling & Deadlocks',
        description: 'Comparative overview of FCFS, SJF, Round Robin, Banker’s Algorithm, and deadlock prevention conditions.',
        subject: 'Operating Systems',
        department: 'Computer Science',
        semester: 4,
        fileType: 'LECTURE SUMMARY',
        fileName: 'os-scheduling-deadlocks.txt',
        fileContent: `OPERATING SYSTEMS: SCHEDULING & DEADLOCKS (EduNexus AI Sample Note)\n\nDeadlock Coffman Conditions:\n1. Mutual Exclusion\n2. Hold and Wait\n3. No Preemption\n4. Circular Wait\n\nScheduling Algorithms:\n- FCFS: Simple, suffers from convoy effect.\n- SJF: Optimal average waiting time, risk of starvation.\n- Round Robin: Time quantum based, fair for interactive workloads.\n`,
        uploadedByName: 'Dr. Meera Nair',
        downloadCount: 35,
        isDemo: true,
      },
      {
        title: 'Machine Learning Evaluation Metrics Cheat Sheet',
        description: 'Precision, recall, F1 score, ROC-AUC, cross-validation strategies, and bias-variance trade-off.',
        subject: 'Machine Learning Foundations',
        department: 'Data Science & AI',
        semester: 5,
        fileType: 'CHEAT SHEET',
        fileName: 'ml-evaluation-metrics.txt',
        fileContent: `ML EVALUATION METRICS (EduNexus AI Sample Note)\n\n- Precision = TP / (TP + FP)\n- Recall = TP / (TP + FN)\n- F1 Score = 2 * (Precision * Recall) / (Precision + Recall)\n- Bias-Variance: High bias underfits; high variance overfits.\n`,
        uploadedByName: 'Dr. Arvind Menon',
        downloadCount: 54,
        isDemo: true,
      },
      {
        title: 'Computer Networks: HTTP/2, TCP Handshake & DNS',
        description: 'Structured revision sheet for interviews and semester exams covering layer-by-layer packet flow.',
        subject: 'Computer Networks',
        department: 'Information Technology',
        semester: 5,
        fileType: 'REVISION PACK',
        fileName: 'cn-http-tcp-dns.txt',
        fileContent: `COMPUTER NETWORKS REVISION PACK (EduNexus AI Sample Note)\n\n- TCP 3-Way Handshake: SYN -> SYN-ACK -> ACK.\n- DNS Resolution: Root -> TLD -> Authoritative nameserver.\n- HTTP/2: Multiplexing over a single TCP connection, header compression.\n`,
        uploadedByName: 'Dr. Meera Nair',
        downloadCount: 29,
        isDemo: true,
      },
      {
        title: 'Signals & Systems: Discrete Fourier Transform Primer',
        description: 'Intuitive derivations and worked numerical examples for FFT butterfly operations.',
        subject: 'Digital Signal Processing',
        department: 'Electronics & Communication',
        semester: 4,
        fileType: 'PDF NOTES',
        fileName: 'dsp-dft-fft-primer.txt',
        fileContent: `DISCRETE FOURIER TRANSFORM PRIMER (EduNexus AI Sample Note)\n\nDirect DFT requires O(N^2) complex multiplications.\nCooley-Tukey FFT reduces this to O(N log N) by recursively decomposing even and odd indexed samples.\n`,
        uploadedByName: 'Dr. Kavita Sharma',
        downloadCount: 18,
        isDemo: true,
      },
    ]);
  }

  // 4. Announcements
  const [{ value: annCount }] = await db.select({ value: count() }).from(announcements);
  if (annCount === 0) {
    await db.insert(announcements).values([
      {
        title: 'Autumn Semester Aptitude Mock Drive Open',
        body: 'All 3rd and 4th year students are encouraged to complete at least one timed quiz in each Aptitude category before Friday. Top performers will be shortlisted for interview mentorship slots.',
        category: 'Placement',
        targetRole: 'all',
        authorName: 'Campus Placement Cell',
        pinned: true,
      },
      {
        title: 'Updated DBMS & OS Revision Notes Available',
        body: 'Faculty from the Computer Science department uploaded concise revision sheets covering normalization, transactions, scheduling, and deadlock handling under Study Materials.',
        category: 'Academic',
        targetRole: 'student',
        authorName: 'Dr. Ramesh Kulkarni',
        pinned: false,
      },
      {
        title: 'Resume Review Workshop — Career Center Room 204',
        body: 'Bring your exported EduNexus AI resume PDF for one-on-one recruiter feedback sessions next Wednesday from 2:00 PM to 5:00 PM.',
        category: 'Event',
        targetRole: 'all',
        authorName: 'Campus Career Hub',
        pinned: false,
      },
    ]);
  }

  // 5. Aptitude Questions (all 5 categories)
  const [{ value: qCount }] = await db.select({ value: count() }).from(aptitudeQuestions);
  if (qCount === 0) {
    await db.insert(aptitudeQuestions).values([
      // Quantitative Aptitude
      {
        category: 'Quantitative Aptitude',
        questionText: 'A train 180 m long passes a telegraph pole in 9 seconds. What is the speed of the train in km/h?',
        optionsJson: JSON.stringify(['60 km/h', '72 km/h', '80 km/h', '54 km/h']),
        correctIndex: 1,
        explanation: 'Speed = 180 m / 9 s = 20 m/s. Converting to km/h: 20 × (18/5) = 72 km/h.',
        difficulty: 'Easy',
      },
      {
        category: 'Quantitative Aptitude',
        questionText: 'If the cost price of 20 articles equals the selling price of 16 articles, what is the profit percentage?',
        optionsJson: JSON.stringify(['20%', '25%', '16%', '30%']),
        correctIndex: 1,
        explanation: 'Let CP of 1 article = 1. CP of 16 = 16, SP of 16 = 20. Profit % = (4 / 16) × 100 = 25%.',
        difficulty: 'Easy',
      },
      {
        category: 'Quantitative Aptitude',
        questionText: 'Two pipes A and B can fill a tank in 12 and 15 hours respectively. If both are opened together, how long will they take?',
        optionsJson: JSON.stringify(['6 hours 40 minutes', '7 hours', '6 hours 20 minutes', '5 hours 50 minutes']),
        correctIndex: 0,
        explanation: 'Combined rate = 1/12 + 1/15 = 9/60 = 3/20 per hour. Time = 20/3 hours = 6 hours 40 minutes.',
        difficulty: 'Medium',
      },
      // Logical Reasoning
      {
        category: 'Logical Reasoning',
        questionText: 'Find the next number in the series: 3, 7, 15, 31, 63, ?',
        optionsJson: JSON.stringify(['125', '127', '129', '120']),
        correctIndex: 1,
        explanation: 'Each term follows 2n + 1: 63 × 2 + 1 = 127.',
        difficulty: 'Easy',
      },
      {
        category: 'Logical Reasoning',
        questionText: 'If all engineers are problem solvers and some problem solvers are designers, which statement must be true?',
        optionsJson: JSON.stringify([
          'All designers are engineers',
          'Some engineers are designers',
          'None of the conclusions definitely follow',
          'No designer is an engineer',
        ]),
        correctIndex: 2,
        explanation: 'The overlap between problem solvers and designers does not guarantee overlap with engineers.',
        difficulty: 'Medium',
      },
      {
        category: 'Logical Reasoning',
        questionText: 'Pointing to a photograph, Maya said, "He is the son of the only daughter of my father." How is the boy related to Maya?',
        optionsJson: JSON.stringify(['Brother', 'Son', 'Nephew', 'Cousin']),
        correctIndex: 1,
        explanation: 'The only daughter of Maya’s father is Maya herself. Therefore, the boy is her son.',
        difficulty: 'Easy',
      },
      // Verbal Ability
      {
        category: 'Verbal Ability',
        questionText: 'Choose the word closest in meaning to "PRAGMATIC".',
        optionsJson: JSON.stringify(['Idealistic', 'Practical', 'Ambiguous', 'Reluctant']),
        correctIndex: 1,
        explanation: 'Pragmatic means dealing with things sensibly and realistically based on practical considerations.',
        difficulty: 'Easy',
      },
      {
        category: 'Verbal Ability',
        questionText: 'Select the grammatically correct sentence.',
        optionsJson: JSON.stringify([
          'Neither the students nor the professor were present.',
          'Neither the students nor the professor was present.',
          'Neither the professor nor the students was present.',
          'Neither the students or the professor was present.',
        ]),
        correctIndex: 1,
        explanation: 'With "neither...nor", the verb agrees with the nearest subject ("the professor", singular -> "was").',
        difficulty: 'Medium',
      },
      {
        category: 'Verbal Ability',
        questionText: 'Identify the antonym of "CONCISE".',
        optionsJson: JSON.stringify(['Brief', 'Verbose', 'Precise', 'Succinct']),
        correctIndex: 1,
        explanation: 'Verbose means using more words than needed, which is the direct opposite of concise.',
        difficulty: 'Easy',
      },
      // Technical Questions
      {
        category: 'Technical Questions',
        questionText: 'What is the average-case time complexity of searching for an element in a balanced Binary Search Tree?',
        optionsJson: JSON.stringify(['O(1)', 'O(log n)', 'O(n)', 'O(n log n)']),
        correctIndex: 1,
        explanation: 'A balanced BST halves the remaining search space at each comparison, giving O(log n).',
        difficulty: 'Easy',
      },
      {
        category: 'Technical Questions',
        questionText: 'Which SQL clause filters grouped records after aggregation?',
        optionsJson: JSON.stringify(['WHERE', 'GROUP BY', 'HAVING', 'ORDER BY']),
        correctIndex: 2,
        explanation: 'WHERE filters individual rows before grouping; HAVING filters aggregated groups.',
        difficulty: 'Easy',
      },
      {
        category: 'Technical Questions',
        questionText: 'Which HTTP status code indicates that a request succeeded and created a new resource?',
        optionsJson: JSON.stringify(['200 OK', '201 Created', '204 No Content', '302 Found']),
        correctIndex: 1,
        explanation: '201 Created specifically signals that one or more new resources were created by the request.',
        difficulty: 'Easy',
      },
      // Data Interpretation
      {
        category: 'Data Interpretation',
        questionText: 'A department placed 72 out of 90 eligible students in 2025, and 96 out of 120 in 2026. How did the placement percentage change?',
        optionsJson: JSON.stringify([
          'Increased by 4%',
          'Decreased by 4%',
          'Remained unchanged at 80%',
          'Increased by 20%',
        ]),
        correctIndex: 2,
        explanation: '72 / 90 = 80% and 96 / 120 = 80%. The placement rate stayed unchanged at 80%.',
        difficulty: 'Medium',
      },
      {
        category: 'Data Interpretation',
        questionText: 'Quarterly SaaS revenue (in $K) was Q1: 120, Q2: 150, Q3: 180, Q4: 210. What is the percentage growth from Q1 to Q4?',
        optionsJson: JSON.stringify(['65%', '70%', '75%', '80%']),
        correctIndex: 2,
        explanation: 'Growth = (210 - 120) / 120 × 100 = 90 / 120 × 100 = 75%.',
        difficulty: 'Easy',
      },
      {
        category: 'Data Interpretation',
        questionText: 'Out of 400 survey responses, 35% chose AI Engineering, 25% Data Analytics, and the rest Web Systems. How many chose Web Systems?',
        optionsJson: JSON.stringify(['140', '160', '180', '200']),
        correctIndex: 1,
        explanation: 'Remaining percentage = 100% - (35% + 25%) = 40%. 40% of 400 = 160 students.',
        difficulty: 'Easy',
      },
    ]);
  }

  // 6. Internships (clearly marked demo sample opportunities)
  const [{ value: internCount }] = await db.select({ value: count() }).from(internships);
  if (internCount === 0) {
    await db.insert(internships).values([
      {
        company: 'Northstar Systems',
        roleTitle: 'Software Engineering Intern',
        location: 'Bengaluru',
        stipend: '₹35,000 / mo',
        workMode: 'Hybrid',
        deadline: '2027-01-20',
        requiredSkills: 'TypeScript, React, SQL, REST APIs',
        description: 'Build internal developer portals and customer-facing analytics views alongside senior platform engineers.',
        applyUrl: 'https://example.com/careers/northstar-swe',
        isDemo: true,
      },
      {
        company: 'Veridian Analytics',
        roleTitle: 'Data Analytics Intern',
        location: 'Hyderabad',
        stipend: '₹28,000 / mo',
        workMode: 'Remote',
        deadline: '2027-01-28',
        requiredSkills: 'SQL, Python, Pandas, Power BI',
        description: 'Clean multi-source product telemetry, write analytical SQL queries, and deliver weekly KPI readouts.',
        applyUrl: 'https://example.com/careers/veridian-data',
        isDemo: true,
      },
      {
        company: 'Helios Labs',
        roleTitle: 'Applied AI Engineering Intern',
        location: 'Pune',
        stipend: '₹42,000 / mo',
        workMode: 'On-site',
        deadline: '2027-02-05',
        requiredSkills: 'Python, Prompt Engineering, RAG, Evaluation',
        description: 'Prototype retrieval-augmented document assistants and measure citation accuracy on academic datasets.',
        applyUrl: 'https://example.com/careers/helios-ai',
        isDemo: true,
      },
      {
        company: 'Kestrel Cloud',
        roleTitle: 'Backend API & Database Intern',
        location: 'Chennai',
        stipend: '₹32,000 / mo',
        workMode: 'Hybrid',
        deadline: '2027-02-12',
        requiredSkills: 'Node.js, PostgreSQL, Express, Git',
        description: 'Design normalized schemas, optimize slow queries, and ship authenticated Express microservices.',
        applyUrl: 'https://example.com/careers/kestrel-backend',
        isDemo: true,
      },
      {
        company: 'Crestline FinTech',
        roleTitle: 'Product & QA Automation Intern',
        location: 'Mumbai',
        stipend: '₹26,000 / mo',
        workMode: 'Remote',
        deadline: '2027-02-18',
        requiredSkills: 'JavaScript, API Testing, SQL, Documentation',
        description: 'Collaborate with product managers to validate checkout flows and automate regression test suites.',
        applyUrl: 'https://example.com/careers/crestline-qa',
        isDemo: true,
      },
    ]);
  }
}

export async function logUserActivity(
  userId: number,
  actionType: string,
  title: string,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  const { activityLogs } = await import('../db/schema.ts');
  await db.insert(activityLogs).values({
    userId,
    actionType,
    title,
    metadataJson: JSON.stringify(metadata),
  });
}

export async function getDepartmentNames(): Promise<string[]> {
  const rows = await db.select({ name: departments.name }).from(departments);
  return rows.map((r) => r.name);
}

export async function getUserById(id: number) {
  const { users } = await import('../db/schema.ts');
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return rows[0] ?? null;
}
