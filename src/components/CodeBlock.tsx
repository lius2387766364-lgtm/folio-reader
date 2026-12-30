import React, { useState } from 'react';
import { Check, Copy, Sparkles } from 'lucide-react';

interface CodeBlockProps {
  language?: string;
  rawText: string;
  children: React.ReactNode;
  onExplainCode?: (code: string) => void;
  compact?: boolean;
}

export const CodeBlock: React.FC<CodeBlockProps> = ({
  language,
  rawText,
  children,
  onExplainCode,
  compact = false,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  return (
    <div
      className={`${compact ? 'my-2.5' : 'my-4'} rounded-xl border overflow-hidden group`}
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--code-bg)' }}
    >
      <div
        className="flex items-center justify-between px-3 py-1.5 text-[11px] border-b select-none"
        style={{
          backgroundColor: 'var(--code-header)',
          borderColor: 'var(--border)',
          color: 'var(--ink-muted)',
        }}
      >
        <span className="font-mono-code font-medium uppercase tracking-wider">
          {language || 'code'}
        </span>
        <div className="flex items-center gap-1">
          {onExplainCode && !compact && (
            <button
              type="button"
              onClick={() => onExplainCode(rawText)}
              className="flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer transition-colors"
              style={{ color: 'var(--accent)' }}
              title="使用 Gemini 解读这段代码"
            >
              <Sparkles className="w-3 h-3" />
              <span>解读</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer transition-colors hover:bg-black/5"
            title="复制代码"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-600" />
                <span className="text-emerald-600">已复制</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>复制</span>
              </>
            )}
          </button>
        </div>
      </div>
      <pre>{children}</pre>
    </div>
  );
};
