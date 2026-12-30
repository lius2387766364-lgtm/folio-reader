import React, { useEffect, useMemo, useState } from 'react';
import mammoth from 'mammoth';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js';
import { Copy, Check, WrapText, Code2, Eye, Search } from 'lucide-react';
import { getHighlightLang, parseCsv, slugifyHeading } from '../utils/formats';
import { MarkdownViewer } from './MarkdownViewer';
import type { ReadingTheme, TocItem } from '../types';

/* ---------------- DOCX ---------------- */
interface DocxViewerProps {
  data: Uint8Array;
  onOutlineExtracted?: (items: TocItem[]) => void;
}

export const DocxViewer: React.FC<DocxViewerProps> = ({ data, onOutlineExtracted }) => {
  const [html, setHtml] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function convert() {
      try {
        const arrayBuffer = data.buffer.slice(
          data.byteOffset,
          data.byteOffset + data.byteLength
        ) as ArrayBuffer;
        const result = await mammoth.convertToHtml({ arrayBuffer });
        if (cancelled) return;
        const clean = DOMPurify.sanitize(result.value);

        // Inject IDs into headings for TOC
        const parser = new DOMParser();
        const doc = parser.parseFromString(clean, 'text/html');
        const toc: TocItem[] = [];
        const used = new Map<string, number>();
        doc.querySelectorAll('h1, h2, h3, h4').forEach((el) => {
          const text = el.textContent?.trim() || '';
          if (!text) return;
          const base = slugifyHeading(text);
          const count = used.get(base) || 0;
          used.set(base, count + 1);
          const id = count === 0 ? base : `${base}-${count}`;
          el.id = id;
          toc.push({ id, level: Number(el.tagName[1]), text });
        });
        setHtml(doc.body.innerHTML);
        onOutlineExtracted?.(toc);
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'DOCX 解析失败');
          setLoading(false);
        }
      }
    }

    convert();
    return () => {
      cancelled = true;
    };
  }, [data]);

  if (loading) {
    return (
      <div className="py-16 text-center text-sm" style={{ color: 'var(--ink-subtle)' }}>
        正在解析 Word 文档…
      </div>
    );
  }
  if (error) {
    return (
      <div className="py-16 text-center text-sm text-red-500">
        无法解析 DOCX：{error}
      </div>
    );
  }
  return <div className="folio-prose" dangerouslySetInnerHTML={{ __html: html }} />;
};

/* ---------------- HTML ---------------- */
interface HtmlViewerProps {
  text: string;
}

export const HtmlViewer: React.FC<HtmlViewerProps> = ({ text }) => {
  const [sourceMode, setSourceMode] = useState(false);
  const clean = useMemo(() => DOMPurify.sanitize(text), [text]);
  const highlighted = useMemo(
    () => hljs.highlight(text, { language: 'xml', ignoreIllegals: true }).value,
    [text]
  );

  return (
    <div>
      <div className="flex justify-end mb-4">
        <button
          type="button"
          onClick={() => setSourceMode((s) => !s)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition-colors"
          style={{
            borderColor: 'var(--border)',
            backgroundColor: 'var(--chrome)',
            color: 'var(--ink-muted)',
          }}
        >
          {sourceMode ? <Eye className="w-3.5 h-3.5" /> : <Code2 className="w-3.5 h-3.5" />}
          <span>{sourceMode ? '阅读视图' : '查看源码'}</span>
        </button>
      </div>
      {sourceMode ? (
        <pre
          className="rounded-xl border p-4 overflow-x-auto text-xs font-mono-code leading-relaxed"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--code-bg)' }}
        >
          <code className="hljs" dangerouslySetInnerHTML={{ __html: highlighted }} />
        </pre>
      ) : (
        <div className="folio-prose" dangerouslySetInnerHTML={{ __html: clean }} />
      )}
    </div>
  );
};

/* ---------------- CSV / TSV ---------------- */
interface CsvViewerProps {
  text: string;
  delimiter: string;
}

