import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  PanelLeft,
} from 'lucide-react';
import type { TocItem } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerProps {
  data: Uint8Array;
  filePath: string;
  searchQuery: string;
  initialPage?: number;
  jumpRequest?: { page: number; nonce: number } | null;
  onPageChange?: (page: number, total: number) => void;
  onOutlineExtracted?: (items: TocItem[]) => void;
  onRegisterPageGetter?: (fn: (node: Node | null) => number | undefined) => void;
}

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  baseWidth: number;
  baseHeight: number;
  searchQuery: string;
  isVisible: boolean;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  scale,
  baseWidth,
  baseHeight,
  searchQuery,
  isVisible,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);
  const renderedKeyRef = useRef<string>('');

  const width = Math.round(baseWidth * scale);
  const height = Math.round(baseHeight * scale);

  useEffect(() => {
    if (!isVisible) return;
    const renderKey = `${pageNumber}@${scale.toFixed(3)}`;
    if (renderedKeyRef.current === renderKey) return;

    let cancelled = false;
    async function renderPage() {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (renderTaskRef.current) {
          try { renderTaskRef.current.cancel(); } catch {}
        }

        const task = page.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
        if (cancelled) return;

        // Render selectable text layer aligned with canvas
        const textLayerDiv = textLayerRef.current;
        if (textLayerDiv) {
          textLayerDiv.innerHTML = '';
          textLayerDiv.style.width = `${Math.floor(viewport.width)}px`;
          textLayerDiv.style.height = `${Math.floor(viewport.height)}px`;
          textLayerDiv.style.setProperty('--scale-factor', String(viewport.scale));

          const textContent = await page.getTextContent();
          if (cancelled) return;

          const textLayer = new pdfjsLib.TextLayer({
            textContentSource: textContent,
            container: textLayerDiv,
            viewport,
          });
          await textLayer.render();
          renderedKeyRef.current = renderKey;
        }
      } catch (err: unknown) {
        if (err && typeof err === 'object' && 'name' in err && err.name === 'RenderingCancelledException') {
          return;
        }
      }
    }

    renderPage();
    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try { renderTaskRef.current.cancel(); } catch {}
      }
    };
  }, [pdfDoc, pageNumber, scale, isVisible]);

  // Highlight matching search spans
  useEffect(() => {
    const layer = textLayerRef.current;
    if (!layer) return;
    const q = searchQuery.trim().toLowerCase();
    const spans = layer.querySelectorAll('span');
    spans.forEach((span) => {
      const txt = (span.textContent || '').toLowerCase();
      if (q && txt.includes(q)) {
        span.classList.add('pdf-search-hit');
      } else {
        span.classList.remove('pdf-search-hit');
      }
    });
  }, [searchQuery, isVisible, scale]);

  return (
    <div
      className="pdf-page-wrapper"
      data-pdf-page={pageNumber}
      style={{ width, height }}
    >
      <canvas ref={canvasRef} />
      <div ref={textLayerRef} className="pdf-text-layer" />
      <div
        className="absolute bottom-2 right-3 text-[10px] px-1.5 py-0.5 rounded bg-black/40 text-white select-none pointer-events-none opacity-0 hover:opacity-100"
      >
        {pageNumber}
      </div>
    </div>
  );
};

interface ThumbnailProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  onSelect: (p: number) => void;
}

const PdfThumbnail: React.FC<ThumbnailProps> = ({ pdfDoc, pageNumber, active, onSelect }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (doneRef.current) return;
    let cancelled = false;
    async function draw() {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const viewport = page.getViewport({ scale: 0.22 });
        const canvas = ref.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: ctx, viewport }).promise;
        doneRef.current = true;
      } catch {}
    }
    draw();
    return () => { cancelled = true; };
  }, [pdfDoc, pageNumber]);

  return (
    <button
      type="button"
      onClick={() => onSelect(pageNumber)}
      className="w-full flex flex-col items-center gap-1 p-1.5 rounded-lg transition-colors cursor-pointer"
      style={{
        backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
        border: active ? '1px solid var(--accent)' : '1px solid transparent',
      }}
    >
      <canvas
        ref={ref}
        className="rounded shadow-sm bg-white max-w-full"
        style={{ border: '1px solid var(--border)' }}
      />
      <span
        className="text-[10px] font-mono-code"
        style={{ color: active ? 'var(--accent)' : 'var(--ink-subtle)' }}
      >
        {pageNumber}
      </span>
    </button>
  );
};

