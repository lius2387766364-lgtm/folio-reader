import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  FolderOpen,
  FilePlus2,
  PanelLeft,
  PanelRight,
  Search,
  Sparkles,
  Sun,
  Moon,
  Coffee,
  Settings,
  X,
  Plus,
  Minus,
  Type,
  FolderSearch,
  Network,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { DeepWikiView } from './components/DeepWikiView';
import { MarkdownViewer } from './components/MarkdownViewer';
import { PdfViewer } from './components/PdfViewer';
import {
  CodeTextViewer,
  CsvViewer,
  DocxViewer,
  HtmlViewer,
  IpynbViewer,
} from './components/RichDocViewers';
import { GeminiContextMenu } from './components/GeminiContextMenu';
import { GeminiDrawer } from './components/GeminiDrawer';
import { SettingsModal } from './components/SettingsModal';
import { CommandPalette } from './components/CommandPalette';
import { StudioRail, type StudioMode } from './components/StudioRail';
import { StudyBoardView } from './components/StudyBoardView';
import { ShapeGrid } from './components/ShapeGrid';
import { GlassIcons } from './components/GlassIcons';
import { GlassSurface } from './components/GlassSurface';
import { TextCursor } from './components/TextCursor';
import { Galaxy } from './components/Galaxy';
import {
  countTextStats,
  extractMarkdownToc,
  formatBytes,
  getDocKind,
  getFormatBadge,
  getSelectionContext,
} from './utils/formats';
import { buildFollowUpPrompt, buildInitialPrompt, getActionLabel } from './utils/prompts';
import { createWelcomeDocument, WELCOME_DOC_PATH } from './utils/welcomeDoc';
import type {
  AiActionType,
  AiSession,
  AiStatus,
  AppSettings,
  ContextMenuState,
  FileEntry,
  FolioStore,
  LoadedDocument,
  NoteItem,
  ReadingTheme,
  SelectionSnapshot,
  TocItem,
} from './types';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'paper',
  fontFamily: 'serif',
  fontSize: 16,
  lineWidth: 780,
  aiProvider: 'agy',
  agyModel: 'gemini-4-hydrogen-low',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  deepseekApiKey: '',
  deepseekModel: 'deepseek-flash',
  targetLang: 'zh-CN',
};

const EMPTY_STORE: FolioStore = {
  recentFiles: [],
  pinnedFolders: [],
  notes: {},
  progress: {},
  settings: DEFAULT_SETTINGS,
};

const WELCOME_DISMISSED_KEY = 'folio:welcome-dismissed';

