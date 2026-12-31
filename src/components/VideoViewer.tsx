import React, { useEffect, useRef, useState } from 'react';
import Artplayer from 'artplayer';
import {
  Camera,
  Subtitles,
  BookmarkPlus,
  X,
  Film,
} from 'lucide-react';
import type { ReadingTheme } from '../types';

interface VideoViewerProps {
  filePath: string;
  fileName: string;
  streamUrl?: string;
  theme: ReadingTheme;
  initialTime?: number;
  jumpRequest?: { seconds: number; nonce: number } | null;
  onProgress?: (currentTime: number, duration: number) => void;
  onSaveTimestampNote?: (seconds: number, formattedTime: string, noteText: string) => void;
  onToast?: (msg: string) => void;
}

export function formatVideoTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function toFileUrl(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  if (/^[A-Za-z]:\//.test(normalized)) {
    return `file:///${encodeURI(normalized).replace(/#/g, '%23').replace(/\?/g, '%3F')}`;
  }
  return `file://${encodeURI(normalized).replace(/#/g, '%23').replace(/\?/g, '%3F')}`;
}

function getSubtitleType(fileName: string): 'srt' | 'vtt' | 'ass' {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.vtt')) return 'vtt';
  if (lower.endsWith('.ass')) return 'ass';
  return 'srt';
}

