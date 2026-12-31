import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  Clock,
  Code2,
  RefreshCw,
  ExternalLink,
  Search,
  Plus,
  Trash2,
  CalendarDays,
  CheckCircle2,
  AlertCircle,
  Trophy,
  ArrowLeft,
  ArrowRight,
  Home,
  BarChart3,
} from 'lucide-react';
import { GlassSurface } from './GlassSurface';
import type { LeetCodeState, LeetCodeSubmission, ReadingTheme } from '../types';

interface ElectronWebviewElement extends HTMLElement {
  src: string;
  loadURL: (url: string) => Promise<void> | void;
  goBack: () => void;
  goForward: () => void;
  reload: () => void;
  canGoBack: () => boolean;
  canGoForward: () => boolean;
  getURL: () => string;
}

interface ActivityViewProps {
  theme: ReadingTheme;
  readingTime: Record<string, number>;
  leetcode: LeetCodeState;
  onUpdateLeetCode: (next: LeetCodeState) => void;
  onToast: (msg: string) => void;
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  if (s < 60) return `${s} 秒`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${h} 小时 ${remM} 分` : `${h} 小时`;
}

export function formatCompactDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${h}h ${remM}m` : `${h}h`;
}

function formatClockTime(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getHeatColor(level: number, theme: ReadingTheme): string {
  if (theme === 'night') {
    const palette = [
      'rgba(148, 163, 184, 0.12)',
      'rgba(16, 185, 129, 0.28)',
      'rgba(16, 185, 129, 0.52)',
      'rgba(16, 185, 129, 0.76)',
      '#10b981',
    ];
    return palette[Math.min(4, Math.max(0, level))];
  }
  if (theme === 'sepia') {
    const palette = [
      'rgba(44, 36, 25, 0.08)',
      '#cde7c6',
      '#8fd18b',
      '#46ad5d',
      '#1f7a3e',
    ];
    return palette[Math.min(4, Math.max(0, level))];
  }
  const palette = [
    '#ebedf0',
    '#9be9a8',
    '#40c463',
    '#30a14e',
    '#216e39',
  ];
  return palette[Math.min(4, Math.max(0, level))];
}

export const ActivityView: React.FC<ActivityViewProps> = ({
  theme,
  readingTime,
  leetcode,
  onUpdateLeetCode,
  onToast,
}) => {
  const todayKey = getLocalDateKey();
  const [subTab, setSubTab] = useState<'stats' | 'practice'>('stats');
  const [practiceMounted, setPracticeMounted] = useState(false);
  const [practiceUrl, setPracticeUrl] = useState<string>(
    (leetcode.site || 'cn') === 'com' ? 'https://leetcode.com/problemset/' : 'https://leetcode.cn/problemset/'
  );
  const [currentWebUrl, setCurrentWebUrl] = useState<string>(practiceUrl);
  const [webLoading, setWebLoading] = useState(false);
  const webviewRef = useRef<ElectronWebviewElement | null>(null);

  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [heatMode, setHeatMode] = useState<'combined' | 'leetcode' | 'reading'>('combined');

  const [usernameInput, setUsernameInput] = useState(leetcode.username || '');
  const [siteInput, setSiteInput] = useState<'cn' | 'com'>(leetcode.site || 'cn');
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [manualTitle, setManualTitle] = useState('');

  const isElectron = typeof window !== 'undefined' && Boolean(window.folio);

  useEffect(() => {
    const wv = webviewRef.current;
    if (!wv || !practiceMounted) return;
    const onStart = () => setWebLoading(true);
    const onStop = () => {
      setWebLoading(false);
      try {
        setCurrentWebUrl(wv.getURL());
      } catch {}
    };
    const onNav = (e: Event) => {
      const url = (e as CustomEvent & { url?: string }).url;
      if (url) setCurrentWebUrl(url);
    };
    wv.addEventListener('did-start-loading', onStart);
    wv.addEventListener('did-stop-loading', onStop);
    wv.addEventListener('did-navigate', onNav);
    wv.addEventListener('did-navigate-in-page', onNav);
    return () => {
      wv.removeEventListener('did-start-loading', onStart);
      wv.removeEventListener('did-stop-loading', onStop);
      wv.removeEventListener('did-navigate', onNav);
      wv.removeEventListener('did-navigate-in-page', onNav);
    };
  }, [practiceMounted]);

  // Merge synced + manual solved submissions
  const allSubmissions = useMemo<LeetCodeSubmission[]>(() => {
    const merged = [...(leetcode.recentSolved || []), ...(leetcode.manualSolved || [])];
    merged.sort((a, b) => b.timestamp - a.timestamp);
    return merged;
  }, [leetcode.recentSolved, leetcode.manualSolved]);

  // Combined LeetCode count per dateKey (calendar + manual + recentSolved)
  const lcCountByDate = useMemo(() => {
    const map: Record<string, number> = { ...(leetcode.calendar || {}) };
    const subCount: Record<string, number> = {};
    for (const s of allSubmissions) {
      subCount[s.dateKey] = (subCount[s.dateKey] || 0) + 1;
    }
    for (const [k, cnt] of Object.entries(subCount)) {
      map[k] = Math.max(map[k] || 0, cnt);
    }
    return map;
  }, [leetcode.calendar, allSubmissions]);

  // Build 26 weeks (182 days) calendar grid ending on this week's Saturday
  const heatmapWeeks = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = new Date(today);
    const dayOfWeek = end.getDay(); // 0=Sun..6=Sat
    end.setDate(end.getDate() + (6 - dayOfWeek));

    const totalDays = 26 * 7;
    const start = new Date(end);
    start.setDate(end.getDate() - totalDays + 1);

    const weeks: Array<Array<{ dateKey: string; future: boolean; readSec: number; lcCount: number; level: number }>> = [];
    for (let w = 0; w < 26; w++) {
      const col = [];
      for (let d = 0; d < 7; d++) {
        const cur = new Date(start);
        cur.setDate(start.getDate() + w * 7 + d);
        const key = getLocalDateKey(cur);
        const future = cur.getTime() > today.getTime();
        const readSec = readingTime[key] || 0;
        const lcCount = lcCountByDate[key] || 0;

        let score = 0;
        if (!future) {
          if (heatMode === 'leetcode') {
            score = lcCount;
          } else if (heatMode === 'reading') {
            score = Math.floor(readSec / 600); // every 10 min = 1 unit
            if (readSec > 0 && score === 0) score = 1;
          } else {
            const readScore = readSec >= 3600 ? 3 : readSec >= 1800 ? 2 : readSec >= 300 ? 1 : 0;
            score = lcCount + readScore;
          }
        }
        const level = score <= 0 ? 0 : score === 1 ? 1 : score <= 3 ? 2 : score <= 5 ? 3 : 4;
        col.push({ dateKey: key, future, readSec, lcCount, level });
      }
      weeks.push(col);
    }
    return weeks;
  }, [readingTime, lcCountByDate, heatMode]);

  // Summary metrics
  const todayReadSec = readingTime[todayKey] || 0;
  const totalReadSec = useMemo(
    () => Object.values(readingTime || {}).reduce((acc, v) => acc + (Number(v) || 0), 0),
    [readingTime]
  );

  const todaySubs = useMemo(
    () => allSubmissions.filter((s) => s.dateKey === todayKey),
    [allSubmissions, todayKey]
  );
  const todayLcCount = Math.max(todaySubs.length, lcCountByDate[todayKey] || 0);

  const combinedStreak = useMemo(() => {
    let streak = 0;
    const cur = new Date();
    cur.setHours(0, 0, 0, 0);
    for (let i = 0; i < 365; i++) {
      const k = getLocalDateKey(cur);
      const active = (readingTime[k] || 0) >= 60 || (lcCountByDate[k] || 0) > 0;
      if (active) {
        streak += 1;
      } else if (i > 0) {
        break;
      }
      cur.setDate(cur.getDate() - 1);
    }
    return streak;
  }, [readingTime, lcCountByDate]);

  // Selected day details
  const selectedReadSec = readingTime[selectedDate] || 0;
  const selectedLcCount = lcCountByDate[selectedDate] || 0;
  const selectedDaySubs = useMemo(
    () => allSubmissions.filter((s) => s.dateKey === selectedDate),
    [allSubmissions, selectedDate]
  );

  // Filtered submissions when searching
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    return allSubmissions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.titleSlug.toLowerCase().includes(q) ||
        s.dateKey.includes(q)
    );
  }, [allSubmissions, searchQuery]);

  const handleSync = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const user = usernameInput.trim();
    if (!user) {
      setSyncError('请输入力扣用户名（例如个人主页 URL 中的用户名）');
      return;
    }
    if (!window.folio?.leetcodeSync) {
      setSyncError('请在 Folio 墨阅桌面客户端（Electron）中同步力扣数据');
      return;
    }
    setSyncing(true);
    setSyncError(null);
    try {
      const synced = await window.folio.leetcodeSync({ username: user, site: siteInput });
      onUpdateLeetCode({
        ...synced,
        manualSolved: leetcode.manualSolved || [],
      });
      setUsernameInput(synced.username);
      onToast(`已同步力扣（${synced.site === 'cn' ? '中国站' : '国际站'}）：累计通过 ${synced.profile?.total ?? 0} 题`);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    const title = manualTitle.trim();
    if (!title) return;
    const item: LeetCodeSubmission = {
      id: `manual-${Date.now().toString(36)}`,
      title,
      titleSlug: '',
      timestamp: selectedDate === todayKey ? Date.now() : new Date(`${selectedDate}T12:00:00`).getTime(),
      dateKey: selectedDate,
      url: siteInput === 'cn' ? 'https://leetcode.cn/problemset/' : 'https://leetcode.com/problemset/',
      manual: true,
    };
    onUpdateLeetCode({
      ...leetcode,
      manualSolved: [item, ...(leetcode.manualSolved || [])],
    });
    setManualTitle('');
    onToast(`已记录到 ${selectedDate}`);
  };

  const handleDeleteManual = (id: string) => {
    onUpdateLeetCode({
      ...leetcode,
      manualSolved: (leetcode.manualSolved || []).filter((m) => m.id !== id),
    });
  };

  const openInBuiltInLeetCode = (url?: string) => {
    const target =
      url ||
      (siteInput === 'com' ? 'https://leetcode.com/problemset/' : 'https://leetcode.cn/problemset/');
    if (!isElectron) {
      window.open(target, '_blank', 'noopener,noreferrer');
      return;
    }
    setPracticeUrl(target);
    setCurrentWebUrl(target);
    setPracticeMounted(true);
    setSubTab('practice');
    if (webviewRef.current && practiceMounted) {
      try {
        webviewRef.current.loadURL(target);
      } catch {}
    }
  };

  const handleOpenProblem = (url: string) => {
    if (!url) return;
    if (isElectron) {
      openInBuiltInLeetCode(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="h-full w-full flex flex-col overflow-hidden p-2 gap-2">
      {/* Header Bar */}
      <GlassSurface
        width="100%"
        height={56}
        borderRadius={14}
        refraction={false}
        backgroundOpacity={0.2}
        className="shrink-0 glass-surface--bar"
      >
        <div className="w-full h-full px-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center text-white"
              style={{ backgroundColor: '#10b981' }}
            >
              <Flame className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold leading-tight" style={{ color: 'var(--ink)' }}>
                学习统计 · 力扣刷题 & 阅读热力图
              </h1>
              <div className="text-[11px] font-mono-code" style={{ color: 'var(--ink-subtle)' }}>
                今日阅读 {formatDuration(todayReadSec)} · 今日刷题 {todayLcCount} 题
                {leetcode.lastSyncedAt ? ` · 上次同步 ${formatClockTime(leetcode.lastSyncedAt)}` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Switch between Stats/Heatmap and Built-in LeetCode */}
            <div
              className="flex items-center gap-0.5 p-0.5 rounded-lg border text-xs"
              style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setSubTab('stats')}
                className="px-2.5 py-1 rounded-md cursor-pointer font-medium flex items-center gap-1"
                style={{
                  backgroundColor: subTab === 'stats' ? 'var(--sheet)' : 'transparent',
                  color: subTab === 'stats' ? 'var(--ink)' : 'var(--ink-muted)',
                  boxShadow: subTab === 'stats' ? 'var(--shadow-card)' : 'none',
                }}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>统计与热力图</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPracticeMounted(true);
                  setSubTab('practice');
                }}
                className="px-2.5 py-1 rounded-md cursor-pointer font-medium flex items-center gap-1"
                style={{
                  backgroundColor: subTab === 'practice' ? 'var(--sheet)' : 'transparent',
                  color: subTab === 'practice' ? '#10b981' : 'var(--ink-muted)',
                  boxShadow: subTab === 'practice' ? 'var(--shadow-card)' : 'none',
                }}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>内置力扣刷题</span>
              </button>
            </div>

            {/* Search solved problems (only in stats tab) */}
            {subTab === 'stats' && (
              <div className="relative w-52">
                <Search
                  className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--ink-subtle)' }}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="查询刷过的力扣题目 / 日期…"
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--sheet)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </GlassSurface>

      {/* Built-in LeetCode Practice Pane (kept mounted once opened to preserve editor & login state) */}
      {practiceMounted && (
        <div
          className={`flex-1 min-h-0 flex-col rounded-2xl border overflow-hidden ${
            subTab === 'practice' ? 'flex' : 'hidden'
          }`}
          style={{
            backgroundColor: 'var(--sheet)',
            borderColor: 'var(--border)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          {/* Mini browser navigation bar */}
          <div
            className="shrink-0 h-10 px-3 border-b flex items-center justify-between gap-2 text-xs select-none"
            style={{ backgroundColor: 'var(--chrome)', borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
          >
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => webviewRef.current?.goBack()}
                className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
                title="后退"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => webviewRef.current?.goForward()}
                className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
                title="前进"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => webviewRef.current?.reload()}
                className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
                title="刷新页面"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${webLoading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() =>
                  openInBuiltInLeetCode(
                    siteInput === 'com' ? 'https://leetcode.com/problemset/' : 'https://leetcode.cn/problemset/'
                  )
                }
                className="px-2 py-1 rounded-lg hover:bg-black/5 cursor-pointer flex items-center gap-1 font-medium"
                title="回到力扣题库"
              >
                <Home className="w-3.5 h-3.5" />
                <span>题库</span>
              </button>
            </div>

            <div
              className="flex-1 min-w-0 px-2.5 py-1 rounded-md border text-[11px] font-mono-code truncate"
              style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)', color: 'var(--ink-subtle)' }}
              title={currentWebUrl}
            >
              {currentWebUrl}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {usernameInput.trim() && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={async () => {
                    await handleSync();
                    setSubTab('stats');
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold text-white cursor-pointer flex items-center gap-1 disabled:opacity-60"
                  style={{ backgroundColor: '#10b981' }}
                  title="刷完题后点此同步最新 AC 记录并返回热力图"
                >
                  <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                  <span>同步今日刷题</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => window.folio?.openExternal(currentWebUrl)}
                className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
                title="在系统浏览器中打开当前页"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {isElectron ? (
            React.createElement('webview', {
              ref: webviewRef,
              src: practiceUrl,
              partition: 'persist:leetcode',
              allowpopups: 'true',
              className: 'flex-1 w-full h-full bg-white',
            })
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              <p className="mb-3">内置力扣刷题视图需要在 Folio 墨阅桌面客户端（Electron）中使用。</p>
              <button
                type="button"
                onClick={() => window.open(practiceUrl, '_blank', 'noopener,noreferrer')}
                className="px-3.5 py-1.5 rounded-lg text-white font-semibold cursor-pointer"
                style={{ backgroundColor: '#10b981' }}
              >
                在新标签页打开力扣
              </button>
            </div>
          )}
        </div>
      )}

      {/* Scrollable Body (Stats & Heatmap) */}
      <div className={`flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-4 ${subTab === 'stats' ? '' : 'hidden'}`}>
        <div className="max-w-5xl mx-auto space-y-4">
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div
              className="p-4 rounded-2xl border"
              style={{ backgroundColor: 'var(--sheet)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex items-center justify-between text-xs mb-1.5" style={{ color: 'var(--ink-subtle)' }}>
                <span>今日阅读时长</span>
                <Clock className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              </div>
              <div className="text-xl font-bold font-mono-code" style={{ color: 'var(--ink)' }}>
                {formatDuration(todayReadSec)}
              </div>
              <div className="text-[11px] mt-1" style={{ color: 'var(--ink-subtle)' }}>
                累计阅读：{formatDuration(totalReadSec)}
              </div>
            </div>

            <div
              className="p-4 rounded-2xl border cursor-pointer transition-colors"
              onClick={() => {
                setSearchQuery('');
                setSelectedDate(todayKey);
              }}
              style={{ backgroundColor: 'var(--sheet)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex items-center justify-between text-xs mb-1.5" style={{ color: 'var(--ink-subtle)' }}>
                <span>今日力扣刷题</span>
                <Code2 className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-xl font-bold font-mono-code" style={{ color: 'var(--ink)' }}>
                {todayLcCount} <span className="text-xs font-normal">题 / 次</span>
              </div>
              <div className="text-[11px] mt-1 truncate" style={{ color: 'var(--ink-subtle)' }}>
                {todaySubs.length > 0 ? `最新：${todaySubs[0].title}` : '点击下方可查看或补录'}
              </div>
            </div>

            <div
              className="p-4 rounded-2xl border"
              style={{ backgroundColor: 'var(--sheet)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex items-center justify-between text-xs mb-1.5" style={{ color: 'var(--ink-subtle)' }}>
                <span>力扣累计通过</span>
                <Trophy className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-xl font-bold font-mono-code" style={{ color: 'var(--ink)' }}>
                {leetcode.profile?.total ?? 0}
              </div>
              <div className="flex items-center gap-2 text-[11px] mt-1 font-mono-code">
                <span className="text-emerald-500">简 {leetcode.profile?.easy ?? 0}</span>
                <span className="text-amber-500">中 {leetcode.profile?.medium ?? 0}</span>
                <span className="text-rose-500">难 {leetcode.profile?.hard ?? 0}</span>
              </div>
            </div>

            <div
              className="p-4 rounded-2xl border"
              style={{ backgroundColor: 'var(--sheet)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex items-center justify-between text-xs mb-1.5" style={{ color: 'var(--ink-subtle)' }}>
                <span>连续活跃天数</span>
                <Flame className="w-4 h-4 text-orange-500" />
              </div>
              <div className="text-xl font-bold font-mono-code" style={{ color: 'var(--ink)' }}>
                {combinedStreak} <span className="text-xs font-normal">天</span>
              </div>
              <div className="text-[11px] mt-1" style={{ color: 'var(--ink-subtle)' }}>
                力扣活跃：{leetcode.profile?.activeDays ?? 0} 天
              </div>
            </div>
          </div>

          {/* LeetCode Account Sync Strip */}
          <form
            onSubmit={handleSync}
            className="p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2.5"
            style={{ backgroundColor: 'var(--sheet)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
              <div
                className="flex items-center p-0.5 rounded-lg border text-xs shrink-0"
                style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => setSiteInput('cn')}
                  className="px-2.5 py-1 rounded-md cursor-pointer font-medium"
                  style={{
                    backgroundColor: siteInput === 'cn' ? 'var(--sheet)' : 'transparent',
                    color: siteInput === 'cn' ? 'var(--accent)' : 'var(--ink-muted)',
                  }}
                >
                  力扣中国 (.cn)
                </button>
                <button
                  type="button"
                  onClick={() => setSiteInput('com')}
                  className="px-2.5 py-1 rounded-md cursor-pointer font-medium"
                  style={{
                    backgroundColor: siteInput === 'com' ? 'var(--sheet)' : 'transparent',
                    color: siteInput === 'com' ? 'var(--accent)' : 'var(--ink-muted)',
                  }}
                >
                  国际站 (.com)
                </button>
              </div>
              <input
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="输入力扣用户名，或直接粘贴个人主页链接 (如 leetcode.cn/u/xxx)"
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: 'var(--paper)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
            </div>
            <button
              type="submit"
              disabled={syncing}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? '正在同步…' : '同步力扣数据'}</span>
            </button>
            {syncError && (
              <div className="w-full text-xs text-rose-500 flex items-center gap-1.5 pt-0.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{syncError}</span>
              </div>
            )}
          </form>

          {/* Daily Heatmap Card */}
          <div
            className="p-4 rounded-2xl border space-y-3"
            style={{ backgroundColor: 'var(--sheet)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <span className="text-xs font-bold" style={{ color: 'var(--ink)' }}>
                  近半年每日热力图（点击任意日期查看当天刷题与阅读）
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div
                  className="flex items-center p-0.5 rounded-lg border text-[11px]"
                  style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
                >
                  {([
                    { id: 'combined', label: '综合' },
                    { id: 'leetcode', label: '仅刷题' },
                    { id: 'reading', label: '仅阅读' },
                  ] as const).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setHeatMode(m.id)}
                      className="px-2 py-0.5 rounded-md cursor-pointer font-medium"
                      style={{
                        backgroundColor: heatMode === m.id ? 'var(--sheet)' : 'transparent',
                        color: heatMode === m.id ? 'var(--ink)' : 'var(--ink-muted)',
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedDate(todayKey);
                  }}
                  className="px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer"
                  style={{
                    borderColor: selectedDate === todayKey ? 'var(--accent-border)' : 'var(--border)',
                    backgroundColor: selectedDate === todayKey ? 'var(--accent-soft)' : 'transparent',
                    color: selectedDate === todayKey ? 'var(--accent)' : 'var(--ink-muted)',
                  }}
                >
                  回到今天
                </button>
              </div>
            </div>

            {/* Heatmap Grid */}
            <div className="overflow-x-auto pb-1">
              <div className="inline-flex gap-1.5 min-w-max">
                {heatmapWeeks.map((week, wIdx) => (
                  <div key={wIdx} className="flex flex-col gap-1.5">
                    {week.map((cell) => {
                      const isSelected = cell.dateKey === selectedDate;
                      const isToday = cell.dateKey === todayKey;
                      return (
                        <button
                          key={cell.dateKey}
                          type="button"
                          disabled={cell.future}
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedDate(cell.dateKey);
                          }}
                          title={
                            cell.future
                              ? cell.dateKey
                              : `${cell.dateKey} · 阅读 ${formatDuration(cell.readSec)} · 力扣 ${cell.lcCount} 次提交`
                          }
                          className="w-3.5 h-3.5 rounded-[3px] transition-transform hover:scale-125 cursor-pointer disabled:opacity-20 disabled:cursor-default"
                          style={{
                            backgroundColor: getHeatColor(cell.level, theme),
                            outline: isSelected
                              ? '2px solid var(--accent)'
                              : isToday
                                ? '1px solid var(--ink-subtle)'
                                : 'none',
                            outlineOffset: '1px',
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
              <span>已选中：{selectedDate}{selectedDate === todayKey ? '（今天）' : ''}</span>
              <div className="flex items-center gap-1">
                <span>少</span>
                {[0, 1, 2, 3, 4].map((lv) => (
                  <span
                    key={lv}
                    className="w-3 h-3 rounded-[2px] inline-block"
                    style={{ backgroundColor: getHeatColor(lv, theme) }}
                  />
                ))}
                <span>多</span>
              </div>
            </div>
          </div>

          {/* Selected Date Details OR Search Results */}
          <div
            className="p-4 rounded-2xl border space-y-3"
            style={{ backgroundColor: 'var(--sheet)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border)' }}>
              <div>
                <h2 className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                  {searchResults !== null
                    ? `搜索结果：「${searchQuery}」（共 ${searchResults.length} 条）`
                    : `${selectedDate}${selectedDate === todayKey ? ' · 今日刷题与阅读记录' : ' · 当日刷题与阅读记录'}`}
                </h2>
                {searchResults === null && (
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--ink-subtle)' }}>
                    阅读时长：<strong>{formatDuration(selectedReadSec)}</strong> · 力扣提交：<strong>{selectedLcCount}</strong> 次 · 已记录题目：<strong>{selectedDaySubs.length}</strong> 道
                  </div>
                )}
              </div>

              {/* Actions: Go to LeetCode + Manual quick add for selected day */}
              {searchResults === null && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenProblem(
                        siteInput === 'cn'
                          ? 'https://leetcode.cn/problemset/'
                          : 'https://leetcode.com/problemset/'
                      )
                    }
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold text-white cursor-pointer flex items-center gap-1 hover:opacity-90"
                    style={{ backgroundColor: '#10b981' }}
                    title={`在浏览器中打开 ${siteInput === 'cn' ? '力扣中国题库' : 'LeetCode 题库'}`}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>去力扣刷题</span>
                    <ExternalLink className="w-3 h-3 opacity-85" />
                  </button>

                  <form onSubmit={handleAddManual} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={manualTitle}
                      onChange={(e) => setManualTitle(e.target.value)}
                      placeholder="手动补录题号/题名（如 146. LRU 缓存）"
                      className="w-56 px-2.5 py-1 rounded-lg border text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--paper)',
                        borderColor: 'var(--border)',
                        color: 'var(--ink)',
                      }}
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer flex items-center gap-1"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent-border)',
                        color: 'var(--accent)',
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>记录</span>
                    </button>
                  </form>
                </div>
              )}
            </div>

            {(() => {
              const list = searchResults !== null ? searchResults : selectedDaySubs;
              if (list.length === 0) {
                return (
                  <div className="py-8 text-center text-xs" style={{ color: 'var(--ink-subtle)' }}>
                    {searchResults !== null
                      ? '没有匹配的刷题记录。'
                      : selectedLcCount > 0
                        ? `力扣热力图显示该日有 ${selectedLcCount} 次提交，但超出了力扣公开接口返回的近期 AC 明细范围；你可以在上方手动补录题目名称。`
                        : '这一天还没有力扣通过记录。绑定力扣用户名并同步，或在右上角手动记录一题吧。'}
                  </div>
                );
              }
              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {list.map((sub) => (
                    <div
                      key={sub.id}
                      className="p-2.5 rounded-xl border flex items-center justify-between gap-2"
                      style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate" style={{ color: 'var(--ink)' }}>
                            {sub.title}
                          </div>
                          <div className="text-[10.5px] font-mono-code" style={{ color: 'var(--ink-subtle)' }}>
                            {sub.dateKey} {sub.timestamp ? formatClockTime(sub.timestamp) : ''}
                            {sub.manual ? ' · 手动记录' : ' · 力扣 AC'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {sub.url && (
                          <button
                            type="button"
                            onClick={() => handleOpenProblem(sub.url)}
                            className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
                            style={{ color: 'var(--accent)' }}
                            title="在浏览器打开力扣原题"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {sub.manual && (
                          <button
                            type="button"
                            onClick={() => handleDeleteManual(sub.id)}
                            className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer text-rose-500"
                            title="删除此手动记录"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ActivityView;
