import React, { useMemo } from 'react';
import {
  BookOpen,
  Network,
  GitFork,
  Flame,
  Music,
  Clapperboard,
  FilePlus2,
  FolderOpen,
  Settings,
  Sun,
  Coffee,
  Moon,
} from 'lucide-react';
import { Dock, type DockItemData } from './Dock';
import type { ReadingTheme } from '../types';

export type StudioMode = 'reader' | 'wiki' | 'board' | 'activity' | 'video' | 'music';

interface StudioRailProps {
  mode: StudioMode;
  onChangeMode: (mode: StudioMode) => void;
  noteCount: number;
  musicPlaying?: boolean;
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
  musicPlaying = false,
  theme,
  onCycleTheme,
  onOpenFiles,
  onOpenFolder,
  onOpenSettings,
}) => {
  const dockTheme = theme === 'night' ? 'dark' : 'light';

  const items = useMemo<DockItemData[]>(
    () => [
      {
        icon: <BookOpen width="1em" height="1em" strokeWidth={1.8} />,
        label: '阅读',
        active: mode === 'reader',
        onClick: () => onChangeMode('reader'),
        menu: [
          { label: '打开本地文件', shortcut: 'Ctrl+O', onClick: onOpenFiles },
          { label: '打开文档文件夹', shortcut: 'Ctrl+Shift+O', onClick: onOpenFolder },
        ],
      },
      {
        icon: <Network width="1em" height="1em" strokeWidth={1.8} />,
        label: '百科 (DeepWiki)',
        active: mode === 'wiki',
        onClick: () => onChangeMode('wiki'),
      },
      {
        icon: <GitFork width="1em" height="1em" strokeWidth={1.8} />,
        label: '脑图 & 知识图谱',
        active: mode === 'board',
        badge: noteCount > 0 ? noteCount : undefined,
        onClick: () => onChangeMode('board'),
      },
      {
        icon: <Flame width="1em" height="1em" strokeWidth={1.8} />,
        label: '打卡 · 力扣 & 阅读时长',
        active: mode === 'activity',
        onClick: () => onChangeMode('activity'),
      },
      {
        icon: <Clapperboard width="1em" height="1em" strokeWidth={1.8} />,
        label: '视频播放器',
        active: mode === 'video',
        onClick: () => onChangeMode('video'),
      },
      {
        icon: <Music width="1em" height="1em" strokeWidth={1.8} />,
        label: musicPlaying ? '网易云音乐（播放中）' : '网易云音乐',
        active: mode === 'music',
        badge: musicPlaying ? true : undefined,
        onClick: () => onChangeMode('music'),
      },
      { separator: true },
      {
        icon: <FilePlus2 width="1em" height="1em" strokeWidth={1.8} />,
        label: '打开文件',
        onClick: onOpenFiles,
      },
      {
        icon: <FolderOpen width="1em" height="1em" strokeWidth={1.8} />,
        label: '打开目录',
        onClick: onOpenFolder,
      },
      { separator: true },
      {
        icon:
          theme === 'paper' ? (
            <Sun width="1em" height="1em" strokeWidth={1.8} />
          ) : theme === 'sepia' ? (
            <Coffee width="1em" height="1em" strokeWidth={1.8} />
          ) : (
            <Moon width="1em" height="1em" strokeWidth={1.8} />
          ),
        label: theme === 'paper' ? '主题：纸白' : theme === 'sepia' ? '主题：宣纸' : '主题：夜墨',
        onClick: onCycleTheme,
      },
      {
        icon: <Settings width="1em" height="1em" strokeWidth={1.8} />,
        label: '设置',
        onClick: onOpenSettings,
      },
    ],
    [mode, noteCount, musicPlaying, theme, onChangeMode, onOpenFiles, onOpenFolder, onCycleTheme, onOpenSettings]
  );

  return (
    <div className="relative h-full shrink-0 select-none" style={{ width: 56 }}>
      <Dock
        items={items}
        position="left"
        theme={dockTheme}
        baseItemSize={40}
        magnification={56}
        panelHeight={54}
        distance={140}
        gap={8}
        roundness={0.55}
        accentColor="#2563eb"
        style={{ left: 1 }}
      />
    </div>
  );
};