function isWelcomeDismissed(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function makeId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [store, setStore] = useState<FolioStore>(EMPTY_STORE);
  const [storeLoaded, setStoreLoaded] = useState(false);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);

  const [tabs, setTabs] = useState<LoadedDocument[]>(() =>
    isWelcomeDismissed() ? [] : [createWelcomeDocument()]
  );
  const [activePath, setActivePath] = useState<string | null>(() =>
    isWelcomeDismissed() ? null : WELCOME_DOC_PATH
  );
  const [appMode, setAppMode] = useState<StudioMode>('reader');
  const [wikiReturnLabel, setWikiReturnLabel] = useState<string | null>(null);
  const [navHistory, setNavHistory] = useState<Array<{ mode: StudioMode; path: string | null }>>(() => [
    { mode: 'reader', path: isWelcomeDismissed() ? null : WELCOME_DOC_PATH },
  ]);
  const [navIndex, setNavIndex] = useState(0);
  const navSuppressRef = useRef(false);

  const [leftOpen, setLeftOpen] = useState(true);
  const [leftTab, setLeftTab] = useState<'files' | 'outline' | 'recent'>('outline');
  const [rightOpen, setRightOpen] = useState(true);
  const [rightTab, setRightTab] = useState<'chat' | 'notes'>('chat');

  const [folderPath, setFolderPath] = useState<string | null>(null);
  const [folderTree, setFolderTree] = useState<FileEntry[]>([]);
  const [toc, setToc] = useState<TocItem[]>([]);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCount, setSearchCount] = useState(0);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [floatingPill, setFloatingPill] = useState<{ x: number; y: number; selection: SelectionSnapshot } | null>(null);

  const [session, setSession] = useState<AiSession | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [savedTurnIds, setSavedTurnIds] = useState<Set<string>>(new Set());

  const [pdfPageInfo, setPdfPageInfo] = useState<{ page: number; total: number } | null>(null);
  const [pdfJump, setPdfJump] = useState<{ page: number; nonce: number } | null>(null);
  const [codeJump, setCodeJump] = useState<{ path: string; line: number; nonce: number } | null>(null);
  const [readProgress, setReadProgress] = useState(0);

  const [toast, setToast] = useState<string | null>(null);

  const activeRequestIdRef = useRef<string | null>(null);
  const activeAssistantTurnIdRef = useRef<string | null>(null);
  const readerScrollRef = useRef<HTMLDivElement | null>(null);
  const docContentRef = useRef<HTMLDivElement | null>(null);
  const pdfPageGetterRef = useRef<(node: Node | null) => number | undefined>(() => undefined);
  const saveTimerRef = useRef<number | null>(null);
  const scrollSaveTimerRef = useRef<number | null>(null);
  const lastProgressRef = useRef<number>(0);
  const dragDepthRef = useRef<number>(0);
  const studyRepoMapRef = useRef<Map<string, string>>(new Map());
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const settings = store.settings;
  const activeDoc = useMemo(() => tabs.find((t) => t.path === activePath) || null, [tabs, activePath]);
  const activeKind = useMemo(
    () => (activeDoc ? getDocKind(activeDoc.ext, activeDoc.name) : null),
    [activeDoc]
  );
  const docNotes = useMemo(
    () => (activeDoc ? store.notes[activeDoc.path] || [] : []),
    [activeDoc, store.notes]
  );
  const stats = useMemo(
    () => (activeDoc && !activeDoc.isBinary ? countTextStats(activeDoc.text || '') : null),
    [activeDoc]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }, []);

  // Apply reading theme attribute to root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  // Initial load from Electron store + AI status
  useEffect(() => {
    if (!window.folio) {
      setStoreLoaded(true);
      return;
    }
    window.folio.storeLoad().then((loaded) => {
      setStore(loaded);
      setStoreLoaded(true);
      if (loaded.pinnedFolders?.length) {
        const latest = loaded.pinnedFolders[0];
        setFolderPath(latest);
        window.folio.readDirTree(latest).then(setFolderTree).catch(() => {});
      }
    }).catch(() => setStoreLoaded(true));
    window.folio.aiStatus().then(setAiStatus).catch(() => {});
  }, []);

  // Debounced persist store
  useEffect(() => {
    if (!storeLoaded || !window.folio) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      window.folio.storeSave(store).catch(() => {});
    }, 300);
  }, [store, storeLoaded]);

  // Subscribe to AI streaming events
  useEffect(() => {
    if (!window.folio) return;
    const unsubChunk = window.folio.onAiChunk(({ requestId, delta }) => {
      if (requestId !== activeRequestIdRef.current) return;
      const turnId = activeAssistantTurnIdRef.current;
      setSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          turns: prev.turns.map((t) =>
            t.id === turnId ? { ...t, content: t.content + delta } : t
          ),
        };
      });
    });
    const unsubDone = window.folio.onAiDone(({ requestId }) => {
      if (requestId !== activeRequestIdRef.current) return;
      activeRequestIdRef.current = null;
      setIsStreaming(false);
    });
    const unsubErr = window.folio.onAiError(({ requestId, error }) => {
      if (requestId !== activeRequestIdRef.current) return;
      activeRequestIdRef.current = null;
      setIsStreaming(false);
      setAiError(error);
    });
    return () => {
      unsubChunk();
      unsubDone();
      unsubErr();
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setStore((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const pushNavEntry = useCallback((mode: StudioMode, path: string | null) => {
    if (navSuppressRef.current) {
      navSuppressRef.current = false;
      return;
    }
    setNavHistory((prev) => {
      const sliced = prev.slice(0, navIndex + 1);
      const last = sliced[sliced.length - 1];
      if (last && last.mode === mode && last.path === path) return sliced;
      const next = [...sliced, { mode, path }].slice(-40);
      setNavIndex(next.length - 1);
      return next;
    });
  }, [navIndex]);

  const canGoBack = navIndex > 0;
  const canGoForward = navIndex < navHistory.length - 1;

  const navigateHistory = useCallback((delta: -1 | 1) => {
    const nextIdx = navIndex + delta;
    if (nextIdx < 0 || nextIdx >= navHistory.length) return;
    const entry = navHistory[nextIdx];
    navSuppressRef.current = true;
    setNavIndex(nextIdx);
    setAppMode(entry.mode);
    if (entry.mode === 'reader' && entry.path) {
      setActivePath(entry.path);
    }
    if (entry.mode === 'wiki') {
      setWikiReturnLabel(null);
    }
  }, [navHistory, navIndex]);

  const openFileByPath = useCallback(async (filePath: string, jumpLine?: number, fromWikiLabel?: string) => {
    if (!window.folio) return;
    try {
      const existing = tabs.find((t) => t.path === filePath);
      if (fromWikiLabel) {
        setWikiReturnLabel(fromWikiLabel);
        pushNavEntry('wiki', null);
      } else {
        setWikiReturnLabel(null);
      }
      if (existing) {
        setActivePath(existing.path);
        setAppMode('reader');
        pushNavEntry('reader', existing.path);
        if (jumpLine) setCodeJump({ path: existing.path, line: jumpLine, nonce: Date.now() });
        return;
      }
      const doc = await window.folio.readFile(filePath);
      setTabs((prev) => {
        if (prev.some((p) => p.path === doc.path)) return prev;
        return [...prev, doc];
      });
      setActivePath(doc.path);
      setAppMode('reader');
      pushNavEntry('reader', doc.path);
      setPdfPageInfo(null);
      setReadProgress(0);
      if (jumpLine) {
        setCodeJump({ path: doc.path, line: jumpLine, nonce: Date.now() });
      }

      setStore((prev) => {
        const filtered = prev.recentFiles.filter((r) => r.path !== doc.path);
        return {
          ...prev,
          recentFiles: [
            { path: doc.path, name: doc.name, ext: doc.ext, size: doc.size, lastOpened: Date.now() },
            ...filtered,
          ].slice(0, 30),
        };
      });
    } catch (err) {
      showToast(`打开失败：${err instanceof Error ? err.message : String(err)}`);
    }
  }, [tabs, showToast, pushNavEntry]);

  // Listen to OS "Open with Folio" / second instance file args
  useEffect(() => {
    if (!window.folio) return;
    return window.folio.onOpenFile((filePath) => {
      openFileByPath(filePath);
    });
  }, [openFileByPath]);

  const handleOpenFilesDialog = useCallback(async () => {
    if (!window.folio) return;
    const paths = await window.folio.openFilesDialog();
    for (const p of paths) {
      await openFileByPath(p);
    }
  }, [openFileByPath]);

  const handleOpenFolderDialog = useCallback(async () => {
    if (!window.folio) return;
    const dir = await window.folio.openFolderDialog();
    if (!dir) return;
    setFolderPath(dir);
    setLeftOpen(true);
    setLeftTab('files');
    const tree = await window.folio.readDirTree(dir);
    setFolderTree(tree);
    setStore((prev) => ({
      ...prev,
      pinnedFolders: [dir, ...prev.pinnedFolders.filter((f) => f !== dir)].slice(0, 8),
    }));
  }, []);

  const handleOpenWelcome = useCallback(() => {
    setTabs((prev) => (prev.some((t) => t.path === WELCOME_DOC_PATH) ? prev : [createWelcomeDocument(), ...prev]));
    setActivePath(WELCOME_DOC_PATH);
    setAppMode('reader');
  }, []);

  const handleCloseTab = (pathToClose: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (pathToClose === WELCOME_DOC_PATH) {
      try {
        window.localStorage.setItem(WELCOME_DISMISSED_KEY, '1');
      } catch {}
    }
    const idx = tabs.findIndex((t) => t.path === pathToClose);
    const next = tabs.filter((t) => t.path !== pathToClose);
    setTabs(next);
    if (activePath === pathToClose) {
      const replacement = next[Math.max(0, idx - 1)] || null;
      setActivePath(replacement ? replacement.path : null);
    }
  };

  // Extract Markdown TOC on document change
  useEffect(() => {
    if (!activeDoc) {
      setToc([]);
      return;
    }
    if (activeKind === 'markdown' && activeDoc.text) {
      setToc(extractMarkdownToc(activeDoc.text));
    } else if (activeKind === 'pdf' || activeKind === 'docx') {
      setToc([]);
    } else {
      setToc([]);
    }
  }, [activeDoc?.path, activeKind]);

  // Restore scroll position for text documents
  useEffect(() => {
    if (!activeDoc || activeKind === 'pdf') return;
    const saved = store.progress[activeDoc.path]?.scrollTop;
    const el = readerScrollRef.current;
    if (el) {
      el.scrollTop = saved || 0;
    }
  }, [activeDoc?.path]);

  // Scroll tracking for progress bar & debounced persistence (zero scroll-time full-tree rerenders)
  const handleReaderScroll = useCallback(() => {
    const el = readerScrollRef.current;
    if (!el || !activeDoc) return;
    const max = el.scrollHeight - el.clientHeight;
    const pct = max > 0 ? Math.min(100, Math.round((el.scrollTop / max) * 100)) : 100;
    if (pct !== lastProgressRef.current) {
      lastProgressRef.current = pct;
      setReadProgress(pct);
    }
    const scrollTop = el.scrollTop;
    const docPath = activeDoc.path;
    if (scrollSaveTimerRef.current) window.clearTimeout(scrollSaveTimerRef.current);
    scrollSaveTimerRef.current = window.setTimeout(() => {
      setStore((prev) => ({
        ...prev,
        progress: {
          ...prev.progress,
          [docPath]: { ...prev.progress[docPath], scrollTop, updatedAt: Date.now() },
        },
      }));
    }, 400);
  }, [activeDoc]);

  // AI streaming invocation
  const triggerAiStream = useCallback(async (prompt: string, turnId: string) => {
    if (!window.folio) {
      setAiError('当前未运行在 Electron 桌面环境中，无法调用本机 agy。');
      return;
    }
    if (activeRequestIdRef.current) {
      await window.folio.aiCancel(activeRequestIdRef.current);
    }
    const requestId = makeId('req');
    activeRequestIdRef.current = requestId;
    activeAssistantTurnIdRef.current = turnId;
    setAiError(null);
    setIsStreaming(true);

    const model =
      settings.aiProvider === 'agy'
        ? settings.agyModel
        : settings.aiProvider === 'deepseek-api'
          ? settings.deepseekModel || 'deepseek-flash'
          : settings.geminiModel;
    const apiKey =
      settings.aiProvider === 'deepseek-api'
        ? settings.deepseekApiKey
        : settings.geminiApiKey;
    await window.folio.aiStream({
      requestId,
      provider: settings.aiProvider,
      model,
      prompt,
      apiKey,
    });
  }, [settings]);

  const startAiOnSelection = useCallback(
    async (selection: SelectionSnapshot, action: AiActionType, customQuestion?: string) => {
      const targetPath = activeDoc?.path || 'folio://deepwiki';
      const targetName = activeDoc?.name || 'DeepWiki';
      const targetExt = activeDoc?.ext || '.md';
      setContextMenu(null);
      setFloatingPill(null);
      setRightOpen(true);
      setRightTab('chat');

      const label = getActionLabel(action);
      const userTurnId = makeId('u');
      const assistantTurnId = makeId('a');
      const displayQuestion =
        action === 'custom'
          ? customQuestion || '请解释这段内容'
          : `${label}`;

      const newSession: AiSession = {
        id: makeId('ses'),
        filePath: targetPath,
        docName: targetName,
        quote: selection.text,
        surrounding: selection.surrounding,
        page: selection.page,
        turns: [
          {
            id: userTurnId,
            role: 'user',
            content: displayQuestion,
            action,
            label,
            timestamp: Date.now(),
          },
          {
            id: assistantTurnId,
            role: 'assistant',
            content: '',
            action,
            label,
            timestamp: Date.now(),
          },
        ],
      };
      setSession(newSession);

      const prompt = buildInitialPrompt({
        action,
        selection,
        docName: targetName,
        docExt: targetExt,
        customQuestion,
      });
      await triggerAiStream(prompt, assistantTurnId);
    },
    [activeDoc, triggerAiStream]
  );

  const handleSessionQuickAction = useCallback(
    async (action: AiActionType) => {
      if (!session || isStreaming) return;
      const label = getActionLabel(action);
      const userTurnId = makeId('u');
      const assistantTurnId = makeId('a');

      setSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          turns: [
            ...prev.turns,
            { id: userTurnId, role: 'user', content: label, action, label, timestamp: Date.now() },
            { id: assistantTurnId, role: 'assistant', content: '', action, label, timestamp: Date.now() },
          ],
        };
      });

      const prompt = buildInitialPrompt({
        action,
        selection: {
          text: session.quote,
          surrounding: session.surrounding,
          page: session.page,
        },
        docName: session.docName,
        docExt: activeDoc?.ext || '',
      });
      await triggerAiStream(prompt, assistantTurnId);
    },
    [session, isStreaming, activeDoc?.ext, triggerAiStream]
  );

  const handleFollowUp = useCallback(
    async (question: string) => {
      if (!session || isStreaming) return;
      const userTurnId = makeId('u');
      const assistantTurnId = makeId('a');
      const history = session.turns.map((t) => ({ role: t.role, content: t.content }));

      setSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          turns: [
            ...prev.turns,
            { id: userTurnId, role: 'user', content: question, action: 'custom', label: '追问', timestamp: Date.now() },
            { id: assistantTurnId, role: 'assistant', content: '', action: 'custom', label: '追问', timestamp: Date.now() },
          ],
        };
      });

      const prompt = buildFollowUpPrompt({
        docName: session.docName,
        quote: session.quote,
        surrounding: session.surrounding,
        history,
        question,
      });
      await triggerAiStream(prompt, assistantTurnId);
    },
    [session, isStreaming, triggerAiStream]
  );

  const handleStopStream = useCallback(async () => {
    if (activeRequestIdRef.current && window.folio) {
      await window.folio.aiCancel(activeRequestIdRef.current);
      activeRequestIdRef.current = null;
    }
    setIsStreaming(false);
  }, []);

  const handleSaveNote = useCallback((turnId: string) => {
    if (!session) return;
    const turn = session.turns.find((t) => t.id === turnId);
    if (!turn || !turn.content) return;
    const note: NoteItem = {
      id: makeId('note'),
      filePath: session.filePath,
      quote: session.quote,
      action: turn.action || 'explain',
      label: turn.label || '解读',
      response: turn.content,
      createdAt: Date.now(),
      page: session.page,
    };
    setStore((prev) => ({
      ...prev,
      notes: {
        ...prev.notes,
        [session.filePath]: [note, ...(prev.notes[session.filePath] || [])],
      },
    }));
    setSavedTurnIds((prev) => new Set(prev).add(turnId));
    showToast('已保存到本篇批注');
  }, [session, showToast]);

  const handleDeleteNote = useCallback((noteId: string) => {
    if (!activeDoc) return;
    setStore((prev) => ({
      ...prev,
      notes: {
        ...prev.notes,
        [activeDoc.path]: (prev.notes[activeDoc.path] || []).filter((n) => n.id !== noteId),
      },
    }));
  }, [activeDoc]);

  // Right-click handler inside document reader area
  const handleReaderContextMenu = (e: React.MouseEvent) => {
    const ctx = getSelectionContext(docContentRef.current);
    if (!ctx) {
      setContextMenu(null);
      return;
    }
    e.preventDefault();
    const sel = window.getSelection();
    const page =
      activeKind === 'pdf'
        ? pdfPageGetterRef.current(sel?.anchorNode || null)
        : undefined;
    setFloatingPill(null);
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      selection: { ...ctx, page },
    });
  };

  // Subtle floating Gemini pill when user finishes selecting text
  const handleReaderMouseUp = () => {
    window.setTimeout(() => {
      const ctx = getSelectionContext(docContentRef.current);
      if (!ctx || ctx.text.length < 2) {
        setFloatingPill(null);
        return;
      }
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect.width && !rect.height) return;
      const page =
        activeKind === 'pdf'
          ? pdfPageGetterRef.current(sel.anchorNode || null)
          : undefined;
      setFloatingPill({
        x: Math.min(Math.max(16, rect.left + rect.width / 2 - 58), window.innerWidth - 150),
        y: Math.max(54, rect.top - 36),
        selection: { ...ctx, page },
      });
    }, 10);
  };

  const handleExplainCode = useCallback(
    (code: string) => {
      startAiOnSelection({ text: code, surrounding: code }, 'code');
    },
    [startAiOnSelection]
  );

  const handleBackToReader = useCallback(() => {
    setAppMode('reader');
  }, []);

  const handlePdfPageChange = useCallback(
    (page: number, total: number) => {
      setPdfPageInfo({ page, total });
      const pct = total > 0 ? Math.round((page / total) * 100) : 0;
      if (pct !== lastProgressRef.current) {
        lastProgressRef.current = pct;
        setReadProgress(pct);
      }
      if (!activeDoc) return;
      const docPath = activeDoc.path;
      if (scrollSaveTimerRef.current) window.clearTimeout(scrollSaveTimerRef.current);
      scrollSaveTimerRef.current = window.setTimeout(() => {
        setStore((prev) => ({
          ...prev,
          progress: {
            ...prev.progress,
            [docPath]: { ...prev.progress[docPath], page, updatedAt: Date.now() },
          },
        }));
      }, 400);
    },
    [activeDoc]
  );

  const handleRegisterPageGetter = useCallback(
    (fn: (node: Node | null) => number | undefined) => {
      pdfPageGetterRef.current = fn;
    },
    []
  );

  const handleOpenVirtualDoc = useCallback((doc: LoadedDocument, repoPath?: string) => {
    if (repoPath) {
      studyRepoMapRef.current.set(doc.path, repoPath);
    }
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.path === doc.path);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = doc;
        return next;
      }
      return [...prev, doc];
    });
    setActivePath(doc.path);
    setAppMode('reader');
    setReadProgress(0);
  }, []);

  const handleReaderOpenSourceRef = useCallback(
    async (relPath: string, line?: number) => {
      if (!activeDoc || !window.folio) return;
      const repoPath = studyRepoMapRef.current.get(activeDoc.path);
      if (!repoPath) return;
      const abs = await window.folio.wikiJoinPath(repoPath, relPath);
      await openFileByPath(abs, line);
    },
    [activeDoc, openFileByPath]
  );

  const handleReturnToWiki = useCallback((closeCurrentTab = false) => {
    if (closeCurrentTab && activePath) {
      const idx = tabs.findIndex((t) => t.path === activePath);
      const next = tabs.filter((t) => t.path !== activePath);
      setTabs(next);
      const replacement = next[Math.max(0, idx - 1)] || null;
      setActivePath(replacement ? replacement.path : null);
    }
    setWikiReturnLabel(null);
    setAppMode('wiki');
    pushNavEntry('wiki', null);
  }, [activePath, tabs, pushNavEntry]);

  const handleOpenWikiTab = useCallback(() => {
    setWikiReturnLabel(null);
    setAppMode('wiki');
    pushNavEntry('wiki', null);
  }, [pushNavEntry]);

  // Global keyboard shortcuts & mouse Back/Forward buttons
  useEffect(() => {
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        navigateHistory(-1);
      } else if (e.button === 4) {
        e.preventDefault();
        navigateHistory(1);
      }
    };
    window.addEventListener('mouseup', onMouseUp);
    return () => window.removeEventListener('mouseup', onMouseUp);
  }, [navigateHistory]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        navigateHistory(-1);
        return;
      }
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        navigateHistory(1);
        return;
      }
      if (mod && e.key.toLowerCase() === 'o' && e.shiftKey) {
        e.preventDefault();
        handleOpenFolderDialog();
      } else if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleOpenFilesDialog();
      } else if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (mod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 20);
      } else if (mod && e.key === '\\') {
        e.preventDefault();
        setLeftOpen((v) => !v);
      } else if (mod && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setRightOpen((v) => !v);
      } else if (mod && e.key.toLowerCase() === 'w' && e.shiftKey) {
        e.preventDefault();
        if (appMode === 'wiki') {
          setAppMode('reader');
          pushNavEntry('reader', activePath);
        } else {
          handleOpenWikiTab();
        }
      } else if (mod && e.key.toLowerCase() === 'e') {
        const ctx = getSelectionContext(docContentRef.current);
        if (ctx) {
          e.preventDefault();
          const sel = window.getSelection();
          const page =
            activeKind === 'pdf'
              ? pdfPageGetterRef.current(sel?.anchorNode || null)
              : undefined;
          startAiOnSelection({ ...ctx, page }, 'explain');
        }
      } else if (e.key === 'Escape') {
        setContextMenu(null);
        setFloatingPill(null);
        if (searchOpen) setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleOpenFilesDialog, handleOpenFolderDialog, startAiOnSelection, activeKind, searchOpen, navigateHistory, appMode, activePath, pushNavEntry, handleOpenWikiTab]);

  // In-document search helper (text / markdown / code)
  const runTextSearch = (direction: 'next' | 'prev' = 'next') => {
    const q = searchQuery.trim();
    if (!q || !docContentRef.current) {
      setSearchCount(0);
      return;
    }
    if (activeKind !== 'pdf') {
      const text = docContentRef.current.innerText || '';
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matches = text.match(new RegExp(escaped, 'gi'));
      setSearchCount(matches ? matches.length : 0);
      // Native browser find inside Electron renderer jumps & highlights smoothly!
      const win = window as unknown as {
        find?: (s: string, cs?: boolean, back?: boolean, wrap?: boolean) => boolean;
      };
      if (typeof win.find === 'function') {
        win.find(q, false, direction === 'prev', true);
      }
    }
  };

  // Drag & Drop files from OS Explorer
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (!window.folio) return;
    const files = Array.from(e.dataTransfer.files);
    for (const file of files) {
      const p = window.folio.getPathForFile(file);
      if (p) await openFileByPath(p);
    }
  };

  const handleJumpToToc = (item: TocItem) => {
    if (activeKind === 'pdf' && item.page) {
      setPdfJump({ page: item.page, nonce: Date.now() });
      return;
    }
    const target = document.getElementById(item.id);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const cycleTheme = () => {
    const order: ReadingTheme[] = ['paper', 'sepia', 'night'];
    const idx = order.indexOf(settings.theme);
    updateSettings({ theme: order[(idx + 1) % order.length] });
  };

  const providerLabel =
    settings.aiProvider === 'agy'
      ? `Antigravity · ${settings.agyModel.replace('gemini-', '').replace('-medium', '')}`
      : settings.aiProvider === 'deepseek-api'
        ? `DeepSeek · ${
            !settings.deepseekModel || settings.deepseekModel === 'deepseek-chat'
              ? 'deepseek-flash'
              : settings.deepseekModel === 'deepseek-reasoner'
                ? 'deepseek-v4-pro'
                : settings.deepseekModel
          }`
        : `Gemini API · ${settings.geminiModel}`;

  const totalNoteCount = useMemo(
    () => Object.values(store.notes || {}).reduce((acc, list) => acc + (list?.length || 0), 0),
    [store.notes]
  );

  const handleChangeStudioMode = useCallback(
    (nextMode: StudioMode) => {
      if (nextMode === 'wiki') {
        handleOpenWikiTab();
      } else {
        setWikiReturnLabel(null);
        setAppMode(nextMode);
        pushNavEntry(nextMode, activePath);
      }
    },
    [handleOpenWikiTab, pushNavEntry, activePath]
  );

  return (
    <div
      className="h-screen w-screen flex p-2 gap-2 overflow-hidden relative"
      style={{ color: 'var(--ink)', backgroundColor: settings.theme === 'night' ? '#070b14' : 'var(--paper)' }}
      onDragEnter={(e) => {
        e.preventDefault();
        dragDepthRef.current += 1;
        setIsDragging(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setIsDragging(false);
      }}
      onDrop={(e) => {
        dragDepthRef.current = 0;
        handleDrop(e);
      }}
    >
      {/* Full-window Galaxy starfield base layer */}
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <Galaxy
          density={settings.theme === 'night' ? 0.9 : 0.7}
          layers={3}
          dpr={1}
          glowIntensity={settings.theme === 'night' ? 0.34 : 0.22}
          flareIntensity={settings.theme === 'night' ? 0.9 : 0.5}
          starSpeed={0.4}
          speed={0.8}
          rotationSpeed={0.04}
          hueShift={215}
          saturation={settings.theme === 'night' ? 0.25 : 0.15}
          twinkleIntensity={0.35}
          opacity={settings.theme === 'night' ? 0.95 : 0.4}
          lightMode={settings.theme !== 'night'}
          transparent
          mouseInteraction
          mouseRepulsion
          clickWarp
          intro
        />
      </div>

      {/* MarginNote-style Left Vertical Studio Rail */}
      <div className="relative z-10 h-full shrink-0">
      <StudioRail
        mode={appMode}
        onChangeMode={handleChangeStudioMode}
        noteCount={totalNoteCount}
        theme={settings.theme}
        onCycleTheme={cycleTheme}
        onOpenFiles={handleOpenFilesDialog}
        onOpenFolder={handleOpenFolderDialog}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      </div>

      {/* Right Floating Workspace Column */}
      <div className="relative z-10 flex-1 min-w-0 h-full flex flex-col gap-2 overflow-hidden">
      {/* Compact Floating Tab Bar */}
      <GlassSurface
        width="100%"
        height={44}
        borderRadius={14}
        refraction={false}
        backgroundOpacity={0.2}
        className="shrink-0 glass-surface--bar"
      >
      <header
        className="w-full h-full px-2.5 flex items-center gap-2 select-none relative"
      >
        {/* Subtle reading progress hairline */}
        {appMode === 'reader' && activeDoc && (
          <div
            className="absolute bottom-0 left-0 h-[2px] pointer-events-none transition-[width] duration-150"
            style={{
              width: `${readProgress}%`,
              backgroundColor: 'var(--accent)',
              opacity: 0.78,
            }}
          />
        )}
        {/* Left panel & Back/Forward controls */}
        <div className="flex items-center gap-1 shrink-0">
          {appMode !== 'board' && (
            <button
              type="button"
              onClick={() => setLeftOpen((v) => !v)}
              className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5"
              style={{ color: leftOpen ? 'var(--accent)' : 'var(--ink-muted)' }}
              title="切换左侧栏 (Ctrl+\)"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          )}

          {/* Browser-like Back / Forward */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={!canGoBack}
              onClick={() => navigateHistory(-1)}
              className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5 disabled:opacity-30 disabled:cursor-default"
              style={{ color: 'var(--ink-muted)' }}
              title="后退 (Alt+← / 鼠标侧键)"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canGoForward}
              onClick={() => navigateHistory(1)}
              className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5 disabled:opacity-30 disabled:cursor-default"
              style={{ color: 'var(--ink-muted)' }}
              title="前进 (Alt+→)"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <span className="h-4 w-px mx-1" style={{ backgroundColor: 'var(--border)' }} />
        </div>

        {/* Open Document Tabs */}
        <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto px-2 no-scrollbar">
          {tabs.map((tab) => {
            const active = appMode === 'reader' && tab.path === activePath;
            return (
              <button
                key={tab.path}
                type="button"
                onClick={() => {
                  setWikiReturnLabel(null);
                  setActivePath(tab.path);
                  setAppMode('reader');
                  pushNavEntry('reader', tab.path);
                }}
                className="group max-w-[200px] shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs cursor-pointer transition-colors border"
                style={{
                  backgroundColor: active ? 'var(--sheet)' : 'transparent',
                  borderColor: active ? 'var(--border-strong)' : 'transparent',
                  color: active ? 'var(--ink)' : 'var(--ink-muted)',
                  fontWeight: active ? 600 : 400,
                }}
                title={tab.path}
              >
                <span
                  className="text-[9px] font-mono-code px-1 rounded shrink-0"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--chrome-hover)',
                    color: active ? 'var(--accent)' : 'var(--ink-subtle)',
                  }}
                >
                  {getFormatBadge(tab.ext, tab.name)}
                </span>
                <span className="truncate">{tab.name}</span>
                <span
                  onClick={(e) => handleCloseTab(tab.path, e)}
                  className="opacity-40 group-hover:opacity-100 hover:text-red-500 rounded p-0.5 shrink-0"
                >
                  <X className="w-3 h-3" />
                </span>
              </button>
            );
          })}
        </div>

        {/* Right tools */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] cursor-pointer hover:border-blue-400 transition-colors"
            style={{
              backgroundColor: 'var(--paper)',
              borderColor: 'var(--border)',
              color: 'var(--ink-subtle)',
            }}
            title="全局命令面板 (Ctrl+K)"
          >
            <Search className="w-3 h-3" />
            <span className="font-mono-code">Ctrl+K</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => !v);
              setTimeout(() => searchInputRef.current?.focus(), 20);
            }}
            className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5"
            style={{ color: searchOpen ? 'var(--accent)' : 'var(--ink-muted)' }}
            title="文档内查找 (Ctrl+F)"
          >
            <Search className="w-4 h-4" />
          </button>

          {activeKind !== 'pdf' && (
            <div className="hidden md:flex items-center gap-0.5 px-1 rounded-lg border" style={{ borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={() => updateSettings({ fontSize: Math.max(13, settings.fontSize - 1) })}
                className="p-1 rounded hover:bg-black/5 cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
                title="减小字号"
              >
                <Minus className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ fontFamily: settings.fontFamily === 'serif' ? 'sans' : 'serif' })}
                className="px-1.5 py-0.5 rounded hover:bg-black/5 cursor-pointer text-[11px] font-medium flex items-center gap-0.5"
                style={{ color: 'var(--ink)' }}
                title="切换衬线 / 无衬线字体"
              >
                <Type className="w-3 h-3" />
                <span>{settings.fontSize}</span>
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ fontSize: Math.min(22, settings.fontSize + 1) })}
                className="p-1 rounded hover:bg-black/5 cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
                title="增大字号"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={cycleTheme}
            className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5"
            style={{ color: 'var(--ink-muted)' }}
            title={`切换阅读主题（当前：${settings.theme === 'paper' ? '纸感白' : settings.theme === 'sepia' ? '护眼宣纸' : '夜墨深蓝'}）`}
          >
            {settings.theme === 'paper' ? (
              <Sun className="w-4 h-4" />
            ) : settings.theme === 'sepia' ? (
              <Coffee className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5"
            style={{ color: 'var(--ink-muted)' }}
            title="设置（Gemini 引擎 / 外观）"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: rightOpen ? 'var(--accent-soft)' : 'transparent',
              color: rightOpen ? 'var(--accent)' : 'var(--ink-muted)',
            }}
            title="切换 Gemini 解读与批注栏 (Ctrl+J)"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <PanelRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>
      </GlassSurface>

      {/* Floating Main 3-Pane Workspace */}
      <div className="flex-1 flex gap-2 min-h-0 overflow-hidden relative">
        {appMode === 'reader' && (
          <Sidebar
            open={leftOpen}
            tab={leftTab}
            onTabChange={setLeftTab}
            folderPath={folderPath}
            folderTree={folderTree}
            onOpenFolder={handleOpenFolderDialog}
            onOpenFiles={handleOpenFilesDialog}
            onSelectFile={openFileByPath}
            onOpenWelcome={handleOpenWelcome}
            activeFilePath={activePath}
            toc={toc}
            onJumpToToc={handleJumpToToc}
            recentFiles={store.recentFiles}
            onRemoveRecent={(p) =>
              setStore((prev) => ({
                ...prev,
                recentFiles: prev.recentFiles.filter((r) => r.path !== p),
              }))
            }
            onRevealFile={(p) => window.folio?.revealInExplorer(p)}
          />
        )}

        {/* Floating Center Reading / Wiki / Study Board Canvas */}
        <main
          className="flex-1 min-w-0 h-full folio-floating-panel flex flex-col relative"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--sheet) 42%, transparent)',
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
          }}
        >
          {/* Contextual Return Banner when jumped from DeepWiki to a source file */}
          {appMode === 'reader' && wikiReturnLabel && activeDoc && (
            <div
              className="shrink-0 px-4 py-1.5 border-b flex items-center justify-between gap-3 text-xs select-none"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent)',
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => handleReturnToWiki(false)}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold text-white cursor-pointer hover:opacity-90"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>返回 DeepWiki</span>
                </button>
                <span className="truncate opacity-85" style={{ color: 'var(--ink-muted)' }}>
                  来自「{wikiReturnLabel}」 · 正在查看 <code className="font-mono-code font-medium" style={{ color: 'var(--ink)' }}>{activeDoc.name}</code>
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleReturnToWiki(true)}
                className="shrink-0 px-2 py-0.5 rounded border text-[11px] cursor-pointer hover:bg-white/60"
                style={{ borderColor: 'var(--accent-border)', color: 'var(--accent)' }}
              >
                关闭此标签页并返回
              </button>
            </div>
          )}

          {/* In-document Search Bar */}
          {searchOpen && (
            <div
              className="shrink-0 px-4 py-2 border-b flex items-center gap-2 text-xs animate-folio-in"
              style={{ backgroundColor: 'var(--sheet)', borderColor: 'var(--border)' }}
            >
              <Search className="w-3.5 h-3.5" style={{ color: 'var(--ink-subtle)' }} />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') runTextSearch(e.shiftKey ? 'prev' : 'next');
                  if (e.key === 'Escape') setSearchOpen(false);
                }}
                placeholder="在当前文档中查找… (Enter 下一个 / Shift+Enter 上一个)"
                className="flex-1 bg-transparent outline-none"
                style={{ color: 'var(--ink)' }}
              />
              {searchQuery && activeKind !== 'pdf' && searchCount > 0 && (
                <span className="font-mono-code text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
                  {searchCount} 处
                </span>
              )}
              <button
                type="button"
                onClick={() => runTextSearch('prev')}
                className="px-2 py-0.5 rounded border cursor-pointer hover:bg-black/5"
                style={{ borderColor: 'var(--border)' }}
              >
                上一个
              </button>
              <button
                type="button"
                onClick={() => runTextSearch('next')}
                className="px-2 py-0.5 rounded border cursor-pointer hover:bg-black/5"
                style={{ borderColor: 'var(--border)' }}
              >
                下一个
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchOpen(false);
                }}
                className="p-1 rounded hover:bg-black/5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Document Canvas */}
          <div
            ref={docContentRef}
            className="flex-1 min-h-0 overflow-hidden"
            onContextMenu={handleReaderContextMenu}
            onMouseUp={handleReaderMouseUp}
          >
            {/* Keep DeepWiki mounted so switching to a source tab preserves active Wiki & ongoing stream */}
            <div className={appMode === 'wiki' ? 'h-full w-full' : 'hidden'}>
              <DeepWikiView
                leftOpen={leftOpen}
                settings={settings}
                onOpenSourceFile={openFileByPath}
                onOpenVirtualDoc={handleOpenVirtualDoc}
                onExplainCode={handleExplainCode}
                onToast={showToast}
                onBackToReader={handleBackToReader}
              />
            </div>
            {appMode === 'board' && (
              <StudyBoardView
                theme={settings.theme}
                notesMap={store.notes}
                activeDocPath={activePath}
                activeDocName={activeDoc?.name}
                onJumpToSource={(filePath, page) => {
                  if (filePath === WELCOME_DOC_PATH) return;
                  if (filePath.startsWith('folio://')) {
                    setAppMode(filePath.startsWith('folio://study/') ? 'wiki' : 'reader');
                    if (tabs.some((t) => t.path === filePath)) setActivePath(filePath);
                  } else {
                    openFileByPath(filePath);
                    if (page) setPdfJump({ page, nonce: Date.now() });
                  }
                }}
                onDeleteNote={(filePath, noteId) => {
                  setStore((prev) => ({
                    ...prev,
                    notes: {
                      ...prev.notes,
                      [filePath]: (prev.notes[filePath] || []).filter((n) => n.id !== noteId),
                    },
                  }));
                }}
                onBackToReader={handleBackToReader}
              />
            )}
            {appMode === 'reader' && (!activeDoc ? (
              /* Interactive ShapeGrid Empty Desk */
              <div className="h-full flex flex-col items-center justify-center p-8 text-center relative overflow-hidden isolate" style={{ backgroundColor: 'var(--sheet)' }}>
                <div className="absolute inset-0 pointer-events-none z-0" aria-hidden="true">
                  <ShapeGrid
                    shape="square"
                    direction="diagonal"
                    lineColor={
                      settings.theme === 'night'
                        ? 'rgba(148, 163, 184, 0.14)'
                        : settings.theme === 'sepia'
                          ? 'rgba(44, 36, 25, 0.09)'
                          : 'rgba(15, 23, 42, 0.08)'
                    }
                    hoverColor={settings.theme === 'night' ? '#60a5fa' : '#2563eb'}
                    hoverFillColor={settings.theme === 'night' ? '#3b82f6' : '#3b82f6'}
                    fillOpacity={settings.theme === 'night' ? 0.18 : 0.12}
                    cellSize={40}
                    speed={0.45}
                    tiltX={0}
                    tiltY={0}
                    rainbow={false}
                    twinkle={0.25}
                    glow={settings.theme === 'night' ? 0.4 : 0.25}
                    fade={1}
                    clickCascade
                    intro
                  />
                </div>

                <div className="relative z-10 flex flex-col items-center">
                  <div className="mb-6">
                    <GlassIcons
                      items={[
                        {
                          id: 'hero-book',
                          icon: <BookOpen />,
                          color: 'blue',
                          label: 'Folio 墨阅',
                          onClick: handleOpenWelcome,
                        },
                      ]}
                      size={74}
                      gap={0}
                      columns={1}
                      roundness={0.6}
                      refraction={0.85}
                      bevel={0.65}
                      frost={0.2}
                      shine={0.9}
                      plate="tilt"
                      tilt={26}
                      hover="press"
                      labels="none"
                      intro
                      theme={settings.theme === 'night' ? 'dark' : 'light'}
                    />
                  </div>
                  <h1 className="text-xl font-bold tracking-tight mb-2" style={{ color: 'var(--ink)' }}>
                    Folio 墨阅
                  </h1>
                  <p className="text-sm max-w-md mb-8 leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                    把任意 <strong>Markdown、PDF、DOCX、Notebook、CSV 或代码文件</strong> 拖入窗口，或点击下方打开。选中任意文字并右键即可调用 Gemini 解读。
                  </p>
                  <GlassIcons
                    items={[
                      {
                        id: 'open-local',
                        icon: <FilePlus2 />,
                        color: 'blue',
                        label: '打开本地文件',
                        onClick: handleOpenFilesDialog,
                      },
                      {
                        id: 'open-dir',
                        icon: <FolderSearch />,
                        color: 'purple',
                        label: '打开文档文件夹',
                        onClick: handleOpenFolderDialog,
                      },
                      {
                        id: 'open-demo',
                        icon: <BookOpen />,
                        color: 'teal',
                        label: '体验示例文档',
                        onClick: handleOpenWelcome,
                      },
                    ]}
                    size={64}
                    gap={56}
                    columns={3}
                    roundness={0.6}
                    refraction={0.8}
                    bevel={0.6}
                    frost={0.2}
                    shine={0.85}
                    plate="tilt"
                    tilt={28}
                    hover="press"
                    labels="always"
                    intro
                    theme={settings.theme === 'night' ? 'dark' : 'light'}
                  />
                </div>
              </div>
            ) : activeKind === 'pdf' && activeDoc.data ? (
              <PdfViewer
                data={activeDoc.data}
                filePath={activeDoc.path}
                searchQuery={searchQuery}
                initialPage={store.progress[activeDoc.path]?.page || 1}
                jumpRequest={pdfJump}
                onPageChange={handlePdfPageChange}
                onOutlineExtracted={setToc}
                onRegisterPageGetter={handleRegisterPageGetter}
              />
            ) : (
              <div
                ref={readerScrollRef}
                onScroll={handleReaderScroll}
                className="h-full overflow-y-auto px-6 py-8"
              >
                <article
                  className={`mx-auto rounded-2xl border px-8 sm:px-12 py-10 transition-colors ${
                    settings.fontFamily === 'serif' ? 'font-prose-serif' : 'font-prose-sans'
                  }`}
                  style={{
                    maxWidth:
                      activeKind === 'csv' || activeKind === 'code'
                        ? Math.max(settings.lineWidth, 980)
                        : settings.lineWidth,
                    fontSize: `${settings.fontSize}px`,
                    backgroundColor: 'color-mix(in srgb, var(--sheet) 88%, transparent)',
                    borderColor: 'color-mix(in srgb, var(--border) 80%, transparent)',
                    boxShadow: 'var(--shadow-sheet)',
                  }}
                >
                  {activeKind === 'markdown' && (
                    <MarkdownViewer
                      content={activeDoc.text || ''}
                      theme={settings.theme}
                      onExplainCode={handleExplainCode}
                      onOpenSourceRef={handleReaderOpenSourceRef}
                    />
                  )}
                  {activeKind === 'docx' && activeDoc.data && (
                    <DocxViewer data={activeDoc.data} onOutlineExtracted={setToc} />
                  )}
                  {activeKind === 'html' && <HtmlViewer text={activeDoc.text || ''} />}
                  {activeKind === 'csv' && (
                    <CsvViewer
                      text={activeDoc.text || ''}
                      delimiter={activeDoc.ext.toLowerCase() === '.tsv' ? '\t' : ','}
                    />
                  )}
                  {activeKind === 'ipynb' && (
                    <IpynbViewer
                      text={activeDoc.text || ''}
                      theme={settings.theme}
                      onExplainCode={handleExplainCode}
                    />
                  )}
                  {(activeKind === 'code' || activeKind === 'text') && (
                    <CodeTextViewer
                      text={activeDoc.text || ''}
                      ext={activeDoc.ext}
                      fileName={activeDoc.name}
                      isCode={activeKind === 'code'}
                      highlightLine={codeJump && codeJump.path === activeDoc.path ? codeJump : null}
                    />
                  )}
                </article>
              </div>
            ))}
          </div>
        </main>

        {appMode !== 'board' && (
          <GeminiDrawer
            theme={settings.theme}
            open={rightOpen}
            tab={rightTab}
            onTabChange={setRightTab}
            onClose={() => setRightOpen(false)}
            session={session}
            isStreaming={isStreaming}
            error={aiError}
            providerLabel={providerLabel}
            aiProvider={settings.aiProvider}
            agyModel={settings.agyModel}
            onChangeAgyModel={(model) => updateSettings({ agyModel: model })}
            docNotes={docNotes}
            onQuickAction={handleSessionQuickAction}
            onFollowUp={handleFollowUp}
            onStop={handleStopStream}
            onSaveNote={handleSaveNote}
            savedTurnIds={savedTurnIds}
            onDeleteNote={handleDeleteNote}
            onJumpToPage={(page) => setPdfJump({ page, nonce: Date.now() })}
            docName={activeDoc?.name}
          />
        )}
      </div>

      {/* Bottom Floating Status Pill Rail */}
      <GlassSurface
        width="100%"
        height={30}
        borderRadius={12}
        refraction={false}
        backgroundOpacity={0.2}
        className="shrink-0 glass-surface--bar"
      >
      <footer
        className="w-full h-full px-3.5 flex items-center justify-between text-[11px] font-mono-code select-none"
        style={{ color: 'var(--ink-subtle)' }}
      >
        <div className="flex items-center gap-3 min-w-0 truncate">
          {activeDoc ? (
            <>
              <span className="font-semibold" style={{ color: 'var(--ink-muted)' }}>
                {getFormatBadge(activeDoc.ext, activeDoc.name)}
              </span>
              {activeKind === 'pdf' && pdfPageInfo ? (
                <span>第 {pdfPageInfo.page} / {pdfPageInfo.total} 页</span>
              ) : stats ? (
                <span>{stats.words.toLocaleString()} 词 · {stats.lines.toLocaleString()} 行</span>
              ) : null}
              <span>{formatBytes(activeDoc.size)}</span>
              <span>进度 {readProgress}%</span>
            </>
          ) : (
            <span>就绪 · 拖入文件即可阅读</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="flex items-center gap-1.5 cursor-pointer hover:underline shrink-0"
          style={{ color: 'var(--ink-muted)' }}
          title="点击切换 Gemini 引擎或模型"
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{
              backgroundColor:
                settings.aiProvider === 'agy'
                  ? aiStatus?.agyAvailable
                    ? '#16a34a'
                    : '#d97706'
                  : settings.aiProvider === 'deepseek-api'
                    ? settings.deepseekApiKey
                      ? '#16a34a'
                      : '#d97706'
                    : settings.geminiApiKey
                      ? '#16a34a'
                      : '#d97706',
            }}
          />
          <span>{providerLabel}</span>
        </button>
      </footer>
      </GlassSurface>
      </div>

      {/* Floating Selection Pill */}
      {floatingPill && !contextMenu && (
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const sel = floatingPill.selection;
            setFloatingPill(null);
            startAiOnSelection(sel, 'explain');
          }}
          className="fixed z-40 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-white shadow-lg cursor-pointer animate-folio-in hover:opacity-95"
          style={{
            left: floatingPill.x,
            top: floatingPill.y,
            backgroundColor: 'var(--accent)',
          }}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Gemini 解释</span>
        </button>
      )}

      {/* Custom Right-Click Context Menu */}
      {contextMenu && (
        <GeminiContextMenu
          menu={contextMenu}
          onClose={() => setContextMenu(null)}
          onAction={(action, customQ) =>
            startAiOnSelection(contextMenu.selection, action, customQ)
          }
        />
      )}

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={updateSettings}
        aiStatus={aiStatus}
      />

      {/* Quick Command Palette (Ctrl+K) */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        tabs={tabs}
        recentFiles={store.recentFiles}
        onSelectTab={(path) => {
          setWikiReturnLabel(null);
          setActivePath(path);
          setAppMode('reader');
          pushNavEntry('reader', path);
        }}
        onOpenFile={(path) => openFileByPath(path)}
        onOpenFilesDialog={handleOpenFilesDialog}
        onOpenFolderDialog={handleOpenFolderDialog}
        onOpenWiki={handleOpenWikiTab}
        onOpenWelcome={handleOpenWelcome}
        onSetTheme={(theme) => updateSettings({ theme })}
        onSetAgyModel={(model) => {
          updateSettings({ aiProvider: 'agy', agyModel: model });
          showToast(`已切换 Gemini 模型：${model}`);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Drag & Drop Overlay */}
      {isDragging && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center backdrop-blur-[3px] pointer-events-none"
          style={{ backgroundColor: 'rgba(37, 99, 235, 0.12)', border: '3px dashed var(--accent)' }}
        >
          <BookOpen className="w-12 h-12 mb-3" style={{ color: 'var(--accent)' }} />
          <div className="text-lg font-bold" style={{ color: 'var(--accent)' }}>
            松开即可在 Folio 墨阅中打开
          </div>
          <div className="text-xs mt-1" style={{ color: 'var(--ink-muted)' }}>
            支持 MD、PDF、DOCX、IPYNB、CSV、HTML、TXT 及各类源码文件
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-xs font-medium text-white shadow-lg animate-folio-in"
          style={{ backgroundColor: '#0f172a' }}
        >
          {toast}
        </div>
      )}

      {/* Global sparkle TextCursor overlay */}
      <div className="fixed inset-0 z-[60] pointer-events-none" aria-hidden="true">
        <TextCursor
          text="✨"
          mode="stamp"
          fontSize={26}
          spacing={46}
          maxPoints={10}
          shrink={0.6}
          fade={0.5}
          smoothing={0.3}
          exitDuration={0.5}
          removalInterval={30}
          followMouseDirection
          keepUpright
          randomFloat
          popIn
          global
          color={settings.theme === 'night' ? '#ffffff' : '#2563eb'}
        />
      </div>
    </div>
  );
}
