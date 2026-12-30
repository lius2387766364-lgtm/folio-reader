import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  FileText,
  Network,
  FolderOpen,
  FilePlus2,
  Sun,
  Coffee,
  Moon,
  Zap,
  Sparkles,
  Settings,
  BookOpen,
} from 'lucide-react';
import type { LoadedDocument, ReadingTheme, RecentFile } from '../types';

export interface CommandItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  tabs: LoadedDocument[];
  recentFiles: RecentFile[];
  onSelectTab: (path: string) => void;
  onOpenFile: (path: string) => void;
  onOpenFilesDialog: () => void;
  onOpenFolderDialog: () => void;
  onOpenWiki: () => void;
  onOpenWelcome: () => void;
  onSetTheme: (theme: ReadingTheme) => void;
  onSetAgyModel: (model: string) => void;
  onOpenSettings: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  tabs,
  recentFiles,
  onSelectTab,
  onOpenFile,
  onOpenFilesDialog,
  onOpenFolderDialog,
  onOpenWiki,
  onOpenWelcome,
  onSetTheme,
  onSetAgyModel,
  onOpenSettings,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [
      {
        id: 'act-wiki',
        group: '工作区',
        label: '打开 DeepWiki 项目百科',
        hint: 'Ctrl+Shift+W',
        icon: <Network className="w-4 h-4" />,
        run: onOpenWiki,
      },
      {
        id: 'act-open-file',
        group: '工作区',
        label: '打开本地文件…',
        hint: 'Ctrl+O',
        icon: <FilePlus2 className="w-4 h-4" />,
        run: onOpenFilesDialog,
      },
      {
        id: 'act-open-folder',
        group: '工作区',
        label: '打开文档文件夹…',
        hint: 'Ctrl+Shift+O',
        icon: <FolderOpen className="w-4 h-4" />,
        run: onOpenFolderDialog,
      },
      {
        id: 'act-welcome',
        group: '工作区',
        label: '打开快速上手指南',
        icon: <BookOpen className="w-4 h-4" />,
        run: onOpenWelcome,
      },
      {
        id: 'act-settings',
        group: '工作区',
        label: '打开阅读与 Gemini 设置',
        icon: <Settings className="w-4 h-4" />,
        run: onOpenSettings,
      },
      {
        id: 'spd-fast',
        group: 'Gemini 速度',
        label: '切换为极速模式 (Hydrogen Low)',
        hint: '最快响应',
        icon: <Zap className="w-4 h-4" />,
        run: () => onSetAgyModel('gemini-4-hydrogen-low'),
      },
      {
        id: 'spd-bal',
        group: 'Gemini 速度',
        label: '切换为均衡模式 (Hydrogen Medium)',
        icon: <Sparkles className="w-4 h-4" />,
        run: () => onSetAgyModel('gemini-4-hydrogen-medium'),
      },
      {
        id: 'spd-deep',
        group: 'Gemini 速度',
        label: '切换为深度模式 (Helium Medium)',
        icon: <Sparkles className="w-4 h-4" />,
        run: () => onSetAgyModel('gemini-helium-medium'),
      },
      {
        id: 'thm-paper',
        group: '阅读主题',
        label: '主题：纸感白',
        icon: <Sun className="w-4 h-4" />,
        run: () => onSetTheme('paper'),
      },
      {
        id: 'thm-sepia',
        group: '阅读主题',
        label: '主题：护眼宣纸',
        icon: <Coffee className="w-4 h-4" />,
        run: () => onSetTheme('sepia'),
      },
      {
        id: 'thm-night',
        group: '阅读主题',
        label: '主题：夜墨深蓝',
        icon: <Moon className="w-4 h-4" />,
        run: () => onSetTheme('night'),
      },
    ];

    for (const tab of tabs) {
      list.push({
        id: `tab-${tab.path}`,
        group: '已打开标签',
        label: tab.name,
        hint: '当前已打开',
        icon: <FileText className="w-4 h-4" />,
        run: () => onSelectTab(tab.path),
      });
    }

    const openSet = new Set(tabs.map((t) => t.path));
    for (const rf of recentFiles.slice(0, 12)) {
      if (openSet.has(rf.path)) continue;
      list.push({
        id: `rec-${rf.path}`,
        group: '最近阅读',
        label: rf.name,
        hint: rf.path,
        icon: <FileText className="w-4 h-4" />,
        run: () => onOpenFile(rf.path),
      });
    }

    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q) ||
        (i.hint || '').toLowerCase().includes(q)
    );
  }, [
    tabs,
    recentFiles,
    query,
    onSelectTab,
    onOpenFile,
    onOpenFilesDialog,
    onOpenFolderDialog,
    onOpenWiki,
    onOpenWelcome,
    onSetTheme,
    onSetAgyModel,
    onOpenSettings,
  ]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[selectedIdx]) {
      e.preventDefault();
      items[selectedIdx].run();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/30 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-xl rounded-2xl border overflow-hidden animate-folio-in"
        style={{
          backgroundColor: 'var(--sheet)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-menu)',
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center gap-2.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="搜索文档、切换 DeepWiki、主题或 Gemini 速度…"
            className="flex-1 bg-transparent text-sm outline-none"
            style={{ color: 'var(--ink)' }}
          />
          <kbd
            className="px-1.5 py-0.5 rounded border text-[10px] font-mono-code"
            style={{ borderColor: 'var(--border)', color: 'var(--ink-subtle)' }}
          >
            Esc
          </kbd>
        </div>

        <div className="max-h-[52vh] overflow-y-auto p-2 space-y-0.5">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: 'var(--ink-subtle)' }}>
              没有匹配的命令或文件
            </div>
          ) : (
            items.map((item, idx) => {
              const active = idx === selectedIdx;
              const prevGroup = idx > 0 ? items[idx - 1].group : '';
              return (
                <React.Fragment key={item.id}>
                  {item.group !== prevGroup && (
                    <div
                      className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--ink-subtle)' }}
                    >
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setSelectedIdx(idx)}
                    onClick={() => {
                      item.run();
                      onClose();
                    }}
                    className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-left cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--ink)',
                    }}
                  >
                    <span className="shrink-0 opacity-80">{item.icon}</span>
                    <span className="text-[13px] font-medium truncate flex-1">{item.label}</span>
                    {item.hint && (
                      <span
                        className="text-[10.5px] font-mono-code truncate max-w-[160px] shrink-0"
                        style={{ color: 'var(--ink-subtle)' }}
                      >
                        {item.hint}
                      </span>
                    )}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
