import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { VtuResourceItem } from '../../shared/types.ts';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerModalProps {
  item: VtuResourceItem;
  onClose: () => void;
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  if (!rawUrl) return null;
  const m = rawUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  return m ? m[1] : null;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({ item, onClose }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);

  const driveId = !item.isDirectPdf
    ? extractGoogleDriveFileId(item.pdfUrl) || extractGoogleDriveFileId(item.sourceUrl)
    : null;
  const isDriveMode = Boolean(driveId);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.2);
  const [loading, setLoading] = useState(!isDriveMode);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const streamUrl = item.pdfProxyUrl || `/api/vtu/proxy-pdf?recordType=${item.recordType}&id=${item.id}`;
  const downloadUrl = isDriveMode
    ? `https://drive.google.com/uc?export=download&id=${driveId}`
    : `${streamUrl}&download=1`;
  const drivePreviewUrl = isDriveMode ? `https://drive.google.com/file/d/${driveId}/preview` : '';
  const externalUrl = isDriveMode
    ? `https://drive.google.com/file/d/${driveId}/view`
    : item.sourceUrl.startsWith('http')
    ? item.sourceUrl
    : item.pdfUrl;

  useEffect(() => {
    if (isDriveMode) {
      setLoading(false);
      setError('');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');
    setPdfDoc(null);
    setPageNum(1);
    setPageInput('1');
    setNumPages(0);

    const loadingTask = pdfjsLib.getDocument({
      url: streamUrl,
      withCredentials: false,
    });

    loadingTask.promise
      .then((doc) => {
        if (cancelled) {
          loadingTask.destroy().catch(() => {});
          return;
        }
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setLoading(false);
      })
      .catch(async (err) => {
        if (cancelled) return;
        let message = 'Unable to load this PDF inside the viewer. It may be temporarily unreachable or blocked by the source host.';
        try {
          const probe = await fetch(streamUrl);
          if (!probe.ok) {
            const data = (await probe.json().catch(() => null)) as { error?: string } | null;
            if (data?.error) message = data.error;
          }
        } catch {
          if (err instanceof Error && err.message) message = err.message;
        }
        setError(message);
        setLoading(false);
      });

    return () => {
      cancelled = true;
      loadingTask.destroy().catch(() => {});
    };
  }, [isDriveMode, streamUrl]);

  useEffect(() => {
    if (isDriveMode || !pdfDoc || !canvasRef.current) return;
    let cancelled = false;

    if (renderTaskRef.current) {
      renderTaskRef.current.cancel();
      renderTaskRef.current = null;
    }

    setRendering(true);
    pdfDoc
      .getPage(pageNum)
      .then((page) => {
        if (cancelled || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale });
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const renderContext = {
          canvas,
          canvasContext: ctx,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        };
        const task = page.render(renderContext);
        renderTaskRef.current = task;
        return task.promise;
      })
      .then(() => {
        if (!cancelled) setRendering(false);
      })
      .catch((err) => {
        if (cancelled || err?.name === 'RenderingCancelledException') return;
        setRendering(false);
      });

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [isDriveMode, pdfDoc, pageNum, scale]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) onClose();
      if (!isDriveMode && e.key === 'ArrowRight' && pageNum < numPages) {
        const next = pageNum + 1;
        setPageNum(next);
        setPageInput(String(next));
      }
      if (!isDriveMode && e.key === 'ArrowLeft' && pageNum > 1) {
        const prev = pageNum - 1;
        setPageNum(prev);
        setPageInput(String(prev));
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKey);
    };
  }, [isDriveMode, numPages, onClose, pageNum]);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const goToPage = (next: number) => {
    const clamped = Math.max(1, Math.min(numPages || 1, next));
    setPageNum(clamped);
    setPageInput(String(clamped));
  };

  const handlePageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(pageInput);
    if (Number.isInteger(n) && n >= 1 && n <= numPages) goToPage(n);
    else setPageInput(String(pageNum));
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-2 sm:p-4">
      <div
        ref={containerRef}
        className={`flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl ${
          isFullscreen ? 'w-screen h-screen rounded-none' : 'w-full max-w-6xl h-[90vh] rounded-2xl'
        }`}
      >
        {/* Top Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-white dark:bg-slate-900 shrink-0">
          <div className="min-w-0">
            <h3 className="font-semibold text-sm text-slate-900 dark:text-white truncate">{item.title}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {item.isOfficial ? 'Official VTU' : item.hasUploadedPdf ? 'Admin Upload' : 'Third-Party Source'} ·{' '}
              {item.sourceName}
              {item.subjectCode ? ` · ${item.subjectCode}` : ''}
              {item.schemeName ? ` · ${item.schemeName}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={downloadUrl}
              target={isDriveMode ? '_blank' : undefined}
              rel={isDriveMode ? 'noopener noreferrer' : undefined}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download PDF</span>
            </a>

            {externalUrl && (
              <a
                href={externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Original Source</span>
              </a>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close PDF viewer"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Viewer Controls Toolbar (only shown for direct PDF.js canvas mode) */}
        {!isDriveMode ? (
          <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pageNum <= 1 || loading || Boolean(error)}
                onClick={() => goToPage(pageNum - 1)}
                aria-label="Previous page"
                className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <form onSubmit={handlePageSubmit} className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <span>Page</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  disabled={numPages === 0}
                  className="w-11 px-1.5 py-1 text-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
                />
                <span className="tabular-nums">of {numPages || '—'}</span>
              </form>

              <button
                type="button"
                disabled={pageNum >= numPages || loading || Boolean(error)}
                onClick={() => goToPage(pageNum + 1)}
                aria-label="Next page"
                className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={loading || Boolean(error) || scale <= 0.6}
                onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(2))))}
                aria-label="Zoom out"
                className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-medium tabular-nums text-slate-700 dark:text-slate-300 w-12 text-center">
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                disabled={loading || Boolean(error) || scale >= 2.6}
                onClick={() => setScale((s) => Math.min(2.6, Number((s + 0.2).toFixed(2))))}
                aria-label="Zoom in"
                className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={loading || Boolean(error)}
                onClick={() => setScale(1.2)}
                aria-label="Reset zoom"
                title="Reset zoom"
                className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              {rendering && <Loader2 className="w-4 h-4 text-blue-600 animate-spin ml-1" />}
            </div>
          </div>
        ) : (
          <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span>External Google Drive preview — use controls inside the frame for page navigation and zoom.</span>
            <span>If blank or blocked, use Download PDF or Original Source.</span>
          </div>
        )}

        {/* Viewport */}
        {isDriveMode ? (
          <div className="flex-1 bg-slate-200/80 dark:bg-slate-950">
            <iframe
              src={drivePreviewUrl}
              title={item.title}
              allow="autoplay"
              allowFullScreen
              className="w-full h-full border-0 bg-white"
            />
          </div>
        ) : (
          <div className="flex-1 overflow-auto bg-slate-200/80 dark:bg-slate-950 p-4 sm:p-6 flex justify-center items-start">
            {loading && (
              <div className="my-auto flex flex-col items-center gap-3 text-slate-600 dark:text-slate-400">
                <Loader2 className="w-8 h-8 animate-spin text-blue-700 dark:text-blue-400" />
                <p className="text-sm font-medium">Loading PDF document...</p>
              </div>
            )}

            {!loading && error && (
              <div className="my-auto max-w-md rounded-2xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-6 text-center space-y-3">
                <AlertCircle className="w-8 h-8 text-red-600 dark:text-red-400 mx-auto" />
                <h4 className="font-semibold text-slate-900 dark:text-white">Could not preview PDF inline</h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{error}</p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {externalUrl && (
                    <a
                      href={externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Original Source</span>
                    </a>
                  )}
                  <a
                    href={downloadUrl}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Try Download</span>
                  </a>
                </div>
              </div>
            )}

            {!loading && !error && (
              <div className="shadow-lg bg-white rounded-sm overflow-hidden">
                <canvas ref={canvasRef} className="block" />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