export const VideoViewer: React.FC<VideoViewerProps> = ({
  filePath,
  fileName,
  streamUrl,
  theme,
  initialTime = 0,
  jumpRequest,
  onProgress,
  onSaveTimestampNote,
  onToast,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const artRef = useRef<Artplayer | null>(null);
  const subBlobUrlRef = useRef<string | null>(null);
  const lastReportRef = useRef<number>(0);
  const initialSeekDoneRef = useRef<boolean>(false);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [subtitleName, setSubtitleName] = useState<string | null>(null);
  const [noteInputOpen, setNoteInputOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteTimestamp, setNoteTimestamp] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    initialSeekDoneRef.current = false;
    const url = streamUrl || toFileUrl(filePath);

    const art = new Artplayer({
      container: el,
      url,
      lang: 'zh-cn',
      theme: '#2563eb',
      volume: 0.8,
      autoplay: false,
      pip: true,
      autoSize: false,
      autoMini: false,
      screenshot: true,
      setting: true,
      loop: false,
      flip: true,
      playbackRate: true,
      aspectRatio: true,
      fullscreen: true,
      fullscreenWeb: true,
      subtitleOffset: true,
      miniProgressBar: true,
      mutex: true,
      backdrop: true,
      playsInline: true,
      hotkey: true,
      fastForward: true,
      airplay: false,
      moreVideoAttr: {
        crossOrigin: 'anonymous',
      },
    });

    artRef.current = art;

    art.on('ready', () => {
      const dur = art.duration || 0;
      setDuration(dur);
      if (!initialSeekDoneRef.current && initialTime > 2 && dur > 5 && initialTime < dur - 2) {
        initialSeekDoneRef.current = true;
        art.currentTime = initialTime;
        setCurrentTime(initialTime);
        onToast?.(`已恢复上次播放进度：${formatVideoTime(initialTime)}`);
      }
    });

    art.on('video:timeupdate', () => {
      const now = Date.now();
      const ct = art.currentTime || 0;
      const dur = art.duration || 0;
      if (now - lastReportRef.current > 800) {
        lastReportRef.current = now;
        setCurrentTime(ct);
        if (dur > 0) setDuration(dur);
        onProgress?.(ct, dur);
      }
    });

    art.on('video:error', () => {
      onToast?.('视频解码失败：当前格式或编码可能不被 Electron 内置内核支持（推荐使用 H.264 MP4 / WebM）');
    });

    return () => {
      if (subBlobUrlRef.current) {
        URL.revokeObjectURL(subBlobUrlRef.current);
        subBlobUrlRef.current = null;
      }
      artRef.current = null;
      art.destroy(false);
    };
  }, [filePath, fileName, streamUrl]);

  useEffect(() => {
    if (!jumpRequest || !artRef.current) return;
    artRef.current.currentTime = Math.max(0, jumpRequest.seconds);
    setCurrentTime(jumpRequest.seconds);
    artRef.current.play().catch(() => {});
  }, [jumpRequest]);

  const handleLoadSubtitle = async () => {
    if (!window.folio?.openSubtitleDialog || !artRef.current) return;
    try {
      const res = await window.folio.openSubtitleDialog();
      if (!res) return;
      if (subBlobUrlRef.current) {
        URL.revokeObjectURL(subBlobUrlRef.current);
        subBlobUrlRef.current = null;
      }
      const type = getSubtitleType(res.name);
      const mime = type === 'vtt' ? 'text/vtt' : 'text/plain';
      const blob = new Blob([res.text], { type: `${mime};charset=utf-8` });
      const blobUrl = URL.createObjectURL(blob);
      subBlobUrlRef.current = blobUrl;

      artRef.current.subtitle.switch(blobUrl, {
        name: res.name,
        type,
      });
      artRef.current.subtitle.show = true;
      setSubtitleName(res.name);
      onToast?.(`已加载字幕：${res.name}`);
    } catch (err) {
      onToast?.(`加载字幕失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleClearSubtitle = () => {
    if (artRef.current) {
      artRef.current.subtitle.show = false;
    }
    if (subBlobUrlRef.current) {
      URL.revokeObjectURL(subBlobUrlRef.current);
      subBlobUrlRef.current = null;
    }
    setSubtitleName(null);
  };

  const handleScreenshot = () => {
    try {
      artRef.current?.screenshot();
      onToast?.('已截取当前画面');
    } catch {
      onToast?.('截图失败，请重试');
    }
  };

  const handleOpenNoteInput = () => {
    const ct = artRef.current?.currentTime || 0;
    setNoteTimestamp(ct);
    setNoteDraft('');
    setNoteInputOpen(true);
  };

  const handleConfirmNote = () => {
    const text = noteDraft.trim();
    if (!text) return;
    onSaveTimestampNote?.(noteTimestamp, formatVideoTime(noteTimestamp), text);
    setNoteDraft('');
    setNoteInputOpen(false);
  };

  return (
    <div
      className="h-full w-full flex flex-col min-h-0"
      style={{ backgroundColor: theme === 'night' ? '#090d16' : 'var(--sheet)' }}
    >
      {/* Compact Video Toolbar */}
      <div
        className="shrink-0 h-10 px-3 border-b flex items-center justify-between gap-2 text-xs select-none"
        style={{
          backgroundColor: 'var(--chrome)',
          borderColor: 'var(--border)',
          color: 'var(--ink-muted)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Film className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="truncate font-medium" style={{ color: 'var(--ink)' }}>
            {fileName}
          </span>
          <span className="font-mono-code text-[11px] shrink-0" style={{ color: 'var(--ink-subtle)' }}>
            {formatVideoTime(currentTime)} / {formatVideoTime(duration)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {subtitleName ? (
            <div
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px]"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent)',
              }}
              title={subtitleName}
            >
              <Subtitles className="w-3 h-3" />
              <span className="max-w-[120px] truncate">{subtitleName}</span>
              <button
                type="button"
                onClick={handleClearSubtitle}
                className="hover:opacity-70 cursor-pointer"
                title="移除字幕"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleLoadSubtitle}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border hover:bg-black/5 cursor-pointer text-[11px]"
              style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
              title="加载外挂字幕 (.srt / .vtt / .ass)"
            >
              <Subtitles className="w-3.5 h-3.5" />
              <span>字幕</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleScreenshot}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border hover:bg-black/5 cursor-pointer text-[11px]"
            style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
            title="截取当前画面"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>截图</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNoteInput}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium text-white cursor-pointer hover:opacity-90"
            style={{ backgroundColor: 'var(--accent)' }}
            title="记录当前播放时间点的学习笔记"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>记时间点笔记</span>
          </button>
        </div>
      </div>

      {/* Inline Timestamp Note Input */}
      {noteInputOpen && (
        <div
          className="shrink-0 px-3 py-2 border-b flex items-center gap-2 text-xs animate-folio-in"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent-border)',
          }}
        >
          <span
            className="font-mono-code font-semibold px-1.5 py-0.5 rounded shrink-0"
            style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
          >
            {formatVideoTime(noteTimestamp)}
          </span>
          <input
            type="text"
            autoFocus
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleConfirmNote();
              if (e.key === 'Escape') setNoteInputOpen(false);
            }}
            placeholder="输入这个时间点的笔记（Enter 保存到右侧批注栏）…"
            className="flex-1 bg-transparent outline-none"
            style={{ color: 'var(--ink)' }}
          />
          <button
            type="button"
            onClick={handleConfirmNote}
            className="px-2.5 py-1 rounded-lg text-white font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            保存
          </button>
          <button
            type="button"
            onClick={() => setNoteInputOpen(false)}
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ArtPlayer Container */}
      <div className="flex-1 min-h-0 w-full bg-black relative">
        <div ref={containerRef} className="w-full h-full" />
      </div>
    </div>
  );
};
