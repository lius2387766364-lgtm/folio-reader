import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FolderOpen,
  GitBranch,
  Sparkles,
  RefreshCw,
  FileCode2,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Circle,
  Trash2,
  MessageSquare,
  BookOpen,
  Send,
  Square,
  Download,
  Check,
  Plus,
  Play,
  ArrowLeft,
  GraduationCap,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from 'lucide-react';
import { MarkdownViewer, type SourcePeekResult } from './MarkdownViewer';
import { GlassSurface } from './GlassSurface';
import {
  buildWikiPagePrompt,
  buildWikiQaPrompt,
  buildWikiStructurePrompt,
  parseWikiStructureJson,
  type WikiDepth,
} from '../utils/wikiPrompts';
import {
  buildStudyDocPrompt,
  getStudyStyleLabel,
  STUDY_STYLES,
} from '../utils/studyPrompts';
import type {
  AppSettings,
  LoadedDocument,
  StudyDocItem,
  StudyDocStyle,
  WikiPageData,
  WikiProject,
  WikiSummary,
} from '../types';

interface DeepWikiViewProps {
  leftOpen: boolean;
  settings: AppSettings;
  onOpenSourceFile: (absolutePath: string, line?: number, fromWikiLabel?: string) => void;
  onOpenVirtualDoc: (doc: LoadedDocument, repoPath?: string) => void;
  onExplainCode: (code: string) => void;
  onToast: (msg: string) => void;
  onBackToReader: () => void;
}

