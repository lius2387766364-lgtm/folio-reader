import React, { useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import rehypeRaw from 'rehype-raw';
import { extractFrontmatter, slugifyHeading } from '../utils/formats';
import { CodeBlock } from './CodeBlock';
import { MermaidBlock } from './MermaidBlock';
import type { ReadingTheme } from '../types';

const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_PLUGINS = [
  rehypeRaw,
  rehypeKatex,
  [rehypeHighlight, { detect: true, ignoreMissing: true }] as [typeof rehypeHighlight, object],
];

export interface SourcePeekResult {
  relPath: string;
  startLine: number;
  code: string;
}

interface MarkdownViewerProps {
  content: string;
  theme: ReadingTheme;
  compact?: boolean;
  isStreaming?: boolean;
  onExplainCode?: (code: string) => void;
  onOpenSourceRef?: (relPath: string, line?: number) => void;
  onPeekSourceRef?: (relPath: string, line?: number) => Promise<SourcePeekResult | null>;
  onOpenWikiPage?: (pageId: string) => void;
  onFixMermaid?: (badCode: string, errorMsg: string) => Promise<void>;
}

function extractNodeText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).join('');
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return extractNodeText(props.children);
  }
  return '';
}

const MarkdownViewerInner: React.FC<MarkdownViewerProps> = ({
  content,
  theme,
  compact = false,
  isStreaming = false,
  onExplainCode,
  onOpenSourceRef,
  onPeekSourceRef,
  onOpenWikiPage,
  onFixMermaid,
}) => {
  const { meta, body } = useMemo(
    () => (compact ? { meta: {}, body: content } : extractFrontmatter(content)),
    [content, compact]
  );
  const hasMeta = Object.keys(meta).length > 0;

  // Zotero / MarginNote-style hover source peek popover
  const [peek, setPeek] = useState<{
    x: number;
    y: number;
    loading: boolean;
    result: SourcePeekResult | null;
    label: string;
  } | null>(null);
  const peekTimerRef = useRef<number | null>(null);

  const schedulePeek = (e: React.MouseEvent, relPath: string, line?: number) => {
    if (!onPeekSourceRef) return;
    if (peekTimerRef.current) window.clearTimeout(peekTimerRef.current);
    const x = Math.min(Math.max(16, e.clientX - 40), window.innerWidth - 520);
    const y = Math.min(e.clientY + 18, window.innerHeight - 250);
    peekTimerRef.current = window.setTimeout(async () => {
      setPeek({
        x,
        y,
        loading: true,
        result: null,
        label: `${relPath}${line ? ` · L${line}` : ''}`,
      });
      try {
        const res = await onPeekSourceRef(relPath, line);
        setPeek((cur) => (cur ? { ...cur, loading: false, result: res } : null));
      } catch {
        setPeek(null);
      }
    }, 220);
  };

  const clearPeek = () => {
    if (peekTimerRef.current) {
      window.clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
    setPeek(null);
  };

  // Deterministic heading ID tracker per render
  const headingIds = new Map<string, number>();
  const nextHeadingId = (children: React.ReactNode): string => {
    const base = slugifyHeading(extractNodeText(children));
    const count = headingIds.get(base) || 0;
    headingIds.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };

  return (
    <div className={`folio-prose ${compact ? 'folio-prose-compact' : ''}`}>
      {hasMeta && (
        <div
          className="mb-6 rounded-xl border px-4 py-3 text-xs grid gap-1.5"
          style={{
            borderColor: 'var(--border)',
            backgroundColor: 'var(--chrome)',
            fontFamily: '"Inter", "Segoe UI", "PingFang SC", sans-serif',
          }}
        >
          {Object.entries(meta).map(([k, v]) => (
            <div key={k} className="flex items-baseline gap-3">
              <span
                className="font-mono-code uppercase tracking-wider shrink-0 text-[10px] w-20"
                style={{ color: 'var(--ink-subtle)' }}
              >
                {k}
              </span>
              <span style={{ color: 'var(--ink)' }}>{v}</span>
            </div>
          ))}
        </div>
      )}

      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS}
        components={{
          h1: ({ children, ...props }) => (
            <h1 id={compact ? undefined : nextHeadingId(children)} {...props}>
              {children}
            </h1>
          ),
          h2: ({ children, ...props }) => (
            <h2 id={compact ? undefined : nextHeadingId(children)} {...props}>
              {children}
            </h2>
          ),
          h3: ({ children, ...props }) => (
            <h3 id={compact ? undefined : nextHeadingId(children)} {...props}>
              {children}
            </h3>
          ),
          h4: ({ children, ...props }) => (
            <h4 id={compact ? undefined : nextHeadingId(children)} {...props}>
              {children}
            </h4>
          ),
          a: ({ href, children, ...props }) => {
            if (href && href.startsWith('folio-wiki://')) {
              const targetId = decodeURIComponent(href.slice('folio-wiki://'.length)).replace(/^\/+/, '');
              return (
                <a
                  href={href}
                  {...props}
                  className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md text-[0.9em] no-underline border cursor-pointer hover:opacity-85 transition-opacity"
                  style={{
                    backgroundColor: 'var(--mark-bg)',
                    borderColor: 'var(--mark-border)',
                    color: 'var(--ink)',
                    textDecoration: 'none',
                  }}
                  title={`跳转到 Wiki 章节：${targetId}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenWikiPage?.(targetId);
                  }}
                >
                  {children}
                </a>
              );
            }
            if (href && href.startsWith('folio-src://')) {
              const raw = href.slice('folio-src://'.length);
              const [pathPart, hashPart] = raw.split('#');
              const decodedPath = decodeURIComponent(pathPart || '').replace(/^\/+/, '');
              const lineMatch = hashPart?.match(/L?(\d+)/i);
              const lineNum = lineMatch ? Number(lineMatch[1]) : undefined;
              return (
                <a
                  href={href}
                  {...props}
                  className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md font-mono-code text-[0.86em] no-underline border cursor-pointer hover:opacity-85 transition-opacity"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent-border)',
                    color: 'var(--accent)',
                    textDecoration: 'none',
                  }}
                  title={`悬停预览源码 · 点击跳转到 ${decodedPath}${lineNum ? ` 第 ${lineNum} 行` : ''}`}
                  onMouseEnter={(e) => schedulePeek(e, decodedPath, lineNum)}
                  onMouseLeave={clearPeek}
                  onClick={(e) => {
                    e.preventDefault();
                    clearPeek();
                    onOpenSourceRef?.(decodedPath, lineNum);
                  }}
                >
                  {children}
                </a>
              );
            }
            return (
              <a
                href={href}
                {...props}
                onClick={(e) => {
                  if (!href) return;
                  if (href.startsWith('#')) {
                    e.preventDefault();
                    const target = document.getElementById(href.slice(1));
                    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  } else if (/^https?:\/\//.test(href)) {
                    e.preventDefault();
                    window.folio?.openExternal(href);
                  }
                }}
              >
                {children}
              </a>
            );
          },
          pre: ({ children }) => {
            if (!React.isValidElement(children)) {
              return <pre>{children}</pre>;
            }
            const codeProps = children.props as {
              className?: string;
              children?: React.ReactNode;
            };
            const className = codeProps.className || '';
            const langMatch = className.match(/language-([\w-]+)/);
            const language = langMatch ? langMatch[1] : '';
            const rawText = extractNodeText(codeProps.children).replace(/\n$/, '');

            if (language.toLowerCase() === 'mermaid' && !compact) {
              return (
                <MermaidBlock
                  chart={rawText}
                  theme={theme}
                  isStreaming={isStreaming}
                  onFixMermaid={onFixMermaid}
                />
              );
            }

            return (
              <CodeBlock
                language={language}
                rawText={rawText}
                onExplainCode={onExplainCode}
                compact={compact}
              >
                {children}
              </CodeBlock>
            );
          },
        }}
      >
        {body}
      </ReactMarkdown>

      {/* Hover Source Peek Popover */}
      {peek && (
        <div
          className="fixed z-50 w-[500px] max-w-[90vw] rounded-xl border overflow-hidden pointer-events-none animate-folio-in"
          style={{
            left: peek.x,
            top: peek.y,
            backgroundColor: 'var(--sheet)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-menu)',
          }}
        >
          <div
            className="px-3 py-1.5 border-b flex items-center justify-between text-[11px] font-mono-code"
            style={{ backgroundColor: 'var(--code-header)', borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
          >
            <span className="truncate font-semibold">{peek.label}</span>
            <span className="text-[10px] shrink-0" style={{ color: 'var(--accent)' }}>点击跳转源码</span>
          </div>
          {peek.loading ? (
            <div className="p-4 text-xs" style={{ color: 'var(--ink-subtle)' }}>
              正在读取源码预览…
            </div>
          ) : peek.result ? (
            <pre
              className="p-3 text-[11px] font-mono-code leading-relaxed overflow-hidden max-h-52 whitespace-pre"
              style={{ backgroundColor: 'var(--code-bg)', color: 'var(--code-ink)' }}
            >
              {peek.result.code}
            </pre>
          ) : (
            <div className="p-3 text-xs" style={{ color: 'var(--ink-subtle)' }}>
              未找到对应源码片段
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const MarkdownViewer = React.memo(MarkdownViewerInner);
