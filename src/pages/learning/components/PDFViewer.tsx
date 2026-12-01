import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StatusPill } from 'src/components/student-hub/ui';
import { message } from 'antd';
import {
  Download,
  Eye,
  FileText,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { Document, Page } from 'react-pdf';
import { ACCESS_TOKEN } from 'src/constants/storage';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import './pdfWorker';
import './PDFViewer.scss';

/**
 * Editorial-style PDF viewer.
 *
 * Renders the PDF inline as a scrollable column of canvas pages with our
 * own thin toolbar. Replaces the previous Google Drive iframe embed that
 * had a black letterbox + Drive chrome.
 *
 * Source handling: PDFs hosted on Google Drive can't be fetched directly
 * from the browser due to CORS, so we route them through the existing
 * backend proxy at /api/course-admin/courses/proxy-pdf and pass react-pdf the
 * resulting blob. Same-origin PDFs are passed by URL.
 */


/** Widest a portrait page renders at 100% zoom (CSS px), normal / focus mode. */
const MAX_PAGE_WIDTH = 920;
const MAX_PAGE_WIDTH_FOCUS = 1080;
interface PDFViewerProps {
  pdfUrl: string;
  lessonId: string;
  title: string;
  onComplete?: () => void;
  isCompleted?: boolean;
  /**
   * When false, the Mark-as-complete button is disabled. Used by the
   * parent to gate completion behind the 80% quiz threshold when the
   * lesson has tasks attached.
   */
  canComplete?: boolean;
  /** Optional tooltip shown when Mark-as-complete is disabled. */
  completeLockReason?: string;
  /** Sidebar folded: the frame is bigger, so pages may render larger. */
  focusMode?: boolean;
  /** Render the Mark-as-complete row under the document (off when the page
   *  puts that action in its own header). */
  showCompleteAction?: boolean;
}

const isGoogleDriveUrl = (url: string) =>
  url.includes('drive.google.com') || url.includes('docs.google.com');

const cleanFilename = (title: string) =>
  `${title.replace(/[^a-zA-Z0-9\s-]/g, '').replace(/\s+/g, '_')}.pdf`;

const PDFViewer: React.FC<PDFViewerProps> = ({
  pdfUrl,
  title,
  onComplete,
  isCompleted = false,
  canComplete = true,
  completeLockReason,
  focusMode = false,
  showCompleteAction = true,
}) => {
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [scale, setScale] = useState<number>(1);
  const [containerWidth, setContainerWidth] = useState<number>(720);
  const [containerHeight, setContainerHeight] = useState<number>(560);
  // Width / height of the first page; decides slide (fit whole) vs portrait (fit width).
  const [pageAspect, setPageAspect] = useState<number | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const isDriveUrl = useMemo(() => isGoogleDriveUrl(pdfUrl), [pdfUrl]);

  // Resize observer keeps the page width tracking the column.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        const h = Math.floor(entry.contentRect.height);
        if (w > 0) setContainerWidth(w);
        if (h > 0) setContainerHeight(h);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fetch PDF. For Drive, go through the backend proxy (CORS); otherwise
  // hand react-pdf the URL directly via the Document `file` prop below.
  useEffect(() => {
    if (!pdfUrl) return;
    if (!isDriveUrl) {
      setPdfBlob(null);
      setPdfError(null);
      return;
    }
    let cancelled = false;
    const fetchViaProxy = async () => {
      setPdfBlob(null);
      setPdfError(null);
      try {
        const token = localStorage.getItem(ACCESS_TOKEN);
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const proxyUrl = `/api/course-admin/courses/proxy-pdf?url=${encodeURIComponent(pdfUrl)}`;
        const res = await fetch(proxyUrl, { headers });
        if (!res.ok) throw new Error(`Proxy failed: ${res.status}`);
        const blob = await res.blob();
        if (!cancelled) setPdfBlob(blob);
      } catch (err) {
        if (!cancelled) {
          console.error('PDF proxy fetch failed:', err);
          setPdfError(
            "This Google Drive file isn't publicly accessible. Open it in a new tab or download below.",
          );
        }
      }
    };
    void fetchViaProxy();
    return () => {
      cancelled = true;
    };
  }, [pdfUrl, isDriveUrl]);

  // Track the page in view: the last one whose top has passed the middle of
  // the frame. (A threshold observer misses pages taller than the frame.)
  useEffect(() => {
    const frame = containerRef.current;
    if (!frame || numPages === 0) return;
    // Scroll events already arrive at most once per frame; reading a handful
    // of rects per event is cheap, so no rAF wrapper (which also stalls in
    // background tabs and left the first count stale).
    const update = () => {
      // At the very top you're on page 1, whatever placeholders are doing.
      if (frame.scrollTop < 4) {
        setCurrentPage(1);
        return;
      }
      const mid = frame.getBoundingClientRect().top + frame.clientHeight / 2;
      let page = 1;
      for (let n = 1; n <= numPages; n += 1) {
        const rect = pageRefs.current[n]?.getBoundingClientRect();
        // Unrendered pages have no height yet; they don't count as passed.
        if (rect && rect.height > 0 && rect.top <= mid) page = n;
      }
      setCurrentPage(page);
    };
    frame.addEventListener('scroll', update, { passive: true });
    // Pages render after load (zero height until then) and resize on zoom or
    // focus mode: recount whenever the document's size changes.
    const ro = new ResizeObserver(update);
    if (frame.firstElementChild) ro.observe(frame.firstElementChild);
    update();
    return () => {
      frame.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, [numPages]);

  const onDocumentLoadSuccess = ({ numPages: total }: { numPages: number }) => {
    setNumPages(total);
    setPdfError(null);
  };

  const onDocumentLoadError = (err: Error) => {
    console.error('PDF render failed:', err);
    setPdfError('The PDF could not be rendered. Open in a new tab or download below.');
  };

  const handleOpenInNewTab = () => {
    window.open(pdfUrl, '_blank');
  };

  const handleDownload = async () => {
    setIsDownloading(true);
    message.loading({ content: 'Preparing PDF…', key: 'pdf-download' });
    try {
      let blob = pdfBlob;
      if (!blob) {
        const token = localStorage.getItem(ACCESS_TOKEN);
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const proxyUrl = isDriveUrl
          ? `/api/course-admin/courses/proxy-pdf?url=${encodeURIComponent(pdfUrl)}`
          : pdfUrl;
        const res = await fetch(proxyUrl, { headers });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        blob = await res.blob();
      }
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = cleanFilename(title);
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
      message.success({ content: 'Downloaded.', key: 'pdf-download' });
    } catch (err) {
      console.error('Download failed:', err);
      message.error({ content: 'Download failed — opening in new tab.', key: 'pdf-download' });
      window.open(pdfUrl, '_blank');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleMarkComplete = () => onComplete?.();

  // Scroll the frame only — scrollIntoView would also move the page around it.
  const scrollToPage = (target: number) => {
    const frame = containerRef.current;
    const el = pageRefs.current[target];
    if (!frame || !el) return;
    const offset = el.getBoundingClientRect().top - frame.getBoundingClientRect().top;
    frame.scrollTo({ top: frame.scrollTop + offset - 16, behavior: 'smooth' });
  };
  const goPrev = () => scrollToPage(Math.max(1, currentPage - 1));
  const goNext = () => scrollToPage(Math.min(numPages, currentPage + 1));
  const zoomIn = () => setScale((s) => Math.min(2.4, s + 0.15));
  const zoomOut = () => setScale((s) => Math.max(0.6, s - 0.15));
  const resetZoom = () => setScale(1);

  // Fullscreen: the document stage (pages + controls) takes the whole screen.
  // Where the browser refuses or lacks element fullscreen (iPhone Safari,
  // embedded browsers), the stage fills the browser window instead.
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [nativeFs, setNativeFs] = useState(false);
  const [windowFs, setWindowFs] = useState(false);
  const isFullscreen = nativeFs || windowFs;
  useEffect(() => {
    const onChange = () => {
      const el = document.fullscreenElement ?? (document as any).webkitFullscreenElement;
      const active = Boolean(el) && el === stageRef.current;
      setNativeFs(active);
      // Real fullscreen arrived (late): it replaces the window fallback.
      if (active) setWindowFs(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);
  const toggleFullscreen = async () => {
    const stage = stageRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null;
    if (!stage) return;
    const doc = document as Document & { webkitExitFullscreen?: () => void };
    if (windowFs) {
      setWindowFs(false);
      return;
    }
    if (nativeFs) {
      if (document.exitFullscreen) await document.exitFullscreen().catch(() => undefined);
      else doc.webkitExitFullscreen?.();
      return;
    }
    const request =
      document.fullscreenEnabled && stage.requestFullscreen
        ? stage.requestFullscreen()
        : stage.webkitRequestFullscreen?.();
    if (!request) {
      setWindowFs(true);
      return;
    }
    // A refused request rejects; a stuck one (some embedded browsers wait on
    // a permission prompt that never comes) gets the window fallback too.
    const outcome = await Promise.race([
      Promise.resolve(request).then(() => 'native' as const, () => 'refused' as const),
      new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), 800)),
    ]);
    if (outcome !== 'native' && !document.fullscreenElement) setWindowFs(true);
  };
  // The window fallback has no browser chrome to exit with, so Esc does it.
  // While it's on, ancestors drop the glass/mask effects that would otherwise
  // trap a position: fixed element inside them (index.scss).
  useEffect(() => {
    if (!windowFs) return;
    document.documentElement.classList.add('tc-doc-fullscreen');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWindowFs(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('tc-doc-fullscreen');
    };
  }, [windowFs]);
  // In fullscreen, ← / → (and PageUp/PageDown) turn pages.
  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const fileProp = pdfBlob ?? (isDriveUrl ? null : pdfUrl);
  // 100% zoom: a landscape slide fits whole inside the frame (no scrolling
  // within a slide); a portrait page fits the width, capped for readability.
  const fitWidth =
    pageAspect && pageAspect > 1
      ? Math.min(containerWidth, Math.floor(containerHeight * pageAspect))
      : Math.min(containerWidth, focusMode ? MAX_PAGE_WIDTH_FOCUS : MAX_PAGE_WIDTH);
  const pageWidth = Math.max(280, Math.floor(fitWidth * scale));

  return (
    <section className="pdf-frame">
      {/* Document */}
      <div ref={stageRef} className={`pdf-frame__stage${isFullscreen ? ' is-fullscreen' : ''}`}>
      <div ref={containerRef} className="pdf-frame__pages">
        {pdfError ? (
          <div className="pdf-frame__fallback">
            <FileText size={22} className="pdf-frame__fallback-icon" aria-hidden />
            <h3>PDF preview unavailable</h3>
            <p>{pdfError}</p>
            <div className="pdf-frame__fallback-actions">
              <button type="button" className="tc-btn tc-btn--secondary tc-btn--sm" onClick={handleOpenInNewTab}>
                <Eye size={15} aria-hidden /> Open in new tab
              </button>
              <button
                type="button"
                className="tc-btn tc-btn--ghost tc-btn--sm"
                onClick={handleDownload}
                disabled={isDownloading}
              >
                <Download size={15} aria-hidden /> {isDownloading ? 'Preparing…' : 'Download'}
              </button>
            </div>
          </div>
        ) : fileProp == null ? (
          <p className="pdf-frame__loading">
            <em>Loading PDF…</em>
          </p>
        ) : (
          <Document
            file={fileProp}
            onLoadSuccess={onDocumentLoadSuccess}
            onLoadError={onDocumentLoadError}
            loading={
              <p className="pdf-frame__loading">
                <em>Loading PDF…</em>
              </p>
            }
            error={
              <p className="pdf-frame__loading">
                <em>Couldn't render this PDF.</em>
              </p>
            }
          >
            {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => (
              <div
                key={pageNum}
                ref={(el) => {
                  pageRefs.current[pageNum] = el;
                }}
                className="pdf-frame__page"
              >
                <Page
                  pageNumber={pageNum}
                  width={pageWidth}
                  onLoadSuccess={
                    pageNum === 1
                      ? (page) => setPageAspect(page.originalWidth / page.originalHeight)
                      : undefined
                  }
                  renderAnnotationLayer={false}
                  renderTextLayer
                />
              </div>
            ))}
          </Document>
        )}
      </div>
        {/* Controls float at the bottom of the document, like a viewer's HUD. */}
        {!pdfError && (
          <div className="pdf-toolbar" role="toolbar" aria-label="PDF controls">
            <div className="pdf-toolbar__group">
              <button
                type="button"
                className="pdf-toolbar__icon-btn"
                onClick={goPrev}
                disabled={numPages === 0 || currentPage <= 1}
                aria-label="Previous page"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="pdf-toolbar__counter" aria-live="polite">
                <strong>{numPages === 0 ? '—' : currentPage}</strong>
                <span aria-hidden> / </span>
                <span>{numPages || '—'}</span>
              </span>
              <button
                type="button"
                className="pdf-toolbar__icon-btn"
                onClick={goNext}
                disabled={numPages === 0 || currentPage >= numPages}
                aria-label="Next page"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <span className="pdf-toolbar__divider pdf-toolbar__zoom-only" aria-hidden />

            <div className="pdf-toolbar__group pdf-toolbar__zoom-only">
              <button
                type="button"
                className="pdf-toolbar__icon-btn"
                onClick={zoomOut}
                disabled={scale <= 0.6}
                aria-label="Zoom out"
              >
                <ZoomOut size={16} />
              </button>
              <button
                type="button"
                className="pdf-toolbar__zoom-pct"
                onClick={resetZoom}
                title="Reset zoom"
              >
                {Math.round(scale * 100)}%
              </button>
              <button
                type="button"
                className="pdf-toolbar__icon-btn"
                onClick={zoomIn}
                disabled={scale >= 2.4}
                aria-label="Zoom in"
              >
                <ZoomIn size={16} />
              </button>
              <button
                type="button"
                className="pdf-toolbar__icon-btn"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                aria-pressed={isFullscreen}
                title={isFullscreen ? 'Exit fullscreen (Esc)' : 'Fullscreen'}
              >
                {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
            </div>

            <span className="pdf-toolbar__divider" aria-hidden />

            <div className="pdf-toolbar__group">
              <button
                type="button"
                className="pdf-toolbar__icon-btn"
                onClick={handleOpenInNewTab}
                aria-label="Open in new tab"
                title="Open in new tab"
              >
                <Eye size={16} />
              </button>
              <button
                type="button"
                className="pdf-toolbar__icon-btn"
                onClick={handleDownload}
                disabled={isDownloading}
                aria-label={isDownloading ? 'Preparing download' : 'Download PDF'}
                title={isDownloading ? 'Preparing…' : 'Download'}
              >
                <Download size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Action row */}
      {showCompleteAction && (
      <div className="pdf-frame__actions">
        {!isCompleted ? (
          <button
            type="button"
            className="tc-btn tc-btn--primary"
            onClick={handleMarkComplete}
            disabled={!canComplete}
            title={!canComplete ? (completeLockReason ?? 'Complete the practice questions first.') : undefined}
          >
            <CheckCircle2 size={16} aria-hidden /> Mark as complete
          </button>
        ) : (
          <StatusPill tone="success" icon={<CheckCircle2 size={13} aria-hidden />}>
            Marked complete
          </StatusPill>
        )}
        {!isCompleted && !canComplete && (
          <span className="pdf-frame__lock-note">
            {completeLockReason ?? 'Complete the practice questions (80%) to unlock.'}
          </span>
        )}
      </div>
      )}
    </section>
  );
};

export default PDFViewer;
