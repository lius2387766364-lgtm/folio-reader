export type ReadingTheme = 'paper' | 'sepia' | 'night';
export type FontFamily = 'serif' | 'sans';
export type AiProvider = 'agy' | 'gemini-api' | 'deepseek-api';

export type AiActionType =
  | 'explain'
  | 'code'
  | 'doc-context'
  | 'translate-zh'
  | 'translate-en'
  | 'summarize'
  | 'custom';

export interface RecentFile {
  path: string;
  name: string;
  ext: string;
  size: number;
  lastOpened: number;
}

export interface NoteItem {
  id: string;
  filePath: string;
  quote: string;
  action: AiActionType;
  label: string;
  response: string;
  createdAt: number;
  page?: number;
}

export interface ReadingProgress {
  scrollTop?: number;
  page?: number;
  videoTime?: number;
  updatedAt: number;
}

export interface AppSettings {
  theme: ReadingTheme;
  fontFamily: FontFamily;
  fontSize: number;
  lineWidth: number;
  fitWidth?: boolean;
  aiProvider: AiProvider;
  agyModel: string;
  geminiApiKey: string;
  geminiModel: string;
  deepseekApiKey?: string;
  deepseekModel?: string;
  targetLang: string;
  cloudyPath?: string;
}

export interface LeetCodeSubmission {
  id: string;
  frontendId?: string;
  title: string;
  titleSlug: string;
  timestamp: number;
  dateKey: string; // YYYY-MM-DD
  url: string;
  manual?: boolean;
}

export interface LeetCodeProfile {
  realName?: string;
  easy: number;
  medium: number;
  hard: number;
  total: number;
  streak: number;
  activeDays: number;
}

export interface LeetCodeState {
  username: string;
  site: 'cn' | 'com';
  lastSyncedAt?: number;
  profile?: LeetCodeProfile;
  calendar: Record<string, number>;
  recentSolved: LeetCodeSubmission[];
  manualSolved?: LeetCodeSubmission[];
}

export interface FolioStore {
  recentFiles: RecentFile[];
  pinnedFolders: string[];
  notes: Record<string, NoteItem[]>;
  progress: Record<string, ReadingProgress>;
  readingTime?: Record<string, number>; // YYYY-MM-DD -> seconds
  leetcode?: LeetCodeState;
  settings: AppSettings;
}

export interface FileEntry {
  name: string;
  path: string;
  isDir: boolean;
  ext?: string;
  children?: FileEntry[];
}

export interface FolderSearchHit {
  path: string;
  name: string;
  relPath: string;
  line: number;
  snippet: string;
}

export interface LoadedDocument {
  path: string;
  name: string;
  ext: string;
  size: number;
  mtime: number;
  isBinary: boolean;
  isVideo?: boolean;
  text?: string;
  data?: Uint8Array;
  isVirtual?: boolean;
}

export interface TocItem {
  id: string;
  level: number;
  text: string;
  page?: number;
}

export interface SelectionSnapshot {
  text: string;
  surrounding: string;
  page?: number;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  action?: AiActionType;
  label?: string;
  timestamp: number;
}

export interface AiSession {
  id: string;
  filePath: string;
  docName: string;
  quote: string;
  surrounding: string;
  page?: number;
  turns: ChatTurn[];
}

export interface AiModelOption {
  id: string;
  label: string;
}

export interface AiStatus {
  agyAvailable: boolean;
  agyPath: string;
  agyModels: AiModelOption[];
  geminiApiModels: AiModelOption[];
  deepseekApiModels?: AiModelOption[];
}

export interface ContextMenuState {
  x: number;
  y: number;
  selection: SelectionSnapshot;
}

/* ---------------- DeepWiki Types ---------------- */
export interface WikiPageData {
  id: string;
  title: string;
  description: string;
  sourceFiles: string[];
  content: string;
  status: 'pending' | 'generating' | 'done' | 'error';
  error?: string;
  generatedAt?: number;
  sourceMtimes?: Record<string, number>;
}

export interface WikiQaTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: string[];
  timestamp: number;
}

export type StudyDocStyle = 'tutorial' | 'rebuild' | 'architecture' | 'quiz' | 'feynman';

