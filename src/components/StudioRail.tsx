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
import { GlassIcons, type GlassIconsItem } from './GlassIcons';
import { GlassSurface } from './GlassSurface';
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
  const iconTheme = theme === 'night' ? 'dark' : 'light';

  const brandItems: GlassIconsItem[] = [
    {
      id: 'brand',
      icon: <span className="font-bold text-sm leading-none">墨</span>,
      color: 'blue',
      title: 'Folio 墨阅 — 本地智能学习书桌',
      onClick: () => onChangeMode('reader'),
    },
  ];

  const workspaceItems: GlassIconsItem[] = [
    {
      id: 'reader',
      icon: <BookOpen />,
      color: mode === 'reader' ? 'blue' : 'graphite',
      label: '阅读',
      title: '文档阅读器',
      active: mode === 'reader',
      onClick: () => onChangeMode('reader'),
    },
    {
      id: 'wiki',
      icon: <Network />,
      color: mode === 'wiki' ? 'indigo' : 'graphite',
      label: '百科',
      title: 'DeepWiki 项目百科 (Ctrl+Shift+W)',
      active: mode === 'wiki',
      onClick: () => onChangeMode('wiki'),
    },
    {
      id: 'board',
      icon: <GitFork />,
      color: mode === 'board' ? 'teal' : 'graphite',
      label: '脑图',
      title: 'MarginNote 摘录脑图学习板',
      badge: noteCount,
      active: mode === 'board',
      onClick: () => onChangeMode('board'),
    },
  ];

  const fileItems: GlassIconsItem[] = [
    {
      id: 'open-files',
      icon: <FilePlus2 />,
      color: 'orange',
      label: '文件',
      title: '打开本地文件 (Ctrl+O)',
      onClick: onOpenFiles,
    },
    {
      id: 'open-folder',
      icon: <FolderOpen />,
      color: 'purple',
      label: '目录',
      title: '打开文档文件夹 (Ctrl+Shift+O)',
      onClick: onOpenFolder,
    },
  ];

  const utilItems: GlassIconsItem[] = [
    {
      id: 'theme',
      icon: theme === 'paper' ? <Sun /> : theme === 'sepia' ? <Coffee /> : <Moon />,
      color: theme === 'paper' ? 'orange' : theme === 'sepia' ? 'red' : 'indigo',
      label: theme === 'paper' ? '纸白' : theme === 'sepia' ? '宣纸' : '夜墨',
      title: '切换阅读主题',
      onClick: onCycleTheme,
    },
    {
      id: 'settings',
      icon: <Settings />,
      color: 'green',
      label: '设置',
      title: '阅读与 Gemini 设置',
      onClick: onOpenSettings,
    },
  ];

  return (
    <GlassSurface
      width={74}
      height="100%"
      borderRadius={16}
      refraction={false}
      backgroundOpacity={0.18}
      className="shrink-0 glass-surface--panel"
    >
    <nav
      className="w-full h-full flex flex-col items-center py-3.5 justify-between select-none"
    >
      <div className="flex flex-col items-center gap-4 w-full">
        {/* Brand mark */}
        <GlassIcons
          items={brandItems}
          size={36}
          gap={10}
          columns={1}
          roundness={0.55}
          refraction={0.75}
          bevel={0.55}
          frost={0.18}
          shine={0.9}
          plate="tilt"
          tilt={20}
          hover="press"
          labels="none"
          intro={false}
          theme={iconTheme}
        />

        <div className="w-8 h-px" style={{ backgroundColor: 'var(--border)' }} />

        {/* Primary workspaces */}
        <GlassIcons
          items={workspaceItems}
          size={38}
          gap={18}
          columns={1}
          roundness={0.58}
          refraction={0.8}
          bevel={0.6}
          frost={0.2}
          shine={0.85}
          plate="tilt"
          tilt={22}
          hover="press"
          labels="always"
          intro={false}
          theme={iconTheme}
        />

        <div className="w-8 h-px" style={{ backgroundColor: 'var(--border)' }} />

        {/* File actions */}
        <GlassIcons
          items={fileItems}
          size={36}
          gap={18}
          columns={1}
          roundness={0.58}
          refraction={0.8}
          bevel={0.6}
          frost={0.2}
          shine={0.85}
          plate="tilt"
          tilt={22}
          hover="press"
          labels="always"
          intro={false}
          theme={iconTheme}
        />
      </div>

      {/* Bottom utilities */}
      <GlassIcons
        items={utilItems}
        size={36}
        gap={18}
        columns={1}
        roundness={0.58}
        refraction={0.8}
        bevel={0.6}
        frost={0.2}
        shine={0.85}
        plate="tilt"
        tilt={22}
        hover="press"
        labels="always"
        intro={false}
        theme={iconTheme}
      />
    </nav>
    </GlassSurface>
  );
};
