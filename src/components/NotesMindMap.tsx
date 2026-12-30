import React, { useMemo } from 'react';
import { FileText } from 'lucide-react';
import type { AiActionType, NoteItem } from '../types';

interface NotesMindMapProps {
  docName: string;
  notes: NoteItem[];
  onSelectNote: (note: NoteItem) => void;
  onJumpToPage?: (page: number) => void;
}

const ACTION_COLOR_VAR: Record<AiActionType, string> = {
  explain: 'var(--note-explain)',
  code: 'var(--note-code)',
  'doc-context': 'var(--note-doc)',
  'translate-zh': 'var(--note-translate)',
  'translate-en': 'var(--note-translate)',
  summarize: 'var(--note-summarize)',
  custom: 'var(--note-custom)',
};

const ACTION_GROUP_NAME: Record<AiActionType, string> = {
  explain: '概念解释',
  code: '代码解读',
  'doc-context': '文档上下文',
  'translate-zh': '中文译文',
  'translate-en': '英文译文',
  summarize: '要点总结',
  custom: '自由追问',
};

/**
 * MarginNote-inspired excerpt mind-map tree anchored to the active document.
 * Groups saved Gemini excerpt cards by category with color-coded branches.
 */
export const NotesMindMap: React.FC<NotesMindMapProps> = ({
  docName,
  notes,
  onSelectNote,
  onJumpToPage,
}) => {
  const groups = useMemo(() => {
    const map = new Map<AiActionType, NoteItem[]>();
    for (const note of notes) {
      const key = note.action || 'explain';
      const arr = map.get(key) || [];
      arr.push(note);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [notes]);

  return (
    <div className="py-2 space-y-3">
      {/* Root document node */}
      <div
        className="rounded-xl border px-3 py-2.5 flex items-center gap-2"
        style={{
          backgroundColor: 'var(--accent-soft)',
          borderColor: 'var(--accent-border)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <FileText className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold truncate" style={{ color: 'var(--ink)' }}>
            {docName}
          </div>
          <div className="text-[10px] font-mono-code" style={{ color: 'var(--ink-subtle)' }}>
            {groups.length} 个主题分支 · {notes.length} 张摘录卡片
          </div>
        </div>
      </div>

      {/* Color-coded mind-map branches */}
      <div className="pl-3 space-y-3 border-l-2 ml-3" style={{ borderColor: 'var(--border-strong)' }}>
        {groups.map(([action, items]) => {
          const color = ACTION_COLOR_VAR[action] || 'var(--accent)';
          return (
            <div key={action} className="relative pl-3 space-y-2">
              {/* Branch connector */}
              <span
                className="absolute -left-[13px] top-3 w-3 h-0.5 rounded-full"
                style={{ backgroundColor: color }}
              />
              {/* Branch header */}
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                <span className="text-[11px] font-bold" style={{ color: 'var(--ink)' }}>
                  {ACTION_GROUP_NAME[action] || action}
                </span>
                <span className="text-[10px] font-mono-code" style={{ color: 'var(--ink-subtle)' }}>
                  ({items.length})
                </span>
              </div>

              {/* Leaf excerpt cards */}
              <div className="pl-2 space-y-1.5 border-l" style={{ borderColor: 'var(--border)' }}>
                {items.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => onSelectNote(note)}
                    className="w-full text-left rounded-lg border-l-[3px] border px-2.5 py-2 cursor-pointer transition-colors hover:border-blue-400"
                    style={{
                      backgroundColor: 'var(--sheet)',
                      borderTopColor: 'var(--border)',
                      borderRightColor: 'var(--border)',
                      borderBottomColor: 'var(--border)',
                      borderLeftColor: color,
                      boxShadow: 'var(--shadow-card)',
                    }}
                  >
                    <div
                      className="text-[11px] font-mono-code line-clamp-2 leading-snug"
                      style={{ color: 'var(--ink)' }}
                    >
                      {note.quote}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px]" style={{ color: 'var(--ink-subtle)' }}>
                      <span className="truncate max-w-[180px]">
                        {note.response.replace(/[#>*`]/g, '').trim().slice(0, 42)}…
                      </span>
                      {note.page && onJumpToPage && (
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            onJumpToPage(note.page!);
                          }}
                          className="font-mono-code shrink-0 hover:underline"
                          style={{ color }}
                        >
                          P{note.page}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