function makeId(prefix = 'wk'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const DeepWikiView: React.FC<DeepWikiViewProps> = ({
  leftOpen,
  settings,
  onOpenSourceFile,
  onOpenVirtualDoc,
  onExplainCode,
  onToast,
  onBackToReader,
}) => {
  const [wikiList, setWikiList] = useState<WikiSummary[]>([]);
  const [activeWiki, setActiveWiki] = useState<WikiProject | null>(null);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [mode, setMode] = useState<'wiki' | 'study' | 'ask'>('wiki');
  const [depth, setDepth] = useState<WikiDepth>('deep');
  const [wikiZoom, setWikiZoom] = useState(1);
  const [wikiFitWidth, setWikiFitWidth] = useState(false);

  const [studyStyle, setStudyStyle] = useState<StudyDocStyle>('tutorial');
  const [studyScope, setStudyScope] = useState<'all' | 'page'>('all');
  const [activeStudyId, setActiveStudyId] = useState<string | null>(null);
  const [streamingStudyId, setStreamingStudyId] = useState<string | null>(null);
  const [copiedStudyId, setCopiedStudyId] = useState<string | null>(null);

  const [githubInput, setGithubInput] = useState('');
  const [busyStatus, setBusyStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [streamingPageId, setStreamingPageId] = useState<string | null>(null);
  const [isBatchGenerating, setIsBatchGenerating] = useState(false);

  const [askInput, setAskInput] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [copiedExport, setCopiedExport] = useState(false);
  const [staleMap, setStaleMap] = useState<Record<string, string[]>>({});
  const [exportingFolder, setExportingFolder] = useState(false);
  const [pageHistory, setPageHistory] = useState<string[]>([]);

  const batchCancelRef = useRef(false);
  const currentReqIdRef = useRef<string | null>(null);
  const qaScrollRef = useRef<HTMLDivElement | null>(null);
  const wikiScrollRef = useRef<HTMLDivElement | null>(null);
  const peekCacheRef = useRef<Map<string, string>>(new Map());

  const refreshStaleStatus = useCallback(async (wiki: WikiProject | null) => {
    if (!wiki || !window.folio) {
      setStaleMap({});
      return;
    }
    try {
      const result = await window.folio.wikiCheckStale(wiki.repoPath, wiki.pages);
      setStaleMap(result || {});
    } catch {
      setStaleMap({});
    }
  }, []);

  const refreshList = useCallback(async () => {
    if (!window.folio) return;
    const list = await window.folio.wikiList();
    setWikiList(list);
  }, []);

  useEffect(() => {
    refreshList().catch(() => {});
  }, [refreshList]);

  useEffect(() => {
    const el = qaScrollRef.current;
    if (mode !== 'ask' || !el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distFromBottom < 140) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeWiki?.qaHistory, isAsking, mode]);

  // Promise-based wrapper over Electron's streaming AI bridge
  const runAiStream = useCallback(
    (prompt: string, onDelta?: (delta: string) => void): Promise<string> => {
      return new Promise((resolve, reject) => {
        if (!window.folio) {
          reject(new Error('当前未在 Electron 桌面环境中运行。'));
          return;
        }
        const requestId = makeId('wreq');
        currentReqIdRef.current = requestId;
        let fullText = '';

        const cleanup = () => {
          unsubChunk();
          unsubDone();
          unsubErr();
          if (currentReqIdRef.current === requestId) currentReqIdRef.current = null;
        };

        const unsubChunk = window.folio.onAiChunk((data) => {
          if (data.requestId !== requestId) return;
          fullText += data.delta;
          onDelta?.(data.delta);
        });
        const unsubDone = window.folio.onAiDone((data) => {
          if (data.requestId !== requestId) return;
          cleanup();
          if (data.cancelled) {
            reject(new Error('__CANCELLED__'));
          } else {
            resolve(fullText);
          }
        });
        const unsubErr = window.folio.onAiError((data) => {
          if (data.requestId !== requestId) return;
          cleanup();
          reject(new Error(data.error));
        });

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
        window.folio
          .aiStream({
            requestId,
            provider: settings.aiProvider,
            model,
            prompt,
            apiKey,
          })
          .catch((err) => {
            cleanup();
            reject(err);
          });
      });
    },
    [settings]
  );

  const stopGeneration = useCallback(async () => {
    batchCancelRef.current = true;
    if (currentReqIdRef.current && window.folio) {
      await window.folio.aiCancel(currentReqIdRef.current);
      currentReqIdRef.current = null;
    }
    setBusyStatus(null);
    setStreamingPageId(null);
    setStreamingStudyId(null);
    setIsBatchGenerating(false);
    setIsAsking(false);
  }, []);

  const persistWiki = useCallback(async (wiki: WikiProject) => {
    if (!window.folio) return;
    await window.folio.wikiSave(wiki);
    refreshList().catch(() => {});
  }, [refreshList]);

  const generateSinglePage = useCallback(
    async (wiki: WikiProject, pageId: string): Promise<WikiProject> => {
      const target = wiki.pages.find((p) => p.id === pageId);
      if (!target) return wiki;

      setStreamingPageId(pageId);
      setErrorMsg(null);

      // Update status to generating
      let current: WikiProject = {
        ...wiki,
        pages: wiki.pages.map((p) =>
          p.id === pageId ? { ...p, status: 'generating', content: '', error: undefined } : p
        ),
      };
      setActiveWiki(current);

      try {
        const snippets = await window.folio.wikiReadFiles(wiki.repoPath, target.sourceFiles);
        const prompt = buildWikiPagePrompt({
          repoTitle: wiki.title,
          repoSummary: wiki.summary,
          treeText: wiki.treeText,
          page: target,
          allPages: wiki.pages,
          snippets,
          depth,
        });

        let accumulated = '';
        let flushTimer: number | null = null;
        const flushPage = () => {
          flushTimer = null;
          const snapshot = accumulated;
          setActiveWiki((prev) => {
            if (!prev || prev.id !== wiki.id) return prev;
            return {
              ...prev,
              pages: prev.pages.map((p) =>
                p.id === pageId ? { ...p, content: snapshot, status: 'generating' } : p
              ),
            };
          });
        };

        try {
          await runAiStream(prompt, (delta) => {
            accumulated += delta;
            if (flushTimer === null) {
              flushTimer = window.setTimeout(flushPage, 55);
            }
          });
        } finally {
          if (flushTimer !== null) {
            window.clearTimeout(flushTimer);
            flushTimer = null;
          }
        }

        const sourceMtimes = await window.folio.wikiGetSourceMtimes(wiki.repoPath, target.sourceFiles);
        current = {
          ...current,
          pages: current.pages.map((p) =>
            p.id === pageId
              ? {
                  ...p,
                  content: accumulated,
                  status: 'done',
                  error: undefined,
                  generatedAt: Date.now(),
                  sourceMtimes,
                }
              : p
          ),
          updatedAt: Date.now(),
        };
        setActiveWiki(current);
        await persistWiki(current);
        refreshStaleStatus(current);
        return current;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg === '__CANCELLED__') {
          current = {
            ...current,
            pages: current.pages.map((p) =>
              p.id === pageId ? { ...p, status: p.content ? 'done' : 'pending' } : p
            ),
          };
          setActiveWiki(current);
          return current;
        }
        current = {
          ...current,
          pages: current.pages.map((p) =>
            p.id === pageId ? { ...p, status: 'error', error: msg } : p
          ),
        };
        setActiveWiki(current);
        setErrorMsg(msg);
        await persistWiki(current);
        return current;
      } finally {
        setStreamingPageId(null);
      }
    },
    [runAiStream, persistWiki, depth]
  );

  const createWikiFromPath = useCallback(
    async (repoPath: string, repoUrl = '') => {
      setErrorMsg(null);
      batchCancelRef.current = false;
      try {
        setBusyStatus('正在扫描项目目录与关键配置文件…');
        const scan = await window.folio.wikiScan(repoPath);

        setBusyStatus(`已扫描 ${scan.fileCount} 个文件，正在调用 Gemini 规划 Wiki 章节结构…`);
        const structurePrompt = buildWikiStructurePrompt(scan);
        const rawStructure = await runAiStream(structurePrompt);
        const planned = parseWikiStructureJson(rawStructure, scan);

        const newWiki: WikiProject = {
          id: scan.id,
          title: planned.title,
          summary: planned.summary,
          repoPath: scan.repoPath,
          repoUrl,
          fileCount: scan.fileCount,
          treeText: scan.treeText,
          pages: planned.pages.map((p) => ({
            ...p,
            content: '',
            status: 'pending',
          })),
          qaHistory: [],
          updatedAt: Date.now(),
        };

        setActiveWiki(newWiki);
        setActivePageId(newWiki.pages[0].id);
        setMode('wiki');
        await persistWiki(newWiki);
        setBusyStatus(null);

        // Automatically generate the first page (Overview) so user immediately sees results!
        onToast(`已规划 ${newWiki.pages.length} 个章节，正在生成第 1 页…`);
        await generateSinglePage(newWiki, newWiki.pages[0].id);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg !== '__CANCELLED__') {
          setErrorMsg(msg);
        }
        setBusyStatus(null);
      }
    },
    [runAiStream, persistWiki, generateSinglePage, onToast]
  );

  const handlePickLocalFolder = async () => {
    if (!window.folio) {
      onToast('请在 Folio 墨阅桌面客户端（Electron）中选择项目文件夹');
      return;
    }
    const dir = await window.folio.openFolderDialog();
    if (!dir) return;
    await createWikiFromPath(dir);
  };

  const handleCloneAndCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = githubInput.trim();
    if (!url) return;
    setErrorMsg(null);
    setBusyStatus('正在克隆 Git 仓库（浅克隆 --depth 1）…');
    try {
      const res = await window.folio.wikiCloneRepo(url);
      setGithubInput('');
      await createWikiFromPath(res.repoPath, res.repoUrl);
    } catch (err) {
      setBusyStatus(null);
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleGenerateAllPending = async () => {
    if (!activeWiki || isBatchGenerating || streamingPageId) return;
    batchCancelRef.current = false;
    setIsBatchGenerating(true);
    let latest = activeWiki;
    try {
      for (const page of latest.pages) {
        if (batchCancelRef.current) break;
        if (page.status === 'done' && page.content.trim()) continue;
        setActivePageId(page.id);
        latest = await generateSinglePage(latest, page.id);
      }
      if (!batchCancelRef.current) {
        onToast('全部 Wiki 章节已生成完成！');
      }
    } finally {
      setIsBatchGenerating(false);
    }
  };

  const handleOpenWiki = async (wikiId: string) => {
    const loaded = await window.folio.wikiLoad(wikiId);
    if (!loaded) {
      onToast('无法读取该 Wiki 缓存');
      return;
    }
    setActiveWiki(loaded);
    setActivePageId(loaded.pages[0]?.id || null);
    setActiveStudyId(loaded.studyDocs?.[0]?.id || null);
    setMode('wiki');
    setErrorMsg(null);
    refreshStaleStatus(loaded);
  };

  const handleDeleteWiki = async (wikiId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await window.folio.wikiDelete(wikiId);
    if (activeWiki?.id === wikiId) {
      setActiveWiki(null);
      setActivePageId(null);
    }
    refreshList();
  };

  const handleAskRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = askInput.trim();
    if (!q || !activeWiki || isAsking) return;
    setAskInput('');
    setIsAsking(true);
    setErrorMsg(null);

    const userId = makeId('qu');
    const botId = makeId('qa');

    try {
      const snippets = await window.folio.wikiRetrieve(activeWiki.repoPath, q, 6);
      const citations = snippets.map((s) => s.relPath);
      const history = activeWiki.qaHistory.map((t) => ({ role: t.role, content: t.content }));

      let current: WikiProject = {
        ...activeWiki,
        qaHistory: [
          ...activeWiki.qaHistory,
          { id: userId, role: 'user', content: q, timestamp: Date.now() },
          { id: botId, role: 'assistant', content: '', citations, timestamp: Date.now() },
        ],
      };
      setActiveWiki(current);

      const prompt = buildWikiQaPrompt({
        repoTitle: activeWiki.title,
        repoSummary: activeWiki.summary,
        treeText: activeWiki.treeText,
        question: q,
        snippets,
        history,
      });

      let accumulated = '';
      let qaFlushTimer: number | null = null;
      const flushQa = () => {
        qaFlushTimer = null;
        const snapshot = accumulated;
        setActiveWiki((prev) => {
          if (!prev || prev.id !== current.id) return prev;
          return {
            ...prev,
            qaHistory: prev.qaHistory.map((t) =>
              t.id === botId ? { ...t, content: snapshot } : t
            ),
          };
        });
      };

      try {
        await runAiStream(prompt, (delta) => {
          accumulated += delta;
          if (qaFlushTimer === null) {
            qaFlushTimer = window.setTimeout(flushQa, 55);
          }
        });
      } finally {
        if (qaFlushTimer !== null) {
          window.clearTimeout(qaFlushTimer);
          qaFlushTimer = null;
        }
      }

      current = {
        ...current,
        qaHistory: current.qaHistory.map((t) =>
          t.id === botId ? { ...t, content: accumulated } : t
        ),
        updatedAt: Date.now(),
      };
      setActiveWiki(current);
      await persistWiki(current);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg !== '__CANCELLED__') setErrorMsg(msg);
    } finally {
      setIsAsking(false);
    }
  };

  const handleExportAll = async () => {
    if (!activeWiki) return;
    const parts = [
      `# ${activeWiki.title} — 项目百科`,
      '',
      `> ${activeWiki.summary}`,
      `> 路径：\`${activeWiki.repoPath}\``,
      '',
      '---',
      '',
      ...activeWiki.pages
        .filter((p) => p.content.trim())
        .flatMap((p) => [p.content.trim(), '', '---', '']),
    ];
    try {
      await navigator.clipboard.writeText(parts.join('\n'));
      setCopiedExport(true);
      onToast('已将全部已生成 Wiki 复制为 Markdown');
      setTimeout(() => setCopiedExport(false), 1800);
    } catch {}
  };

  const handleOpenWikiPage = useCallback((pageId: string) => {
    if (!activeWiki) return;
    const exists = activeWiki.pages.some((p) => p.id === pageId);
    if (!exists) {
      onToast(`未找到对应章节：${pageId}`);
      return;
    }
    if (activePageId && activePageId !== pageId) {
      setPageHistory((prev) => [...prev.slice(-19), activePageId]);
    }
    setMode('wiki');
    setActivePageId(pageId);
    wikiScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeWiki, activePageId, onToast]);

  const handleBackPrevWikiPage = useCallback(() => {
    if (pageHistory.length === 0) return;
    const prevId = pageHistory[pageHistory.length - 1];
    setPageHistory((prev) => prev.slice(0, -1));
    setMode('wiki');
    setActivePageId(prevId);
    wikiScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [pageHistory]);

  const handleRefreshStalePages = useCallback(async () => {
    if (!activeWiki || isBatchGenerating || streamingPageId) return;
    const staleIds = Object.keys(staleMap);
    if (staleIds.length === 0) return;
    batchCancelRef.current = false;
    setIsBatchGenerating(true);
    let latest = activeWiki;
    try {
      for (const pageId of staleIds) {
        if (batchCancelRef.current) break;
        setActivePageId(pageId);
        latest = await generateSinglePage(latest, pageId);
      }
      if (!batchCancelRef.current) {
        onToast(`已刷新 ${staleIds.length} 个过期章节`);
      }
    } finally {
      setIsBatchGenerating(false);
    }
  }, [activeWiki, isBatchGenerating, streamingPageId, staleMap, generateSinglePage, onToast]);

  const handleExportFolder = useCallback(async () => {
    if (!activeWiki || exportingFolder) return;
    setExportingFolder(true);
    try {
      const info = await window.folio.wikiExportFolder(activeWiki);
      if (info) {
        onToast(`已导出 ${info.exportedPages} 页 Wiki + ${info.exportedStudy} 篇精学文档`);
      }
    } catch (err) {
      onToast(`导出失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExportingFolder(false);
    }
  }, [activeWiki, exportingFolder, onToast]);

  const handleFixMermaidInPage = useCallback(
    async (badCode: string, errText: string) => {
      if (!activeWiki || !activePageId) return;
      const fixPrompt = `请修复以下 Mermaid 图表代码中的语法错误，只输出修复后的 \`\`\`mermaid ... \`\`\` 代码块，不要输出任何额外解释。\n\n【报错信息】\n${errText}\n\n【待修复 Mermaid 代码】\n\`\`\`mermaid\n${badCode}\n\`\`\``;
      const raw = await runAiStream(fixPrompt);
      const match = raw.match(/```(?:mermaid)?\s*([\s\S]*?)```/i);
      const fixedCode = (match ? match[1] : raw).trim();
      if (!fixedCode) throw new Error('未能提取修复后的 Mermaid 代码');

      const replaceInText = (text: string) =>
        text.includes(badCode.trim())
          ? text.replace(badCode.trim(), fixedCode)
          : text;

      if (mode === 'wiki') {
        const updated: WikiProject = {
          ...activeWiki,
          pages: activeWiki.pages.map((p) =>
            p.id === activePageId ? { ...p, content: replaceInText(p.content) } : p
          ),
          updatedAt: Date.now(),
        };
        setActiveWiki(updated);
        await persistWiki(updated);
      } else if (mode === 'study' && activeStudyId) {
        const updated: WikiProject = {
          ...activeWiki,
          studyDocs: (activeWiki.studyDocs || []).map((d) =>
            d.id === activeStudyId ? { ...d, content: replaceInText(d.content), updatedAt: Date.now() } : d
          ),
          updatedAt: Date.now(),
        };
        setActiveWiki(updated);
        await persistWiki(updated);
      }
      onToast('Mermaid 图表已修复并保存');
    },
    [activeWiki, activePageId, activeStudyId, mode, runAiStream, persistWiki, onToast]
  );

  const handlePeekSourceRef = useCallback(
    async (relPath: string, line?: number): Promise<SourcePeekResult | null> => {
      if (!activeWiki || !window.folio) return null;
      const cacheKey = `${activeWiki.repoPath}::${relPath}`;
      let fullText = peekCacheRef.current.get(cacheKey);
      if (fullText === undefined) {
        const snippets = await window.folio.wikiReadFiles(activeWiki.repoPath, [relPath]);
        if (!snippets.length) return null;
        fullText = snippets[0].content;
        peekCacheRef.current.set(cacheKey, fullText);
      }
      const lines = fullText.split('\n');
      const target = Math.max(1, line || 1);
      const startIdx = Math.max(0, target - 4);
      const endIdx = Math.min(lines.length, startIdx + 14);
      return {
        relPath,
        startLine: startIdx + 1,
        code: lines.slice(startIdx, endIdx).join('\n'),
      };
    },
    [activeWiki]
  );

  const handleClickSourceChip = useCallback(async (relPath: string, line?: number) => {
    if (!activeWiki) return;
    const abs = await window.folio.wikiJoinPath(activeWiki.repoPath, relPath);
    const curPage = activeWiki.pages.find((p) => p.id === activePageId);
    const label = curPage ? `${activeWiki.title} · ${curPage.title}` : activeWiki.title;
    onOpenSourceFile(abs, line, label);
  }, [activeWiki, activePageId, onOpenSourceFile]);

  const handleGenerateStudyDoc = useCallback(
    async (overrideScope?: 'all' | 'page', overrideStyle?: StudyDocStyle) => {
      if (!activeWiki || streamingStudyId || streamingPageId || isBatchGenerating) return;
      const scope = overrideScope ?? studyScope;
      const style = overrideStyle ?? studyStyle;
      const targetPage =
        scope === 'page'
          ? activeWiki.pages.find((p) => p.id === activePageId) || activeWiki.pages[0]
          : undefined;

      if (scope === 'all' && activeWiki.pages.every((p) => !p.content.trim())) {
        onToast('请先生成至少 1 个 Wiki 章节，再生成深度学习文档');
        return;
      }
      if (scope === 'page' && (!targetPage || !targetPage.content.trim())) {
        onToast('请先生成当前章节内容，再生成该章节的学习文档');
        return;
      }

      const styleLabel = getStudyStyleLabel(style);
      const docTitle =
        scope === 'page' && targetPage
          ? `${styleLabel} · ${targetPage.title}`
          : `${styleLabel} · ${activeWiki.title}`;

      const newDoc: StudyDocItem = {
        id: makeId('study'),
        title: docTitle,
        style,
        scope,
        sourcePageId: targetPage?.id,
        sourcePageTitle: targetPage?.title,
        content: '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      setMode('study');
      setActiveStudyId(newDoc.id);
      setStreamingStudyId(newDoc.id);
      setErrorMsg(null);

      let current: WikiProject = {
        ...activeWiki,
        studyDocs: [newDoc, ...(activeWiki.studyDocs || [])],
      };
      setActiveWiki(current);

      const prompt = buildStudyDocPrompt({
        wiki: activeWiki,
        style,
        scope,
        page: targetPage,
      });

      let accumulated = '';
      let flushTimer: number | null = null;
      const flushStudy = () => {
        flushTimer = null;
        const snapshot = accumulated;
        setActiveWiki((prev) => {
          if (!prev || prev.id !== current.id) return prev;
          return {
            ...prev,
            studyDocs: (prev.studyDocs || []).map((d) =>
              d.id === newDoc.id ? { ...d, content: snapshot, updatedAt: Date.now() } : d
            ),
          };
        });
      };

      try {
        await runAiStream(prompt, (delta) => {
          accumulated += delta;
          if (flushTimer === null) {
            flushTimer = window.setTimeout(flushStudy, 55);
          }
        });
        if (flushTimer !== null) {
          window.clearTimeout(flushTimer);
          flushTimer = null;
        }
        current = {
          ...current,
          studyDocs: (current.studyDocs || []).map((d) =>
            d.id === newDoc.id ? { ...d, content: accumulated, updatedAt: Date.now() } : d
          ),
          updatedAt: Date.now(),
        };
        setActiveWiki(current);
        await persistWiki(current);
        onToast('深度学习文档已生成并保存到本地');
      } catch (err) {
        if (flushTimer !== null) {
          window.clearTimeout(flushTimer);
          flushTimer = null;
        }
        const msg = err instanceof Error ? err.message : String(err);
        if (msg === '__CANCELLED__') {
          if (accumulated.trim()) {
            current = {
              ...current,
              studyDocs: (current.studyDocs || []).map((d) =>
                d.id === newDoc.id ? { ...d, content: accumulated, updatedAt: Date.now() } : d
              ),
            };
            setActiveWiki(current);
            await persistWiki(current);
          }
        } else {
          setErrorMsg(msg);
        }
      } finally {
        setStreamingStudyId(null);
      }
    },
    [
      activeWiki,
      activePageId,
      studyScope,
      studyStyle,
      streamingStudyId,
      streamingPageId,
      isBatchGenerating,
      runAiStream,
      persistWiki,
      onToast,
    ]
  );

  const handleDeleteStudyDoc = async (studyId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!activeWiki) return;
    const nextDocs = (activeWiki.studyDocs || []).filter((d) => d.id !== studyId);
    const updated = { ...activeWiki, studyDocs: nextDocs, updatedAt: Date.now() };
    setActiveWiki(updated);
    if (activeStudyId === studyId) {
      setActiveStudyId(nextDocs[0]?.id || null);
    }
    await persistWiki(updated);
  };

  const handleOpenStudyInReader = (doc: StudyDocItem) => {
    if (!activeWiki || !doc.content.trim()) return;
    onOpenVirtualDoc(
      {
        path: `folio://study/${activeWiki.id}/${doc.id}.md`,
        name: `${doc.title.replace(/[\\/:*?"<>|]/g, '_')}.md`,
        ext: '.md',
        size: doc.content.length,
        mtime: doc.updatedAt,
        isBinary: false,
        text: doc.content,
        isVirtual: true,
      },
      activeWiki.repoPath
    );
  };

  const handleCopyStudyDoc = async (doc: StudyDocItem) => {
    try {
      await navigator.clipboard.writeText(doc.content);
      setCopiedStudyId(doc.id);
      onToast('已复制学习文档 Markdown');
      setTimeout(() => setCopiedStudyId(null), 1600);
    } catch {}
  };

  const activePage: WikiPageData | null =
    activeWiki?.pages.find((p) => p.id === activePageId) || null;
  const studyDocs = activeWiki?.studyDocs || [];
  const activeStudyDoc: StudyDocItem | null =
    studyDocs.find((d) => d.id === activeStudyId) || null;
  const doneCount = activeWiki?.pages.filter((p) => p.status === 'done' && p.content.trim()).length || 0;
  const totalCount = activeWiki?.pages.length || 0;
  const staleCount = Object.keys(staleMap).length;
  const activePageIdx = activeWiki ? activeWiki.pages.findIndex((p) => p.id === activePageId) : -1;
  const prevPage = activeWiki && activePageIdx > 0 ? activeWiki.pages[activePageIdx - 1] : null;
  const nextPage =
    activeWiki && activePageIdx >= 0 && activePageIdx < activeWiki.pages.length - 1
      ? activeWiki.pages[activePageIdx + 1]
      : null;
  const isBusy = Boolean(busyStatus || streamingPageId || streamingStudyId || isBatchGenerating);

  /* ---------------- Landing / Library ---------------- */
  if (!activeWiki) {
    return (
      <div className="h-full w-full overflow-y-auto px-6 py-10" style={{ backgroundColor: 'var(--paper)' }}>
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span
                  className="px-2 py-0.5 rounded-full text-[11px] font-semibold border"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent-border)',
                    color: 'var(--accent)',
                  }}
                >
                  DeepWiki 本地版
                </span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'var(--ink)' }}>
                一键生成项目交互式百科
              </h1>
              <p className="text-sm mt-1.5 leading-relaxed max-w-2xl" style={{ color: 'var(--ink-muted)' }}>
                选择任意本地代码文件夹或输入 GitHub 仓库链接，Folio 将使用 Gemini 自动梳理目录、生成带 Mermaid 架构图的多页 Wiki，并支持针对整个代码库提问。全程本地运行、永久缓存。
              </p>
            </div>
            <button
              type="button"
              onClick={onBackToReader}
              className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer hover:bg-black/5"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-muted)' }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>返回阅读器</span>
            </button>
          </div>

          {/* Creator cards */}
          <div className="grid md:grid-cols-2 gap-4">
            <GlassSurface
              width="100%"
              height="100%"
              borderRadius={16}
              refraction={false}
              backgroundOpacity={0.2}
              className="glass-surface--panel"
            >
            <div className="w-full h-full p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-2" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                  <FolderOpen className="w-5 h-5" />
                </div>
                <div className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                  从本地项目文件夹生成
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                  直接扫描你电脑上的任意代码仓库或文档目录，无需上传、无需克隆，生成速度最快。
                </p>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={handlePickLocalFolder}
                className="w-full py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50 hover:opacity-90 flex items-center justify-center gap-2"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <FolderOpen className="w-4 h-4" />
                <span>选择本地项目文件夹</span>
              </button>
            </div>
            </GlassSurface>

            <GlassSurface
              width="100%"
              height="100%"
              borderRadius={16}
              refraction={false}
              backgroundOpacity={0.2}
              className="glass-surface--panel"
            >
            <form
              onSubmit={handleCloneAndCreate}
              className="w-full h-full p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-2" style={{ backgroundColor: 'color-mix(in srgb, var(--chrome) 65%, transparent)', color: 'var(--ink)' }}>
                  <GitBranch className="w-5 h-5" />
                </div>
                <div className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                  从 GitHub / GitLab 仓库生成
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                  输入仓库 URL 或 <code className="font-mono-code text-[11px]">owner/repo</code>，将浅克隆到本地缓存后自动分析。
                </p>
                <input
                  type="text"
                  value={githubInput}
                  onChange={(e) => setGithubInput(e.target.value)}
                  placeholder="例如：vercel/swr 或 https://github.com/..."
                  disabled={isBusy}
                  className="mt-2 w-full px-3 py-2 rounded-lg border text-xs font-mono-code outline-none"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--paper) 55%, transparent)',
                    borderColor: 'color-mix(in srgb, var(--border) 80%, transparent)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
              <button
                type="submit"
                disabled={isBusy || !githubInput.trim()}
                className="w-full py-2.5 rounded-xl text-xs font-semibold border cursor-pointer disabled:opacity-40 hover:bg-white/10 flex items-center justify-center gap-2"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--chrome) 55%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--border-strong) 75%, transparent)',
                  color: 'var(--ink)',
                }}
              >
                <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <span>克隆并生成 Wiki</span>
              </button>
            </form>
            </GlassSurface>
          </div>

          {busyStatus && (
            <div
              className="rounded-xl border px-4 py-3 flex items-center justify-between text-xs"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent)',
              }}
            >
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{busyStatus}</span>
              </div>
              <button
                type="button"
                onClick={stopGeneration}
                className="px-2 py-1 rounded bg-white/80 text-red-600 cursor-pointer border border-red-200"
              >
                取消
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-300 bg-red-50 text-red-700 px-4 py-3 text-xs leading-relaxed">
              {errorMsg}
            </div>
          )}

          {/* Existing Cached Wikis */}
          <section className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
              已生成的本地百科 ({wikiList.length})
            </div>
            {wikiList.length === 0 ? (
              <div
                className="rounded-2xl border border-dashed py-12 text-center text-xs"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-subtle)' }}
              >
                还没有生成过项目 Wiki，点击上方选择任意本地项目开始吧。
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {wikiList.map((w) => (
                  <GlassSurface
                    key={w.id}
                    width="100%"
                    height="auto"
                    borderRadius={14}
                    refraction={false}
                    backgroundOpacity={0.18}
                    className="glass-surface--panel transition-transform hover:scale-[1.01]"
                  >
                  <div
                    onClick={() => handleOpenWiki(w.id)}
                    className="group w-full h-full p-4 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate" style={{ color: 'var(--ink)' }}>
                          {w.title}
                        </div>
                        <div className="text-[11px] line-clamp-2 mt-1 leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                          {w.summary}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteWiki(w.id, e)}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-red-500/15 hover:text-red-500 cursor-pointer shrink-0"
                        style={{ color: 'var(--ink-subtle)' }}
                        title="删除缓存"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="mt-3 pt-2.5 border-t flex items-center justify-between text-[10.5px] font-mono-code" style={{ borderColor: 'color-mix(in srgb, var(--border) 75%, transparent)', color: 'var(--ink-subtle)' }}>
                      <span>已生成 {w.generatedCount} / {w.pageCount} 页</span>
                      <span className="truncate max-w-[180px]" title={w.repoPath}>
                        {new Date(w.updatedAt).toLocaleDateString('zh-CN')}
                      </span>
                    </div>
                  </div>
                  </GlassSurface>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  /* ---------------- Active Wiki Workspace ---------------- */
  return (
    <div className="h-full w-full flex gap-2 p-2 overflow-hidden">
      {/* Left Wiki Chapters Sidebar */}
      {leftOpen && (
      <GlassSurface
        width={256}
        height="100%"
        borderRadius={16}
        refraction={false}
        backgroundOpacity={0.22}
        className="shrink-0 glass-surface--panel"
      >
      <aside
        className="w-full h-full flex flex-col overflow-hidden select-none"
      >
        <div className="p-3 border-b space-y-2" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setPageHistory([]);
                setActiveWiki(null);
              }}
              className="flex items-center gap-1 text-[11px] cursor-pointer hover:underline"
              style={{ color: 'var(--accent)' }}
              title="回到所有已生成的百科列表"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>全部百科</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveWiki(null)}
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
              title="新建 Wiki"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div>
            <div className="text-sm font-bold truncate" style={{ color: 'var(--ink)' }} title={activeWiki.title}>
              {activeWiki.title}
            </div>
            <div className="text-[10.5px] font-mono-code truncate mt-0.5" style={{ color: 'var(--ink-subtle)' }} title={activeWiki.repoPath}>
              {activeWiki.fileCount} 文件 · {doneCount}/{totalCount} 页完成
            </div>
          </div>
          {/* Progress bar */}
          <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--border)' }}>
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${totalCount ? Math.round((doneCount / totalCount) * 100) : 0}%`,
                backgroundColor: 'var(--accent)',
              }}
            />
          </div>

          {/* Wiki / Study / Ask toggle */}
          <div className="grid grid-cols-3 gap-1 pt-0.5">
            <button
              type="button"
              onClick={() => setMode('wiki')}
              className="py-1 rounded-md text-[11.5px] font-medium flex items-center justify-center gap-1 cursor-pointer"
              style={{
                backgroundColor: mode === 'wiki' ? 'var(--sheet)' : 'transparent',
                color: mode === 'wiki' ? 'var(--ink)' : 'var(--ink-muted)',
              }}
            >
              <BookOpen className="w-3 h-3" />
              <span>章节</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('study')}
              className="py-1 rounded-md text-[11.5px] font-medium flex items-center justify-center gap-1 cursor-pointer"
              style={{
                backgroundColor: mode === 'study' ? 'var(--sheet)' : 'transparent',
                color: mode === 'study' ? 'var(--accent)' : 'var(--ink-muted)',
              }}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>精学</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('ask')}
              className="py-1 rounded-md text-[11.5px] font-medium flex items-center justify-center gap-1 cursor-pointer"
              style={{
                backgroundColor: mode === 'ask' ? 'var(--sheet)' : 'transparent',
                color: mode === 'ask' ? 'var(--accent)' : 'var(--ink-muted)',
              }}
            >
              <MessageSquare className="w-3 h-3" />
              <span>提问</span>
            </button>
          </div>
        </div>

        {/* Sidebar Body: pages or study docs */}
        {mode === 'study' ? (
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            <button
              type="button"
              onClick={() => setActiveStudyId(null)}
              className="w-full px-2.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer border border-dashed mb-1.5 hover:border-blue-400"
              style={{
                borderColor: !activeStudyId ? 'var(--accent)' : 'var(--border-strong)',
                backgroundColor: !activeStudyId ? 'var(--accent-soft)' : 'transparent',
                color: !activeStudyId ? 'var(--accent)' : 'var(--ink-muted)',
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新建精学文档</span>
            </button>

            {studyDocs.length === 0 ? (
              <div className="py-8 px-2 text-center text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
                还没有生成过学习文档，点击右侧选择模式即可生成。
              </div>
            ) : (
              studyDocs.map((doc) => {
                const active = doc.id === activeStudyId;
                return (
                  <div
                    key={doc.id}
                    onClick={() => setActiveStudyId(doc.id)}
                    className="group px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--ink-body)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="font-medium line-clamp-2 leading-snug flex-1">
                        {doc.title}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteStudyDoc(doc.id, e)}
                        className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:text-red-500 cursor-pointer shrink-0"
                        style={{ color: 'var(--ink-subtle)' }}
                        title="删除学习文档"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[10px] font-mono-code opacity-65">
                      <span>{doc.scope === 'all' ? '全站' : '单章'}</span>
                      <span>·</span>
                      <span>{new Date(doc.updatedAt).toLocaleDateString('zh-CN')}</span>
                      {streamingStudyId === doc.id && (
                        <Loader2 className="w-3 h-3 animate-spin ml-auto" />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
            {activeWiki.pages.map((p) => {
              const active = mode === 'wiki' && p.id === activePageId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setMode('wiki');
                    setActivePageId(p.id);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center gap-2 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--ink-body)',
                    fontWeight: active ? 600 : 400,
                  }}
                >
                  <span className="shrink-0">
                    {p.status === 'generating' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--accent)' }} />
                    ) : p.status === 'done' && p.content ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : p.status === 'error' ? (
                      <AlertCircle className="w-3.5 h-3.5 text-red-500" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 opacity-35" />
                    )}
                  </span>
                  <span className="truncate flex-1">{p.title}</span>
                  {staleMap[p.id] && (
                    <span
                      className="shrink-0 px-1 py-0.2 rounded text-[9px] font-medium"
                      style={{ backgroundColor: 'var(--mark-bg)', color: '#854d0e' }}
                      title={`关联源码已变更：${staleMap[p.id].join(', ')}`}
                    >
                      已变更
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Bottom actions */}
        <div className="shrink-0 p-2.5 border-t space-y-1.5" style={{ borderColor: 'var(--border)' }}>
          {isBatchGenerating || streamingPageId || streamingStudyId ? (
            <button
              type="button"
              onClick={stopGeneration}
              className="w-full py-1.5 rounded-lg text-xs font-medium bg-red-500 text-white cursor-pointer flex items-center justify-center gap-1.5 hover:bg-red-600"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>停止生成</span>
            </button>
          ) : (
            <div className="space-y-1.5">
              {doneCount < totalCount && (
                <button
                  type="button"
                  onClick={handleGenerateAllPending}
                  className="w-full py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer flex items-center justify-center gap-1.5 hover:opacity-90"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>生成剩余 {totalCount - doneCount} 页</span>
                </button>
              )}
              {staleCount > 0 && (
                <button
                  type="button"
                  onClick={handleRefreshStalePages}
                  className="w-full py-1.5 rounded-lg text-xs font-medium cursor-pointer flex items-center justify-center gap-1.5 border hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--mark-bg)',
                    borderColor: 'var(--mark-border)',
                    color: '#713f12',
                  }}
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>更新 {staleCount} 个过期页</span>
                </button>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={doneCount === 0}
              onClick={handleExportAll}
              className="py-1.5 rounded-lg text-[10.5px] font-medium border cursor-pointer disabled:opacity-40 hover:bg-black/5 flex items-center justify-center gap-1"
              style={{
                backgroundColor: 'var(--sheet)',
                borderColor: 'var(--border)',
                color: 'var(--ink-muted)',
              }}
              title="复制全部已生成 Markdown 到剪贴板"
            >
              {copiedExport ? <Check className="w-3 h-3 text-emerald-600" /> : <Download className="w-3 h-3" />}
              <span>{copiedExport ? '已复制' : '复制 MD'}</span>
            </button>
            <button
              type="button"
              disabled={doneCount === 0 || exportingFolder}
              onClick={handleExportFolder}
              className="py-1.5 rounded-lg text-[10.5px] font-medium border cursor-pointer disabled:opacity-40 hover:bg-black/5 flex items-center justify-center gap-1"
              style={{
                backgroundColor: 'var(--sheet)',
                borderColor: 'var(--border)',
                color: 'var(--ink-muted)',
              }}
              title="导出整个 Wiki 和精学文档为本地 .md 文件夹"
            >
              <FolderOpen className="w-3 h-3" />
              <span>{exportingFolder ? '导出中' : '导出目录'}</span>
            </button>
          </div>
        </div>
      </aside>
      </GlassSurface>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 h-full overflow-hidden flex flex-col" style={{ backgroundColor: 'transparent' }}>
        {(mode === 'wiki' || mode === 'study') && (
          <div
            className="shrink-0 h-9 px-3 border-b flex items-center justify-between text-xs select-none"
            style={{
              backgroundColor: 'var(--chrome)',
              borderColor: 'var(--border)',
              color: 'var(--ink-muted)',
            }}
          >
            <span className="truncate font-medium" style={{ color: 'var(--ink-subtle)' }}>
              {mode === 'wiki' ? activePage?.title || activeWiki?.title : activeStudyDoc?.title || '精学工坊'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setWikiFitWidth(false);
                  setWikiZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))));
                }}
                className="p-1 rounded hover:bg-black/5 cursor-pointer"
                title="缩小"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setWikiFitWidth(false);
                  setWikiZoom(1);
                }}
                className="w-12 text-center font-mono-code rounded hover:bg-black/5 cursor-pointer py-0.5"
                style={{ color: 'var(--ink)' }}
                title="点击重置为 100%"
              >
                {wikiFitWidth ? '适宽' : `${Math.round(wikiZoom * 100)}%`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setWikiFitWidth(false);
                  setWikiZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))));
                }}
                className="p-1 rounded hover:bg-black/5 cursor-pointer"
                title="放大"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !wikiFitWidth;
                  setWikiFitWidth(next);
                  if (next) setWikiZoom(1);
                }}
                className="flex items-center gap-1 px-2 py-1 rounded hover:bg-black/5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: wikiFitWidth ? 'var(--accent-soft)' : 'transparent',
                  color: wikiFitWidth ? 'var(--accent)' : 'var(--ink-muted)',
                }}
                title={wikiFitWidth ? '取消适应宽度' : '适应屏幕宽度'}
              >
                <Maximize2 className="w-3 h-3" />
                <span>适宽</span>
              </button>
            </div>
          </div>
        )}
        {mode === 'wiki' ? (
          activePage ? (
            <div ref={wikiScrollRef} className="flex-1 overflow-auto px-4 py-6">
              <div
                className="mx-auto transition-[width,max-width] duration-150"
                style={{
                  width: wikiFitWidth
                    ? '100%'
                    : `${Math.round(Math.max(settings.lineWidth, 860) * wikiZoom)}px`,
                  maxWidth: wikiFitWidth ? '100%' : wikiZoom > 1 ? 'none' : '100%',
                }}
              >
              <GlassSurface
                width="100%"
                height="auto"
                borderRadius={18}
                refraction={false}
                backgroundOpacity={0.35}
                className="glass-surface--panel glass-surface--reading"
              >
              <article
                className={`w-full px-8 sm:px-12 py-9 ${
                  settings.fontFamily === 'serif' ? 'font-prose-serif' : 'font-prose-sans'
                }`}
                style={{
                  fontSize: `${Math.round(settings.fontSize * (wikiFitWidth ? 1 : wikiZoom) * 10) / 10}px`,
                }}
              >
                {/* Page meta & source file chips */}
                <div className="mb-6 pb-4 border-b space-y-2.5 font-prose-sans" style={{ borderColor: 'var(--border)' }}>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
                        {pageHistory.length > 0 && (
                          <button
                            type="button"
                            onClick={handleBackPrevWikiPage}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10.5px] cursor-pointer hover:opacity-80"
                            style={{
                              backgroundColor: 'var(--accent-soft)',
                              borderColor: 'var(--accent-border)',
                              color: 'var(--accent)',
                            }}
                            title="返回上一浏览的 Wiki 章节"
                          >
                            <ArrowLeft className="w-3 h-3" />
                            <span>返回上一章</span>
                          </button>
                        )}
                        <span>{activeWiki.title} · Wiki 章节</span>
                      </div>
                      {activePage.description && (
                        <div className="text-xs mt-1" style={{ color: 'var(--ink-muted)' }}>
                          {activePage.description}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div
                        className="flex items-center rounded-lg border p-0.5 text-[11px]"
                        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--chrome)' }}
                        title="切换 Wiki 文档深度"
                      >
                        <button
                          type="button"
                          onClick={() => setDepth('deep')}
                          className="px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                          style={{
                            backgroundColor: depth === 'deep' ? 'var(--sheet)' : 'transparent',
                            color: depth === 'deep' ? 'var(--accent)' : 'var(--ink-muted)',
                            fontWeight: depth === 'deep' ? 600 : 400,
                          }}
                        >
                          源码精讲
                        </button>
                        <button
                          type="button"
                          onClick={() => setDepth('overview')}
                          className="px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                          style={{
                            backgroundColor: depth === 'overview' ? 'var(--sheet)' : 'transparent',
                            color: depth === 'overview' ? 'var(--ink)' : 'var(--ink-muted)',
                            fontWeight: depth === 'overview' ? 600 : 400,
                          }}
                        >
                          精炼概览
                        </button>
                      </div>
                      {activePage.content && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setStudyScope('page');
                            setActiveStudyId(null);
                            setMode('study');
                          }}
                          className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs cursor-pointer disabled:opacity-40 hover:border-blue-400 transition-colors"
                          style={{
                            borderColor: 'var(--accent-border)',
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent)',
                          }}
                          title="基于本节 Wiki 生成深度学习教程/复刻指南/自测题"
                        >
                          <GraduationCap className="w-3.5 h-3.5" />
                          <span>生成精学</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => generateSinglePage(activeWiki, activePage.id)}
                        className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs cursor-pointer disabled:opacity-40 hover:bg-black/5"
                        style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${streamingPageId === activePage.id ? 'animate-spin' : ''}`} />
                        <span>{activePage.content ? (depth === 'deep' ? '精讲重生成' : '重新生成') : '立即生成'}</span>
                      </button>
                    </div>
                  </div>

                  {activePage.sourceFiles.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10.5px]" style={{ color: 'var(--ink-subtle)' }}>
                        关联源码：
                      </span>
                      {activePage.sourceFiles.map((rel) => (
                        <button
                          key={rel}
                          type="button"
                          onClick={() => handleClickSourceChip(rel)}
                          className="flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono-code cursor-pointer hover:border-blue-400 transition-colors"
                          style={{
                            backgroundColor: 'var(--chrome)',
                            borderColor: 'var(--border)',
                            color: 'var(--ink-body)',
                          }}
                          title="点击在阅读器中打开该源码文件"
                        >
                          <FileCode2 className="w-3 h-3 opacity-70" />
                          <span>{rel}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {activePage.error && (
                  <div className="mb-4 rounded-xl border border-red-300 bg-red-50 text-red-700 p-3 text-xs font-prose-sans">
                    生成失败：{activePage.error}
                  </div>
                )}

                {activePage.content ? (
                  <>
                    {staleMap[activePage.id] && (
                      <div
                        className="mb-4 rounded-xl border px-3.5 py-2 text-xs font-prose-sans flex flex-wrap items-center justify-between gap-2"
                        style={{
                          backgroundColor: 'var(--mark-bg)',
                          borderColor: 'var(--mark-border)',
                          color: '#713f12',
                        }}
                      >
                        <span>
                          检测到关联源码已更新：{staleMap[activePage.id].join('、')}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => generateSinglePage(activeWiki, activePage.id)}
                          className="px-2 py-0.5 rounded bg-white/85 border border-amber-400 text-amber-900 font-medium cursor-pointer hover:bg-white disabled:opacity-50"
                        >
                          立即刷新本页
                        </button>
                      </div>
                    )}
                    <MarkdownViewer
                      content={activePage.content}
                      theme={settings.theme}
                      isStreaming={streamingPageId === activePage.id}
                      onExplainCode={onExplainCode}
                      onOpenSourceRef={handleClickSourceChip}
                      onPeekSourceRef={handlePeekSourceRef}
                      onOpenWikiPage={handleOpenWikiPage}
                      onFixMermaid={handleFixMermaidInPage}
                    />
                    {streamingPageId === activePage.id && (
                      <div className="mt-4 flex items-center gap-2 text-xs font-prose-sans" style={{ color: 'var(--accent)' }}>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Gemini 正在流式编写本页内容…</span>
                      </div>
                    )}
                  </>
                ) : streamingPageId === activePage.id ? (
                  <div className="py-16 flex flex-col items-center gap-3 text-xs font-prose-sans" style={{ color: 'var(--ink-muted)' }}>
                    <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--accent)' }} />
                    <span>正在读取关联源码并调用 Gemini 生成 Wiki…</span>
                  </div>
                ) : (
                  <div className="py-16 text-center space-y-4 font-prose-sans">
                    <div className="text-sm font-medium" style={{ color: 'var(--ink-muted)' }}>
                      此章节尚未生成
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => generateSinglePage(activeWiki, activePage.id)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-40 hover:opacity-90 inline-flex items-center gap-1.5"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>立即用 Gemini 生成本页</span>
                    </button>
                  </div>
                )}

                {/* Prev / Next Chapter Footer */}
                {(prevPage || nextPage) && (
                  <div
                    className="mt-10 pt-5 border-t grid sm:grid-cols-2 gap-3 font-prose-sans"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    {prevPage ? (
                      <button
                        type="button"
                        onClick={() => handleOpenWikiPage(prevPage.id)}
                        className="text-left p-3 rounded-xl border cursor-pointer hover:border-blue-400 transition-colors"
                        style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
                      >
                        <div className="text-[10.5px]" style={{ color: 'var(--ink-subtle)' }}>← 上一章</div>
                        <div className="text-xs font-semibold truncate mt-0.5" style={{ color: 'var(--ink)' }}>
                          {prevPage.title}
                        </div>
                      </button>
                    ) : <div />}
                    {nextPage && (
                      <button
                        type="button"
                        onClick={() => handleOpenWikiPage(nextPage.id)}
                        className="text-right p-3 rounded-xl border cursor-pointer hover:border-blue-400 transition-colors"
                        style={{ backgroundColor: 'var(--paper)', borderColor: 'var(--border)' }}
                      >
                        <div className="text-[10.5px]" style={{ color: 'var(--ink-subtle)' }}>下一章 →</div>
                        <div className="text-xs font-semibold truncate mt-0.5" style={{ color: 'var(--ink)' }}>
                          {nextPage.title}
                        </div>
                      </button>
                    )}
                  </div>
                )}
              </article>
              </GlassSurface>
              </div>
            </div>
          ) : null
        ) : mode === 'study' ? (
          activeStudyDoc ? (
            <div className="flex-1 overflow-auto px-4 py-6">
              <div
                className="mx-auto transition-[width,max-width] duration-150"
                style={{
                  width: wikiFitWidth
                    ? '100%'
                    : `${Math.round(Math.max(settings.lineWidth, 860) * wikiZoom)}px`,
                  maxWidth: wikiFitWidth ? '100%' : wikiZoom > 1 ? 'none' : '100%',
                }}
              >
              <GlassSurface
                width="100%"
                height="auto"
                borderRadius={18}
                refraction={false}
                backgroundOpacity={0.35}
                className="glass-surface--panel glass-surface--reading"
              >
              <article
                className={`w-full px-8 sm:px-12 py-9 ${
                  settings.fontFamily === 'serif' ? 'font-prose-serif' : 'font-prose-sans'
                }`}
                style={{
                  fontSize: `${Math.round(settings.fontSize * (wikiFitWidth ? 1 : wikiZoom) * 10) / 10}px`,
                  backgroundColor: 'var(--sheet)',
                  borderColor: 'var(--border)',
                  boxShadow: 'var(--shadow-sheet)',
                }}
              >
                <div className="mb-6 pb-4 border-b flex flex-wrap items-center justify-between gap-3 font-prose-sans" style={{ borderColor: 'var(--border)' }}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>{getStudyStyleLabel(activeStudyDoc.style)}</span>
                      <span className="opacity-60">·</span>
                      <span style={{ color: 'var(--ink-subtle)' }}>
                        {activeStudyDoc.scope === 'all'
                          ? `基于全站 Wiki（${doneCount} 页）`
                          : `基于章节：${activeStudyDoc.sourcePageTitle || ''}`}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={!activeStudyDoc.content.trim()}
                      onClick={() => handleOpenStudyInReader(activeStudyDoc)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs cursor-pointer disabled:opacity-40 hover:border-blue-400"
                      style={{
                        borderColor: 'var(--accent-border)',
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                      title="以独立标签页在阅读器中打开（支持完整目录与进度记忆）"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>在阅读器中打开</span>
                    </button>
                    <button
                      type="button"
                      disabled={!activeStudyDoc.content.trim()}
                      onClick={() => handleCopyStudyDoc(activeStudyDoc)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs cursor-pointer disabled:opacity-40 hover:bg-black/5"
                      style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
                    >
                      {copiedStudyId === activeStudyDoc.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedStudyId === activeStudyDoc.id ? '已复制' : '复制 MD'}</span>
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <div className="mb-4 rounded-xl border border-red-300 bg-red-50 text-red-700 p-3 text-xs font-prose-sans">
                    {errorMsg}
                  </div>
                )}

                {activeStudyDoc.content ? (
                  <>
                    <MarkdownViewer
                      content={activeStudyDoc.content}
                      theme={settings.theme}
                      isStreaming={streamingStudyId === activeStudyDoc.id}
                      onExplainCode={onExplainCode}
                      onOpenSourceRef={handleClickSourceChip}
                      onPeekSourceRef={handlePeekSourceRef}
                      onOpenWikiPage={handleOpenWikiPage}
                      onFixMermaid={handleFixMermaidInPage}
                    />
                    {streamingStudyId === activeStudyDoc.id && (
                      <div className="mt-4 flex items-center gap-2 text-xs font-prose-sans" style={{ color: 'var(--accent)' }}>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>AI 正在提炼并编写深度学习文档…</span>
                      </div>
                    )}
                  </>
                ) : streamingStudyId === activeStudyDoc.id ? (
                  <div className="py-16 flex flex-col items-center gap-3 text-xs font-prose-sans" style={{ color: 'var(--ink-muted)' }}>
                    <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--accent)' }} />
                    <span>正在基于 DeepWiki 内容重组知识结构并编写学习文档…</span>
                  </div>
                ) : null}
              </article>
              </GlassSurface>
              </div>
            </div>
          ) : (
            /* Study Doc Generator Landing */
            <div className="flex-1 overflow-y-auto px-6 py-8">
              <div className="max-w-3xl mx-auto space-y-6">
                <div>
                  <div className="flex items-center gap-2 mb-1.5" style={{ color: 'var(--accent)' }}>
                    <GraduationCap className="w-5 h-5" />
                    <span className="text-xs font-semibold">AI 深度学习文档工坊</span>
                  </div>
                  <h2 className="text-xl font-bold tracking-tight" style={{ color: 'var(--ink)' }}>
                    把「{activeWiki.title}」的 Wiki 变成可系统掌握的学习材料
                  </h2>
                  <p className="text-xs mt-1.5 leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                    选择一种学习模式和覆盖范围，AI 会基于已生成的 DeepWiki 内容重新组织学习路径，输出带原理拆解、代码示例、对比表、练习题和折叠参考答案的精学文档。
                  </p>
                </div>

                {/* Scope selector */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                    1. 选择知识范围
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setStudyScope('all')}
                      className="p-3 rounded-xl border text-left cursor-pointer transition-colors"
                      style={{
                        borderColor: studyScope === 'all' ? 'var(--accent)' : 'var(--border)',
                        backgroundColor: studyScope === 'all' ? 'var(--accent-soft)' : 'var(--sheet)',
                      }}
                    >
                      <div className="text-xs font-semibold" style={{ color: 'var(--ink)' }}>
                        整套项目 Wiki（推荐）
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                        汇总当前已生成的全部 {doneCount} 个章节，形成系统学习手册
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudyScope('page')}
                      className="p-3 rounded-xl border text-left cursor-pointer transition-colors"
                      style={{
                        borderColor: studyScope === 'page' ? 'var(--accent)' : 'var(--border)',
                        backgroundColor: studyScope === 'page' ? 'var(--accent-soft)' : 'var(--sheet)',
                      }}
                    >
                      <div className="text-xs font-semibold truncate" style={{ color: 'var(--ink)' }}>
                        仅当前章节：{activePage?.title || '未选择'}
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                        聚焦单个模块深挖吃透，生成速度更快、细节更密
                      </div>
                    </button>
                  </div>
                </div>

                {/* Style selector */}
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                    2. 选择学习文档风格
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    {STUDY_STYLES.map((s) => {
                      const selected = studyStyle === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setStudyStyle(s.id)}
                          className="p-3.5 rounded-xl border text-left cursor-pointer transition-colors"
                          style={{
                            borderColor: selected ? 'var(--accent)' : 'var(--border)',
                            backgroundColor: selected ? 'var(--accent-soft)' : 'var(--sheet)',
                          }}
                        >
                          <div className="text-xs font-semibold" style={{ color: selected ? 'var(--accent)' : 'var(--ink)' }}>
                            {s.label}
                          </div>
                          <div className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                            {s.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {errorMsg && (
                  <div className="rounded-xl border border-red-300 bg-red-50 text-red-700 p-3 text-xs">
                    {errorMsg}
                  </div>
                )}

                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={isBusy || doneCount === 0}
                    onClick={() => handleGenerateStudyDoc()}
                    className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-40 hover:opacity-90 flex items-center gap-2"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>生成「{getStudyStyleLabel(studyStyle)}」</span>
                  </button>
                  {doneCount === 0 && (
                    <span className="text-xs" style={{ color: 'var(--ink-subtle)' }}>
                      请先回到「章节」生成至少 1 页 Wiki
                    </span>
                  )}
                </div>
              </div>
            </div>
          )
        ) : (
          /* Repo Q&A (Ask) mode */
          <div className="flex-1 flex flex-col min-h-0 max-w-4xl w-full mx-auto px-6 py-5">
            <div ref={qaScrollRef} className="flex-1 overflow-y-auto space-y-4 pb-4">
              {activeWiki.qaHistory.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center mb-3 border"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent-border)',
                      color: 'var(--accent)',
                    }}
                  >
                    <MessageSquare className="w-6 h-6" />
                  </div>
                  <div className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                    向整个「{activeWiki.title}」代码库提问
                  </div>
                  <p className="text-xs mt-1.5 max-w-md leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                    Folio 会自动在本地仓库中检索最相关的源码文件作为上下文，并调用 Gemini 给出带源码路径引用的准确解答。
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {[
                      '这个项目的核心入口和启动流程是什么？',
                      '主要模块之间是如何通信协作的？',
                      '如果要新增一个功能，应该改哪些文件？',
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAskInput(preset)}
                        className="px-3 py-1.5 rounded-full border text-xs cursor-pointer hover:border-blue-400"
                        style={{
                          backgroundColor: 'var(--sheet)',
                          borderColor: 'var(--border)',
                          color: 'var(--ink-muted)',
                        }}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                activeWiki.qaHistory.map((turn, turnIdx) => (
                  <div
                    key={turn.id}
                    className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`rounded-2xl px-4 py-3 border ${
                        turn.role === 'user' ? 'max-w-[80%] text-sm' : 'w-full'
                      }`}
                      style={{
                        backgroundColor: turn.role === 'user' ? 'var(--accent-soft)' : 'var(--sheet)',
                        borderColor: turn.role === 'user' ? 'var(--accent-border)' : 'var(--border)',
                        color: 'var(--ink)',
                      }}
                    >
                      {turn.role === 'user' ? (
                        <div>{turn.content}</div>
                      ) : (
                        <div className="space-y-2.5">
                          {turn.citations && turn.citations.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b" style={{ borderColor: 'var(--border)' }}>
                              <span className="text-[10.5px]" style={{ color: 'var(--ink-subtle)' }}>
                                检索参考：
                              </span>
                              {turn.citations.map((rel) => (
                                <button
                                  key={rel}
                                  type="button"
                                  onClick={() => handleClickSourceChip(rel)}
                                  className="px-1.5 py-0.5 rounded border text-[10.5px] font-mono-code cursor-pointer hover:border-blue-400"
                                  style={{
                                    backgroundColor: 'var(--chrome)',
                                    borderColor: 'var(--border)',
                                    color: 'var(--ink-muted)',
                                  }}
                                >
                                  {rel}
                                </button>
                              ))}
                            </div>
                          )}
                          {turn.content ? (
                            <MarkdownViewer
                              content={turn.content}
                              theme={settings.theme}
                              compact
                              isStreaming={isAsking && turnIdx === activeWiki.qaHistory.length - 1}
                              onExplainCode={onExplainCode}
                              onOpenSourceRef={handleClickSourceChip}
                              onPeekSourceRef={handlePeekSourceRef}
                            />
                          ) : (
                            <div className="flex items-center gap-2 text-xs py-1" style={{ color: 'var(--ink-subtle)' }}>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--accent)' }} />
                              <span>正在检索源码并生成回答…</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
              {errorMsg && (
                <div className="rounded-xl border border-red-300 bg-red-50 text-red-700 p-3 text-xs">
                  {errorMsg}
                </div>
              )}
            </div>

            <form
              onSubmit={handleAskRepo}
              className="shrink-0 rounded-2xl border p-2.5 flex items-end gap-2"
              style={{
                backgroundColor: 'var(--sheet)',
                borderColor: 'var(--border-strong)',
                boxShadow: 'var(--shadow-sheet)',
              }}
            >
              <textarea
                rows={2}
                value={askInput}
                onChange={(e) => setAskInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleAskRepo(e);
                  }
                }}
                placeholder={`针对「${activeWiki.title}」提问…（Enter 发送，Shift+Enter 换行）`}
                className="flex-1 resize-none bg-transparent px-2 py-1 text-sm outline-none"
                style={{ color: 'var(--ink)' }}
              />
              {isAsking ? (
                <button
                  type="button"
                  onClick={stopGeneration}
                  className="h-9 px-3 rounded-xl bg-red-500 text-white cursor-pointer flex items-center gap-1 text-xs"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>停止</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!askInput.trim()}
                  className="h-9 px-3.5 rounded-xl text-white cursor-pointer disabled:opacity-35 flex items-center gap-1 text-xs font-medium"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>提问</span>
                </button>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
