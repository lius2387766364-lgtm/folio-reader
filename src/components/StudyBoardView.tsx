import React, { useMemo, useState } from 'react';
import {
  GitFork,
  FileText,
  Search,
  Trash2,
  ExternalLink,
  Copy,
  Check,
  Sparkles,
  BookOpen,
  Share2,
} from 'lucide-react';
import { MarkdownViewer } from './MarkdownViewer';
import { GlassSurface } from './GlassSurface';
import { KnowledgeGraphView } from './KnowledgeGraphView';
import { WELCOME_DOC_PATH } from '../utils/welcomeDoc';
import type { OpenDocSummary } from '../utils/knowledgeGraph';
import type { AiActionType, NoteItem, ReadingProgress, ReadingTheme, RecentFile } from '../types';

const NOTE_COLOR: Record<AiActionType, string> = {
  explain: 'var(--note-explain)',
  code: 'var(--note-code)',
  'doc-context': 'var(--note-doc)',
  'translate-zh': 'var(--note-translate)',
  'translate-en': 'var(--note-translate)',
  summarize: 'var(--note-summarize)',
  custom: 'var(--note-custom)',
};

const NOTE_GROUP_LABEL: Record<AiActionType, string> = {
  explain: '概念解释',
  code: '代码解读',
  'doc-context': '文档上下文',
  'translate-zh': '中文译文',
  'translate-en': '英文译文',
  summarize: '要点总结',
  custom: '自由追问',
};

interface StudyBoardViewProps {
  theme: ReadingTheme;
  notesMap: Record<string, NoteItem[]>;
  recentFiles?: RecentFile[];
  progressMap?: Record<string, ReadingProgress>;
  openDocs?: OpenDocSummary[];
  activeDocPath: string | null;
  activeDocName?: string;
  onJumpToSource: (filePath: string, page?: number) => void;
  onDeleteNote: (filePath: string, noteId: string) => void;
  onBackToReader: () => void;
}

