import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Copy, Code2, Loader2, Sparkles } from 'lucide-react';
import type { ReadingTheme } from '../types';

let mermaidPromise: Promise<typeof import('mermaid')['default']> | null = null;
function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then((m) => m.default);
  }
  return mermaidPromise;
}

interface MermaidBlockProps {
  chart: string;
  theme: ReadingTheme;
  isStreaming?: boolean;
  onFixMermaid?: (badCode: string, errorMsg: string) => Promise<void>;
}

/**
 * Lightweight cleanup for the most frequent LLM Mermaid syntax glitches:
 * - smart/curly quotes replaced with straight quotes
 * - trailing markdown code fence fragments
 * - unquoted square/round node labels containing parentheses or colons
 */
function sanitizeMermaidChart(raw: string): string {
  let text = raw
    .trim()
    .replace(/^```(?:mermaid)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");

  // Wrap simple unquoted flowchart labels containing `(` or `)` or `:` or `/` in double quotes:
  // e.g. A[Main (index.ts)] -> A["Main (index.ts)"]
  text = text.replace(
    /(\b[A-Za-z0-9_]+\[)([^\]"\n]*[():/][^\]"\n]*)(\])/g,
    '$1"$2"$3'
  );
  return text.trim();
}

const MermaidBlockInner: React.FC<MermaidBlockProps> = ({
  chart,
  theme,
  isStreaming = false,
  onFixMermaid,
}) => {
  const reactId = useId();
  const safeId = `mmd-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fixing, setFixing] = useState(false);
  const lastRenderedKeyRef = useRef<string>('');

  useEffect(() => {
    if (isStreaming) return;
    const trimmed = chart.trim();
    if (!trimmed) return;
    const renderKey = `${theme}::${trimmed}`;
    if (lastRenderedKeyRef.current === renderKey) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const tryRender = async (code: string) => {
        const mermaid = await loadMermaid();
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'loose',
          theme: theme === 'night' ? 'dark' : theme === 'sepia' ? 'base' : 'neutral',
          fontFamily: '"Inter", "Segoe UI", "PingFang SC", "Microsoft YaHei UI", sans-serif',
        });
        const uniqueId = `${safeId}-${Math.random().toString(36).slice(2, 8)}`;
        return mermaid.render(uniqueId, code);
      };

      try {
        const result = await tryRender(trimmed);
        if (!cancelled) {
          lastRenderedKeyRef.current = renderKey;
          setSvg(result.svg);
          setError(null);
        }
      } catch (firstErr) {
        // Retry once with sanitized syntax
        const cleaned = sanitizeMermaidChart(trimmed);
        if (cleaned !== trimmed) {
          try {
            const result2 = await tryRender(cleaned);
            if (!cancelled) {
              lastRenderedKeyRef.current = renderKey;
              setSvg(result2.svg);
              setError(null);
            }
            return;
          } catch {}
        }
        if (!cancelled) {
          setError(firstErr instanceof Error ? firstErr.message : 'Mermaid 图表渲染失败');
          setSvg('');
        }
      }
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [chart, theme, safeId, isStreaming]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(chart);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  const handleFix = async () => {
    if (!onFixMermaid || !error || fixing) return;
    setFixing(true);
    try {
      await onFixMermaid(chart, error);
    } finally {
      setFixing(false);
    }
  };

  return (
    <div
      className="my-5 rounded-xl border overflow-hidden"
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--sheet)' }}
    >
      <div
        className="flex items-center justify-between px-3 py-1.5 text-xs border-b select-none"
        style={{
          backgroundColor: 'var(--code-header)',
          borderColor: 'var(--border)',
          color: 'var(--ink-muted)',
        }}
      >
        <span className="font-mono-code font-medium tracking-wide">MERMAID</span>
        <div className="flex items-center gap-1.5">
          {!isStreaming && (
            <button
              type="button"
              onClick={() => setShowSource((s) => !s)}
              className="flex items-center gap-1 px-2 py-0.5 rounded hover:opacity-80 cursor-pointer transition-opacity"
              title="切换源码 / 图表"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>{showSource ? '图表' : '源码'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 px-2 py-0.5 rounded hover:opacity-80 cursor-pointer transition-opacity"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? '已复制' : '复制'}</span>
          </button>
        </div>
      </div>

      {isStreaming ? (
        <div className="p-4 text-xs flex flex-col gap-2" style={{ background: 'var(--code-bg)' }}>
          <div className="flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>正在生成 Mermaid 图表源码，完成后自动渲染…</span>
          </div>
          <pre className="p-2 overflow-x-auto text-[11px] font-mono-code max-h-40 opacity-75">
            <code>{chart}</code>
          </pre>
        </div>
      ) : showSource || error ? (
        <div>
          {error && (
            <div className="px-4 py-2 text-xs text-amber-800 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 truncate flex-1">
                图表语法解析失败：{error}
              </span>
              {onFixMermaid && (
                <button
                  type="button"
                  disabled={fixing}
                  onClick={handleFix}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-600 text-white text-[11px] font-medium cursor-pointer hover:bg-amber-700 disabled:opacity-50"
                >
                  {fixing ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>{fixing ? '正在修复…' : 'AI 一键修复'}</span>
                </button>
              )}
            </div>
          )}
          <pre className="p-4 overflow-x-auto text-xs font-mono-code" style={{ background: 'var(--code-bg)' }}>
            <code>{chart}</code>
          </pre>
        </div>
      ) : svg ? (
        <div
          className="p-5 flex justify-center overflow-x-auto [&_svg]:max-w-full [&_svg]:h-auto"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="h-28 flex items-center justify-center text-xs" style={{ color: 'var(--ink-subtle)' }}>
          正在渲染图表…
        </div>
      )}
    </div>
  );
};

export const MermaidBlock = React.memo(MermaidBlockInner);