export const CsvViewer: React.FC<CsvViewerProps> = ({ text, delimiter }) => {
  const [filter, setFilter] = useState('');
  const rows = useMemo(() => parseCsv(text, delimiter), [text, delimiter]);
  const header = rows[0] || [];
  const body = useMemo(() => {
    const rest = rows.slice(1).filter((r) => r.some((c) => c.trim().length > 0));
    const q = filter.trim().toLowerCase();
    if (!q) return rest.slice(0, 500);
    return rest.filter((r) => r.some((c) => c.toLowerCase().includes(q))).slice(0, 500);
  }, [rows, filter]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--ink-subtle)' }}
          />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="筛选表格行…"
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs outline-none"
            style={{
              backgroundColor: 'var(--paper)',
              borderColor: 'var(--border)',
              color: 'var(--ink)',
            }}
          />
        </div>
        <span className="text-xs font-mono-code" style={{ color: 'var(--ink-subtle)' }}>
          共 {Math.max(0, rows.length - 1)} 行 · {header.length} 列
        </span>
      </div>

      <div
        className="overflow-auto rounded-xl border"
        style={{ borderColor: 'var(--border)', maxHeight: '72vh' }}
      >
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10" style={{ backgroundColor: 'var(--chrome)' }}>
            <tr>
              <th
                className="px-2.5 py-2 text-right font-mono-code border-b border-r w-10"
                style={{ borderColor: 'var(--border)', color: 'var(--ink-subtle)' }}
              >
                #
              </th>
              {header.map((col, idx) => (
                <th
                  key={idx}
                  className="px-3 py-2 text-left font-semibold border-b border-r whitespace-nowrap"
                  style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((r, rIdx) => (
              <tr
                key={rIdx}
                className="hover:opacity-90"
                style={{
                  backgroundColor:
                    rIdx % 2 === 1 ? 'color-mix(in srgb, var(--chrome) 35%, transparent)' : 'transparent',
                }}
              >
                <td
                  className="px-2.5 py-1.5 text-right font-mono-code border-b border-r"
                  style={{ borderColor: 'var(--border)', color: 'var(--ink-subtle)' }}
                >
                  {rIdx + 1}
                </td>
                {header.map((_, cIdx) => (
                  <td
                    key={cIdx}
                    className="px-3 py-1.5 border-b border-r max-w-xs truncate"
                    style={{ borderColor: 'var(--border)', color: 'var(--ink-body)' }}
                    title={r[cIdx] || ''}
                  >
                    {r[cIdx] || ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ---------------- Jupyter Notebook (.ipynb) ---------------- */
interface IpynbViewerProps {
  text: string;
  theme: ReadingTheme;
  onExplainCode?: (code: string) => void;
}

interface NbCell {
  cell_type: 'markdown' | 'code' | 'raw';
  source: string[] | string;
  execution_count?: number | null;
  outputs?: Array<{
    output_type?: string;
    text?: string[] | string;
    data?: Record<string, string[] | string>;
    ename?: string;
    evalue?: string;
  }>;
}

const toStr = (v?: string[] | string) => (Array.isArray(v) ? v.join('') : v || '');

export const IpynbViewer: React.FC<IpynbViewerProps> = ({ text, theme, onExplainCode }) => {
  const parsed = useMemo(() => {
    try {
      const json = JSON.parse(text);
      const lang = json?.metadata?.kernelspec?.language || 'python';
      const cells: NbCell[] = Array.isArray(json.cells) ? json.cells : [];
      return { lang, cells, error: null as string | null };
    } catch (err) {
      return { lang: 'python', cells: [], error: err instanceof Error ? err.message : 'Notebook 解析失败' };
    }
  }, [text]);

  if (parsed.error) {
    return <div className="py-12 text-center text-sm text-red-500">{parsed.error}</div>;
  }

  return (
    <div className="space-y-5">
      {parsed.cells.map((cell, idx) => {
        const src = toStr(cell.source);
        if (cell.cell_type === 'markdown') {
          return (
            <div key={idx}>
              <MarkdownViewer content={src} theme={theme} onExplainCode={onExplainCode} />
            </div>
          );
        }
        if (cell.cell_type === 'code') {
          const highlighted = hljs.highlight(src, {
            language: parsed.lang,
            ignoreIllegals: true,
          }).value;
          return (
            <div
              key={idx}
              className="rounded-xl border overflow-hidden"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--code-bg)' }}
            >
              <div
                className="flex items-center justify-between px-3 py-1 text-[11px] font-mono-code border-b"
                style={{
                  backgroundColor: 'var(--code-header)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink-subtle)',
                }}
              >
                <span>In [{cell.execution_count ?? ' '}] · {parsed.lang}</span>
                {onExplainCode && src.trim() && (
                  <button
                    type="button"
                    onClick={() => onExplainCode(src)}
                    className="cursor-pointer hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    解读此单元格
                  </button>
                )}
              </div>
              <pre className="p-3.5 overflow-x-auto text-xs font-mono-code leading-relaxed">
                <code className="hljs" dangerouslySetInnerHTML={{ __html: highlighted }} />
              </pre>
              {cell.outputs && cell.outputs.length > 0 && (
                <div
                  className="border-t px-3.5 py-2.5 text-xs space-y-2"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--sheet)' }}
                >
                  {cell.outputs.map((out, oIdx) => {
                    const textOut = toStr(out.text) || toStr(out.data?.['text/plain']);
                    const imgB64 = out.data?.['image/png'];
                    if (imgB64) {
                      return (
                        <img
                          key={oIdx}
                          src={`data:image/png;base64,${toStr(imgB64).replace(/\s/g, '')}`}
                          alt="output"
                          className="max-w-full rounded border"
                          style={{ borderColor: 'var(--border)' }}
                        />
                      );
                    }
                    if (out.ename) {
                      return (
                        <pre key={oIdx} className="text-red-500 font-mono-code whitespace-pre-wrap">
                          {out.ename}: {out.evalue}
                        </pre>
                      );
                    }
                    if (textOut) {
                      return (
                        <pre
                          key={oIdx}
                          className="font-mono-code whitespace-pre-wrap"
                          style={{ color: 'var(--ink-muted)' }}
                        >
                          {textOut}
                        </pre>
                      );
                    }
                    return null;
                  })}
                </div>
              )}
            </div>
          );
        }
        return (
          <pre
            key={idx}
            className="p-3 rounded-lg border text-xs font-mono-code whitespace-pre-wrap"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--chrome)' }}
          >
            {src}
          </pre>
        );
      })}
    </div>
  );
};

/* ---------------- Code & Plain Text ---------------- */
interface CodeTextViewerProps {
  text: string;
  ext: string;
  fileName: string;
  isCode: boolean;
  highlightLine?: { line: number; nonce: number } | null;
}

export const CodeTextViewer: React.FC<CodeTextViewerProps> = ({
  text,
  ext,
  fileName,
  isCode,
  highlightLine,
}) => {
  const [wrap, setWrap] = useState(!isCode);
  const [copied, setCopied] = useState(false);
  const [flashLine, setFlashLine] = useState<number | null>(null);

  useEffect(() => {
    if (!highlightLine || highlightLine.line <= 0) return;
    setFlashLine(highlightLine.line);
    const timer = window.setTimeout(() => {
      const row = document.getElementById(`code-line-${highlightLine.line}`);
      row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [highlightLine]);

  const lang = getHighlightLang(ext, fileName);
  const lines = useMemo(() => {
    if (!isCode || text.length > 600_000) {
      return text.split(/\r?\n/).map((line) => ({ html: '', raw: line }));
    }
    try {
      const result =
        lang && lang !== 'plaintext' && hljs.getLanguage(lang)
          ? hljs.highlight(text, { language: lang, ignoreIllegals: true }).value
          : hljs.highlightAuto(text).value;
      return result.split(/\r?\n/).map((html) => ({ html, raw: '' }));
    } catch {
      return text.split(/\r?\n/).map((line) => ({ html: '', raw: line }));
    }
  }, [text, lang, isCode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  return (
    <div
      className="rounded-xl border overflow-hidden"
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--code-bg)' }}
    >
      <div
        className="flex items-center justify-between px-3.5 py-2 text-xs border-b select-none"
        style={{
          backgroundColor: 'var(--code-header)',
          borderColor: 'var(--border)',
          color: 'var(--ink-muted)',
        }}
      >
        <div className="flex items-center gap-2 font-mono-code">
          <span className="uppercase font-semibold">{isCode ? lang : 'text'}</span>
          <span style={{ color: 'var(--ink-subtle)' }}>· {lines.length} 行</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWrap((w) => !w)}
            className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-black/5 cursor-pointer"
            style={{ color: wrap ? 'var(--accent)' : 'var(--ink-muted)' }}
          >
            <WrapText className="w-3.5 h-3.5" />
            <span>{wrap ? '已换行' : '不换行'}</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-black/5 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? '已复制' : '复制全文'}</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto py-3 text-[13px] font-mono-code leading-[1.68]">
        <table className="w-full border-collapse">
          <tbody>
            {lines.map((line, i) => {
              const lineNo = i + 1;
              const isHighlighted = flashLine === lineNo;
              return (
                <tr
                  key={i}
                  id={`code-line-${lineNo}`}
                  className="hover:bg-black/[0.03] transition-colors"
                  style={isHighlighted ? { backgroundColor: 'var(--mark-bg)' } : undefined}
                >
                  <td
                    className="select-none text-right pr-4 pl-3 align-top text-[11px] tabular-nums w-12"
                    style={{
                      color: isHighlighted ? '#854d0e' : 'var(--ink-subtle)',
                      fontWeight: isHighlighted ? 700 : 400,
                    }}
                  >
                    {lineNo}
                  </td>
                  <td
                    className={`pr-4 align-top ${wrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'}`}
                    style={{ color: 'var(--code-ink)' }}
                  >
                    {line.html ? (
                      <span className="hljs" dangerouslySetInnerHTML={{ __html: line.html || ' ' }} />
                    ) : (
                      line.raw || ' '
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
