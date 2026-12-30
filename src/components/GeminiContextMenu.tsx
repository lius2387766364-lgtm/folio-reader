import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Code2,
  BookOpen,
  Languages,
  ListChecks,
  Copy,
  Send,
} from 'lucide-react';
import { AI_ACTIONS } from '../utils/prompts';
import { looksLikeCode } from '../utils/formats';
import type { AiActionType, ContextMenuState } from '../types';

interface GeminiContextMenuProps {
  menu: ContextMenuState;
  onClose: () => void;
  onAction: (action: AiActionType, customQuestion?: string) => void;
}

const ACTION_ICONS: Record<AiActionType, React.ReactNode> = {
  explain: <Sparkles className="w-3.5 h-3.5" />,
  code: <Code2 className="w-3.5 h-3.5" />,
  'doc-context': <BookOpen className="w-3.5 h-3.5" />,
  'translate-zh': <Languages className="w-3.5 h-3.5" />,
  'translate-en': <Languages className="w-3.5 h-3.5" />,
  summarize: <ListChecks className="w-3.5 h-3.5" />,
  custom: <Send className="w-3.5 h-3.5" />,
};

export const GeminiContextMenu: React.FC<GeminiContextMenuProps> = ({
  menu,
  onClose,
  onAction,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [customInput, setCustomInput] = useState('');
  const [pos, setPos] = useState({ left: menu.x, top: menu.y });

  const isCode = looksLikeCode(menu.selection.text);
  const orderedActions = isCode
    ? [
        AI_ACTIONS.find((a) => a.id === 'code')!,
        AI_ACTIONS.find((a) => a.id === 'explain')!,
        AI_ACTIONS.find((a) => a.id === 'doc-context')!,
        AI_ACTIONS.find((a) => a.id === 'translate-zh')!,
        AI_ACTIONS.find((a) => a.id === 'translate-en')!,
        AI_ACTIONS.find((a) => a.id === 'summarize')!,
      ]
    : AI_ACTIONS;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 12;
    const left = Math.min(Math.max(pad, menu.x), window.innerWidth - rect.width - pad);
    const top = Math.min(Math.max(pad, menu.y), window.innerHeight - rect.height - pad);
    setPos({ left, top });
  }, [menu.x, menu.y]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handleClick);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleClick);
      window.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(menu.selection.text);
    } catch {}
    onClose();
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = customInput.trim();
    if (!q) return;
    onAction('custom', q);
  };

  const snippet = menu.selection.text.replace(/\s+/g, ' ').slice(0, 68);

  return (
    <div
      ref={ref}
      className="fixed z-50 w-72 rounded-xl border p-1.5 animate-folio-in select-none"
      style={{
        left: pos.left,
        top: pos.top,
        backgroundColor: 'var(--sheet)',
        borderColor: 'var(--border-strong)',
        boxShadow: 'var(--shadow-menu)',
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Selection header */}
      <div
        className="px-2.5 py-2 mb-1 rounded-lg border text-[11px]"
        style={{
          backgroundColor: 'var(--chrome)',
          borderColor: 'var(--border)',
          color: 'var(--ink-muted)',
        }}
      >
        <div className="flex items-center justify-between mb-0.5">
          <span className="font-semibold flex items-center gap-1" style={{ color: 'var(--accent)' }}>
            <Sparkles className="w-3 h-3" />
            Gemini 阅读助手
          </span>
          <span className="font-mono-code text-[10px]" style={{ color: 'var(--ink-subtle)' }}>
            {menu.selection.text.length} 字
            {menu.selection.page ? ` · P${menu.selection.page}` : ''}
          </span>
        </div>
        <div className="truncate font-mono-code opacity-80">{snippet}</div>
      </div>

      {/* Actions */}
      <div className="space-y-0.5">
        {orderedActions.map((act, idx) => {
          const isPrimary = idx === 0;
          return (
            <button
              key={act.id}
              type="button"
              onClick={() => onAction(act.id)}
              className="w-full flex items-start gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer"
              style={{
                backgroundColor: isPrimary ? 'var(--accent-soft)' : 'transparent',
                color: isPrimary ? 'var(--accent)' : 'var(--ink)',
              }}
              onMouseEnter={(e) => {
                if (!isPrimary) e.currentTarget.style.backgroundColor = 'var(--chrome)';
              }}
              onMouseLeave={(e) => {
                if (!isPrimary) e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
              <span className="mt-0.5 shrink-0">{ACTION_ICONS[act.id]}</span>
              <span className="flex-1 min-w-0">
                <span className="block text-[12.5px] font-medium leading-tight">{act.label}</span>
                <span
                  className="block text-[10.5px] leading-tight mt-0.5 truncate"
                  style={{ color: isPrimary ? 'var(--accent)' : 'var(--ink-subtle)', opacity: isPrimary ? 0.8 : 1 }}
                >
                  {act.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Inline ask */}
      <form
        onSubmit={handleCustomSubmit}
        className="mt-1.5 pt-1.5 border-t flex items-center gap-1 px-1"
        style={{ borderColor: 'var(--border)' }}
      >
        <input
          type="text"
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          placeholder="针对选中内容提问…"
          className="flex-1 min-w-0 px-2 py-1.5 rounded-lg text-xs border outline-none"
          style={{
            backgroundColor: 'var(--paper)',
            borderColor: 'var(--border)',
            color: 'var(--ink)',
          }}
        />
        <button
          type="submit"
          disabled={!customInput.trim()}
          className="p-1.5 rounded-lg cursor-pointer disabled:opacity-35 transition-opacity"
          style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
          title="发送问题"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>

      {/* Utility row */}
      <div
        className="mt-1 pt-1 border-t"
        style={{ borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={handleCopy}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer hover:bg-black/5"
          style={{ color: 'var(--ink-muted)' }}
        >
          <Copy className="w-3.5 h-3.5" />
          <span>复制选中文字</span>
        </button>
      </div>
    </div>
  );
};
