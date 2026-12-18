import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Extracts text from a user-selected PDF file directly in the browser (up to maxPages).
 * Keeps server memory flat and never sends binary PDF payloads unnecessarily.
 */
export async function extractPdfTextFromFile(
  file: File,
  maxPages = 12,
  maxChars = 24000,
): Promise<{ text: string; pageCount: number; pagesRead: number }> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const doc = await loadingTask.promise;
  const pageCount = doc.numPages;
  const pagesRead = Math.min(pageCount, maxPages);
  const chunks: string[] = [];
  let totalLen = 0;

  for (let i = 1; i <= pagesRead; i += 1) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    const pageText = tc.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (pageText) {
      const tagged = `[Page ${i}] ${pageText}`;
      chunks.push(tagged);
      totalLen += tagged.length;
      if (totalLen >= maxChars) break;
    }
  }

  return {
    text: chunks.join('\n\n').slice(0, maxChars),
    pageCount,
    pagesRead,
  };
}
