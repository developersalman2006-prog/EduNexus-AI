# EduNexus AI — Smart Campus Assistant

**Learn Smarter. Prepare Better. Grow Together.**

EduNexus AI is a full-stack smart campus platform connecting academic learning, Gemini-powered tutoring, timed aptitude practice, mock interviews, PDF resume building, learning roadmaps, internship tracking, and role-based campus analytics.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, jsPDF, Lucide Icons
- **Backend:** Node.js, Express, REST APIs, Zod validation
- **AI:** Google Gemini API (`@google/genai` Interactions API, server-side only)
- **Database:** PostgreSQL with Drizzle ORM (Cloud SQL compatible)
- **Authentication:** Firebase Authentication with server-side ID token verification & role-based access control (`student`, `faculty`, `admin`)

## Local Setup (macOS / Localhost)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your credentials:
   ```bash
   cp .env.example .env
   ```
   Required variables:
   - `GEMINI_API_KEY` — Google Gemini API key (kept strictly on the server)
   - `APP_URL` — `http://localhost:3000`
   - `INITIAL_ADMIN_EMAIL` — Email address granted the `admin` role on first sign-in
   - `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD` — PostgreSQL connection parameters
   - `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` — Used only by Drizzle Kit schema push

3. **Push database schema:**
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```

4. **Start the full-stack app on localhost:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

5. **Production build check:**
   ```bash
   npm run build
   npm start
   ```

## Included Pages & Roles

- **Public:** Landing Page, Sign In / Sign Up / Forgot Password, Interactive Demo Preview
- **Student:** Dashboard, AI Assistant, Study Materials, Aptitude Practice (5 categories, timed), Mock Interviews (HR & Technical), Internship Tracker (5 stages), Resume Builder (PDF export & ATS feedback), Learning Roadmaps (4 tracks), Analytics, Announcements, Profile & Settings
- **Faculty:** Resource uploads, announcement publishing, and student activity overview
- **Admin:** Role management, departments, courses, platform metrics, and **VTU Resource Management**

## VTU Study Material & Question Paper Integration

EduNexus AI includes a normalized PostgreSQL (Drizzle ORM) database and discovery/verification workflow for **Visvesvaraya Technological University (VTU)** resources.

### Database Tables
- Taxonomy: `universities`, `branches`, `schemes`, `semesters`, `subjects`, `modules`
- Sources & Catalog: `material_sources`, `vtu_resources`, `question_papers`
- Verification & Tracking: `resource_verifications`, `user_bookmarks`, `download_history`, `broken_link_reports`, `discovery_runs`

### Student VTU Study Hub Pages
- **VTU Notes**, **Previous Year Question Papers**, **VTU Syllabus**, **Question Bank**, **Lab Materials**, **Additional Resources**, and **Bookmarks**
- Supports filtering by branch, scheme, semester, module, category, and official `vtu.ac.in` sources, plus global search, source-attributed preview/download, bookmarks, and broken link reporting.

### Discovery & Verification APIs (`/api/vtu/*`)
- Public / Authenticated read: `GET /api/vtu/taxonomy`, `GET /api/vtu/resources`, `GET /api/vtu/materials/:id/download`
- Student actions (auth required): `GET/POST /api/vtu/bookmarks`, `POST /api/vtu/track-download`, `POST /api/vtu/report-broken`
- Admin actions (admin role required): `GET /api/vtu/admin/overview`, `POST /api/vtu/admin/discover`, `POST /api/vtu/admin/recheck-links`, `PATCH /api/vtu/admin/resources/:id/approval`, `POST /api/vtu/admin/resources`, `DELETE /api/vtu/admin/resources/:type/:id`, `PATCH /api/vtu/admin/reports/:id/resolve`

### Source Verification & Safeguards
- Initial catalog entries link strictly to verified official `vtu.ac.in` pages and third-party public VTU portals — no invented PDFs or dummy downloads.
- Third-party portals are clearly attributed and never labeled as official VTU documents; the backend enforces `isOfficial = true` only for `vtu.ac.in` hostnames.
- Discovery checks `robots.txt`, blocks private/loopback/metadata IP ranges (SSRF protection), restricts crawling to each configured source domain, deduplicates by SHA-256 hash, and queues newly discovered items as `pending` for admin approval.

### Optional Scheduled Link Rechecks (Not Active by Default)
Automatic background crawls are **not** enabled automatically. On macOS or a hosted scheduler (e.g., cron / GitHub Actions), an administrator can optionally trigger periodic link rechecks by sending an authenticated `POST` request with a valid Admin Firebase ID token to:

```bash
curl -X POST http://localhost:3000/api/vtu/admin/recheck-links \
  -H "Authorization: Bearer <ADMIN_FIREBASE_ID_TOKEN>"
```

Example weekly macOS `crontab -e` entry (runs Sundays at 03:00 when your local server is running):
```cron
0 3 * * 0 curl -sf -X POST http://localhost:3000/api/vtu/admin/recheck-links -H "Authorization: Bearer <ADMIN_FIREBASE_ID_TOKEN>" >/dev/null 2>&1
```

