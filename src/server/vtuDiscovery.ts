import crypto from 'crypto';
import { eq, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  branches,
  discoveryRuns,
  labMaterials,
  materialSources,
  questionPapers,
  resourceSyncLogs,
  resourceVerifications,
  schemes,
  subjects,
  syllabusDocuments,
  universities,
  vtuResources,
} from '../db/schema.ts';

const REQUEST_TIMEOUT_MS = 10000;
const MAX_HTML_BYTES = 2_000_000;
const MAX_DISCOVERED_PER_SOURCE = 24;
const MAX_PYQFINDER_PER_SYNC = 120;
const RATE_LIMIT_DELAY_MS = 250;
const USER_AGENT = 'EduNexusAI-AcademicIndexer/1.0 (+https://vtu.ac.in/)';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  'metadata.google.internal',
]);

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isPrivateOrBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOSTNAMES.has(host)) return true;
  if (host.endsWith('.local') || host.endsWith('.internal')) return true;

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) {
    return true;
  }
  return false;
}

export function validateSafePublicUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (isPrivateOrBlockedHost(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isOfficialVtuHost(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host === 'vtu.ac.in' || host.endsWith('.vtu.ac.in');
  } catch {
    return false;
  }
}

export function computeResourceHash(url: string, subjectCode = ''): string {
  const normalizedUrl = url
    .trim()
    .toLowerCase()
    .replace(/#.*$/, '')
    .replace(/\/+$/, '');
  const payload = `${normalizedUrl}::${subjectCode.trim().toUpperCase()}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export interface UrlCheckResult {
  httpStatus: number | null;
  contentType: string;
  isReachable: boolean;
  isPdf: boolean;
  errorMessage: string;
}

export async function verifyResourceUrl(rawUrl: string): Promise<UrlCheckResult> {
  const parsed = validateSafePublicUrl(rawUrl);
  if (!parsed) {
    return {
      httpStatus: null,
      contentType: '',
      isReachable: false,
      isPdf: false,
      errorMessage: 'URL rejected (unsupported protocol or private network address).',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    let res = await fetch(parsed.toString(), {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT },
    });

    if (res.status === 405 || res.status === 501) {
      res = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Range: 'bytes=0-1024',
        },
      });
    }

    const finalParsed = validateSafePublicUrl(res.url || parsed.toString());
    if (!finalParsed) {
      return {
        httpStatus: res.status,
        contentType: '',
        isReachable: false,
        isPdf: false,
        errorMessage: 'Redirect target was blocked for safety.',
      };
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isPdf =
      contentType.includes('application/pdf') ||
      finalParsed.pathname.toLowerCase().endsWith('.pdf');
    const isReachable = res.status >= 200 && res.status < 400;

    return {
      httpStatus: res.status,
      contentType: contentType.slice(0, 120),
      isReachable,
      isPdf,
      errorMessage: isReachable ? '' : `HTTP ${res.status}`,
    };
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? 'Request timed out'
        : err instanceof Error
        ? err.message.slice(0, 180)
        : 'Network error';
    return {
      httpStatus: null,
      contentType: '',
      isReachable: false,
      isPdf: false,
      errorMessage: message,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkRobotsAllowed(baseUrl: string): Promise<boolean> {
  const parsed = validateSafePublicUrl(baseUrl);
  if (!parsed) return false;

  const robotsUrl = `${parsed.origin}/robots.txt`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(robotsUrl, {
      method: 'GET',
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT },
    });
    if (!res.ok) {
      return res.status === 404;
    }
    const text = (await res.text()).slice(0, 50_000);
    const lines = text.split(/\r?\n/);
    let appliesToAll = false;
    for (const rawLine of lines) {
      const line = rawLine.split('#')[0].trim();
      if (!line) continue;
      if (/^user-agent:\s*\*$/i.test(line)) {
        appliesToAll = true;
      } else if (/^user-agent:/i.test(line)) {
        appliesToAll = false;
      } else if (appliesToAll && /^disallow:\s*\/\s*$/i.test(line)) {
        return false;
      }
    }
    return true;
  } catch {
    return true;
  } finally {
    clearTimeout(timeout);
  }
}

export interface ExtractedMetadata {
  subjectCode: string;
  branchCode: string;
  semesterNumber: number;
  schemeYear: number | null;
  moduleNumber: number;
  resourceKind: 'notes' | 'question_paper' | 'syllabus' | 'question_bank' | 'lab' | 'additional';
  materialCategory: string;
  examType: string;
  academicYear: string;
}

function inferBranchCode(text: string, subjectCode: string): string {
  const upper = `${text} ${subjectCode}`.toUpperCase();
  if (/AIML|AI\s*&?\s*ML|\bBAI[L]?\d|\b1BAIA/.test(upper)) return 'AIML';
  if (/\bBIS[L]?\d|\bISE\b|INFORMATION SCIENCE/.test(upper)) return 'ISE';
  if (/\bBCS[L]?\d|\bCSE\b|COMPUTER SCIENCE/.test(upper)) return 'CSE';
  if (/\bBEC[L]?\d|\bECE\b|ELECTRONICS\s*&?\s*COMM/.test(upper)) return 'ECE';
  if (/\bBEE[L]?\d|\bEEE\b|ELECTRICAL/.test(upper)) return 'EEE';
  if (/\bBME[L]?\d|\bMECH|\bME\b/.test(upper)) return 'ME';
  if (/\bBCV[L]?\d|CIVIL|\bCV\b/.test(upper)) return 'CV';
  if (/\bBBT[L]?\d|BIOTECH/.test(upper)) return 'BT';
  return 'CSE';
}

export function extractVtuMetadata(title: string, url: string): ExtractedMetadata {
  const text = `${title} ${url}`;
  const lower = text.toLowerCase();

  const codeMatch = text
    .toUpperCase()
    .match(/\b(1B[A-Z]{2,4}\d{3}[A-Z]?|B[A-Z]{2,5}\d{3}[A-Z]?|2[12][A-Z]{2,3}\d{2,3}[A-Z]?|1[578][A-Z]{2,3}\d{2,3}[A-Z]?)\b/);
  const subjectCode = codeMatch ? codeMatch[1] : '';
  const branchCode = inferBranchCode(text, subjectCode);

  let semesterNumber = 0;
  const semMatch = lower.match(/(?:sem(?:ester)?[\s_-]*([1-8])|\b([1-8])(?:st|nd|rd|th)[\s_-]*sem)/i);
  if (semMatch) {
    semesterNumber = Number(semMatch[1] || semMatch[2]);
  } else if (subjectCode) {
    const dMatch = subjectCode.match(/([1-8])\d{2}/) || subjectCode.match(/([1-8])\d$/);
    if (dMatch) {
      const candidate = Number(dMatch[1]);
      if (candidate >= 1 && candidate <= 8) semesterNumber = candidate;
    }
  }

  let schemeYear: number | null = null;
  if (/2025syll|\b2025\b|25[\s_-]*scheme/i.test(text)) schemeYear = 2025;
  else if (/2022syll|2022_3to8|\b2022\b|22[\s_-]*scheme/i.test(text)) schemeYear = 2022;
  else if (/2021syll|\b2021\b|21[\s_-]*scheme/i.test(text)) schemeYear = 2021;
  else if (/2018syll|\b2018\b|18[\s_-]*scheme/i.test(text)) schemeYear = 2018;
  else if (/^B[A-Z]/i.test(subjectCode)) schemeYear = 2022;

  let moduleNumber = 0;
  const modMatch = lower.match(/module[\s_-]*([1-5])|\bmod[\s_-]*([1-5])/i);
  if (modMatch) moduleNumber = Number(modMatch[1] || modMatch[2]);

  const yearMatch = text.match(/\b(202[0-7](?:[-/]\d{2,4})?)\b/);
  const academicYear = yearMatch ? yearMatch[1] : '';

  let resourceKind: ExtractedMetadata['resourceKind'] = 'notes';
  let materialCategory = 'Subject Notes';
  let examType = '';

  if (lower.includes('/pdf/qp/') || (lower.includes('model') && (lower.includes('paper') || lower.includes('mqp')))) {
    resourceKind = 'question_paper';
    materialCategory = 'Model Paper';
    examType = 'Model Paper';
  } else if (lower.includes('question paper') || lower.includes('pyq') || /\bsee\b/.test(lower) || /\bcie\b/.test(lower)) {
    resourceKind = 'question_paper';
    examType = /\bcie\b/.test(lower) ? 'CIE' : /\bsee\b/.test(lower) ? 'SEE' : 'Previous Year';
    materialCategory = examType === 'Previous Year' ? 'Previous Year' : `${examType} Question Paper`;
  } else if (lower.includes('syllabus') || lower.includes('scheme') || lower.includes('syll')) {
    resourceKind = 'syllabus';
    materialCategory = 'Syllabus PDF';
  } else if (lower.includes('question bank') || lower.includes('important question')) {
    resourceKind = 'question_bank';
    materialCategory = lower.includes('important') ? 'Important Questions' : 'Question Bank';
  } else if (lower.includes('lab') || lower.includes('manual') || lower.includes('viva') || /^[a-z]+l\d{3}/i.test(subjectCode)) {
    resourceKind = 'lab';
    materialCategory = lower.includes('viva') ? 'Viva Questions' : 'Lab Manual';
  } else if (lower.includes('handwritten')) {
    resourceKind = 'notes';
    materialCategory = 'Handwritten Notes';
  } else if (lower.includes('assignment') || lower.includes('seminar') || lower.includes('project')) {
    resourceKind = 'additional';
    materialCategory = lower.includes('assignment') ? 'Assignment' : 'Study Resource';
  }

  return {
    subjectCode,
    branchCode,
    semesterNumber,
    schemeYear,
    moduleNumber,
    resourceKind,
    materialCategory,
    examType,
    academicYear,
  };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const RELEVANT_LINK_PATTERN = /(pdf|syllabus|scheme|model|question|paper|mqp|notes|lab|manual|bcs|bai|bec|bee|bme|bcv|bbt|bmats|module|bank|sem)/i;
const NON_ACADEMIC_PDF_PATTERN = /(affiliation|antiragging|grievance|ombudsperson|12b\.pdf|coc-regulations|cob-regulations|equivalence|readmission|phd-manual|exam_manual|pgdhc|b\.sc_\.-honours|m\.plan_regulations|research-centres|4837\.pdf|mba\.pdf|notification-05112021|guidelines\.pdf|application\.pdf|details\.pdf)/i;

interface DiscoveredCandidate {
  url: string;
  title: string;
  isPdf: boolean;
  subjectCode?: string;
  subjectName?: string;
  branchCode?: string;
  schemeYear?: number | null;
  semesterNumber?: number;
  academicYear?: string;
  examType?: string;
  resourceKind?: ExtractedMetadata['resourceKind'];
  materialCategory?: string;
  paperSet?: string;
  description?: string;
  skipLiveHeadCheck?: boolean;
}

function mapPyqBranchToCode(rawBranch: string): string {
  const b = (rawBranch || '').toLowerCase();
  if (b.includes('artificial intelligence') || b.includes('aiml') || b.includes('ai & ml')) return 'AIML';
  if (b.includes('biotech')) return 'BT';
  if (b.includes('electrical')) return 'EEE';
  if (b.includes('electronics')) return 'ECE';
  if (b.includes('information science')) return 'ISE';
  if (b.includes('civil')) return 'CV';
  if (b.includes('mechanical')) return 'ME';
  return 'CSE';
}

function extractVtusyncPyqData(html: string): DiscoveredCandidate[] {
  const match = html.match(/var\s+VQP_DATA\s*=\s*(\{[\s\S]*?\});/);
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[1]) as {
      papers?: Array<{
        scheme?: string;
        branch?: string;
        semester?: string;
        subjectName?: string;
        name?: string;
        month?: string;
        year?: string;
        url?: string;
      }>;
    };
    const papers = Array.isArray(parsed.papers) ? parsed.papers : [];
    const results: DiscoveredCandidate[] = [];
    const seen = new Set<string>();

    // Prefer diverse branches and recent years (2026 -> 2023)
    const sorted = [...papers].sort((a, b) => Number(b.year || 0) - Number(a.year || 0));
    const perBranchCount = new Map<string, number>();

    for (const p of sorted) {
      if (results.length >= MAX_PYQFINDER_PER_SYNC) break;
      const url = (p.url || '').trim();
      if (!url || !validateSafePublicUrl(url) || seen.has(url)) continue;

      const branchCode = mapPyqBranchToCode(p.branch || '');
      const countForBranch = perBranchCount.get(branchCode) || 0;
      if (countForBranch >= 20) continue; // Ensure broad branch coverage (AIML, CSE, ECE, EEE, ME, CV, BT)

      const rawSubj = (p.subjectName || '').trim();
      const codeMatch = rawSubj.toUpperCase().match(/^([A-Z0-9]{5,10})\s*[-–:]\s*(.*)$/);
      const subjectCode = codeMatch ? codeMatch[1] : extractVtuMetadata(rawSubj, url).subjectCode;
      const subjectName = codeMatch ? codeMatch[2].trim() : rawSubj;
      const schemeYear = (p.scheme || '').includes('2025')
        ? 2025
        : (p.scheme || '').includes('2021')
        ? 2021
        : (p.scheme || '').includes('2018')
        ? 2018
        : 2022;
      const semesterNumber = Number(p.semester || 0) || 0;
      const year = (p.year || '').trim();
      const month = (p.month || '').trim();
      const label = (p.name || `${subjectCode} ${month} ${year}`).trim();

      seen.add(url);
      perBranchCount.set(branchCode, countForBranch + 1);
      results.push({
        url,
        title: `${subjectCode ? `${subjectCode} — ` : ''}${subjectName || label} (${month ? `${month} ` : ''}${year || 'PYQ'})`,
        isPdf: false, // Google Drive /preview link is an HTML preview wrapper, not a direct %PDF- stream
        subjectCode,
        subjectName: subjectName || rawSubj,
        branchCode,
        schemeYear,
        semesterNumber,
        academicYear: year,
        examType: 'Previous Year',
        resourceKind: 'question_paper',
        materialCategory: 'Previous Year',
        paperSet: label,
        description: `Indexed from VTUSync PYQ Finder (${p.branch || branchCode}, ${p.scheme || `${schemeYear} Scheme`}, Sem ${semesterNumber || '?'}). Hosted externally on Google Drive.`,
        skipLiveHeadCheck: true,
      });
    }
    return results;
  } catch {
    return [];
  }
}

function extractLinksFromHtml(
  html: string,
  pageUrl: string,
  allowedDomain: string,
  allowVtuOfficialLinks = false,
): DiscoveredCandidate[] {
  const results: DiscoveredCandidate[] = [];
  const seen = new Set<string>();
  const regex = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(html)) !== null && results.length < MAX_DISCOVERED_PER_SOURCE) {
    const rawHref = match[1].trim();
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('javascript:')) {
      continue;
    }
    const rawLabel = decodeHtmlEntities(match[2]);
    let resolved: URL;
    try {
      resolved = new URL(rawHref, pageUrl);
    } catch {
      continue;
    }

    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue;
    if (isPrivateOrBlockedHost(resolved.hostname)) continue;

    // Never crawl search query paths disallowed by vtucircle robots.txt
    if (resolved.hostname.includes('vtucircle.com') && resolved.search.includes('s=')) continue;

    const hostClean = resolved.hostname.replace(/^www\./i, '').toLowerCase();
    const allowedClean = allowedDomain.replace(/^www\./i, '').toLowerCase();
    const isSameDomain = hostClean === allowedClean || hostClean.endsWith(`.${allowedClean}`);
    const isOfficialPdf = allowVtuOfficialLinks && isOfficialVtuHost(resolved.toString()) && resolved.pathname.toLowerCase().endsWith('.pdf');

    if (!isSameDomain && !isOfficialPdf) {
      continue;
    }

    const urlStr = resolved.toString().replace(/#.*$/, '');
    const isPdf = resolved.pathname.toLowerCase().endsWith('.pdf');
    if (isPdf && NON_ACADEMIC_PDF_PATTERN.test(urlStr)) {
      continue;
    }
    if (!isPdf && !RELEVANT_LINK_PATTERN.test(`${urlStr} ${rawLabel}`)) {
      continue;
    }
    if (seen.has(urlStr)) continue;
    seen.add(urlStr);

    const fallbackTitle = decodeURIComponent(resolved.pathname.split('/').pop() || rawLabel)
      .replace(/\.pdf$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    const title = (rawLabel.length >= 4 && rawLabel.toLowerCase() !== '1st set (pdf)' && rawLabel.toLowerCase() !== '2nd set (pdf)'
      ? rawLabel
      : fallbackTitle
    ).slice(0, 160);
    if (title.length < 4) continue;

    results.push({ url: urlStr, title, isPdf });
  }

  return results;
}

async function fetchHtmlPage(url: string): Promise<{ ok: boolean; status: number | null; contentType: string; html: string; error: string }> {
  const safeUrl = validateSafePublicUrl(url);
  if (!safeUrl) {
    return { ok: false, status: null, contentType: '', html: '', error: 'Invalid or restricted URL' };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    const ct = (res.headers.get('content-type') || '').slice(0, 120);
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        contentType: ct,
        html: '',
        error: res.status === 403
          ? 'HTTP 403 Forbidden (server access restricted; access protections respected)'
          : `HTTP ${res.status}`,
      };
    }
    const raw = await res.text();
    return { ok: true, status: res.status, contentType: ct, html: raw.slice(0, MAX_HTML_BYTES), error: '' };
  } catch (err) {
    const msg = err instanceof Error && err.name === 'AbortError' ? 'Request timed out' : err instanceof Error ? err.message.slice(0, 160) : 'Fetch failed';
    return { ok: false, status: null, contentType: '', html: '', error: msg };
  } finally {
    clearTimeout(timeout);
  }
}

export interface SingleSourceSyncResult {
  sourceId: number;
  sourceName: string;
  sourceUrl: string;
  status: 'success' | 'partial' | 'blocked' | 'failed';
  httpStatus: number | null;
  discoveredCount: number;
  importedCount: number;
  duplicateCount: number;
  updatedCount: number;
  brokenCount: number;
  errorMessage: string;
  notes: string;
}

export async function syncSingleSource(sourceId: number, triggeredByUserId: number | null): Promise<SingleSourceSyncResult> {
  const [source] = await db.select().from(materialSources).where(eq(materialSources.id, sourceId)).limit(1);
  if (!source) {
    throw new Error('Resource source not found.');
  }

  const startedAt = new Date();
  const [defaultUni] = await db.select().from(universities).limit(1);
  const allSchemes = await db.select().from(schemes);
  const allSubjects = await db.select().from(subjects);
  const allBranches = await db.select().from(branches);

  const schemeByYear = new Map(allSchemes.map((s) => [s.year, s]));
  const branchByCode = new Map(allBranches.map((b) => [b.code.toUpperCase(), b]));
  const subjectByCode = new Map(allSubjects.map((s) => [s.code.toUpperCase(), s]));
  const cseBranch = branchByCode.get('CSE') ?? allBranches[0];

  const writeLogAndSourceStatus = async (res: SingleSourceSyncResult) => {
    const statusSummary = res.errorMessage
      ? res.errorMessage
      : `Scanned ${res.discoveredCount} · ${res.importedCount} new pending · ${res.duplicateCount} duplicates`;
    await db
      .update(materialSources)
      .set({ lastCrawledAt: new Date(), lastStatus: statusSummary })
      .where(eq(materialSources.id, source.id));

    await db.insert(resourceSyncLogs).values({
      sourceId: source.id,
      sourceName: source.name,
      sourceUrl: source.baseUrl,
      triggeredByUserId,
      status: res.status,
      httpStatus: res.httpStatus,
      discoveredCount: res.discoveredCount,
      importedCount: res.importedCount,
      duplicateCount: res.duplicateCount,
      updatedCount: res.updatedCount,
      brokenCount: res.brokenCount,
      errorMessage: res.errorMessage,
      notes: res.notes,
      startedAt,
      completedAt: new Date(),
    });
    return res;
  };

  if (!validateSafePublicUrl(source.baseUrl)) {
    return writeLogAndSourceStatus({
      sourceId: source.id,
      sourceName: source.name,
      sourceUrl: source.baseUrl,
      status: 'blocked',
      httpStatus: null,
      discoveredCount: 0,
      importedCount: 0,
      duplicateCount: 0,
      updatedCount: 0,
      brokenCount: 0,
      errorMessage: 'Blocked invalid or private URL',
      notes: 'SSRF protection rejected source URL.',
    });
  }

  const robotsOk = await checkRobotsAllowed(source.baseUrl);
  await db.update(materialSources).set({ robotsAllowed: robotsOk }).where(eq(materialSources.id, source.id));
  if (!robotsOk) {
    return writeLogAndSourceStatus({
      sourceId: source.id,
      sourceName: source.name,
      sourceUrl: source.baseUrl,
      status: 'blocked',
      httpStatus: null,
      discoveredCount: 0,
      importedCount: 0,
      duplicateCount: 0,
      updatedCount: 0,
      brokenCount: 0,
      errorMessage: 'Skipped (disallowed by robots.txt)',
      notes: 'Respects robots.txt policy.',
    });
  }

  const primary = await fetchHtmlPage(source.baseUrl);
  if (!primary.ok) {
    await db.insert(resourceVerifications).values({
      resourceType: 'source',
      resourceId: source.id,
      checkedUrl: source.baseUrl,
      httpStatus: primary.status,
      contentType: primary.contentType,
      isReachable: false,
      isPdf: false,
      errorMessage: primary.error,
      checkedBy: 'sync',
    });
    return writeLogAndSourceStatus({
      sourceId: source.id,
      sourceName: source.name,
      sourceUrl: source.baseUrl,
      status: primary.status === 403 ? 'blocked' : 'failed',
      httpStatus: primary.status,
      discoveredCount: 0,
      importedCount: 0,
      duplicateCount: 0,
      updatedCount: 0,
      brokenCount: 1,
      errorMessage: primary.error,
      notes: primary.status === 403 ? 'Server denied automated fetch; skipped without bypassing protections.' : 'Source unreachable during sync.',
    });
  }

  // Per-source tailored discovery
  let candidates: DiscoveredCandidate[] = [];
  let notes = '';

  if (source.baseUrl.includes('vtusync.in/vtu-pyqfinder')) {
    candidates = extractVtusyncPyqData(primary.html);
    notes = `Parsed embedded VQP_DATA JSON (${candidates.length} balanced PYQ items queued from live index).`;
  } else if (source.baseUrl.includes('vtuwise.in')) {
    candidates = extractLinksFromHtml(primary.html, source.baseUrl, source.domain, true);
    await sleep(RATE_LIMIT_DELAY_MS);
    const mqp2022 = await fetchHtmlPage('https://vtuwise.in/model-papers/2022-scheme');
    if (mqp2022.ok) {
      candidates.push(...extractLinksFromHtml(mqp2022.html, 'https://vtuwise.in/model-papers/2022-scheme', source.domain, true));
    }
    await sleep(RATE_LIMIT_DELAY_MS);
    const mqp2025 = await fetchHtmlPage('https://vtuwise.in/model-papers/2025-scheme');
    if (mqp2025.ok) {
      candidates.push(...extractLinksFromHtml(mqp2025.html, 'https://vtuwise.in/model-papers/2025-scheme', source.domain, true));
    }
    notes = 'Inspected vtuwise.in homepage + 2022/2025 model paper pages for official vtu.ac.in QP PDFs.';
  } else if (source.baseUrl.includes('vtugo.in')) {
    const notesIdx = await fetchHtmlPage('https://vtugo.in/notes');
    const semUrls = new Set<string>([
      'https://vtugo.in/notes/aiml/7th-sem',
      'https://vtugo.in/notes/cse/3th-sem',
      'https://vtugo.in/notes/cse/4th-sem',
      'https://vtugo.in/notes/cse/5th-sem',
      'https://vtugo.in/notes/ise/7th-sem',
      'https://vtugo.in/notes/ece/3th-sem',
    ]);
    if (notesIdx.ok) {
      const semMatches = notesIdx.html.matchAll(/href=["'](\/notes\/(?:aiml|cse|ise|ece)\/[^"'#?]+)["']/gi);
      for (const m of semMatches) {
        if (semUrls.size < 10) semUrls.add(`https://vtugo.in${m[1]}`);
      }
    }

    const subjUrls = new Set<string>();
    for (const semUrl of semUrls) {
      await sleep(180);
      const semPage = await fetchHtmlPage(semUrl);
      if (!semPage.ok) continue;
      const re = /href=["'](\/notes\/[a-z]+\/[^"'#?/]+\/[^"'#?/]+)["']/gi;
      let sm: RegExpExecArray | null;
      while ((sm = re.exec(semPage.html)) !== null && subjUrls.size < 14) {
        subjUrls.add(`https://vtugo.in${sm[1]}`);
      }
    }

    for (const subjUrl of subjUrls) {
      await sleep(180);
      const sp = await fetchHtmlPage(subjUrl);
      if (!sp.ok) continue;
      const iframeRegex = /<iframe[^>]+src=["'](https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)\/preview)["'][^>]*title=["']([^"']+)["']/gi;
      let im: RegExpExecArray | null;
      const seenIds = new Set<string>();
      let perSubjCount = 0;
      while ((im = iframeRegex.exec(sp.html)) !== null && perSubjCount < 6) {
        const previewUrl = im[1];
        const fileId = im[2];
        const rawTitle = decodeHtmlEntities(im[3]).replace(/^Preview:\s*/i, '').replace(/\|.*$/, '').trim();
        if (seenIds.has(fileId)) continue;
        seenIds.add(fileId);
        perSubjCount += 1;

        const slug = subjUrl.split('/').pop() || '';
        const meta = extractVtuMetadata(`${rawTitle} ${slug}`, subjUrl);
        const modMatch = rawTitle.match(/module[\s_-]*([1-5])/i);
        const moduleNum = modMatch ? Number(modMatch[1]) : meta.moduleNumber;
        const cleanTitle = rawTitle.length >= 6 ? rawTitle : `${meta.subjectCode || slug} Module ${moduleNum || 'Notes'}`;

        candidates.push({
          url: previewUrl,
          title: cleanTitle.slice(0, 160),
          isPdf: false, // Google Drive preview iframe
          subjectCode: meta.subjectCode,
          subjectName: slug.replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase()).slice(0, 120),
          branchCode: meta.branchCode,
          schemeYear: meta.schemeYear ?? 2022,
          semesterNumber: meta.semesterNumber,
          academicYear: '2024-25',
          resourceKind: 'notes',
          materialCategory: moduleNum > 0 ? `Module ${moduleNum} Notes` : 'Complete Subject Notes',
          description: `Module-wise notes discovered from VTUGo (${subjUrl}). Hosted externally on Google Drive.`,
          skipLiveHeadCheck: true,
        });
      }
    }
    notes = `Crawled ${subjUrls.size} VTUGo subject pages and extracted ${candidates.length} module-wise Google Drive note links.`;
  } else if (source.baseUrl.includes('vtu.ac.in/?s=question')) {
    candidates = extractLinksFromHtml(primary.html, source.baseUrl, source.domain, true);
    await sleep(RATE_LIMIT_DELAY_MS);
    const mqpPage = await fetchHtmlPage('https://vtu.ac.in/en/model-question-paper-b-e-b-tech-b-arch/');
    if (mqpPage.ok) {
      candidates.push(...extractLinksFromHtml(mqpPage.html, 'https://vtu.ac.in/en/model-question-paper-b-e-b-tech-b-arch/', source.domain, true));
    }
    notes = 'Followed VTU search portal to official Model Question Paper directory.';
  } else {
    candidates = extractLinksFromHtml(primary.html, source.baseUrl, source.domain, false);
    if (source.baseUrl.includes('vtuverse.net')) {
      notes = 'Inspected WordPress page markup; client-side JS/GDrive placeholders skipped where no concrete URL existed.';
    } else if (source.baseUrl.includes('vtucircle.com')) {
      notes = 'Inspected vtucircle.com semester/scheme directory while respecting robots.txt (/*?s= avoided).';
    } else {
      notes = 'Standard compliant HTML link discovery completed.';
    }
  }

  // Deduplicate candidates inside this batch
  const dedupedMap = new Map<string, DiscoveredCandidate>();
  for (const c of candidates) {
    if (!dedupedMap.has(c.url)) dedupedMap.set(c.url, c);
  }
  const uniqueCandidates = [...dedupedMap.values()];

  let importedCount = 0;
  let duplicateCount = 0;
  let brokenCount = 0;

  for (const item of uniqueCandidates) {
    const inferred = extractVtuMetadata(item.title, item.url);
    const subjectCode = item.subjectCode || inferred.subjectCode;
    const hash = computeResourceHash(item.url, subjectCode);

    const [existingMat, existingPaper] = await Promise.all([
      db
        .select({ id: vtuResources.id })
        .from(vtuResources)
        .where(or(eq(vtuResources.contentHash, hash), eq(vtuResources.sourceUrl, item.url)))
        .limit(1),
      db
        .select({ id: questionPapers.id })
        .from(questionPapers)
        .where(or(eq(questionPapers.contentHash, hash), eq(questionPapers.sourceUrl, item.url)))
        .limit(1),
    ]);

    if (existingMat.length > 0 || existingPaper.length > 0) {
      duplicateCount += 1;
      continue;
    }

    const resourceKind = item.resourceKind || inferred.resourceKind;
    const materialCategory = item.materialCategory || inferred.materialCategory;
    const examType = item.examType || inferred.examType;
    const academicYear = item.academicYear || inferred.academicYear;
    const matchedSubject = subjectCode ? subjectByCode.get(subjectCode.toUpperCase()) : undefined;
    const resolvedBranch =
      branchByCode.get((item.branchCode || inferred.branchCode).toUpperCase()) ??
      (matchedSubject ? allBranches.find((b) => b.id === matchedSubject.branchId) : undefined) ??
      cseBranch;
    const resolvedScheme =
      (item.schemeYear ? schemeByYear.get(item.schemeYear) : undefined) ??
      (inferred.schemeYear ? schemeByYear.get(inferred.schemeYear) : undefined) ??
      (matchedSubject ? allSchemes.find((s) => s.id === matchedSubject.schemeId) : undefined) ??
      schemeByYear.get(2022);
    const semesterNumber = item.semesterNumber || inferred.semesterNumber || matchedSubject?.semesterNumber || 0;

    let check: UrlCheckResult;
    if (item.skipLiveHeadCheck) {
      check = {
        httpStatus: null,
        contentType: 'external/gdrive-preview',
        isReachable: true,
        isPdf: false,
        errorMessage: '',
      };
    } else if (item.isPdf) {
      await sleep(120);
      check = await verifyResourceUrl(item.url);
    } else {
      check = {
        httpStatus: 200,
        contentType: 'text/html',
        isReachable: true,
        isPdf: false,
        errorMessage: '',
      };
    }

    if (!check.isReachable) {
      brokenCount += 1;
    }

    const isOfficial = isOfficialVtuHost(item.url);
    const verificationStatus = item.skipLiveHeadCheck
      ? 'pending'
      : check.isReachable
      ? 'verified'
      : 'broken';

    if (resourceKind === 'question_paper') {
      const [inserted] = await db
        .insert(questionPapers)
        .values({
          title: item.title,
          universityId: defaultUni?.id ?? null,
          branchId: resolvedBranch?.id ?? null,
          schemeId: resolvedScheme?.id ?? null,
          semesterNumber,
          subjectId: matchedSubject?.id ?? null,
          subjectCode,
          subjectName: item.subjectName || matchedSubject?.name || '',
          academicYear,
          examType: examType || (isOfficial ? 'Model Paper' : 'Previous Year'),
          paperSet: item.paperSet || (isOfficial ? 'Official MQP' : 'Discovered'),
          pdfUrl: check.isPdf ? item.url : '',
          sourceUrl: item.url,
          sourceId: source.id,
          sourceName: isOfficial ? 'VTU Official (vtu.ac.in)' : source.name,
          isOfficial,
          isDirectPdf: check.isPdf,
          verificationStatus,
          approvalStatus: 'pending',
          fileName: check.isPdf ? item.url.split('/').pop() || 'vtu-paper.pdf' : '',
          mimeType: check.isPdf ? 'application/pdf' : '',
          contentHash: hash,
          lastCheckedAt: item.skipLiveHeadCheck ? null : new Date(),
          description: item.description || `Discovered from ${source.name}. Pending admin review before publishing.`,
        })
        .onConflictDoNothing()
        .returning({ id: questionPapers.id });

      if (inserted) {
        importedCount += 1;
        await db.insert(resourceVerifications).values({
          resourceType: 'question_paper',
          resourceId: inserted.id,
          checkedUrl: item.url,
          httpStatus: check.httpStatus,
          contentType: check.contentType,
          isReachable: check.isReachable,
          isPdf: check.isPdf,
          errorMessage: check.errorMessage,
          checkedBy: 'sync',
        });
      } else {
        duplicateCount += 1;
      }
    } else {
      const [inserted] = await db
        .insert(vtuResources)
        .values({
          title: item.title,
          resourceKind,
          materialCategory,
          universityId: defaultUni?.id ?? null,
          branchId: resolvedBranch?.id ?? null,
          schemeId: resolvedScheme?.id ?? null,
          semesterNumber,
          subjectId: matchedSubject?.id ?? null,
          subjectCode,
          subjectName: item.subjectName || matchedSubject?.name || '',
          moduleNumber: inferred.moduleNumber,
          academicYear,
          examType,
          pdfUrl: check.isPdf ? item.url : '',
          sourceUrl: item.url,
          sourceId: source.id,
          sourceName: isOfficial ? 'VTU Official (vtu.ac.in)' : source.name,
          isOfficial,
          isDirectPdf: check.isPdf,
          verificationStatus,
          approvalStatus: 'pending',
          fileName: check.isPdf ? item.url.split('/').pop() || 'vtu-document.pdf' : '',
          mimeType: check.isPdf ? 'application/pdf' : '',
          contentHash: hash,
          lastCheckedAt: item.skipLiveHeadCheck ? null : new Date(),
          description: item.description || `Discovered from ${source.name}. Pending admin review before publishing.`,
        })
        .onConflictDoNothing()
        .returning({ id: vtuResources.id });

      if (inserted) {
        importedCount += 1;
        if (resourceKind === 'syllabus') {
          await db
            .insert(syllabusDocuments)
            .values({
              title: item.title,
              subjectName: item.subjectName || matchedSubject?.name || '',
              subjectCode,
              branch: resolvedBranch?.code || '',
              scheme: resolvedScheme?.name || '',
              semester: semesterNumber,
              academicYear,
              sourceId: source.id,
              sourceName: isOfficial ? 'VTU Official (vtu.ac.in)' : source.name,
              sourceUrl: item.url,
              documentUrl: check.isPdf ? item.url : '',
              isOfficial,
              isDirectPdf: check.isPdf,
              verificationStatus,
              approvalStatus: 'pending',
              contentHash: hash,
              lastCheckedAt: item.skipLiveHeadCheck ? null : new Date(),
            })
            .onConflictDoNothing();
        } else if (resourceKind === 'lab') {
          await db
            .insert(labMaterials)
            .values({
              title: item.title,
              subjectName: item.subjectName || matchedSubject?.name || '',
              subjectCode,
              branch: resolvedBranch?.code || '',
              scheme: resolvedScheme?.name || '',
              semester: semesterNumber,
              category: materialCategory,
              academicYear,
              sourceId: source.id,
              sourceName: isOfficial ? 'VTU Official (vtu.ac.in)' : source.name,
              sourceUrl: item.url,
              documentUrl: check.isPdf ? item.url : '',
              isOfficial,
              isDirectPdf: check.isPdf,
              verificationStatus,
              approvalStatus: 'pending',
              contentHash: hash,
              lastCheckedAt: item.skipLiveHeadCheck ? null : new Date(),
            })
            .onConflictDoNothing();
        }

        await db.insert(resourceVerifications).values({
          resourceType: 'material',
          resourceId: inserted.id,
          checkedUrl: item.url,
          httpStatus: check.httpStatus,
          contentType: check.contentType,
          isReachable: check.isReachable,
          isPdf: check.isPdf,
          errorMessage: check.errorMessage,
          checkedBy: 'sync',
        });
      } else {
        duplicateCount += 1;
      }
    }
  }

  return writeLogAndSourceStatus({
    sourceId: source.id,
    sourceName: source.name,
    sourceUrl: source.baseUrl,
    status: brokenCount > 0 && importedCount === 0 ? 'partial' : 'success',
    httpStatus: primary.status,
    discoveredCount: uniqueCandidates.length,
    importedCount,
    duplicateCount,
    updatedCount: 0,
    brokenCount,
    errorMessage: '',
    notes,
  });
}

export async function runVtuDiscovery(triggeredByUserId: number | null) {
  const enabledSources = await db
    .select()
    .from(materialSources)
    .where(eq(materialSources.discoveryEnabled, true));

  const results: SingleSourceSyncResult[] = [];
  let urlsDiscovered = 0;
  let duplicatesSkipped = 0;
  let pendingAdded = 0;
  let brokenDetected = 0;

  for (const source of enabledSources) {
    const res = await syncSingleSource(source.id, triggeredByUserId);
    results.push(res);
    urlsDiscovered += res.discoveredCount;
    duplicatesSkipped += res.duplicateCount;
    pendingAdded += res.importedCount;
    brokenDetected += res.brokenCount;
    await sleep(RATE_LIMIT_DELAY_MS);
  }

  const sourceLogs = results.map((r) => ({
    source: r.sourceName,
    status: r.errorMessage || `Scanned ${r.discoveredCount} · ${r.importedCount} new pending · ${r.duplicateCount} duplicates`,
    found: r.discoveredCount,
    added: r.importedCount,
    syncStatus: r.status,
    httpStatus: r.httpStatus,
  }));

  const [run] = await db
    .insert(discoveryRuns)
    .values({
      triggeredByUserId,
      sourcesScanned: enabledSources.length,
      urlsDiscovered,
      duplicatesSkipped,
      pendingAdded,
      brokenDetected,
      summaryJson: JSON.stringify(sourceLogs),
    })
    .returning();

  return { run, sourceLogs, results };
}

export async function recheckStoredLinks(checkedBy = 'admin') {
  const mats = await db.select().from(vtuResources).limit(60);
  const papers = await db.select().from(questionPapers).limit(60);

  let checked = 0;
  let reachable = 0;
  let broken = 0;

  for (const m of mats) {
    const targetUrl = m.pdfUrl || m.sourceUrl;
    if (!targetUrl || targetUrl.startsWith('/api/') || targetUrl.startsWith('local://')) continue;
    checked += 1;
    const result = await verifyResourceUrl(targetUrl);
    if (result.isReachable) reachable += 1;
    else broken += 1;

    await db
      .update(vtuResources)
      .set({
        verificationStatus: result.isReachable ? 'verified' : 'broken',
        isDirectPdf: result.isPdf || m.isDirectPdf,
        lastCheckedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(vtuResources.id, m.id));

    await db.insert(resourceVerifications).values({
      resourceType: 'material',
      resourceId: m.id,
      checkedUrl: targetUrl,
      httpStatus: result.httpStatus,
      contentType: result.contentType,
      isReachable: result.isReachable,
      isPdf: result.isPdf,
      errorMessage: result.errorMessage,
      checkedBy,
    });
  }

  for (const p of papers) {
    const targetUrl = p.pdfUrl || p.sourceUrl;
    if (!targetUrl || targetUrl.startsWith('/api/') || targetUrl.startsWith('local://') || targetUrl.includes('drive.google.com/file/d/')) continue;
    checked += 1;
    const result = await verifyResourceUrl(targetUrl);
    if (result.isReachable) reachable += 1;
    else broken += 1;

    await db
      .update(questionPapers)
      .set({
        verificationStatus: result.isReachable ? 'verified' : 'broken',
        isDirectPdf: result.isPdf || p.isDirectPdf,
        lastCheckedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(questionPapers.id, p.id));

    await db.insert(resourceVerifications).values({
      resourceType: 'question_paper',
      resourceId: p.id,
      checkedUrl: targetUrl,
      httpStatus: result.httpStatus,
      contentType: result.contentType,
      isReachable: result.isReachable,
      isPdf: result.isPdf,
      errorMessage: result.errorMessage,
      checkedBy,
    });
  }

  return { checked, reachable, broken };
}