export const PdfViewer: React.FC<PdfViewerProps> = ({
  data,
  filePath,
  searchQuery,
  initialPage = 1,
  jumpRequest,
  onPageChange,
  onOutlineExtracted,
  onRegisterPageGetter,
}) => {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [baseSize, setBaseSize] = useState({ width: 595, height: 842 });
  const [scale, setScale] = useState(1.25);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [pageInput, setPageInput] = useState(String(initialPage));
  const [visiblePages, setVisiblePages] = useState<Set<number>>(new Set([1, 2, 3]));
  const [showThumbs, setShowThumbs] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);

  // Register helper so parent context menu knows which PDF page contains selected text
  useEffect(() => {
    onRegisterPageGetter?.((node: Node | null) => {
      if (!node) return currentPage;
      let el: HTMLElement | null =
        node instanceof HTMLElement ? node : node.parentElement;
      while (el) {
        const attr = el.getAttribute('data-pdf-page');
        if (attr) {
          const parsed = Number(attr);
          if (!Number.isNaN(parsed)) return parsed;
        }
        el = el.parentElement;
      }
      return currentPage;
    });
  }, [currentPage, onRegisterPageGetter]);

  // Load PDF document
  useEffect(() => {
    let cancelled = false;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;
    setLoading(true);
    setError(null);

    async function load() {
      try {
        const copy = new Uint8Array(data);
        const loadingTask = pdfjsLib.getDocument({ data: copy });
        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          await loadedDoc.destroy();
          return;
        }
        const firstPage = await loadedDoc.getPage(1);
        const vp = firstPage.getViewport({ scale: 1 });
        setBaseSize({ width: vp.width, height: vp.height });
        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages);
        setCurrentPage(Math.min(Math.max(1, initialPage), loadedDoc.numPages));
        setPageInput(String(Math.min(Math.max(1, initialPage), loadedDoc.numPages)));
        setLoading(false);
        onPageChange?.(Math.min(Math.max(1, initialPage), loadedDoc.numPages), loadedDoc.numPages);

        // Fit width nicely on initial load
        if (containerRef.current) {
          const available = containerRef.current.clientWidth - 64;
          if (available > 300) {
            const fit = Math.min(Math.max(available / vp.width, 0.75), 1.65);
            setScale(Number(fit.toFixed(2)));
          }
        }

        // Extract outline (TOC)
        if (onOutlineExtracted) {
          const outline = await loadedDoc.getOutline();
          const items: TocItem[] = [];
          const walk = async (nodes: NonNullable<typeof outline>, level: number) => {
            for (const n of nodes) {
              if (items.length > 120) break;
              let pageNum: number | undefined;
              try {
                if (typeof n.dest === 'string') {
                  const dest = await loadedDoc!.getDestination(n.dest);
                  if (dest && dest[0]) {
                    pageNum = (await loadedDoc!.getPageIndex(dest[0])) + 1;
                  }
                } else if (Array.isArray(n.dest) && n.dest[0]) {
                  pageNum = (await loadedDoc!.getPageIndex(n.dest[0])) + 1;
                }
              } catch {}
              items.push({
                id: `pdf-p-${items.length}-${pageNum || 1}`,
                level: Math.min(level, 4),
                text: n.title || 'Untitled',
                page: pageNum,
              });
              if (n.items?.length) {
                await walk(n.items, level + 1);
              }
            }
          };
          if (outline?.length) await walk(outline, 1);
          onOutlineExtracted(items);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'PDF 加载失败');
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
      if (loadedDoc) loadedDoc.destroy().catch(() => {});
    };
  }, [filePath, data]);

  const lastReportedPageRef = useRef<number>(initialPage);

  // Observe visible pages for lazy rendering & active page indicator
  useEffect(() => {
    const root = containerRef.current;
    if (!root || !numPages) return;

    const ratios = new Map<number, number>();
    const io = new IntersectionObserver(
      (entries) => {
        setVisiblePages((prev) => {
          let changed = false;
          const next = new Set(prev);
          for (const entry of entries) {
            const p = Number((entry.target as HTMLElement).dataset.pdfPage);
            if (!p) continue;
            if (entry.isIntersecting) {
              for (const candidate of [p - 1, p, p + 1]) {
                if (candidate >= 1 && candidate <= numPages && !next.has(candidate)) {
                  next.add(candidate);
                  changed = true;
                }
              }
              ratios.set(p, entry.intersectionRatio);
            } else {
              ratios.delete(p);
            }
          }
          return changed ? next : prev;
        });

        // Pick most visible page as current
        let bestPage = 0;
        let bestRatio = 0;
        ratios.forEach((r, p) => {
          if (r > bestRatio) {
            bestRatio = r;
            bestPage = p;
          }
        });
        if (bestPage > 0 && bestPage !== lastReportedPageRef.current) {
          lastReportedPageRef.current = bestPage;
          setCurrentPage(bestPage);
          setPageInput(String(bestPage));
          onPageChange?.(bestPage, numPages);
        }
      },
      { root, rootMargin: '400px 0px', threshold: [0, 0.25, 0.5, 0.75, 1] }
    );

    const els = root.querySelectorAll('[data-pdf-page]');
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [numPages, scale, showThumbs]);

  const scrollToPage = useCallback((page: number) => {
    const clamped = Math.min(Math.max(1, page), numPages || 1);
    setCurrentPage(clamped);
    setPageInput(String(clamped));
    setVisiblePages((prev) => {
      const next = new Set(prev);
      next.add(clamped);
      if (clamped > 1) next.add(clamped - 1);
      if (clamped < numPages) next.add(clamped + 1);
      return next;
    });
    const el = containerRef.current?.querySelector(`[data-pdf-page="${clamped}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [numPages]);

  useEffect(() => {
    if (jumpRequest && numPages > 0) {
      scrollToPage(jumpRequest.page);
    }
  }, [jumpRequest, numPages, scrollToPage]);

  const fitWidth = () => {
    if (!containerRef.current) return;
    const avail = containerRef.current.clientWidth - (showThumbs ? 200 : 64);
    const next = Math.min(Math.max(avail / baseSize.width, 0.5), 2.5);
    setScale(Number(next.toFixed(2)));
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center text-sm" style={{ color: 'var(--ink-subtle)' }}>
        正在解析 PDF 文档…
      </div>
    );
  }
  if (error || !pdfDoc) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-2 text-sm text-red-500 p-8">
        <div>无法渲染该 PDF 文件</div>
        <div className="text-xs opacity-80">{error}</div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Compact PDF Toolbar */}
      <div
        className="shrink-0 h-10 px-4 flex items-center justify-between border-b text-xs select-none"
        style={{
          backgroundColor: 'var(--sheet)',
          borderColor: 'var(--border)',
          color: 'var(--ink-muted)',
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowThumbs((s) => !s)}
            className="p-1.5 rounded-md cursor-pointer transition-colors"
            style={{
              backgroundColor: showThumbs ? 'var(--accent-soft)' : 'transparent',
              color: showThumbs ? 'var(--accent)' : 'var(--ink-muted)',
            }}
            title="缩略图预览"
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </button>
          <span className="mx-1 h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />
          <button
            type="button"
            onClick={() => scrollToPage(currentPage - 1)}
            disabled={currentPage <= 1}
            className="p-1 rounded hover:bg-black/5 disabled:opacity-30 cursor-pointer"
            title="上一页"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const n = Number(pageInput);
                if (!Number.isNaN(n)) scrollToPage(n);
              }
            }}
            onBlur={() => setPageInput(String(currentPage))}
            className="w-10 text-center py-0.5 rounded border font-mono-code text-xs outline-none"
            style={{
              backgroundColor: 'var(--paper)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          />
          <span className="font-mono-code" style={{ color: 'var(--ink-subtle)' }}>
            / {numPages}
          </span>
          <button
            type="button"
            onClick={() => scrollToPage(currentPage + 1)}
            disabled={currentPage >= numPages}
            className="p-1 rounded hover:bg-black/5 disabled:opacity-30 cursor-pointer"
            title="下一页"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
            title="缩小"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-12 text-center font-mono-code" style={{ color: 'var(--ink)' }}>
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(3.0, Number((s + 0.15).toFixed(2))))}
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
            title="放大"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={fitWidth}
            className="flex items-center gap-1 px-2 py-1 rounded hover:bg-black/5 cursor-pointer"
            title="适应宽度"
          >
            <Maximize2 className="w-3 h-3" />
            <span>适宽</span>
          </button>
        </div>
      </div>

      {/* Body with optional thumbnails */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showThumbs && (
          <div
            className="w-36 shrink-0 border-r overflow-y-auto p-2 flex flex-col gap-1.5"
            style={{ backgroundColor: 'var(--chrome)', borderColor: 'var(--border)' }}
          >
            {Array.from({ length: Math.min(numPages, 120) }, (_, i) => i + 1).map((p) => (
              <PdfThumbnail
                key={p}
                pdfDoc={pdfDoc}
                pageNumber={p}
                active={p === currentPage}
                onSelect={scrollToPage}
              />
            ))}
          </div>
        )}

        <div
          ref={containerRef}
          className="flex-1 overflow-auto p-6"
          style={{ backgroundColor: 'var(--paper)' }}
        >
          {Array.from({ length: numPages }, (_, i) => i + 1).map((p) => (
            <PdfPageCanvas
              key={p}
              pdfDoc={pdfDoc}
              pageNumber={p}
              scale={scale}
              baseWidth={baseSize.width}
              baseHeight={baseSize.height}
              searchQuery={searchQuery}
              isVisible={visiblePages.has(p)}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
