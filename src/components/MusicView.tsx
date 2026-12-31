import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Music,
  Search,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Repeat,
  Repeat1,
  Shuffle,
  Compass,
  Library,
  Sparkles,
  AlignLeft,
  QrCode,
  LogOut,
  X,
  ExternalLink,
  Loader2,
  ArrowLeft,
  Heart,
  ListMusic,
  Trash2,
  PlayCircle,
  Disc3,
  ListPlus,
} from 'lucide-react';
import type { MusicPlaylist, MusicTrack, ReadingTheme } from '../types';

interface MusicViewProps {
  theme: ReadingTheme;
  cloudyPath?: string;
  danmakuEnabled?: boolean;
  onToggleDanmaku?: () => void;
  onLyricLineChange?: (info: { text: string; trans?: string; trackName?: string; lineIndex: number } | null) => void;
  onChangeCloudyPath?: (nextPath: string) => void;
  onPlaybackChange?: (playing: boolean, trackName?: string) => void;
  onToast?: (msg: string) => void;
}

interface LyricLine {
  time: number;
  text: string;
  trans?: string;
}

type MusicTab = 'discover' | 'library' | 'search' | 'playing';
type PlayMode = 'list' | 'single' | 'shuffle';

function thumbUrl(url: string, size: number): string {
  if (!url) return '';
  const https = url.replace(/^http:\/\//i, 'https://');
  if (https.includes('?')) return https;
  return `${https}?param=${size}y${size}`;
}

const MUSIC_CACHE_KEY = 'folio:music-cache-v1';
const MUSIC_STATE_KEY = 'folio:music-state-v1';

interface MusicCache {
  profile?: { userId: number; nickname: string; avatarUrl: string } | null;
  discoverPlaylists?: MusicPlaylist[];
  userPlaylists?: MusicPlaylist[];
  dailyTracks?: MusicTrack[];
  playlistTracks?: Record<string, MusicTrack[]>;
}

interface MusicState {
  currentTrack?: MusicTrack | null;
  queue?: MusicTrack[];
  playMode?: PlayMode;
  volume?: number;
  favorites?: MusicTrack[];
  searchHistory?: string[];
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function parseLrcWithTranslation(lrc: string, tlyric = ''): LyricLine[] {
  const re = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  const parseRaw = (rawText: string) => {
    const out: Array<{ time: number; text: string }> = [];
    if (!rawText) return out;
    for (const raw of rawText.split('\n')) {
      const matches = [...raw.matchAll(re)];
      if (!matches.length) continue;
      const text = raw.replace(re, '').trim();
      if (!text) continue;
      for (const m of matches) {
        const min = Number(m[1]) || 0;
        const sec = Number(m[2]) || 0;
        const msRaw = m[3] || '0';
        const ms = Number(msRaw.padEnd(3, '0').slice(0, 3)) || 0;
        out.push({ time: min * 60 + sec + ms / 1000, text });
      }
    }
    return out.sort((a, b) => a.time - b.time);
  };

  const main = parseRaw(lrc);
  const trans = parseRaw(tlyric);
  if (!trans.length) return main;

  const transMap = new Map<number, string>();
  for (const t of trans) {
    transMap.set(Math.round(t.time), t.text);
  }
  return main.map((line) => ({
    ...line,
    trans: transMap.get(Math.round(line.time)) || transMap.get(Math.round(line.time) - 1) || transMap.get(Math.round(line.time) + 1),
  }));
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const MusicView: React.FC<MusicViewProps> = ({
  theme,
  cloudyPath,
  danmakuEnabled = true,
  onToggleDanmaku,
  onLyricLineChange,
  onPlaybackChange,
  onToast,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const qrTimerRef = useRef<number | null>(null);
  const lyricListRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const skipFailCountRef = useRef<number>(0);
  const fadeTimerRef = useRef<number | null>(null);
  const isSeekingRef = useRef<boolean>(false);

  const initialCache = useMemo(() => readJson<MusicCache>(MUSIC_CACHE_KEY, {}), []);
  const initialState = useMemo(() => readJson<MusicState>(MUSIC_STATE_KEY, {}), []);
  const playlistCacheRef = useRef<Record<string, MusicTrack[]>>(initialCache.playlistTracks || {});

  const [tab, setTab] = useState<MusicTab>('discover');
  const [profile, setProfile] = useState<{ userId: number; nickname: string; avatarUrl: string } | null>(
    initialCache.profile || null
  );

  const [qrOpen, setQrOpen] = useState(false);
  const [qrImg, setQrImg] = useState('');
  const [qrHint, setQrHint] = useState('请使用网易云音乐 App 扫码登录');

  const [discoverPlaylists, setDiscoverPlaylists] = useState<MusicPlaylist[]>(
    initialCache.discoverPlaylists || []
  );
  const [userPlaylists, setUserPlaylists] = useState<MusicPlaylist[]>(
    initialCache.userPlaylists || []
  );
  const [dailyTracks, setDailyTracks] = useState<MusicTrack[]>(initialCache.dailyTracks || []);

  // Track separate playlist selections per tab so switching tabs never shows stale/wrong playlist
  const [discoverPlaylist, setDiscoverPlaylist] = useState<MusicPlaylist | null>(null);
  const [libraryPlaylist, setLibraryPlaylist] = useState<MusicPlaylist | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<MusicTrack[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MusicTrack[]>([]);
  const [searchHistory, setSearchHistory] = useState<string[]>(initialState.searchHistory || []);
  const [loadingList, setLoadingList] = useState(false);

  const [queue, setQueue] = useState<MusicTrack[]>(initialState.queue || []);
  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(initialState.currentTrack || null);
  const [favorites, setFavorites] = useState<MusicTrack[]>(initialState.favorites || []);
  const [queueOpen, setQueueOpen] = useState(false);
  const [showTranslation, setShowTranslation] = useState(true);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [seekPreview, setSeekPreview] = useState<number | null>(null);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(typeof initialState.volume === 'number' ? initialState.volume : 0.8);
  const [muted, setMuted] = useState(false);
  const [playMode, setPlayMode] = useState<PlayMode>(initialState.playMode || 'list');
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [hasCloudy, setHasCloudy] = useState(false);

  const accent = '#e11d48';
  const isDark = theme === 'night';

  const favoriteIds = useMemo(() => new Set(favorites.map((t) => t.id)), [favorites]);

  const updateCache = useCallback((patch: Partial<MusicCache>) => {
    const prev = readJson<MusicCache>(MUSIC_CACHE_KEY, {});
    writeJson(MUSIC_CACHE_KEY, { ...prev, ...patch });
  }, []);

  // Persist player state (queue, last track, favorites, mode, volume, search history)
  useEffect(() => {
    writeJson(MUSIC_STATE_KEY, {
      currentTrack,
      queue: queue.slice(0, 100),
      playMode,
      volume,
      favorites: favorites.slice(0, 200),
      searchHistory: searchHistory.slice(0, 12),
    } satisfies MusicState);
  }, [currentTrack, queue, playMode, volume, favorites, searchHistory]);

  const loadAccountAndDiscover = useCallback(async () => {
    if (!window.folio?.musicStatus) return;
    const cached = readJson<MusicCache>(MUSIC_CACHE_KEY, {});
    if (!cached.discoverPlaylists?.length) setLoadingList(true);
    try {
      const [st, rec] = await Promise.all([
        window.folio.musicStatus(),
        window.folio.musicPersonalized(16),
      ]);
      const nextRec = rec || [];
      setDiscoverPlaylists(nextRec);
      updateCache({ discoverPlaylists: nextRec });
      if (st?.loggedIn && st.profile) {
        setProfile(st.profile);
        updateCache({ profile: st.profile });
        const [upl, daily] = await Promise.all([
          window.folio.musicUserPlaylists(st.profile.userId),
          window.folio.musicDailySongs().catch(() => []),
        ]);
        setUserPlaylists(upl || []);
        setDailyTracks(daily || []);
        updateCache({ userPlaylists: upl || [], dailyTracks: daily || [] });
      } else {
        setProfile(null);
        updateCache({ profile: null, userPlaylists: [], dailyTracks: [] });
      }
    } catch (err) {
      if (!cached.discoverPlaylists?.length) {
        onToast?.(`网易云连接失败：${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      setLoadingList(false);
    }
  }, [onToast, updateCache]);

  useEffect(() => {
    loadAccountAndDiscover();
    window.folio?.cloudyDetect?.(cloudyPath).then((res) => setHasCloudy(Boolean(res?.installed))).catch(() => {});
  }, [loadAccountAndDiscover, cloudyPath]);

  // Load lyrics if we restored a last-played track
  useEffect(() => {
    if (!currentTrack || lyrics.length > 0 || !window.folio?.musicLyric) return;
    window.folio.musicLyric(currentTrack.id)
      .then((res) => setLyrics(parseLrcWithTranslation(res?.lrc || '', res?.tlyric || '')))
      .catch(() => {});
  }, [currentTrack?.id]);

  const stopQrPolling = useCallback(() => {
    if (qrTimerRef.current !== null) {
      window.clearInterval(qrTimerRef.current);
      qrTimerRef.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      stopQrPolling();
      if (fadeTimerRef.current !== null) window.clearInterval(fadeTimerRef.current);
    },
    [stopQrPolling]
  );

  // Smoothly seek without crackling: brief mute/fade-out -> jump -> fade-in
  const commitSeek = useCallback(
    (targetSec: number) => {
      const audio = audioRef.current;
      isSeekingRef.current = false;
      setSeekPreview(null);
      setCurrentTime(targetSec);
      if (!audio) return;

      if (fadeTimerRef.current !== null) {
        window.clearInterval(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }

      const targetVol = muted ? 0 : volume;
      if (audio.paused || targetVol === 0) {
        audio.currentTime = targetSec;
        return;
      }

      // Drop volume for the hard cut to prevent audible pop/click, then ramp back up smoothly
      audio.volume = 0;
      audio.currentTime = targetSec;
      const steps = 4;
      let step = 0;
      fadeTimerRef.current = window.setInterval(() => {
        step += 1;
        if (step >= steps || !audioRef.current) {
          if (audioRef.current) audioRef.current.volume = muted ? 0 : volume;
          if (fadeTimerRef.current !== null) {
            window.clearInterval(fadeTimerRef.current);
            fadeTimerRef.current = null;
          }
          return;
        }
        audioRef.current.volume = targetVol * (step / steps);
      }, 15);
    },
    [muted, volume]
  );

  const handleOpenQrLogin = async () => {
    if (!window.folio?.musicQrStart) return;
    stopQrPolling();
    setQrOpen(true);
    setQrImg('');
    setQrHint('正在生成二维码…');
    try {
      const { key, qrimg } = await window.folio.musicQrStart();
      setQrImg(qrimg);
      setQrHint('请使用网易云音乐 App 扫码登录');
      qrTimerRef.current = window.setInterval(async () => {
        try {
          const res = await window.folio.musicQrCheck(key);
          if (res.code === 800) {
            setQrHint('二维码已过期，请关闭重试');
            stopQrPolling();
          } else if (res.code === 801) {
            setQrHint('等待扫码…');
          } else if (res.code === 802) {
            setQrHint('已扫码，请在手机上确认登录');
          } else if (res.code === 803) {
            setQrHint('登录成功！');
            stopQrPolling();
            setQrOpen(false);
            onToast?.('网易云音乐登录成功');
            loadAccountAndDiscover();
          }
        } catch {}
      }, 2000);
    } catch (err) {
      setQrHint(`生成失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleLogout = async () => {
    await window.folio?.musicLogout?.();
    setProfile(null);
    setUserPlaylists([]);
    setDailyTracks([]);
    setLibraryPlaylist(null);
    updateCache({ profile: null, userPlaylists: [], dailyTracks: [] });
    onToast?.('已退出网易云账号');
  };

  const runSearch = async (keyword: string) => {
    const q = keyword.trim();
    if (!q || !window.folio?.musicSearch) return;
    setSearchQuery(q);
    setTab('search');
    setSearchHistory((prev) => [q, ...prev.filter((x) => x !== q)].slice(0, 10));
    setLoadingList(true);
    try {
      const res = await window.folio.musicSearch(q, 35);
      setSearchResults(res || []);
    } catch (err) {
      onToast?.(`搜索失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoadingList(false);
    }
  };

  const handleOpenPlaylist = async (pl: MusicPlaylist, source: 'discover' | 'library') => {
    if (!window.folio?.musicPlaylistTracks) return;
    if (source === 'discover') setDiscoverPlaylist(pl);
    else setLibraryPlaylist(pl);

    const cacheKey = String(pl.id);
    const cachedTracks = playlistCacheRef.current[cacheKey];
    if (cachedTracks?.length) {
      setPlaylistTracks(cachedTracks);
      setLoadingList(false);
    } else {
      setPlaylistTracks([]);
      setLoadingList(true);
    }
    try {
      const tracks = await window.folio.musicPlaylistTracks(pl.id, 100);
      const list = tracks || [];
      setPlaylistTracks(list);
      playlistCacheRef.current[cacheKey] = list;
      updateCache({ playlistTracks: playlistCacheRef.current });
    } catch (err) {
      if (!cachedTracks?.length) {
        onToast?.(`加载歌单失败：${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      setLoadingList(false);
    }
  };

  const toggleFavorite = (track: MusicTrack, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setFavorites((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      if (exists) {
        onToast?.(`已从喜欢中移除《${track.name}》`);
        return prev.filter((t) => t.id !== track.id);
      }
      onToast?.(`已喜欢《${track.name}》`);
      return [track, ...prev];
    });
  };

  const playTrack = useCallback(
    async (track: MusicTrack, list?: MusicTrack[]) => {
      if (!window.folio?.musicSongUrl || !audioRef.current) return;
      const activeQueue = list && list.length ? list : queue;
      if (list && list.length) setQueue(list);
      else if (!queue.some((t) => t.id === track.id)) setQueue((prev) => [track, ...prev]);

      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration((track.durationMs || 0) / 1000);
      setIsBuffering(true);
      setLyrics([]);

      try {
        const [{ url }, lrcRes] = await Promise.all([
          window.folio.musicSongUrl(track.id),
          window.folio.musicLyric(track.id).catch(() => ({ lrc: '', tlyric: '' })),
        ]);
        setLyrics(parseLrcWithTranslation(lrcRes?.lrc || '', lrcRes?.tlyric || ''));

        if (!url) {
          setIsBuffering(false);
          setIsPlaying(false);
          onPlaybackChange?.(false, track.name);
          skipFailCountRef.current += 1;
          onToast?.(`《${track.name}》暂无可用播放源（VIP / 版权限制）`);
          // Auto-skip to next playable track (guard against infinite loop)
          if (activeQueue.length > 1 && skipFailCountRef.current < Math.min(4, activeQueue.length)) {
            const idx = activeQueue.findIndex((t) => t.id === track.id);
            const next = activeQueue[(idx + 1) % activeQueue.length];
            if (next && next.id !== track.id) {
              setTimeout(() => playTrack(next, activeQueue), 350);
            }
          }
          return;
        }

        skipFailCountRef.current = 0;
        const audio = audioRef.current;
        audio.src = url;
        audio.volume = muted ? 0 : volume;
        await audio.play();
        setIsPlaying(true);
        onPlaybackChange?.(true, track.name);
      } catch (err) {
        setIsPlaying(false);
        onPlaybackChange?.(false, track.name);
        onToast?.(`播放失败：${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setIsBuffering(false);
      }
    },
    [queue, muted, volume, onPlaybackChange, onToast]
  );

  const handleTogglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (!audio.src) {
      playTrack(currentTrack);
      return;
    }
    if (audio.paused) {
      audio.play().then(() => {
        setIsPlaying(true);
        onPlaybackChange?.(true, currentTrack.name);
      }).catch(() => playTrack(currentTrack));
    } else {
      audio.pause();
      setIsPlaying(false);
      onPlaybackChange?.(false, currentTrack.name);
    }
  };

  const handleSkip = useCallback(
    (dir: -1 | 1) => {
      if (!queue.length) return;
      skipFailCountRef.current = 0;
      if (playMode === 'shuffle' && queue.length > 1) {
        const candidates = queue.filter((t) => t.id !== currentTrack?.id);
        const next = candidates[Math.floor(Math.random() * candidates.length)] || queue[0];
        playTrack(next);
        return;
      }
      const idx = currentTrack ? queue.findIndex((t) => t.id === currentTrack.id) : -1;
      const nextIdx = (idx + dir + queue.length) % queue.length;
      playTrack(queue[nextIdx]);
    },
    [queue, currentTrack, playMode, playTrack]
  );

  const handleEnded = () => {
    if (playMode === 'single' && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
      return;
    }
    handleSkip(1);
  };

  const activeLyricIndex = useMemo(() => {
    if (!lyrics.length) return -1;
    let idx = 0;
    for (let i = 0; i < lyrics.length; i += 1) {
      if (currentTime >= lyrics[i].time) idx = i;
      else break;
    }
    return idx;
  }, [lyrics, currentTime]);

  useEffect(() => {
    if (tab !== 'playing' || activeLyricIndex < 0 || !lyricListRef.current) return;
    const activeEl = lyricListRef.current.children[activeLyricIndex] as HTMLElement | undefined;
    activeEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeLyricIndex, tab]);

  // Emit current lyric line for global floating danmaku overlay
  useEffect(() => {
    if (!onLyricLineChange) return;
    if (!isPlaying || !currentTrack || activeLyricIndex < 0) return;
    const line = lyrics[activeLyricIndex];
    if (!line?.text) return;
    onLyricLineChange({
      text: line.text,
      trans: showTranslation ? line.trans : undefined,
      trackName: currentTrack.name,
      lineIndex: activeLyricIndex,
    });
  }, [activeLyricIndex, isPlaying, currentTrack, lyrics, showTranslation, onLyricLineChange]);

  const handleLaunchCloudy = async () => {
    try {
      await window.folio?.cloudyLaunch?.(cloudyPath);
      onToast?.('已启动 Cloudy 原生版');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : String(err));
    }
  };

  const removeFromQueue = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setQueue((prev) => prev.filter((t) => t.id !== id));
  };

  const addToQueue = (track: MusicTrack, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setQueue((prev) => {
      if (prev.some((t) => t.id === track.id)) {
        onToast?.(`《${track.name}》已在播放队列中`);
        return prev;
      }
      onToast?.(`已加入播放队列：《${track.name}》`);
      return [...prev, track];
    });
  };

  const addAllToQueue = (tracks: MusicTrack[]) => {
    if (!tracks.length) return;
    setQueue((prev) => {
      const existing = new Set(prev.map((t) => t.id));
      const additions = tracks.filter((t) => !existing.has(t.id));
      if (!additions.length) {
        onToast?.('这些歌曲都已在播放队列中');
        return prev;
      }
      onToast?.(`已将 ${additions.length} 首歌曲加入播放队列`);
      return [...prev, ...additions];
    });
  };

  const renderTrackRows = (tracks: MusicTrack[]) => (
    <div className="flex flex-col gap-0.5">
      {tracks.map((t, i) => {
        const active = currentTrack?.id === t.id;
        const liked = favoriteIds.has(t.id);
        return (
          <div
            key={`${t.id}-${i}`}
            onClick={() => playTrack(t, tracks)}
            className="group w-full px-3 py-2 flex items-center gap-3 cursor-pointer transition-colors rounded-xl"
            style={{
              backgroundColor: active
                ? isDark ? 'rgba(225, 29, 72, 0.16)' : 'rgba(225, 29, 72, 0.08)'
                : 'transparent',
            }}
          >
            <span
              className="w-6 text-center text-[11px] font-mono-code shrink-0"
              style={{ color: active ? accent : 'var(--ink-subtle)' }}
            >
              {active && isPlaying ? '▶' : i + 1}
            </span>
            {t.cover ? (
              <img
                src={thumbUrl(t.cover, 80)}
                alt=""
                className="w-9 h-9 rounded-lg object-cover shrink-0 bg-black/10"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-black/10 flex items-center justify-center shrink-0">
                <Music className="w-4 h-4 opacity-50" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div
                className="text-xs font-medium truncate group-hover:text-rose-500 transition-colors"
                style={{ color: active ? accent : 'var(--ink)' }}
              >
                {t.name}
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--ink-subtle)' }}>
                {t.artist}{t.album ? ` · ${t.album}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => addToQueue(t, e)}
              className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity"
              title="添加到播放队列"
            >
              <ListPlus className="w-3.5 h-3.5" style={{ color: 'var(--ink-muted)' }} />
            </button>
            <button
              type="button"
              onClick={(e) => toggleFavorite(t, e)}
              className={`p-1.5 rounded-lg hover:bg-black/5 cursor-pointer transition-opacity ${
                liked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
              title={liked ? '取消喜欢' : '喜欢'}
            >
              <Heart
                className="w-3.5 h-3.5"
                style={{ color: liked ? accent : 'var(--ink-muted)' }}
                fill={liked ? accent : 'none'}
              />
            </button>
            <span className="text-[11px] font-mono-code shrink-0 w-10 text-right" style={{ color: 'var(--ink-subtle)' }}>
              {formatTime((t.durationMs || 0) / 1000)}
            </span>
          </div>
        );
      })}
    </div>
  );

  const renderPlaylistDetail = (pl: MusicPlaylist, onBack: () => void) => (
    <div className="max-w-4xl mx-auto flex flex-col gap-4">
      <button
        type="button"
        onClick={onBack}
        className="self-start inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-black/5 text-xs cursor-pointer"
        style={{ color: 'var(--ink-muted)' }}
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>返回列表</span>
      </button>
      <div className="flex items-center gap-4">
        {pl.cover && (
          <img
            src={thumbUrl(pl.cover, 200)}
            alt=""
            className="w-20 h-20 rounded-2xl object-cover shadow-md shrink-0"
            decoding="async"
          />
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold truncate">{pl.name}</h2>
          <p className="text-xs mt-1" style={{ color: 'var(--ink-subtle)' }}>
            共 {playlistTracks.length} 首歌曲
          </p>
          {playlistTracks.length > 0 && (
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => playTrack(playlistTracks[0], playlistTracks)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-white cursor-pointer hover:opacity-90"
                style={{ backgroundColor: accent }}
              >
                <PlayCircle className="w-3.5 h-3.5" />
                <span>播放全部</span>
              </button>
              <button
                type="button"
                onClick={() => addAllToQueue(playlistTracks)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer hover:bg-black/5"
                style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
              >
                <ListPlus className="w-3.5 h-3.5" />
                <span>全部加入队列</span>
              </button>
            </div>
          )}
        </div>
      </div>
      {renderTrackRows(playlistTracks)}
    </div>
  );

  return (
    <div className="h-full w-full flex flex-col min-h-0 relative overflow-hidden" style={{ backgroundColor: 'var(--sheet)', color: 'var(--ink)' }}>
      {/* Hidden native audio element — zero WebView overhead */}
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => {
          if (!isSeekingRef.current) setCurrentTime(e.currentTarget.currentTime);
        }}
        onLoadedMetadata={(e) => {
          if (e.currentTarget.duration && Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onEnded={handleEnded}
        onPause={() => {
          setIsPlaying(false);
          onPlaybackChange?.(false, currentTrack?.name);
        }}
        onPlay={() => {
          setIsPlaying(true);
          onPlaybackChange?.(true, currentTrack?.name);
        }}
      />

      {/* Top Navigation Bar */}
      <div
        className="shrink-0 h-12 px-4 border-b flex items-center justify-between gap-3 text-xs select-none relative z-20"
        style={{ backgroundColor: 'var(--chrome)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-7 h-7 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs"
            style={{ background: 'linear-gradient(135deg, #e11d48, #f97316)' }}
          >
            <Music className="w-4 h-4" />
          </span>

          <div className="flex items-center gap-0.5 p-0.5 rounded-xl" style={{ backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.04)' }}>
            {[
              { id: 'discover' as const, label: '发现', icon: Compass },
              { id: 'library' as const, label: '我的', icon: Library },
              { id: 'search' as const, label: '搜索', icon: Search },
              { id: 'playing' as const, label: '正在播放', icon: AlignLeft },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    if (item.id === 'search') {
                      setTimeout(() => searchInputRef.current?.focus(), 30);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? 'var(--sheet)' : 'transparent',
                    color: active ? accent : 'var(--ink-muted)',
                    fontWeight: active ? 600 : 400,
                    boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Search + Cloudy shortcut + Account */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full border"
            style={{ backgroundColor: 'var(--sheet)', borderColor: 'var(--border)' }}
          >
            <Search className="w-3 h-3 opacity-50 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') runSearch(searchQuery);
              }}
              placeholder="搜歌曲 / 歌手…"
              className="w-32 lg:w-40 bg-transparent outline-none text-xs"
              style={{ color: 'var(--ink)' }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="opacity-50 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {hasCloudy && (
            <button
              type="button"
              onClick={handleLaunchCloudy}
              className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1 rounded-full border hover:bg-black/5 cursor-pointer text-[11px]"
              style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
              title="启动内置 Cloudy 原生客户端"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Cloudy</span>
            </button>
          )}

          {profile ? (
            <div className="flex items-center gap-1.5">
              {profile.avatarUrl && (
                <img
                  src={thumbUrl(profile.avatarUrl, 64)}
                  alt=""
                  className="w-6 h-6 rounded-full object-cover"
                  decoding="async"
                />
              )}
              <span className="max-w-[84px] truncate font-medium hidden md:inline">{profile.nickname}</span>
              <button
                type="button"
                onClick={handleLogout}
                className="p-1 rounded hover:bg-black/5 cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
                title="退出登录"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleOpenQrLogin}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-white font-medium cursor-pointer hover:opacity-90"
              style={{ backgroundColor: accent }}
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>扫码登录</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <div className={`flex-1 min-w-0 min-h-0 ${tab === 'playing' ? 'overflow-hidden' : 'overflow-auto p-4 sm:p-6'}`}>
          {loadingList && tab !== 'playing' && (
            <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
              <Loader2 className="w-4 h-4 animate-spin" style={{ color: accent }} />
              <span>正在加载…</span>
            </div>
          )}

          {/* DISCOVER */}
          {!loadingList && tab === 'discover' && (
            discoverPlaylist ? (
              renderPlaylistDetail(discoverPlaylist, () => setDiscoverPlaylist(null))
            ) : (
              <div className="max-w-5xl mx-auto flex flex-col gap-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <Sparkles className="w-4 h-4" style={{ color: accent }} />
                    <span>发现歌单</span>
                  </div>
                  <span className="text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
                    缩略图与缓存已启用 · 秒开
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {discoverPlaylists.map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => handleOpenPlaylist(pl, 'discover')}
                      className="group flex flex-col gap-2 text-left cursor-pointer"
                    >
                      <div className="aspect-square w-full rounded-2xl overflow-hidden bg-black/10 relative shadow-xs">
                        {pl.cover && (
                          <img
                            src={thumbUrl(pl.cover, 240)}
                            alt=""
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            loading="lazy"
                            decoding="async"
                          />
                        )}
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-end justify-end p-2.5">
                          <span
                            className="w-8 h-8 rounded-full flex items-center justify-center text-white opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all shadow-md"
                            style={{ backgroundColor: accent }}
                          >
                            <Play className="w-3.5 h-3.5 ml-0.5" />
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-medium line-clamp-2 leading-snug group-hover:text-rose-500 transition-colors">
                        {pl.name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )
          )}

          {/* LIBRARY */}
          {!loadingList && tab === 'library' && (
            libraryPlaylist ? (
              renderPlaylistDetail(libraryPlaylist, () => setLibraryPlaylist(null))
            ) : (
              <div className="max-w-4xl mx-auto flex flex-col gap-6">
                {/* Local Favorites (works even without login!) */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-sm font-bold">
                      <Heart className="w-4 h-4" style={{ color: accent }} fill={accent} />
                      <span>我喜欢的音乐 ({favorites.length})</span>
                    </div>
                    {favorites.length > 0 && (
                      <button
                        type="button"
                        onClick={() => playTrack(favorites[0], favorites)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium text-white cursor-pointer"
                        style={{ backgroundColor: accent }}
                      >
                        <Play className="w-3 h-3" />
                        <span>播放全部</span>
                      </button>
                    )}
                  </div>
                  {favorites.length === 0 ? (
                    <div className="rounded-xl border border-dashed py-6 text-center text-xs" style={{ borderColor: 'var(--border)', color: 'var(--ink-subtle)' }}>
                      在任意歌曲行右侧点 ❤ 即可收藏到这里
                    </div>
                  ) : (
                    renderTrackRows(favorites.slice(0, 10))
                  )}
                </div>

                {!profile ? (
                  <div className="rounded-2xl border p-6 flex flex-col items-center gap-3 text-xs" style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}>
                    <QrCode className="w-7 h-7 opacity-50" />
                    <p style={{ color: 'var(--ink-muted)' }}>扫码登录网易云账号后，同步你的歌单和每日推荐</p>
                    <button
                      type="button"
                      onClick={handleOpenQrLogin}
                      className="px-4 py-2 rounded-full text-white font-medium cursor-pointer"
                      style={{ backgroundColor: accent }}
                    >
                      立即扫码登录
                    </button>
                  </div>
                ) : (
                  <>
                    {dailyTracks.length > 0 && (
                      <div className="flex flex-col gap-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold">每日推荐 ({dailyTracks.length})</span>
                          <button
                            type="button"
                            onClick={() => playTrack(dailyTracks[0], dailyTracks)}
                            className="text-xs font-medium cursor-pointer hover:underline"
                            style={{ color: accent }}
                          >
                            播放全部
                          </button>
                        </div>
                        {renderTrackRows(dailyTracks.slice(0, 12))}
                      </div>
                    )}
                    <div className="flex flex-col gap-2.5">
                      <span className="text-sm font-bold">我的歌单 ({userPlaylists.length})</span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                        {userPlaylists.map((pl) => (
                          <button
                            key={pl.id}
                            type="button"
                            onClick={() => handleOpenPlaylist(pl, 'library')}
                            className="flex items-center gap-2.5 p-2 rounded-xl border text-left cursor-pointer hover:border-rose-400 transition-colors"
                            style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
                          >
                            {pl.cover && (
                              <img
                                src={thumbUrl(pl.cover, 100)}
                                alt=""
                                className="w-10 h-10 rounded-lg object-cover shrink-0"
                                loading="lazy"
                                decoding="async"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-medium truncate">{pl.name}</div>
                              <div className="text-[11px]" style={{ color: 'var(--ink-subtle)' }}>{pl.trackCount} 首</div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )
          )}

          {/* SEARCH */}
          {!loadingList && tab === 'search' && (
            <div className="max-w-4xl mx-auto flex flex-col gap-4">
              {searchHistory.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span style={{ color: 'var(--ink-subtle)' }}>最近搜索：</span>
                  {searchHistory.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => runSearch(h)}
                      className="px-2.5 py-0.5 rounded-full border cursor-pointer hover:border-rose-400 transition-colors"
                      style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
                    >
                      {h}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSearchHistory([])}
                    className="ml-1 opacity-50 hover:opacity-100 cursor-pointer"
                    title="清空搜索历史"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}

              {searchResults.length > 0 ? (
                <>
                  <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
                    <span>共找到 {searchResults.length} 首</span>
                    <button
                      type="button"
                      onClick={() => playTrack(searchResults[0], searchResults)}
                      className="font-medium cursor-pointer hover:underline"
                      style={{ color: accent }}
                    >
                      播放全部
                    </button>
                  </div>
                  {renderTrackRows(searchResults)}
                </>
              ) : (
                <div className="py-16 text-center text-xs" style={{ color: 'var(--ink-subtle)' }}>
                  在顶部搜索框输入歌名或歌手，按回车搜索
                </div>
              )}
            </div>
          )}

          {/* CLOUDY-INSPIRED IMMERSIVE NOW PLAYING + LYRICS STAGE */}
          {tab === 'playing' && (
            <div className="h-full w-full relative flex items-center justify-center overflow-hidden p-6 sm:p-10">
              {/* Soft ambient blurred album-art glow (Cloudy liquid-glass feel) */}
              {currentTrack?.cover && (
                <div
                  className="absolute inset-0 pointer-events-none scale-125 opacity-30 blur-3xl transition-all duration-700"
                  style={{
                    backgroundImage: `url(${thumbUrl(currentTrack.cover, 240)})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                />
              )}
              <div
                className="relative z-10 w-full max-w-5xl h-full grid grid-cols-1 md:grid-cols-2 gap-8 items-center"
              >
                {/* Left: Cover + Track Meta */}
                <div className="flex flex-col items-center justify-center gap-4 text-center">
                  <div className="w-56 h-56 sm:w-68 sm:h-68 rounded-3xl overflow-hidden shadow-2xl bg-black/15 relative">
                    {currentTrack?.cover ? (
                      <img
                        src={thumbUrl(currentTrack.cover, 480)}
                        alt=""
                        className={`w-full h-full object-cover transition-transform duration-700 ${isPlaying ? 'scale-105' : 'scale-100'}`}
                        decoding="async"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Disc3 className="w-16 h-16 opacity-30" />
                      </div>
                    )}
                  </div>
                  <div className="max-w-xs">
                    <h2 className="text-lg font-bold truncate">
                      {currentTrack ? currentTrack.name : '未在播放'}
                    </h2>
                    <p className="text-xs mt-1 truncate" style={{ color: 'var(--ink-muted)' }}>
                      {currentTrack ? `${currentTrack.artist}${currentTrack.album ? ` · ${currentTrack.album}` : ''}` : '去发现或搜索选一首歌吧'}
                    </p>
                  </div>
                  {currentTrack && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleFavorite(currentTrack)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs cursor-pointer hover:bg-black/5"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <Heart
                          className="w-3.5 h-3.5"
                          style={{ color: favoriteIds.has(currentTrack.id) ? accent : 'var(--ink-muted)' }}
                          fill={favoriteIds.has(currentTrack.id) ? accent : 'none'}
                        />
                        <span>{favoriteIds.has(currentTrack.id) ? '已喜欢' : '喜欢'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => addToQueue(currentTrack)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs cursor-pointer hover:bg-black/5"
                        style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
                        title="添加到播放队列"
                      >
                        <ListPlus className="w-3.5 h-3.5" />
                        <span>加入队列</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowTranslation((v) => !v)}
                        className="px-3 py-1.5 rounded-full border text-xs cursor-pointer hover:bg-black/5"
                        style={{
                          borderColor: 'var(--border)',
                          color: showTranslation ? accent : 'var(--ink-muted)',
                        }}
                      >
                        译
                      </button>
                    </div>
                  )}
                </div>

                {/* Right: Synced Lyrics (with bilingual translation!) */}
                <div className="h-full max-h-[68vh] min-h-0 flex flex-col justify-center">
                  {!currentTrack ? (
                    <div className="text-center text-xs" style={{ color: 'var(--ink-subtle)' }}>暂无歌词</div>
                  ) : lyrics.length === 0 ? (
                    <div className="text-center text-xs" style={{ color: 'var(--ink-subtle)' }}>纯音乐或暂无歌词</div>
                  ) : (
                    <div
                      ref={lyricListRef}
                      className="w-full h-full overflow-auto py-24 flex flex-col gap-4 no-scrollbar"
                    >
                      {lyrics.map((line, i) => {
                        const active = i === activeLyricIndex;
                        return (
                          <button
                            key={`${line.time}-${i}`}
                            type="button"
                            onClick={() => {
                              commitSeek(line.time);
                            }}
                            className="text-left cursor-pointer transition-all duration-300 origin-left"
                            style={{
                              color: active ? 'var(--ink)' : 'var(--ink-muted)',
                              opacity: active ? 1 : 0.45,
                              transform: active ? 'scale(1.04)' : 'scale(1)',
                            }}
                          >
                            <div className={active ? 'text-xl font-bold leading-snug' : 'text-sm leading-snug'}>
                              {line.text}
                            </div>
                            {showTranslation && line.trans && (
                              <div className="text-xs mt-0.5 opacity-80">{line.trans}</div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Slide-over Play Queue Drawer */}
        {queueOpen && (
          <div
            className="w-72 shrink-0 h-full border-l flex flex-col min-h-0 z-20 animate-folio-in"
            style={{ backgroundColor: 'var(--chrome)', borderColor: 'var(--border)' }}
          >
            <div className="shrink-0 h-11 px-3.5 border-b flex items-center justify-between text-xs" style={{ borderColor: 'var(--border)' }}>
              <span className="font-bold">播放队列 ({queue.length})</span>
              <div className="flex items-center gap-1.5">
                {queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setQueue([])}
                    className="p-1 rounded hover:bg-black/5 cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                    title="清空队列"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setQueueOpen(false)}
                  className="p-1 rounded hover:bg-black/5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-auto p-2 flex flex-col gap-0.5">
              {queue.length === 0 ? (
                <div className="py-12 text-center text-xs" style={{ color: 'var(--ink-subtle)' }}>队列为空</div>
              ) : (
                queue.map((t, i) => {
                  const active = currentTrack?.id === t.id;
                  return (
                    <div
                      key={`${t.id}-${i}`}
                      onClick={() => playTrack(t)}
                      className="group px-2.5 py-2 rounded-lg flex items-center gap-2 cursor-pointer hover:bg-black/5"
                      style={{
                        backgroundColor: active
                          ? isDark ? 'rgba(225, 29, 72, 0.16)' : 'rgba(225, 29, 72, 0.08)'
                          : 'transparent',
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate" style={{ color: active ? accent : 'var(--ink)' }}>
                          {t.name}
                        </div>
                        <div className="text-[10px] truncate" style={{ color: 'var(--ink-subtle)' }}>
                          {t.artist}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => removeFromQueue(t.id, e)}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-black/10 cursor-pointer"
                        title="移出队列"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Sleek Player Bar */}
      <div
        className="shrink-0 h-16 px-4 border-t flex items-center justify-between gap-4 select-none relative z-20"
        style={{ backgroundColor: 'var(--chrome)', borderColor: 'var(--border)' }}
      >
        {/* Track Info (click cover to open immersive Now Playing stage!) */}
        <button
          type="button"
          onClick={() => setTab((cur) => (cur === 'playing' ? 'discover' : 'playing'))}
          className="flex items-center gap-3 min-w-0 w-[220px] shrink-0 text-left cursor-pointer group"
          title="展开/收起歌词与正在播放页"
        >
          {currentTrack?.cover ? (
            <img
              src={thumbUrl(currentTrack.cover, 100)}
              alt=""
              className="w-10 h-10 rounded-lg object-cover shrink-0 shadow-sm group-hover:scale-105 transition-transform"
              decoding="async"
            />
          ) : (
            <div className="w-10 h-10 rounded-lg bg-black/10 flex items-center justify-center shrink-0">
              <Music className="w-4 h-4 opacity-50" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate group-hover:text-rose-500 transition-colors">
              {currentTrack ? currentTrack.name : '未播放'}
            </div>
            <div className="text-[11px] truncate" style={{ color: 'var(--ink-subtle)' }}>
              {currentTrack ? currentTrack.artist : '选择歌单或搜索歌曲'}
            </div>
          </div>
        </button>

        {/* Controls + Progress */}
        <div className="flex-1 min-w-0 max-w-lg flex flex-col items-center gap-1">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setPlayMode((m) => (m === 'list' ? 'single' : m === 'single' ? 'shuffle' : 'list'))}
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
              title={playMode === 'list' ? '列表循环' : playMode === 'single' ? '单曲循环' : '随机播放'}
            >
              {playMode === 'single' ? (
                <Repeat1 className="w-3.5 h-3.5" style={{ color: accent }} />
              ) : playMode === 'shuffle' ? (
                <Shuffle className="w-3.5 h-3.5" style={{ color: accent }} />
              ) : (
                <Repeat className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSkip(-1)}
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
              style={{ color: 'var(--ink)' }}
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={!currentTrack}
              className="w-8 h-8 rounded-full flex items-center justify-center text-white cursor-pointer hover:opacity-90 disabled:opacity-40 shadow-sm"
              style={{ backgroundColor: accent }}
            >
              {isBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSkip(1)}
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
              style={{ color: 'var(--ink)' }}
            >
              <SkipForward className="w-4 h-4" />
            </button>
            {currentTrack && (
              <button
                type="button"
                onClick={() => toggleFavorite(currentTrack)}
                className="p-1 rounded hover:bg-black/5 cursor-pointer"
                title={favoriteIds.has(currentTrack.id) ? '取消喜欢' : '喜欢'}
              >
                <Heart
                  className="w-3.5 h-3.5"
                  style={{ color: favoriteIds.has(currentTrack.id) ? accent : 'var(--ink-muted)' }}
                  fill={favoriteIds.has(currentTrack.id) ? accent : 'none'}
                />
              </button>
            )}
          </div>

          <div className="w-full flex items-center gap-2 text-[10px] font-mono-code" style={{ color: 'var(--ink-subtle)' }}>
            <span className="w-8 text-right">{formatTime(seekPreview ?? currentTime)}</span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.5}
              value={seekPreview ?? currentTime}
              onPointerDown={() => {
                isSeekingRef.current = true;
              }}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (isSeekingRef.current) {
                  // Only preview position while dragging — avoids repeated decoder resets / crackle
                  setSeekPreview(next);
                } else {
                  // Single click or keyboard arrow adjustment commits smoothly
                  commitSeek(next);
                }
              }}
              onPointerUp={(e) => {
                const next = Number(e.currentTarget.value);
                commitSeek(next);
              }}
              onPointerCancel={() => {
                isSeekingRef.current = false;
                setSeekPreview(null);
              }}
              className="flex-1 h-1 accent-rose-600 cursor-pointer"
            />
            <span className="w-8">{formatTime(duration)}</span>
          </div>
        </div>

        {/* Volume + Queue Toggle */}
        <div className="flex items-center gap-2 w-40 shrink-0 justify-end">
          <div className="hidden md:flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                if (audioRef.current) audioRef.current.volume = next ? 0 : volume;
              }}
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
            >
              {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => {
                const next = Number(e.target.value);
                setVolume(next);
                setMuted(next === 0);
                if (audioRef.current) audioRef.current.volume = next;
              }}
              className="w-16 h-1 accent-rose-600 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={onToggleDanmaku}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 cursor-pointer text-[11px] font-medium"
            style={{ color: danmakuEnabled ? accent : 'var(--ink-muted)' }}
            title={danmakuEnabled ? '关闭桌面歌词' : '开启桌面歌词（悬浮置顶显示在屏幕底部）'}
          >
            <span>词</span>
          </button>

          <button
            type="button"
            onClick={() => setQueueOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 cursor-pointer text-[11px]"
            style={{ color: queueOpen ? accent : 'var(--ink-muted)' }}
            title="播放队列"
          >
            <ListMusic className="w-4 h-4" />
            <span className="font-mono-code">{queue.length}</span>
          </button>
        </div>
      </div>

      {/* QR Login Modal */}
      {qrOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs"
          onClick={() => {
            stopQrPolling();
            setQrOpen(false);
          }}
        >
          <div
            className="w-72 rounded-2xl border p-5 flex flex-col items-center gap-3 shadow-xl"
            style={{ backgroundColor: 'var(--sheet)', borderColor: 'var(--border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between">
              <span className="text-sm font-bold">网易云扫码登录</span>
              <button
                type="button"
                onClick={() => {
                  stopQrPolling();
                  setQrOpen(false);
                }}
                className="p-1 rounded hover:bg-black/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="w-44 h-44 rounded-xl bg-white p-2 flex items-center justify-center border">
              {qrImg ? (
                <img src={qrImg} alt="扫码登录" className="w-full h-full object-contain" />
              ) : (
                <Loader2 className="w-6 h-6 animate-spin text-rose-500" />
              )}
            </div>
            <p className="text-xs text-center" style={{ color: 'var(--ink-muted)' }}>{qrHint}</p>
          </div>
        </div>
      )}
    </div>
  );
};
