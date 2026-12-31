import React, { useMemo, useState } from 'react';
import {
  Clapperboard,
  FolderOpen,
  Link2,
  Play,
  ArrowLeft,
  Film,
  Clock,
  Subtitles,
  Camera,
  BookmarkPlus,
} from 'lucide-react';
import { VideoViewer, formatVideoTime } from './VideoViewer';
import { Lightfall } from './Lightfall';
import { formatBytes, getDocKind } from '../utils/formats';
import type { ReadingProgress, ReadingTheme, RecentFile } from '../types';

interface VideoHubViewProps {
  theme: ReadingTheme;
  recentFiles: RecentFile[];
  progressMap: Record<string, ReadingProgress>;
  activeVideo: { path: string; name: string; streamUrl?: string } | null;
  jumpRequest?: { seconds: number; nonce: number } | null;
  onSelectVideo: (video: { path: string; name: string; streamUrl?: string }) => void;
  onClearVideo: () => void;
  onOpenLocalVideo: () => void;
  onProgress?: (filePath: string, currentTime: number, duration: number) => void;
  onSaveTimestampNote?: (filePath: string, fileName: string, seconds: number, formattedTime: string, noteText: string) => void;
  onToast?: (msg: string) => void;
}

export const VideoHubView: React.FC<VideoHubViewProps> = ({
  theme,
  recentFiles,
  progressMap,
  activeVideo,
  jumpRequest,
  onSelectVideo,
  onClearVideo,
  onOpenLocalVideo,
  onProgress,
  onSaveTimestampNote,
  onToast,
}) => {
  const [urlDraft, setUrlDraft] = useState('');

  const recentVideos = useMemo(
    () => recentFiles.filter((f) => getDocKind(f.ext, f.name) === 'video'),
    [recentFiles]
  );

  const handlePlayUrl = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      onToast?.('请输入以 http:// 或 https:// 开头的视频直链（如 .mp4 / .webm）');
      return;
    }
    const nameFromUrl = (() => {
      try {
        const u = new URL(trimmed);
        const seg = u.pathname.split('/').filter(Boolean).pop();
        return seg ? decodeURIComponent(seg) : u.hostname;
      } catch {
        return '在线视频';
      }
    })();
    onSelectVideo({
      path: trimmed,
      name: nameFromUrl,
      streamUrl: trimmed,
    });
    setUrlDraft('');
  };

  if (activeVideo) {
    return (
      <div className="h-full w-full flex flex-col min-h-0">
        <div
          className="shrink-0 h-9 px-3 border-b flex items-center justify-between text-xs select-none"
          style={{
            backgroundColor: 'var(--paper)',
            borderColor: 'var(--border)',
            color: 'var(--ink-muted)',
          }}
        >
          <button
            type="button"
            onClick={onClearVideo}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-black/5 cursor-pointer font-medium"
            style={{ color: 'var(--ink)' }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>返回视频中心</span>
          </button>
          <button
            type="button"
            onClick={onOpenLocalVideo}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 cursor-pointer"
            style={{ color: 'var(--accent)' }}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>切换本地视频</span>
          </button>
        </div>

        <div className="flex-1 min-h-0">
          <VideoViewer
            filePath={activeVideo.path}
            fileName={activeVideo.name}
            streamUrl={activeVideo.streamUrl}
            theme={theme}
            initialTime={progressMap[activeVideo.path]?.videoTime || 0}
            jumpRequest={jumpRequest}
            onProgress={(ct, dur) => onProgress?.(activeVideo.path, ct, dur)}
            onSaveTimestampNote={(sec, fmt, text) =>
              onSaveTimestampNote?.(activeVideo.path, activeVideo.name, sec, fmt, text)
            }
            onToast={onToast}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      className="h-full w-full relative overflow-hidden isolate"
      style={{ backgroundColor: theme === 'night' ? '#070b14' : 'var(--sheet)', color: 'var(--ink)' }}
    >
      {/* Lightfall WebGL2 Background */}
      <div className="absolute inset-0 pointer-events-none z-0" aria-hidden="true">
        <Lightfall
          colors={theme === 'night' ? ['#ffffff', '#93c5fd'] : ['#3b82f6', '#6366f1']}
          backgroundColor={theme === 'night' ? '#334155' : '#94a3b8'}
          speed={0.3}
          streakCount={2}
          streakWidth={0.8}
          twinkle={0.3}
          backgroundGlow={0.1}
          headGlow={0.6}
          bloom={0.35}
          mouseInteraction={true}
          holdToWarp={true}
          intro={true}
          lightMode={theme !== 'night'}
          opacity={theme === 'night' ? 0.85 : 0.45}
        />
      </div>

      <div className="relative z-10 h-full w-full overflow-auto p-6 sm:p-10">
      <div className="max-w-3xl mx-auto flex flex-col gap-6">
        {/* Hero Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-sm"
              style={{ background: 'linear-gradient(135deg, #2563eb, #4f46e5)' }}
            >
              <Clapperboard className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">视频播放器</h1>
              <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                基于 ArtPlayer · 支持本地视频直读、外挂字幕、画中画、截图与时间点笔记
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenLocalVideo}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer hover:opacity-90 transition-opacity shrink-0"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            <FolderOpen className="w-4 h-4" />
            <span>打开本地视频</span>
          </button>
        </div>

        {/* Stream URL Input */}
        <div
          className="rounded-2xl border p-4 flex flex-col gap-2.5 backdrop-blur-sm"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--paper) 78%, transparent)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
            <Link2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>播放在线视频直链</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handlePlayUrl();
              }}
              placeholder="粘贴 .mp4 / .webm / .ogg 等视频链接（Enter 直接播放）"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border text-xs outline-none"
              style={{
                backgroundColor: 'var(--sheet)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            />
            <button
              type="button"
              onClick={handlePlayUrl}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-white cursor-pointer hover:opacity-90 shrink-0"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <Play className="w-3.5 h-3.5" />
              <span>播放</span>
            </button>
          </div>
        </div>

        {/* Feature Chips */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { icon: Subtitles, title: '外挂字幕', desc: '支持 .srt / .vtt / .ass' },
            { icon: Camera, title: '一键截图 & PiP', desc: '画中画悬浮边看边读' },
            { icon: BookmarkPlus, title: '时间点笔记', desc: '存入批注栏点击直跳' },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-xl border px-3.5 py-3 flex items-center gap-3 backdrop-blur-sm"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--paper) 76%, transparent)',
                  borderColor: 'var(--border)',
                }}
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{feat.title}</div>
                  <div className="text-[11px] truncate" style={{ color: 'var(--ink-subtle)' }}>
                    {feat.desc}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Recent Videos */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
            <span>最近观看 ({recentVideos.length})</span>
            <span className="font-normal" style={{ color: 'var(--ink-subtle)' }}>
              也可以直接把视频拖进窗口
            </span>
          </div>

          {recentVideos.length === 0 ? (
            <div
              className="rounded-2xl border border-dashed py-12 flex flex-col items-center justify-center gap-2 text-xs"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-subtle)',
              }}
            >
              <Film className="w-7 h-7 opacity-40" />
              <span>还没有播放记录，点击右上角「打开本地视频」或拖入视频即可开始</span>
              <span className="text-[11px] opacity-80">支持 MP4 / WebM / MOV / M4V / MKV / OGG</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {recentVideos.map((v) => {
                const savedSec = progressMap[v.path]?.videoTime || 0;
                return (
                  <button
                    key={v.path}
                    type="button"
                    onClick={() => onSelectVideo({ path: v.path, name: v.name })}
                    className="group rounded-xl border p-3 flex items-center gap-3 text-left cursor-pointer hover:border-blue-400 transition-colors backdrop-blur-sm"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--paper) 78%, transparent)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      <Play className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate group-hover:text-blue-600">
                        {v.name}
                      </div>
                      <div
                        className="flex items-center gap-2 mt-1 text-[11px] font-mono-code"
                        style={{ color: 'var(--ink-subtle)' }}
                      >
                        <span>{v.ext.replace('.', '').toUpperCase()}</span>
                        <span>{formatBytes(v.size)}</span>
                        {savedSec > 2 && (
                          <span className="inline-flex items-center gap-0.5" style={{ color: 'var(--accent)' }}>
                            <Clock className="w-3 h-3" />
                            <span>{formatVideoTime(savedSec)}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};
