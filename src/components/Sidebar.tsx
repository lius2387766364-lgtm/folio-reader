import React, { useState } from 'react';
import {
  FileText,
  Folder,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  ListTree,
  Clock,
  Search,
  Trash2,
  BookOpen,
} from 'lucide-react';
import { formatBytes, getFormatBadge } from '../utils/formats';
import { GlassSurface } from './GlassSurface';
import type { FileEntry, FolderSearchHit, RecentFile, TocItem } from '../types';

interface SidebarProps {
  open: boolean;
  tab: 'files' | 'outline' | 'recent';
  onTabChange: (tab: 'files' | 'outline' | 'recent') => void;
  folderPath: string | null;
  folderTree: FileEntry[];
  onOpenFolder: () => void;
  onOpenFiles: () => void;
  onSelectFile: (filePath: string) => void;
  onOpenWelcome: () => void;
  activeFilePath: string | null;
  toc: TocItem[];
  onJumpToToc: (item: TocItem) => void;
  recentFiles: RecentFile[];
  onRemoveRecent: (filePath: string) => void;
  onRevealFile: (filePath: string) => void;
}

const TreeNode: React.FC<{
  entry: FileEntry;
  depth: number;
  activeFilePath: string | null;
  onSelectFile: (p: string) => void;
}> = ({ entry, depth, activeFilePath, onSelectFile }) => {
  const [expanded, setExpanded] = useState(depth < 1);
  const isActive = !entry.isDir && entry.path === activeFilePath;

  if (entry.isDir) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full flex items-center gap-1.5 py-1 pr-2 rounded-md text-xs text-left cursor-pointer hover:bg-black/5 transition-colors"
          style={{ paddingLeft: `${8 + depth * 12}px`, color: 'var(--ink-muted)' }}
        >
          {expanded ? <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />}
          {expanded ? (
            <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          ) : (
            <Folder className="w-3.5 h-3.5 shrink-0 opacity-75" />
          )}
          <span className="truncate">{entry.name}</span>
        </button>
        {expanded && entry.children && (
          <div>
            {entry.children.map((child) => (
              <TreeNode
                key={child.path}
                entry={child}
                depth={depth + 1}
                activeFilePath={activeFilePath}
                onSelectFile={onSelectFile}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelectFile(entry.path)}
      className="w-full flex items-center gap-1.5 py-1 pr-2 rounded-md text-xs text-left cursor-pointer transition-colors"
      style={{
        paddingLeft: `${20 + depth * 12}px`,
        backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
        color: isActive ? 'var(--accent)' : 'var(--ink-body)',
        fontWeight: isActive ? 600 : 400,
      }}
      onMouseEnter={(e) => {
        if (!isActive) e.currentTarget.style.backgroundColor = 'var(--chrome-hover)';
      }}
      onMouseLeave={(e) => {
        if (!isActive) e.currentTarget.style.backgroundColor = 'transparent';
      }}
      title={entry.path}
    >
      <FileText className="w-3.5 h-3.5 shrink-0 opacity-70" />
      <span className="truncate flex-1">{entry.name}</span>
      <span className="text-[9px] font-mono-code opacity-55 shrink-0">
        {getFormatBadge(entry.ext || '', entry.name)}
      </span>
    </button>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  tab,
  onTabChange,
  folderPath,
  folderTree,
  onOpenFolder,
  onOpenFiles,
  onSelectFile,
  onOpenWelcome,
  activeFilePath,
  toc,
  onJumpToToc,
  recentFiles,
  onRemoveRecent,
  onRevealFile,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [searchHits, setSearchHits] = useState<FolderSearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);

  if (!open) return null;

  const handleFolderSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    if (!folderPath || !q) {
      setSearchHits(null);
      return;
    }
    setSearching(true);
    try {
      const hits = await window.folio.searchInFolder(folderPath, q);
      setSearchHits(hits);
    } finally {
      setSearching(false);
    }
  };

  const folderName = folderPath ? folderPath.split(/[\\/]/).filter(Boolean).pop() : '';

  return (
    <GlassSurface
      width={256}
      height="100%"
      borderRadius={16}
      refraction={false}
      backgroundOpacity={0.22}
      className="shrink-0 glass-surface--panel"
    >
    <aside
      className="w-full h-full flex flex-col select-none"
    >
      {/* Tabs */}
      <div
        className="shrink-0 h-11 px-2 border-b flex items-center gap-1"
        style={{ borderColor: 'var(--border)' }}
      >
        {(
          [
            { id: 'files', label: '文件', icon: <FolderOpen className="w-3.5 h-3.5" /> },
            { id: 'outline', label: '目录', icon: <ListTree className="w-3.5 h-3.5" /> },
            { id: 'recent', label: '最近', icon: <Clock className="w-3.5 h-3.5" /> },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onTabChange(item.id)}
            className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: tab === item.id ? 'var(--sheet)' : 'transparent',
              color: tab === item.id ? 'var(--ink)' : 'var(--ink-muted)',
              boxShadow: tab === item.id ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
            }}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Body */}
      {tab === 'files' && (
        <div className="flex-1 flex flex-col min-h-0">
          {!folderPath ? (
            <div className="p-4 space-y-3 text-center">
              <div className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                打开一个文档文件夹，即可浏览全部 MD、PDF、DOCX 与源码文件并跨文件搜索。
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={onOpenFolder}
                  className="w-full py-2 px-3 rounded-lg text-xs font-medium text-white cursor-pointer hover:opacity-90 transition-opacity"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  打开文件夹
                </button>
                <button
                  type="button"
                  onClick={onOpenFiles}
                  className="w-full py-2 px-3 rounded-lg text-xs font-medium border cursor-pointer hover:bg-black/5"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--sheet)',
                    color: 'var(--ink)',
                  }}
                >
                  打开单个或多个文件
                </button>
                <button
                  type="button"
                  onClick={onOpenWelcome}
                  className="w-full py-1.5 px-3 rounded-lg text-[11px] flex items-center justify-center gap-1 cursor-pointer hover:bg-black/5"
                  style={{ color: 'var(--ink-subtle)' }}
                >
                  <BookOpen className="w-3 h-3" />
                  <span>打开示例指南</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="px-2.5 pt-2.5 pb-1.5 space-y-2 border-b" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold truncate" style={{ color: 'var(--ink)' }} title={folderPath}>
                    {folderName}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenFolder}
                    className="text-[10.5px] shrink-0 cursor-pointer hover:underline"
                    style={{ color: 'var(--accent)' }}
                  >
                    切换
                  </button>
                </div>
                <form onSubmit={handleFolderSearch} className="relative">
                  <Search
                    className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--ink-subtle)' }}
                  />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      if (!e.target.value.trim()) setSearchHits(null);
                    }}
                    placeholder="跨文件搜索内容 (Enter)…"
                    className="w-full pl-7 pr-2 py-1 rounded-md border text-[11.5px] outline-none"
                    style={{
                      backgroundColor: 'var(--sheet)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                </form>
              </div>

              <div className="flex-1 overflow-y-auto p-1.5">
                {searching ? (
                  <div className="py-6 text-center text-xs" style={{ color: 'var(--ink-subtle)' }}>
                    正在搜索…
                  </div>
                ) : searchHits !== null ? (
                  searchHits.length === 0 ? (
                    <div className="py-6 text-center text-xs" style={{ color: 'var(--ink-subtle)' }}>
                      未找到匹配内容
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="px-2 py-1 text-[10px]" style={{ color: 'var(--ink-subtle)' }}>
                        共 {searchHits.length} 个文件匹配
                      </div>
                      {searchHits.map((hit) => (
                        <button
                          key={hit.path}
                          type="button"
                          onClick={() => onSelectFile(hit.path)}
                          className="w-full text-left px-2 py-1.5 rounded-md cursor-pointer hover:bg-black/5"
                        >
                          <div className="flex items-center justify-between text-[11.5px] font-medium" style={{ color: 'var(--ink)' }}>
                            <span className="truncate">{hit.name}</span>
                            <span className="font-mono-code text-[10px] shrink-0" style={{ color: 'var(--accent)' }}>
                              L{hit.line}
                            </span>
                          </div>
                          <div className="text-[10.5px] line-clamp-2 mt-0.5 font-mono-code" style={{ color: 'var(--ink-muted)' }}>
                            {hit.snippet}
                          </div>
                        </button>
                      ))}
                    </div>
                  )
                ) : folderTree.length === 0 ? (
                  <div className="py-6 text-center text-xs" style={{ color: 'var(--ink-subtle)' }}>
                    目录中暂无支持的文档文件
                  </div>
                ) : (
                  folderTree.map((entry) => (
                    <TreeNode
                      key={entry.path}
                      entry={entry}
                      depth={0}
                      activeFilePath={activeFilePath}
                      onSelectFile={onSelectFile}
                    />
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'outline' && (
        <div className="flex-1 overflow-y-auto p-2">
          {toc.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs leading-relaxed" style={{ color: 'var(--ink-subtle)' }}>
              当前文档没有检测到标题目录
            </div>
          ) : (
            <div className="space-y-0.5">
              {toc.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onJumpToToc(item)}
                  className="w-full text-left py-1 pr-2 rounded-md text-xs leading-snug cursor-pointer hover:bg-black/5 transition-colors flex items-baseline justify-between gap-2"
                  style={{
                    paddingLeft: `${8 + (item.level - 1) * 12}px`,
                    color: item.level === 1 ? 'var(--ink)' : 'var(--ink-muted)',
                    fontWeight: item.level === 1 ? 600 : 400,
                  }}
                >
                  <span className="truncate">{item.text}</span>
                  {item.page && (
                    <span className="text-[10px] font-mono-code shrink-0" style={{ color: 'var(--ink-subtle)' }}>
                      {item.page}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'recent' && (
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {recentFiles.length === 0 ? (
            <div className="py-12 text-center text-xs" style={{ color: 'var(--ink-subtle)' }}>
              暂无最近打开的文档
            </div>
          ) : (
            recentFiles.map((file) => {
              const isActive = file.path === activeFilePath;
              return (
                <div
                  key={file.path}
                  className="group rounded-lg px-2.5 py-2 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
                  }}
                  onClick={() => onSelectFile(file.path)}
                  onDoubleClick={() => onRevealFile(file.path)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-xs font-medium truncate"
                      style={{ color: isActive ? 'var(--accent)' : 'var(--ink)' }}
                    >
                      {file.name}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveRecent(file.path);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:text-red-500 cursor-pointer"
                      style={{ color: 'var(--ink-subtle)' }}
                      title="移除记录"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between mt-0.5 text-[10px] font-mono-code" style={{ color: 'var(--ink-subtle)' }}>
                    <span>{getFormatBadge(file.ext, file.name)} · {formatBytes(file.size)}</span>
                    <span className="truncate max-w-[110px]" title={file.path}>
                      {new Date(file.lastOpened).toLocaleDateString('zh-CN')}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </aside>
    </GlassSurface>
  );
};
