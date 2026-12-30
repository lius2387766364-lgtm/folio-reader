import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  BookmarkPlus,
  Bookmark,
  Copy,
  Check,
  Send,
  Square,
  Trash2,
  X,
  Download,
  ChevronDown,
  ChevronUp,
  Search,
  List,
  GitFork,
} from 'lucide-react';
import { MarkdownViewer } from './MarkdownViewer';
import { NotesMindMap } from './NotesMindMap';
import { GlassSurface } from './GlassSurface';
import { AI_ACTIONS } from '../utils/prompts';
import type {
  AiActionType,
  AiSession,
  NoteItem,
  ReadingTheme,
} from '../types';

const NOTE_COLOR_MAP: Record<AiActionType, string> = {
  explain: 'var(--note-explain)',
  code: 'var(--note-code)',
  'doc-context': 'var(--note-doc)',
  'translate-zh': 'var(--note-translate)',
  'translate-en': 'var(--note-translate)',
  summarize: 'var(--note-summarize)',
  custom: 'var(--note-custom)',
};

const FILTER_OPTIONS: Array<{ id: 'all' | AiActionType; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'explain', label: '解释' },
  { id: 'code', label: '代码' },
  { id: 'doc-context', label: '文档' },
  { id: 'summarize', label: '总结' },
  { id: 'translate-zh', label: '译中' },
  { id: 'custom', label: '追问' },
];

interface GeminiDrawerProps {
  theme: ReadingTheme;
  open: boolean;
  tab: 'chat' | 'notes';
  onTabChange: (tab: 'chat' | 'notes') => void;
  onClose: () => void;
  session: AiSession | null;
  isStreaming: boolean;
  error: string | null;
  providerLabel: string;
  aiProvider: 'agy' | 'gemini-api' | 'deepseek-api';
  agyModel: string;
  onChangeAgyModel: (model: string) => void;
  docNotes: NoteItem[];
  onQuickAction: (action: AiActionType) => void;
  onFollowUp: (question: string) => void;
  onStop: () => void;
  onSaveNote: (turnId: string) => void;
  savedTurnIds: Set<string>;
  onDeleteNote: (noteId: string) => void;
  onJumpToPage?: (page: number) => void;
  docName?: string;
}