export interface StudyDocItem {
  id: string;
  title: string;
  style: StudyDocStyle;
  scope: 'all' | 'page';
  sourcePageId?: string;
  sourcePageTitle?: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface WikiProject {
  id: string;
  title: string;
  summary: string;
  repoPath: string;
  repoUrl?: string;
  fileCount: number;
  treeText: string;
  pages: WikiPageData[];
  qaHistory: WikiQaTurn[];
  studyDocs?: StudyDocItem[];
  updatedAt: number;
}

export interface WikiSummary {
  id: string;
  title: string;
  repoPath: string;
  repoUrl: string;
  summary: string;
  pageCount: number;
  generatedCount: number;
  updatedAt: number;
}

export interface RepoScanResult {
  id: string;
  repoPath: string;
  name: string;
  fileCount: number;
  files: string[];
  treeText: string;
  readme: string;
  manifests: Array<{ relPath: string; content: string }>;
}

export interface RepoFileSnippet {
  relPath: string;
  content: string;
  truncated?: boolean;
  score?: number;
}

export interface MusicTrack {
  id: number;
  name: string;
  artist: string;
  album: string;
  cover: string;
  durationMs: number;
}

export interface MusicPlaylist {
  id: number;
  name: string;
  cover: string;
  trackCount: number;
  playCount: number;
}

declare global {
  interface Window {
    folio: {
      storeLoad: () => Promise<FolioStore>;
      storeSave: (data: FolioStore) => Promise<boolean>;
      openFilesDialog: () => Promise<string[]>;
      openFolderDialog: () => Promise<string | null>;
      openSubtitleDialog: () => Promise<{ path: string; name: string; text: string } | null>;
      readFile: (filePath: string) => Promise<LoadedDocument>;
      readDirTree: (folderPath: string) => Promise<FileEntry[]>;
      searchInFolder: (folderPath: string, query: string) => Promise<FolderSearchHit[]>;
      revealInExplorer: (filePath: string) => Promise<void>;
      getUserDataPath: () => Promise<string>;
      openExternal: (url: string) => Promise<void>;
      wikiList: () => Promise<WikiSummary[]>;
      wikiLoad: (wikiId: string) => Promise<WikiProject | null>;
      wikiSave: (wiki: WikiProject) => Promise<WikiProject>;
      wikiDelete: (wikiId: string) => Promise<boolean>;
      wikiScan: (repoPath: string) => Promise<RepoScanResult>;
      wikiReadFiles: (repoPath: string, relPaths: string[]) => Promise<RepoFileSnippet[]>;
      wikiRetrieve: (repoPath: string, query: string, topK?: number) => Promise<RepoFileSnippet[]>;
      wikiCloneRepo: (rawUrl: string) => Promise<{ repoPath: string; repoUrl: string; reused: boolean }>;
      wikiJoinPath: (base: string, rel: string) => Promise<string>;
      wikiGetSourceMtimes: (repoPath: string, relPaths: string[]) => Promise<Record<string, number>>;
      wikiCheckStale: (repoPath: string, pages: WikiPageData[]) => Promise<Record<string, string[]>>;
      wikiExportFolder: (wiki: WikiProject) => Promise<{ outDir: string; exportedPages: number; exportedStudy: number } | null>;
      leetcodeSync: (payload: { username: string; site: 'cn' | 'com' }) => Promise<LeetCodeState>;
      cloudyDetect: (customPath?: string) => Promise<{ installed: boolean; exePath: string | null; running: boolean }>;
      cloudyPick: () => Promise<string | null>;
      cloudyLaunch: (customPath?: string) => Promise<{ launched: boolean; exePath: string }>;
      musicStatus: () => Promise<{
        loggedIn: boolean;
        profile: { userId: number; nickname: string; avatarUrl: string } | null;
      }>;
      musicQrStart: () => Promise<{ key: string; qrimg: string }>;
      musicQrCheck: (key: string) => Promise<{ code: number; message: string }>;
      musicLogout: () => Promise<{ ok: boolean }>;
      musicSearch: (keywords: string, limit?: number) => Promise<MusicTrack[]>;
      musicPersonalized: (limit?: number) => Promise<MusicPlaylist[]>;
      musicUserPlaylists: (uid: number) => Promise<MusicPlaylist[]>;
      musicPlaylistTracks: (id: number, limit?: number) => Promise<MusicTrack[]>;
      musicDailySongs: () => Promise<MusicTrack[]>;
      musicSongUrl: (id: number) => Promise<{ url: string; br: number; level: string }>;
      musicLyric: (id: number) => Promise<{ lrc: string; tlyric: string }>;
      lyricToggle: () => Promise<{ open: boolean }>;
      lyricStatus: () => Promise<{ open: boolean }>;
      lyricUpdate: (payload: { text: string; trans?: string; trackName?: string }) => Promise<boolean>;
      getPathForFile: (file: File) => string;
      aiStatus: () => Promise<AiStatus>;
      aiStream: (payload: {
        requestId: string;
        provider: AiProvider;
        model: string;
        prompt: string;
        apiKey?: string;
      }) => Promise<void>;
      aiCancel: (requestId: string) => Promise<boolean>;
      onAiChunk: (cb: (data: { requestId: string; delta: string }) => void) => () => void;
      onAiDone: (cb: (data: { requestId: string; cancelled?: boolean }) => void) => () => void;
      onAiError: (cb: (data: { requestId: string; error: string }) => void) => () => void;
      onOpenFile: (cb: (filePath: string) => void) => () => void;
    };
  }
}
