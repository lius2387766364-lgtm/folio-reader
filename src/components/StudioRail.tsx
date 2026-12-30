import React from 'react';
import {
  BookOpen,
  Network,
  GitFork,
  FilePlus2,
  FolderOpen,
  Settings,
  Sun,
  Coffee,
  Moon,
} from 'lucide-react';
import type { ReadingTheme } from '../types';

export type StudioMode = 'reader' | 'wiki' | 'board';

interface StudioRailProps {
  mode: StudioMode;
  onChangeMode: (mode: StudioMode) => void;
  noteCount: number;
  theme: ReadingTheme;
  onCycleTheme: () => void;
  onOpenFiles: () => void;
  onOpenFolder: () => void;
  onOpenSettings: () => void;
}

const RailButton: React.FC<{
  active?: boolean;
  label: string;
  title: string;
  badge?: number;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ active, label, title, badge, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    title={title}
    className="relative w-11 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
    style={{
      backgroundColor: active ? 'var(--accent)' : 'transparent',
      color: active ? '#ffffff' : 'var(--ink-muted)',
      boxShadow: active ? '0 4px 12px rgba(37, 99, 235, 0.28)' : 'none',
    }}
    onMouseEnter={(e) => {
      if (!active) e.currentTarget.style.backgroundColor = 'var(--chrome-hover)';
    }}
    onMouseLeave={(e) => {
      if (!active) e.currentTarget.style.backgroundColor = 'transparent';
    }}
  >
    {children}
    <span className="text-[10px] font-medium leading-none mt-0.5">{label}</span>
    {typeof badge === 'number' && badge > 0 && (
      <span
        className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-mono-code font-bold flex items-center justify-center border"
        style={{
          backgroundColor: active ? '#ffffff' : 'var(--accent)',
          color: active ? 'var(--accent)' : '#ffffff',
          borderColor: 'var(--sheet)',
        }}
      >
        {badge > 99 ? '99' : badge}
      </span>
    )}
  </button>
);

export const StudioRail: React.FC<StudioRailProps> = ({
  mode,
  onChangeMode,
  noteCount,
  theme,
  onCycleTheme,
  onOpenFiles,
  onOpenFolder,
  onOpenSettings,
}) => {
  return (
    <nav
      className="w-[62px] shrink-0 h-full folio-floating-panel flex flex-col items-center py-3 justify-between select-none"
      style={{ backgroundColor: 'var(--sheet)' }}
    >
      {/* Brand mark */}
      <div className="flex flex-col items-center gap-3 w-full">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-white text-sm select-none shadow-sm"
          style={{
            background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
          }}
          title="Folio 墨阅 — 本地智能学习书桌"
        >
          墨
        </div>

        <div className="w-7 h-px" style={{ backgroundColor: 'var(--border)' }} />

        {/* Primary workspaces */}
        <div className="flex flex-col items-center gap-1.5">
          <RailButton
            active={mode === 'reader'}
            label="阅读"
            title="文档阅读器"
            onClick={() => onChangeMode('reader')}
          >
            <BookOpen className="w-[18px] h-[18px]" />
          </RailButton>

          <RailButton
            active={mode === 'wiki'}
            label="百科"
            title="DeepWiki 项目百科 (Ctrl+Shift+W)"
            onClick={() => onChangeMode('wiki')}
          >
            <Network className="w-[18px] h-[18px]" />
          </RailButton>

          <RailButton
            active={mode === 'board'}
            label="脑图"
            title="MarginNote 摘录脑图学习板"
            badge={noteCount}
            onClick={() => onChangeMode('board')}
          >
            <GitFork className="w-[18px] h-[18px]" />
          </RailButton>
        </div>

        <div className="w-7 h-px" style={{ backgroundColor: 'var(--border)' }} />

        {/* File actions */}
        <div className="flex flex-col items-center gap-1">
          <RailButton label="文件" title="打开本地文件 (Ctrl+O)" onClick={onOpenFiles}>
            <FilePlus2 className="w-[17px] h-[17px]" />
          </RailButton>
          <RailButton label="目录" title="打开文档文件夹 (Ctrl+Shift+O)" onClick={onOpenFolder}>
            <FolderOpen className="w-[17px] h-[17px]" />
          </RailButton>
        </div>
      </div>

      {/* Bottom utilities */}
      <div className="flex flex-col items-center gap-1">
        <RailButton
          label={theme === 'paper' ? '纸白' : theme === 'sepia' ? '宣纸' : '夜墨'}
          title="切换阅读主题"
          onClick={onCycleTheme}
        >
          {theme === 'paper' ? (
            <Sun className="w-[17px] h-[17px]" />
          ) : theme === 'sepia' ? (
            <Coffee className="w-[17px] h-[17px]" />
          ) : (
            <Moon className="w-[17px] h-[17px]" />
          )}
        </RailButton>
        <RailButton label="设置" title="阅读与 Gemini 设置" onClick={onOpenSettings}>
          <Settings className="w-[17px] h-[17px]" />
        </RailButton>
      </div>
    </nav>
  );
};