export const GeminiDrawer: React.FC<GeminiDrawerProps> = ({
  theme,
  open,
  tab,
  onTabChange,
  onClose,
  session,
  isStreaming,
  error,
  providerLabel,
  aiProvider,
  agyModel,
  onChangeAgyModel,
  docNotes,
  onQuickAction,
  onFollowUp,
  onStop,
  onSaveNote,
  savedTurnIds,
  onDeleteNote,
  onJumpToPage,
  docName,
}) => {
  const [followUp, setFollowUp] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [quoteExpanded, setQuoteExpanded] = useState(false);
  const [noteView, setNoteView] = useState<'list' | 'mindmap'>('list');
  const [noteFilter, setNoteFilter] = useState<'all' | AiActionType>('all');
  const [noteQuery, setNoteQuery] = useState('');
  const [collapsedNoteIds, setCollapsedNoteIds] = useState<Set<string>>(new Set());
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (tab !== 'chat' || !el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distFromBottom < 140) {
      el.scrollTop = el.scrollHeight;
    }
  }, [session?.turns, isStreaming, tab]);

  const filteredNotes = useMemo(() => {
    const q = noteQuery.trim().toLowerCase();
    return docNotes.filter((n) => {
      if (noteFilter !== 'all' && n.action !== noteFilter) return false;
      if (!q) return true;
      return (
        n.quote.toLowerCase().includes(q) ||
        n.response.toLowerCase().includes(q) ||
        n.label.toLowerCase().includes(q)
      );
    });
  }, [docNotes, noteFilter, noteQuery]);

  if (!open) return null;

  const toggleNoteCollapse = (id: string) => {
    setCollapsedNoteIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {}
  };

  const handleExportNotes = async () => {
    if (!docNotes.length) return;
    const md = [
      `# ${docName || '文档'} · MarginNote 摘录与批注`,
      '',
      ...docNotes.flatMap((n) => [
        `## ${n.label}${n.page ? `（第 ${n.page} 页）` : ''}`,
        '',
        '> ' + n.quote.replace(/\n/g, '\n> '),
        '',
        n.response,
        '',
        '---',
        '',
      ]),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(md);
      setCopiedId('export-all');
      setTimeout(() => setCopiedId(null), 1800);
    } catch {}
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const q = followUp.trim();
    if (!q || isStreaming) return;
    setFollowUp('');
    onFollowUp(q);
  };

  return (
    <GlassSurface
      width="380px"
      height="100%"
      borderRadius={16}
      refraction={false}
      backgroundOpacity={0.22}
      className="shrink-0 xl:w-[420px] glass-surface--panel"
    >
    <aside
      className="w-full h-full flex flex-col"
    >
      {/* Header segmented tabs */}
      <div
        className="shrink-0 h-11 px-3 border-b flex items-center justify-between select-none"
        style={{ backgroundColor: 'transparent', borderColor: 'var(--border)' }}
      >
        <div
          className="flex items-center gap-0.5 p-0.5 rounded-lg border"
          style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={() => onTabChange('chat')}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: tab === 'chat' ? 'var(--sheet)' : 'transparent',
              color: tab === 'chat' ? 'var(--accent)' : 'var(--ink-muted)',
              boxShadow: tab === 'chat' ? 'var(--shadow-card)' : 'none',
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Gemini 解读</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('notes')}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: tab === 'notes' ? 'var(--sheet)' : 'transparent',
              color: tab === 'notes' ? 'var(--ink)' : 'var(--ink-muted)',
              boxShadow: tab === 'notes' ? 'var(--shadow-card)' : 'none',
            }}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>摘录卡片</span>
            {docNotes.length > 0 && (
              <span
                className="px-1.5 py-0.2 rounded-full text-[10px] font-mono-code"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                {docNotes.length}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
          style={{ color: 'var(--ink-subtle)' }}
          title="收起右侧栏 (Ctrl+J)"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Chat tab */}
      {tab === 'chat' ? (
        <>
          {!session ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4 border"
                style={{
                  backgroundColor: 'var(--sheet)',
                  borderColor: 'var(--border)',
                  boxShadow: 'var(--shadow-card)',
                  color: 'var(--accent)',
                }}
              >
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="text-sm font-semibold mb-1.5" style={{ color: 'var(--ink)' }}>
                选中文字并右键，生成摘录卡片
              </div>
              <p className="text-xs leading-relaxed max-w-[260px]" style={{ color: 'var(--ink-subtle)' }}>
                在任意 MD、PDF、Wiki 或代码文件中选中内容后右键（或按{' '}
                <kbd
                  className="px-1 py-0.5 rounded border font-mono-code text-[10px]"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--sheet)' }}
                >
                  Ctrl+E
                </kbd>
                ），即可获得流式解读并一键沉淀为彩色摘录卡片与脑图。
              </p>
              <div
                className="mt-5 px-3 py-1.5 rounded-full text-[11px] border"
                style={{
                  backgroundColor: 'var(--sheet)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink-muted)',
                }}
              >
                当前引擎：{providerLabel}
              </div>
            </div>
          ) : (
            <>
              {/* Pinned Quote Anchor Card */}
              <div
                className="shrink-0 p-3 border-b"
                style={{ backgroundColor: 'var(--chrome)', borderColor: 'var(--border)' }}
              >
                <div
                  className="rounded-xl border-l-[3.5px] border px-3 py-2.5 text-xs"
                  style={{
                    borderLeftColor: 'var(--accent)',
                    backgroundColor: 'var(--sheet)',
                    borderTopColor: 'var(--border)',
                    borderRightColor: 'var(--border)',
                    borderBottomColor: 'var(--border)',
                    boxShadow: 'var(--shadow-card)',
                  }}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10.5px] font-medium" style={{ color: 'var(--ink-subtle)' }}>
                      摘录锚点 · {session.docName}
                      {session.page ? ` · P${session.page}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuoteExpanded((v) => !v)}
                      className="flex items-center gap-0.5 text-[10px] cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      {quoteExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                      <span>{quoteExpanded ? '收起' : '展开'}</span>
                    </button>
                  </div>
                  <div
                    className={`font-mono-code text-[11.5px] leading-relaxed whitespace-pre-wrap break-words ${
                      quoteExpanded ? 'max-h-56 overflow-y-auto' : 'line-clamp-3'
                    }`}
                    style={{ color: 'var(--ink-body)' }}
                  >
                    {session.quote}
                  </div>
                </div>

                {/* Quick action pills */}
                <div className="mt-2.5 flex flex-wrap gap-1">
                  {AI_ACTIONS.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      disabled={isStreaming}
                      onClick={() => onQuickAction(act.id)}
                      className="px-2 py-0.5 rounded-full text-[10.5px] border cursor-pointer disabled:opacity-40 transition-colors hover:border-blue-400"
                      style={{
                        backgroundColor: 'var(--sheet)',
                        borderColor: 'var(--border)',
                        color: 'var(--ink-muted)',
                      }}
                    >
                      {act.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              {/* Conversation turns */}
              <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
                {session.turns.map((turn, idx) => {
                  const isLast = idx === session.turns.length - 1;
                  if (turn.role === 'user') {
                    return (
                      <div key={turn.id} className="flex justify-end">
                        <div
                          className="max-w-[90%] rounded-xl px-3 py-2 text-xs leading-relaxed"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            border: '1px solid var(--accent-border)',
                            color: 'var(--ink)',
                          }}
                        >
                          {turn.label && (
                            <span
                              className="inline-block mr-1.5 px-1.5 py-0.2 rounded text-[10px] font-semibold"
                              style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                            >
                              {turn.label}
                            </span>
                          )}
                          <span>{turn.content}</span>
                        </div>
                      </div>
                    );
                  }

                  const isSaved = savedTurnIds.has(turn.id);
                  const stripeColor = NOTE_COLOR_MAP[turn.action || 'explain'] || 'var(--accent)';
                  return (
                    <div
                      key={turn.id}
                      className="rounded-xl border border-l-[3.5px] p-3"
                      style={{
                        backgroundColor: 'var(--sheet)',
                        borderTopColor: 'var(--border)',
                        borderRightColor: 'var(--border)',
                        borderBottomColor: 'var(--border)',
                        borderLeftColor: stripeColor,
                        boxShadow: 'var(--shadow-card)',
                      }}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span
                          className="flex items-center gap-1 text-[10.5px] font-semibold"
                          style={{ color: stripeColor }}
                        >
                          <Sparkles className="w-3 h-3" />
                          Gemini
                          {isStreaming && isLast && (
                            <span
                              className="ml-1 inline-block w-1.5 h-1.5 rounded-full animate-cursor-pulse"
                              style={{ backgroundColor: stripeColor }}
                            />
                          )}
                        </span>
                        {turn.content && !(isStreaming && isLast) && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onSaveNote(turn.id)}
                              disabled={isSaved}
                              className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] cursor-pointer disabled:cursor-default transition-colors"
                              style={{
                                backgroundColor: isSaved ? 'var(--mark-bg)' : 'var(--chrome)',
                                color: isSaved ? '#854d0e' : 'var(--ink-muted)',
                                border: '1px solid var(--border)',
                              }}
                              title="存为彩色摘录卡片（同步进入脑图视图）"
                            >
                              <BookmarkPlus className="w-3 h-3" />
                              <span>{isSaved ? '已收录卡片' : '收录为卡片'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(turn.id, turn.content)}
                              className="p-1 rounded hover:bg-black/5 cursor-pointer"
                              style={{ color: 'var(--ink-subtle)' }}
                              title="复制回答"
                            >
                              {copiedId === turn.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>

                      {turn.content ? (
                        <MarkdownViewer
                          content={turn.content}
                          theme={theme}
                          compact
                          isStreaming={isStreaming && isLast}
                        />
                      ) : isStreaming && isLast ? (
                        <div className="text-xs py-2 flex items-center gap-2" style={{ color: 'var(--ink-subtle)' }}>
                          <span className="w-1.5 h-1.5 rounded-full animate-cursor-pulse" style={{ backgroundColor: stripeColor }} />
                          正在思考并生成解读…
                        </div>
                      ) : null}
                    </div>
                  );
                })}

                {error && (
                  <div className="rounded-xl border border-red-300 bg-red-50/90 text-red-700 p-3 text-xs leading-relaxed">
                    <div className="font-semibold mb-1">调用 Gemini 时出错</div>
                    <div>{error}</div>
                  </div>
                )}
              </div>

              {/* Follow-up input */}
              <form
                onSubmit={handleSend}
                className="shrink-0 p-3 border-t"
                style={{ backgroundColor: 'var(--chrome)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-end gap-1.5">
                  <textarea
                    rows={2}
                    value={followUp}
                    onChange={(e) => setFollowUp(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend(e);
                      }
                    }}
                    placeholder="继续追问这段内容…（Enter 发送）"
                    className="flex-1 resize-none rounded-xl border px-2.5 py-2 text-xs outline-none leading-relaxed"
                    style={{
                      backgroundColor: 'var(--sheet)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                  {isStreaming ? (
                    <button
                      type="button"
                      onClick={onStop}
                      className="h-9 px-2.5 rounded-xl bg-red-500 text-white flex items-center justify-center cursor-pointer hover:bg-red-600 transition-colors shrink-0"
                      title="停止生成"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!followUp.trim()}
                      className="h-9 px-2.5 rounded-xl text-white flex items-center justify-center cursor-pointer disabled:opacity-35 transition-opacity shrink-0"
                      style={{ backgroundColor: 'var(--accent)' }}
                      title="发送追问"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px]" style={{ color: 'var(--ink-subtle)' }}>
                  {aiProvider === 'agy' ? (
                    <div className="flex items-center gap-1">
                      {(
                        [
                          { id: 'gemini-4-hydrogen-low', label: '极速' },
                          { id: 'gemini-4-hydrogen-medium', label: '均衡' },
                          { id: 'gemini-helium-medium', label: '深度' },
                        ] as const
                      ).map((preset) => {
                        const active = agyModel === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => onChangeAgyModel(preset.id)}
                            className="px-1.5 py-0.5 rounded border cursor-pointer transition-colors"
                            style={{
                              borderColor: active ? 'var(--accent)' : 'var(--border)',
                              backgroundColor: active ? 'var(--accent-soft)' : 'var(--sheet)',
                              color: active ? 'var(--accent)' : 'var(--ink-subtle)',
                              fontWeight: active ? 600 : 400,
                            }}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <span>{providerLabel}</span>
                  )}
                  <span>预热直连 · 免服务器</span>
                </div>
              </form>
            </>
          )}
        </>
      ) : (
        /* MarginNote-style Excerpt Cards & Mind-Map tab */
        <div className="flex-1 flex flex-col min-h-0">
          {docNotes.length > 0 && (
            <div
              className="shrink-0 p-3 border-b space-y-2"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--chrome)' }}
            >
              <div className="flex items-center justify-between gap-2">
                {/* List / Mind-Map segmented switch */}
                <div
                  className="flex items-center gap-0.5 p-0.5 rounded-lg border text-[11px]"
                  style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
                >
                  <button
                    type="button"
                    onClick={() => setNoteView('list')}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer"
                    style={{
                      backgroundColor: noteView === 'list' ? 'var(--sheet)' : 'transparent',
                      color: noteView === 'list' ? 'var(--ink)' : 'var(--ink-muted)',
                      fontWeight: noteView === 'list' ? 600 : 400,
                    }}
                  >
                    <List className="w-3 h-3" />
                    <span>卡片</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNoteView('mindmap')}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer"
                    style={{
                      backgroundColor: noteView === 'mindmap' ? 'var(--sheet)' : 'transparent',
                      color: noteView === 'mindmap' ? 'var(--accent)' : 'var(--ink-muted)',
                      fontWeight: noteView === 'mindmap' ? 600 : 400,
                    }}
                  >
                    <GitFork className="w-3 h-3" />
                    <span>脑图</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleExportNotes}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] cursor-pointer hover:opacity-80"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--sheet)',
                    color: 'var(--ink-muted)',
                  }}
                >
                  {copiedId === 'export-all' ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span>已复制</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3 h-3" />
                      <span>导出 MD</span>
                    </>
                  )}
                </button>
              </div>

              {/* Search & color filters */}
              <div className="relative">
                <Search
                  className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--ink-subtle)' }}
                />
                <input
                  type="text"
                  value={noteQuery}
                  onChange={(e) => setNoteQuery(e.target.value)}
                  placeholder="搜索本篇摘录卡片…"
                  className="w-full pl-7 pr-2 py-1 rounded-lg border text-[11.5px] outline-none"
                  style={{
                    backgroundColor: 'var(--sheet)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {FILTER_OPTIONS.map((opt) => {
                  const active = noteFilter === opt.id;
                  const dotColor = opt.id === 'all' ? 'var(--accent)' : NOTE_COLOR_MAP[opt.id];
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNoteFilter(opt.id)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] cursor-pointer transition-colors"
                      style={{
                        borderColor: active ? dotColor : 'var(--border)',
                        backgroundColor: active ? 'var(--sheet)' : 'transparent',
                        color: active ? 'var(--ink)' : 'var(--ink-subtle)',
                        fontWeight: active ? 600 : 400,
                      }}
                    >
                      {opt.id !== 'all' && (
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: dotColor }} />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {docNotes.length === 0 ? (
              <div className="py-16 text-center text-xs space-y-2" style={{ color: 'var(--ink-subtle)' }}>
                <Bookmark className="w-6 h-6 mx-auto opacity-40" />
                <div>当前文档还没有收录摘录卡片</div>
                <div className="opacity-75">在 Gemini 解读卡片右上角点击「收录为卡片」，自动归类并生成脑图。</div>
              </div>
            ) : filteredNotes.length === 0 ? (
              <div className="py-12 text-center text-xs" style={{ color: 'var(--ink-subtle)' }}>
                没有符合筛选条件的卡片
              </div>
            ) : noteView === 'mindmap' ? (
              <NotesMindMap
                docName={docName || '当前文档'}
                notes={filteredNotes}
                onSelectNote={(note) => {
                  setNoteView('list');
                  setCollapsedNoteIds((prev) => {
                    const next = new Set(prev);
                    next.delete(note.id);
                    return next;
                  });
                }}
                onJumpToPage={onJumpToPage}
              />
            ) : (
              filteredNotes.map((note) => {
                const color = NOTE_COLOR_MAP[note.action || 'explain'] || 'var(--accent)';
                const collapsed = collapsedNoteIds.has(note.id);
                return (
                  <div
                    key={note.id}
                    className="rounded-xl border border-l-[4px] p-3 space-y-2"
                    style={{
                      backgroundColor: 'var(--sheet)',
                      borderTopColor: 'var(--border)',
                      borderRightColor: 'var(--border)',
                      borderBottomColor: 'var(--border)',
                      borderLeftColor: color,
                      boxShadow: 'var(--shadow-card)',
                    }}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="px-1.5 py-0.5 rounded-md font-semibold text-[10px] text-white shrink-0"
                          style={{ backgroundColor: color }}
                        >
                          {note.label}
                        </span>
                        {note.page && onJumpToPage && (
                          <button
                            type="button"
                            onClick={() => onJumpToPage(note.page!)}
                            className="font-mono-code text-[10px] hover:underline cursor-pointer shrink-0"
                            style={{ color }}
                          >
                            P{note.page}
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleNoteCollapse(note.id)}
                          className="p-1 rounded hover:bg-black/5 cursor-pointer"
                          style={{ color: 'var(--ink-subtle)' }}
                          title={collapsed ? '展开解读' : '折叠解读'}
                        >
                          {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(note.id, `> ${note.quote}\n\n${note.response}`)}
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
                          onClick={() => onDeleteNote(note.id)}
                          className="p-1 rounded hover:bg-red-500/10 hover:text-red-500 cursor-pointer"
                          style={{ color: 'var(--ink-subtle)' }}
                          title="删除卡片"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div
                      className="rounded-lg px-2.5 py-1.5 text-[11.5px] font-mono-code line-clamp-3"
                      style={{
                        backgroundColor: 'var(--chrome)',
                        color: 'var(--ink-body)',
                      }}
                    >
                      {note.quote}
                    </div>

                    {!collapsed && (
                      <MarkdownViewer content={note.response} theme={theme} compact />
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </aside>
    </GlassSurface>
  );
};