export const StudyBoardView: React.FC<StudyBoardViewProps> = ({
  theme,
  notesMap,
  recentFiles = [],
  progressMap = {},
  openDocs = [],
  activeDocPath,
  activeDocName,
  onJumpToSource,
  onDeleteNote,
  onBackToReader,
}) => {
  const [viewMode, setViewMode] = useState<'mindmap' | 'graph'>('mindmap');
  const [scope, setScope] = useState<'all' | 'current'>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const allNotes = useMemo(() => {
    const entries = Object.entries(notesMap || {}).flatMap(([filePath, list]) =>
      (list || []).map((note) => ({ ...note, filePath }))
    );
    entries.sort((a, b) => b.createdAt - a.createdAt);
    return entries;
  }, [notesMap]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allNotes.filter((n) => {
      if (scope === 'current' && activeDocPath && n.filePath !== activeDocPath) return false;
      if (!q) return true;
      return (
        n.quote.toLowerCase().includes(q) ||
        n.response.toLowerCase().includes(q) ||
        n.label.toLowerCase().includes(q) ||
        n.filePath.toLowerCase().includes(q)
      );
    });
  }, [allNotes, scope, activeDocPath, query]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<AiActionType, NoteItem[]>();
    for (const note of filtered) {
      const key = note.action || 'explain';
      const arr = map.get(key) || [];
      arr.push(note);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const getFileName = (filePath: string) => {
    if (filePath.startsWith('folio://')) {
      return decodeURIComponent(filePath.split('/').pop() || '文档');
    }
    return filePath.split(/[\\/]/).pop() || filePath;
  };

  const handleCopy = async (id: string, note: NoteItem) => {
    try {
      await navigator.clipboard.writeText(`> ${note.quote}\n\n${note.response}`);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {}
  };

  return (
    <div className="h-full w-full flex flex-col overflow-hidden relative p-2 gap-2" style={{ backgroundColor: 'transparent' }}>
      {/* Board Header */}
      <GlassSurface
        width="100%"
        height={56}
        borderRadius={14}
        refraction={false}
        backgroundOpacity={0.2}
        className="shrink-0 relative z-10 glass-surface--bar"
      >
      <div
        className="w-full h-full px-5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center text-white"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <GitFork className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold leading-tight" style={{ color: 'var(--ink)' }}>
              摘录脑图学习板
            </h1>
            <div className="text-[11px] font-mono-code" style={{ color: 'var(--ink-subtle)' }}>
              {groupedByCategory.length} 个知识分支 · 共 {filtered.length} 张彩色摘录卡片
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* View Mode Switcher: Mindmap vs Knowledge Graph */}
          <div
            className="flex items-center gap-0.5 p-0.5 rounded-lg border text-xs"
            style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              onClick={() => setViewMode('mindmap')}
              className="px-2.5 py-1 rounded-md cursor-pointer font-medium flex items-center gap-1"
              style={{
                backgroundColor: viewMode === 'mindmap' ? 'var(--sheet)' : 'transparent',
                color: viewMode === 'mindmap' ? 'var(--ink)' : 'var(--ink-muted)',
                boxShadow: viewMode === 'mindmap' ? 'var(--shadow-card)' : 'none',
              }}
            >
              <GitFork className="w-3 h-3" />
              <span>脑图分支</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('graph')}
              className="px-2.5 py-1 rounded-md cursor-pointer font-medium flex items-center gap-1"
              style={{
                backgroundColor: viewMode === 'graph' ? 'var(--sheet)' : 'transparent',
                color: viewMode === 'graph' ? 'var(--accent)' : 'var(--ink-muted)',
                boxShadow: viewMode === 'graph' ? 'var(--shadow-card)' : 'none',
              }}
            >
              <Share2 className="w-3 h-3" />
              <span>知识图谱</span>
            </button>
          </div>

          {viewMode === 'mindmap' && (
            <div
              className="flex items-center gap-0.5 p-0.5 rounded-lg border text-xs"
              style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setScope('all')}
                className="px-2.5 py-1 rounded-md cursor-pointer font-medium"
                style={{
                  backgroundColor: scope === 'all' ? 'var(--sheet)' : 'transparent',
                  color: scope === 'all' ? 'var(--ink)' : 'var(--ink-muted)',
                  boxShadow: scope === 'all' ? 'var(--shadow-card)' : 'none',
                }}
              >
                全部文档 ({allNotes.length})
              </button>
              <button
                type="button"
                disabled={!activeDocPath}
                onClick={() => setScope('current')}
                className="px-2.5 py-1 rounded-md cursor-pointer font-medium disabled:opacity-40 max-w-[160px] truncate"
                style={{
                  backgroundColor: scope === 'current' ? 'var(--sheet)' : 'transparent',
                  color: scope === 'current' ? 'var(--accent)' : 'var(--ink-muted)',
                  boxShadow: scope === 'current' ? 'var(--shadow-card)' : 'none',
                }}
              >
                当前：{activeDocName || '未打开'}
              </button>
            </div>
          )}

          <div className="relative w-52">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--ink-subtle)' }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="跨文档搜索摘录与解析…"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs outline-none"
              style={{
                backgroundColor: 'var(--sheet)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
          </div>
        </div>
      </div>
      </GlassSurface>

      {/* Mind-Map / Knowledge Graph Canvas */}
      <div className="flex-1 relative min-h-0 overflow-hidden rounded-2xl border" style={{ borderColor: 'var(--border)', backgroundColor: 'color-mix(in srgb, var(--sheet) 45%, transparent)' }}>
        {viewMode === 'graph' ? (
          <KnowledgeGraphView
            notesMap={notesMap}
            recentFiles={recentFiles}
            progressMap={progressMap}
            openDocs={openDocs}
            query={query}
            onJumpToSource={onJumpToSource}
            onBackToReader={onBackToReader}
          />
        ) : (
        <div className="h-full overflow-auto p-8 relative z-10">
        {allNotes.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
            <div
              className="w-16 h-16 rounded-2xl border flex items-center justify-center mb-4"
              style={{
                backgroundColor: 'var(--sheet)',
                borderColor: 'var(--border)',
                boxShadow: 'var(--shadow-sheet)',
                color: 'var(--accent)',
              }}
            >
              <Sparkles className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold mb-2" style={{ color: 'var(--ink)' }}>
              你的知识脑图画布还是空的
            </h2>
            <p className="text-xs leading-relaxed mb-5" style={{ color: 'var(--ink-muted)' }}>
              在任意 Markdown、PDF、代码或 DeepWiki 章节中选中文字并右键调用 Gemini，点击解读卡片右上角的 <strong>「收录为卡片」</strong>，所有知识卡片就会自动出现在这里，按颜色分支连接成思维导图。
            </p>
            <button
              type="button"
              onClick={onBackToReader}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer hover:opacity-90 flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <BookOpen className="w-4 h-4" />
              <span>去阅读并摘录第一张卡片</span>
            </button>
          </div>
        ) : (
          <div className="max-w-7xl mx-auto space-y-6">
            {/* Root Study Hub Node */}
            <div className="flex justify-center">
              <div
                className="px-5 py-3 rounded-2xl border-2 flex items-center gap-3"
                style={{
                  backgroundColor: 'var(--sheet)',
                  borderColor: 'var(--accent)',
                  boxShadow: 'var(--shadow-sheet)',
                }}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-sm"
                  style={{ background: 'linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)' }}
                >
                  墨
                </div>
                <div>
                  <div className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                    {scope === 'current' && activeDocName ? activeDocName : '我的学习知识图谱'}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
                    点击任意卡片可展开完整 Gemini 解析或跳回原文位置
                  </div>
                </div>
              </div>
            </div>

            {/* Branch connector line */}
            <div className="w-px h-5 mx-auto" style={{ backgroundColor: 'var(--border-strong)' }} />

            {/* Category Columns (Mind-Map Branches) */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-start">
              {groupedByCategory.map(([action, items]) => {
                const color = NOTE_COLOR[action] || 'var(--accent)';
                return (
                  <GlassSurface
                    key={action}
                    width="100%"
                    height="auto"
                    borderRadius={16}
                    refraction={false}
                    backgroundOpacity={0.18}
                    className="glass-surface--panel"
                  >
                  <section
                    className="w-full p-3.5 space-y-3"
                  >
                    {/* Branch Title */}
                    <div className="flex items-center justify-between px-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <h3 className="text-xs font-bold" style={{ color: 'var(--ink)' }}>
                          {NOTE_GROUP_LABEL[action] || action}
                        </h3>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-mono-code font-semibold text-white"
                        style={{ backgroundColor: color }}
                      >
                        {items.length}
                      </span>
                    </div>

                    {/* Excerpt Cards */}
                    <div className="space-y-2.5">
                      {items.map((note) => {
                        const expanded = expandedId === note.id;
                        return (
                          <div
                            key={note.id}
                            className="rounded-xl border border-l-[4px] p-3 space-y-2 transition-shadow"
                            style={{
                              backgroundColor: 'color-mix(in srgb, var(--sheet) 82%, transparent)',
                              borderTopColor: 'color-mix(in srgb, var(--border) 75%, transparent)',
                              borderRightColor: 'color-mix(in srgb, var(--border) 75%, transparent)',
                              borderBottomColor: 'color-mix(in srgb, var(--border) 75%, transparent)',
                              borderLeftColor: color,
                              boxShadow: expanded ? 'var(--shadow-sheet)' : 'var(--shadow-card)',
                            }}
                          >
                            {/* Card top meta */}
                            <div className="flex items-center justify-between gap-2 text-[10.5px]">
                              {note.filePath === WELCOME_DOC_PATH ? (
                                <span
                                  className="flex items-center gap-1 min-w-0 select-none"
                                  style={{ color }}
                                >
                                  <FileText className="w-3 h-3 shrink-0" />
                                  <span className="truncate font-medium">{getFileName(note.filePath)}</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onJumpToSource(note.filePath, note.page)}
                                  className="flex items-center gap-1 min-w-0 cursor-pointer hover:underline"
                                  style={{ color }}
                                  title="跳回原文位置"
                                >
                                  <FileText className="w-3 h-3 shrink-0" />
                                  <span className="truncate font-medium">{getFileName(note.filePath)}</span>
                                  {note.page && <span className="font-mono-code shrink-0">· P{note.page}</span>}
                                  <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                                </button>
                              )}
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleCopy(note.id, note)}
                                  className="p-1 rounded hover:bg-black/5 cursor-pointer"
                                  style={{ color: 'var(--ink-subtle)' }}
                                >
                                  {copiedId === note.id ? (
                                    <Check className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteNote(note.filePath, note.id)}
                                  className="p-1 rounded hover:bg-red-500/10 hover:text-red-500 cursor-pointer"
                                  style={{ color: 'var(--ink-subtle)' }}
                                  title="删除卡片"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {/* Quoted text */}
                            <div
                              onClick={() => setExpandedId(expanded ? null : note.id)}
                              className="rounded-lg px-2.5 py-1.5 text-[11.5px] font-mono-code line-clamp-3 cursor-pointer"
                              style={{ backgroundColor: 'var(--chrome)', color: 'var(--ink-body)' }}
                            >
                              {note.quote}
                            </div>

                            {/* AI insight */}
                            {expanded ? (
                              <MarkdownViewer content={note.response} theme={theme} compact />
                            ) : (
                              <button
                                type="button"
                                onClick={() => setExpandedId(expanded ? null : note.id)}
                                className="w-full text-left text-[11.5px] line-clamp-3 leading-relaxed cursor-pointer hover:opacity-80"
                                style={{ color: 'var(--ink-muted)' }}
                              >
                                {note.response.replace(/[#>*`]/g, '').trim()}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                  </GlassSurface>
                );
              })}
            </div>
          </div>
        )}
        </div>
        )}
      </div>
    </div>
  );
};
