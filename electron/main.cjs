const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');
const wikiEngine = require('./wiki.cjs');
const leetcodeEngine = require('./leetcode.cjs');
const musicEngine = require('./music.cjs');

const BINARY_EXTS = new Set(['.pdf', '.docx']);
const VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov', '.m4v', '.mkv', '.ogg', '.ogv']);
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.hg',
  '.svn',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '__pycache__',
  '.venv',
  'venv',
  'target',
  '.cache',
]);

const SUPPORTED_EXTS = new Set([
  '.md', '.markdown', '.mdx', '.mkd',
  '.pdf',
  '.docx',
  '.html', '.htm',
  '.csv', '.tsv',
  '.ipynb',
  '.txt', '.text', '.rst', '.adoc', '.log',
  '.js', '.mjs', '.cjs', '.jsx',
  '.ts', '.mts', '.cts', '.tsx',
  '.py', '.pyw',
  '.java', '.kt', '.kts', '.scala', '.groovy',
  '.go', '.rs', '.rb', '.php', '.swift', '.dart',
  '.c', '.h', '.cpp', '.cc', '.cxx', '.hpp', '.hh', '.cs',
  '.sql', '.graphql', '.gql',
  '.json', '.jsonc', '.jsonl', '.yaml', '.yml', '.toml', '.ini', '.cfg', '.env', '.xml', '.svg',
  '.css', '.scss', '.sass', '.less', '.vue', '.svelte', '.astro',
  '.sh', '.bash', '.zsh', '.fish', '.ps1', '.psm1', '.bat', '.cmd',
  '.dockerfile', '.makefile', '.cmake', '.lua', '.r', '.m', '.tex',
  '.mp4', '.webm', '.mov', '.m4v', '.mkv', '.ogg', '.ogv',
]);

const DIALOG_FILTERS = [
  {
    name: '所有支持文档',
    extensions: [
      'md', 'markdown', 'mdx', 'pdf', 'docx', 'html', 'htm', 'csv', 'tsv', 'ipynb', 'txt', 'rst', 'log',
      'js', 'jsx', 'ts', 'tsx', 'py', 'java', 'go', 'rs', 'c', 'cpp', 'h', 'hpp', 'cs', 'json', 'yaml',
      'yml', 'toml', 'xml', 'sql', 'sh', 'ps1', 'css', 'scss', 'vue', 'svelte', 'rb', 'php', 'swift', 'kt',
      'mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogg', 'ogv',
    ],
  },
  { name: 'Markdown / 文档', extensions: ['md', 'markdown', 'mdx', 'txt', 'rst', 'log'] },
  { name: 'PDF 文档', extensions: ['pdf'] },
  { name: 'Word 文档', extensions: ['docx'] },
  { name: '视频文件', extensions: ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogg', 'ogv'] },
  { name: 'Notebook / 数据', extensions: ['ipynb', 'csv', 'tsv', 'json', 'yaml', 'yml', 'toml', 'html', 'htm'] },
  { name: '代码文件', extensions: ['js', 'jsx', 'ts', 'tsx', 'py', 'java', 'go', 'rs', 'c', 'cpp', 'h', 'hpp', 'cs', 'sql', 'sh', 'ps1', 'css', 'vue', 'svelte'] },
  { name: '所有文件', extensions: ['*'] },
];

const DEFAULT_STORE = {
  recentFiles: [],
  pinnedFolders: [],
  notes: {},
  progress: {},
  readingTime: {},
  leetcode: {
    username: '',
    site: 'cn',
    calendar: {},
    recentSolved: [],
    manualSolved: [],
  },
  settings: {
    theme: 'paper',
    fontFamily: 'serif',
    fontSize: 16,
    lineWidth: 780,
    aiProvider: 'agy',
    agyModel: 'gemini-4-hydrogen-low',
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash',
    targetLang: 'zh-CN',
  },
};

const activeJobs = new Map();
const warmAgyPool = new Map(); // model -> { proc, timer }
const WARM_TTL_MS = 10 * 60 * 1000;
let mainWindow = null;
let lyricWindow = null;
let lyricEnabled = false;
let lastLyricPayload = { text: '♪ Folio 桌面歌词', trans: '', trackName: '' };

function buildLyricWindowHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: transparent;
    font-family: "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif;
  }
  .wrap {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 8px 24px;
    border-radius: 14px;
    -webkit-app-region: drag;
    transition: background-color 0.2s ease;
  }
  .wrap:hover {
    background: rgba(15, 23, 42, 0.28);
  }
  .main {
    font-size: 28px;
    font-weight: 700;
    line-height: 1.25;
    color: #ffffff;
    text-align: center;
    max-width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    letter-spacing: 0.5px;
    text-shadow:
      0 2px 6px rgba(0, 0, 0, 0.85),
      0 0 2px rgba(0, 0, 0, 0.95),
      0 0 14px rgba(225, 29, 72, 0.55);
  }
  .trans {
    margin-top: 4px;
    font-size: 15px;
    font-weight: 500;
    color: rgba(248, 250, 252, 0.92);
    text-align: center;
    max-width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-shadow:
      0 1px 4px rgba(0, 0, 0, 0.9),
      0 0 2px rgba(0, 0, 0, 0.95);
  }
</style>
</head>
<body>
  <div class="wrap" title="按住可拖动桌面歌词位置">
    <div id="main" class="main">♪ Folio 桌面歌词</div>
    <div id="trans" class="trans"></div>
  </div>
  <script>
    window.__setLyric = function(text, trans) {
      var m = document.getElementById('main');
      var t = document.getElementById('trans');
      if (m) m.textContent = text || '';
      if (t) {
        t.textContent = trans || '';
        t.style.display = trans ? 'block' : 'none';
      }
    };
  </script>
</body>
</html>`;
}

function createOrShowLyricWindow() {
  if (lyricWindow && !lyricWindow.isDestroyed()) {
    lyricWindow.showInactive();
    return lyricWindow;
  }
  const { screen } = require('electron');
  const display = screen.getPrimaryDisplay();
  const wa = display.workArea;
  const width = Math.min(820, Math.max(520, wa.width - 80));
  const height = 108;
  const x = Math.round(wa.x + (wa.width - width) / 2);
  const y = Math.round(wa.y + wa.height - height - 28);

  lyricWindow = new BrowserWindow({
    width,
    height,
    x,
    y,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    focusable: false,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  lyricWindow.setAlwaysOnTop(true, 'screen-saver');
  lyricWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  lyricWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(buildLyricWindowHtml())}`);
  lyricWindow.webContents.once('did-finish-load', () => {
    pushLyricToWindow(lastLyricPayload);
  });
  lyricWindow.on('closed', () => {
    lyricWindow = null;
    lyricEnabled = false;
  });
  return lyricWindow;
}

function pushLyricToWindow(payload) {
  if (!lyricWindow || lyricWindow.isDestroyed()) return;
  const text = JSON.stringify(String(payload?.text || ''));
  const trans = JSON.stringify(String(payload?.trans || ''));
  lyricWindow.webContents.executeJavaScript(`window.__setLyric && window.__setLyric(${text}, ${trans});`).catch(() => {});
}

function closeLyricWindow() {
  if (lyricWindow && !lyricWindow.isDestroyed()) {
    lyricWindow.close();
  }
  lyricWindow = null;
  lyricEnabled = false;
}

function disposeWarmProcess(model) {
  const entry = warmAgyPool.get(model);
  if (!entry) return;
  warmAgyPool.delete(model);
  if (entry.timer) clearTimeout(entry.timer);
  try {
    entry.proc.kill('SIGTERM');
  } catch {}
}

function disposeAllWarmProcesses() {
  for (const model of Array.from(warmAgyPool.keys())) {
    disposeWarmProcess(model);
  }
}

function spawnAgyProcess(model) {
  const agyExe = resolveAgyExecutable();
  if (!agyExe) return null;
  const args = [
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--disable-slash-commands',
    '--print-timeout', '240s',
  ];
  if (model) args.push('--model', model);
  return spawn(agyExe, args, {
    cwd: getIsolatedCwd(),
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
}

function prewarmAgy(model) {
  const key = model || 'gemini-4-hydrogen-low';
  if (warmAgyPool.has(key)) return;
  const proc = spawnAgyProcess(key);
  if (!proc) return;
  const timer = setTimeout(() => disposeWarmProcess(key), WARM_TTL_MS);
  const entry = { proc, timer };
  warmAgyPool.set(key, entry);
  proc.once('exit', () => {
    if (warmAgyPool.get(key) === entry) {
      warmAgyPool.delete(key);
      clearTimeout(timer);
    }
  });
  proc.once('error', () => {
    if (warmAgyPool.get(key) === entry) {
      warmAgyPool.delete(key);
      clearTimeout(timer);
    }
  });
}

function acquireAgyProcess(model) {
  const key = model || 'gemini-4-hydrogen-low';
  const entry = warmAgyPool.get(key);
  if (entry) {
    warmAgyPool.delete(key);
    clearTimeout(entry.timer);
    if (entry.proc && !entry.proc.killed && entry.proc.exitCode === null) {
      return entry.proc;
    }
  }
  return spawnAgyProcess(key);
}

function getStorePath() {
  return path.join(app.getPath('userData'), 'folio-store.json');
}

function loadStore() {
  try {
    const file = getStorePath();
    if (!fs.existsSync(file)) return structuredClone(DEFAULT_STORE);
    const parsed = JSON.parse(fs.readFileSync(file, 'utf-8'));
    return {
      ...DEFAULT_STORE,
      ...parsed,
      settings: { ...DEFAULT_STORE.settings, ...(parsed.settings || {}) },
      notes: parsed.notes || {},
      progress: parsed.progress || {},
      recentFiles: Array.isArray(parsed.recentFiles) ? parsed.recentFiles : [],
      pinnedFolders: Array.isArray(parsed.pinnedFolders) ? parsed.pinnedFolders : [],
    };
  } catch (err) {
    console.error('Failed to load store:', err);
    return structuredClone(DEFAULT_STORE);
  }
}

function saveStore(data) {
  const file = getStorePath();
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, file);
  return true;
}

function resolveAgyExecutable() {
  if (process.env.AGY_PATH && fs.existsSync(process.env.AGY_PATH)) {
    return process.env.AGY_PATH;
  }
  const pathEntries = (process.env.PATH || '').split(path.delimiter);
  const candidates = process.platform === 'win32' ? ['agy.exe', 'agy.cmd', 'agy'] : ['agy'];
  for (const dir of pathEntries) {
    if (!dir) continue;
    for (const name of candidates) {
      const full = path.join(dir, name);
      if (fs.existsSync(full)) return full;
    }
  }
  if (process.platform === 'win32') {
    const winDefault = path.join(os.homedir(), 'AppData', 'Local', 'agy', 'bin', 'agy.exe');
    if (fs.existsSync(winDefault)) return winDefault;
  }
  return null;
}

function getIsolatedCwd() {
  const dir = path.join(os.tmpdir(), 'folio-reader-agy-empty');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function isSupportedFile(filePath) {
  const base = path.basename(filePath).toLowerCase();
  const ext = path.extname(base);
  if (SUPPORTED_EXTS.has(ext)) return true;
  if (['dockerfile', 'makefile', 'readme', 'license', 'changelog'].includes(base)) return true;
  return false;
}

function buildDirTree(rootPath, depth = 0, counter = { count: 0 }) {
  if (depth > 4 || counter.count > 600) return [];
  let entries = [];
  try {
    entries = fs.readdirSync(rootPath, { withFileTypes: true });
  } catch {
    return [];
  }
  const dirs = [];
  const files = [];
  for (const entry of entries) {
    if (counter.count > 600) break;
    if (entry.name.startsWith('.') && entry.name !== '.env.example') continue;
    const full = path.join(rootPath, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      counter.count += 1;
      const children = buildDirTree(full, depth + 1, counter);
      if (children.length > 0 || depth === 0) {
        dirs.push({ name: entry.name, path: full, isDir: true, children });
      }
    } else if (entry.isFile() && isSupportedFile(full)) {
      counter.count += 1;
      files.push({
        name: entry.name,
        path: full,
        isDir: false,
        ext: path.extname(entry.name).toLowerCase(),
      });
    }
  }
  dirs.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  files.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  return [...dirs, ...files];
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 960,
    minHeight: 620,
    title: 'Folio 墨阅',
    backgroundColor: '#F8FAFC',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
    },
  });

  Menu.setApplicationMenu(null);

  const devUrl = process.env.FOLIO_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  app.on('web-contents-created', (_event, contents) => {
    if (contents.getType() === 'webview') {
      contents.setWindowOpenHandler(({ url }) => {
        if (/^https?:\/\/([^/]*\.)?(leetcode\.cn|leetcode\.com|github\.com|accounts\.google\.com|open\.weixin\.qq\.com|music\.163\.com|163\.com|music\.126\.net|126\.net|graph\.qq\.com|api\.weibo\.com)/i.test(url)) {
          contents.loadURL(url);
        } else if (url.startsWith('http://') || url.startsWith('https://')) {
          shell.openExternal(url);
        }
        return { action: 'deny' };
      });
    }
  });

  mainWindow.webContents.on('before-input-event', (_event, input) => {
    if (input.key === 'F12' && input.type === 'keyDown') {
      mainWindow.webContents.toggleDevTools();
    }
  });
}

function extractFileArg(argv) {
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg || arg.startsWith('-')) continue;
    if (fs.existsSync(arg) && fs.statSync(arg).isFile()) {
      return path.resolve(arg);
    }
  }
  return null;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      const fileArg = extractFileArg(argv);
      if (fileArg) {
        mainWindow.webContents.send('app:openFile', fileArg);
      }
    }
  });

  app.whenReady().then(() => {
    createWindow();
    // Pre-warm one agy process for instant first right-click Gemini response
    const initialStore = loadStore();
    if (initialStore.settings.aiProvider === 'agy') {
      setTimeout(() => prewarmAgy(initialStore.settings.agyModel), 1200);
    }
    const initialFile = extractFileArg(process.argv);
    if (initialFile && mainWindow) {
      mainWindow.webContents.once('did-finish-load', () => {
        mainWindow.webContents.send('app:openFile', initialFile);
      });
    }
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    closeLyricWindow();
    for (const cancel of activeJobs.values()) {
      try { cancel(); } catch {}
    }
    activeJobs.clear();
    disposeAllWarmProcesses();
    if (process.platform !== 'darwin') app.quit();
  });
}

// --- IPC Handlers ---

ipcMain.handle('store:load', () => loadStore());
ipcMain.handle('store:save', (_event, data) => saveStore(data));

ipcMain.handle('dialog:openFiles', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '打开文档',
    properties: ['openFile', 'multiSelections'],
    filters: DIALOG_FILTERS,
  });
  if (result.canceled) return [];
  return result.filePaths;
});

ipcMain.handle('dialog:openFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '打开文档文件夹',
    properties: ['openDirectory'],
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

ipcMain.handle('dialog:openSubtitle', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择字幕文件',
    properties: ['openFile'],
    filters: [
      { name: '字幕文件', extensions: ['srt', 'vtt', 'ass'] },
      { name: '所有文件', extensions: ['*'] },
    ],
  });
  if (result.canceled || !result.filePaths.length) return null;
  const subPath = result.filePaths[0];
  const text = fs.readFileSync(subPath, 'utf-8');
  return { path: subPath, name: path.basename(subPath), text };
});

ipcMain.handle('fs:readFile', async (_event, filePath) => {
  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  if (VIDEO_EXTS.has(ext)) {
    return {
      path: filePath,
      name: path.basename(filePath),
      ext,
      size: stat.size,
      mtime: stat.mtimeMs,
      isBinary: true,
      isVideo: true,
    };
  }
  const isBinary = BINARY_EXTS.has(ext);
  if (isBinary) {
    const buffer = fs.readFileSync(filePath);
    return {
      path: filePath,
      name: path.basename(filePath),
      ext,
      size: stat.size,
      mtime: stat.mtimeMs,
      isBinary: true,
      data: new Uint8Array(buffer),
    };
  }
  if (stat.size > 12 * 1024 * 1024) {
    throw new Error('文本文件超过 12 MB，请先拆分或使用专门日志工具打开。');
  }
  const text = fs.readFileSync(filePath, 'utf-8');
  return {
    path: filePath,
    name: path.basename(filePath),
    ext,
    size: stat.size,
    mtime: stat.mtimeMs,
    isBinary: false,
    text,
  };
});

ipcMain.handle('fs:readDirTree', async (_event, folderPath) => {
  if (!folderPath || !fs.existsSync(folderPath)) return [];
  return buildDirTree(folderPath);
});

ipcMain.handle('fs:searchInFolder', async (_event, { folderPath, query }) => {
  if (!folderPath || !query || !query.trim()) return [];
  const q = query.trim().toLowerCase();
  const results = [];
  let scanned = 0;

  function walk(dir, depth) {
    if (depth > 4 || results.length >= 60 || scanned > 300) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= 60 || scanned > 300) return;
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(full, depth + 1);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (BINARY_EXTS.has(ext) || !isSupportedFile(full)) continue;
        let stat;
        try {
          stat = fs.statSync(full);
          if (stat.size > 1.5 * 1024 * 1024) continue;
        } catch {
          continue;
        }
        scanned += 1;
        let content;
        try {
          content = fs.readFileSync(full, 'utf-8');
        } catch {
          continue;
        }
        const lower = content.toLowerCase();
        const idx = lower.indexOf(q);
        if (idx !== -1) {
          const start = Math.max(0, idx - 36);
          const end = Math.min(content.length, idx + q.length + 60);
          const snippet = content.slice(start, end).replace(/\r?\n/g, ' ');
          const line = content.slice(0, idx).split('\n').length;
          results.push({
            path: full,
            name: entry.name,
            relPath: path.relative(folderPath, full),
            line,
            snippet,
          });
        }
      }
    }
  }

  walk(folderPath, 0);
  return results;
});

ipcMain.handle('fs:revealInExplorer', (_event, filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
  }
});

ipcMain.handle('shell:openExternal', (_event, url) => {
  if (typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))) {
    shell.openExternal(url);
  }
});

ipcMain.handle('fs:getUserDataPath', () => app.getPath('userData'));

// --- DeepWiki IPC Handlers ---
ipcMain.handle('wiki:list', () => wikiEngine.listWikis(app.getPath('userData')));
ipcMain.handle('wiki:load', (_event, wikiId) => wikiEngine.loadWiki(app.getPath('userData'), wikiId));
ipcMain.handle('wiki:save', (_event, wiki) => wikiEngine.saveWiki(app.getPath('userData'), wiki));
ipcMain.handle('wiki:delete', (_event, wikiId) => wikiEngine.deleteWiki(app.getPath('userData'), wikiId));
ipcMain.handle('wiki:scan', (_event, repoPath) => wikiEngine.scanRepository(repoPath));
ipcMain.handle('wiki:readFiles', (_event, { repoPath, relPaths }) =>
  wikiEngine.readRepoFiles(repoPath, relPaths)
);
ipcMain.handle('wiki:retrieve', (_event, { repoPath, query, topK }) =>
  wikiEngine.retrieveRelevantFiles(repoPath, query, topK || 6)
);
ipcMain.handle('wiki:cloneRepo', (_event, rawUrl) =>
  wikiEngine.cloneRepo(app.getPath('userData'), rawUrl)
);
ipcMain.handle('wiki:joinPath', (_event, { base, rel }) => path.resolve(base, rel));
ipcMain.handle('wiki:getSourceMtimes', (_event, { repoPath, relPaths }) =>
  wikiEngine.getSourceMtimes(repoPath, relPaths)
);
ipcMain.handle('wiki:checkStale', (_event, { repoPath, pages }) =>
  wikiEngine.checkStalePages(repoPath, pages)
);
ipcMain.handle('wiki:exportFolder', async (_event, wiki) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择导出 Wiki 的目标目录',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (result.canceled || !result.filePaths.length) return null;
  const info = wikiEngine.exportWikiToDir(wiki, result.filePaths[0]);
  shell.openPath(info.outDir);
  return info;
});

ipcMain.handle('leetcode:sync', async (_event, payload) => {
  return leetcodeEngine.syncLeetCode(payload || {});
});

// --- Cloudy (native lightweight NetEase Cloud Music client) ---
function findBundledCloudyDir() {
  const dirs = [
    path.join(__dirname, '..', 'vendor', 'cloudy'),
    process.resourcesPath && path.join(process.resourcesPath, 'cloudy'),
  ].filter(Boolean);
  for (const d of dirs) {
    try {
      if (fs.existsSync(d) && fs.statSync(d).isDirectory()) return d;
    } catch {}
  }
  return null;
}

function findCloudyExecutable(customPath) {
  const bundledDir = findBundledCloudyDir();
  const candidates = [
    bundledDir && path.join(bundledDir, 'Cloudy.exe'),
    bundledDir && path.join(bundledDir, 'cloudy.exe'),
    customPath,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'Cloudy', 'Cloudy.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'Cloudy', 'cloudy.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'cloudy', 'cloudy.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Cloudy', 'cloudy.exe'),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Cloudy', 'Cloudy.exe'),
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Cloudy', 'cloudy.exe'),
    process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Cloudy', 'cloudy.exe'),
  ].filter(Boolean);
  for (const p of candidates) {
    try {
      if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
    } catch {}
  }
  return null;
}

function isCloudyRunning() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve(false);
    const proc = spawn('tasklist', ['/FI', 'IMAGENAME eq Cloudy.exe', '/NH'], { windowsHide: true });
    let out = '';
    proc.stdout.on('data', (d) => { out += String(d); });
    proc.on('error', () => resolve(false));
    proc.on('close', () => resolve(/cloudy\.exe/i.test(out)));
  });
}

ipcMain.handle('cloudy:detect', async (_event, customPath) => {
  const exePath = findCloudyExecutable(customPath);
  const running = await isCloudyRunning();
  const bundledDir = findBundledCloudyDir();
  const pluginZip = bundledDir ? path.join(bundledDir, 'cloudy-netease-v0.1.6.zip') : null;
  return {
    installed: Boolean(exePath),
    exePath,
    running,
    bundled: Boolean(bundledDir && exePath && exePath.startsWith(bundledDir)),
    pluginZip: pluginZip && fs.existsSync(pluginZip) ? pluginZip : null,
  };
});

ipcMain.handle('cloudy:pick', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择 Cloudy 可执行文件',
    properties: ['openFile'],
    filters: [
      { name: '可执行文件', extensions: ['exe'] },
      { name: '所有文件', extensions: ['*'] },
    ],
  });
  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

ipcMain.handle('cloudy:launch', async (_event, customPath) => {
  const exePath = findCloudyExecutable(customPath);
  if (!exePath) {
    throw new Error('未找到 cloudy.exe，请先下载安装或手动选择路径。');
  }
  const child = spawn(exePath, [], {
    detached: true,
    stdio: 'ignore',
    cwd: path.dirname(exePath),
  });
  child.unref();
  return { launched: true, exePath };
});

// --- Embedded Lightweight NetEase Cloud Music API IPC ---
ipcMain.handle('music:status', () => musicEngine.getStatus(app.getPath('userData')));
ipcMain.handle('music:qrStart', () => musicEngine.qrStart());
ipcMain.handle('music:qrCheck', (_event, key) => musicEngine.qrCheck(app.getPath('userData'), key));
ipcMain.handle('music:logout', () => musicEngine.logout(app.getPath('userData')));
ipcMain.handle('music:search', (_event, { keywords, limit }) =>
  musicEngine.searchSongs(app.getPath('userData'), keywords, limit)
);
ipcMain.handle('music:personalized', (_event, limit) =>
  musicEngine.getPersonalizedPlaylists(app.getPath('userData'), limit)
);
ipcMain.handle('music:userPlaylists', (_event, uid) =>
  musicEngine.getUserPlaylists(app.getPath('userData'), uid)
);
ipcMain.handle('music:playlistTracks', (_event, { id, limit }) =>
  musicEngine.getPlaylistTracks(app.getPath('userData'), id, limit)
);
ipcMain.handle('music:dailySongs', () => musicEngine.getDailySongs(app.getPath('userData')));
ipcMain.handle('music:songUrl', (_event, id) => musicEngine.getSongUrl(app.getPath('userData'), id));
ipcMain.handle('music:lyric', (_event, id) => musicEngine.getLyric(app.getPath('userData'), id));

// --- Desktop Lyrics Floating Overlay Window ---
ipcMain.handle('lyric:toggle', () => {
  if (lyricEnabled && lyricWindow && !lyricWindow.isDestroyed()) {
    closeLyricWindow();
    return { open: false };
  }
  lyricEnabled = true;
  createOrShowLyricWindow();
  return { open: true };
});

ipcMain.handle('lyric:status', () => ({
  open: Boolean(lyricEnabled && lyricWindow && !lyricWindow.isDestroyed()),
}));

ipcMain.handle('lyric:update', (_event, payload) => {
  lastLyricPayload = {
    text: payload?.text || '',
    trans: payload?.trans || '',
    trackName: payload?.trackName || '',
  };
  if (lyricEnabled && lyricWindow && !lyricWindow.isDestroyed()) {
    pushLyricToWindow(lastLyricPayload);
  }
  return true;
});

ipcMain.handle('ai:status', () => {
  const agyPath = resolveAgyExecutable();
  return {
    agyAvailable: Boolean(agyPath),
    agyPath: agyPath || '',
    agyModels: [
      { id: 'gemini-4-hydrogen-low', label: 'Gemini Hydrogen (Low) · 极速推荐' },
      { id: 'gemini-4-hydrogen-medium', label: 'Gemini Hydrogen (Medium) · 均衡' },
      { id: 'gemini-4-hydrogen-high', label: 'Gemini Hydrogen (High) · 深入分析' },
      { id: 'gemini-helium-medium', label: 'Gemini Helium (Medium) · 高质量解读' },
      { id: 'gemini-helium-high', label: 'Gemini Helium (High) · 深度精析' },
      { id: 'gemini-4-neon-medium', label: 'Gemini Neon (Medium) · 旗舰推理' },
      { id: 'gemini-4-carbon-medium', label: 'Gemini Carbon (Medium) · 前沿理解' },
      { id: 'claude-sonnet-5-5-medium', label: 'Claude Sonnet 5.5 (Medium)' },
    ],
    geminiApiModels: [
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
      { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite' },
    ],
    deepseekApiModels: [
      { id: 'deepseek-flash', label: 'DeepSeek V4.1 Flash (deepseek-flash) · 极速推荐' },
      { id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro (deepseek-v4-pro) · 旗舰推理' },
    ],
  };
});

ipcMain.handle('ai:cancel', (_event, requestId) => {
  const cancel = activeJobs.get(requestId);
  if (cancel) {
    activeJobs.delete(requestId);
    try { cancel(); } catch {}
    return true;
  }
  return false;
});

ipcMain.handle('ai:stream', async (event, payload) => {
  const { requestId, provider, model, prompt, apiKey } = payload || {};
  const send = (channel, data) => {
    if (!event.sender.isDestroyed()) {
      event.sender.send(channel, data);
    }
  };

  if (provider === 'deepseek-api') {
    if (!apiKey || !apiKey.trim()) {
      send('ai:error', { requestId, error: '未配置 DeepSeek API Key。请在右上角设置中填写，或切换到本机 Antigravity (agy) 免 Key 模式。' });
      return;
    }
    const controller = new AbortController();
    activeJobs.set(requestId, () => controller.abort());
    const resolvedModel =
      !model || model === 'deepseek-chat'
        ? 'deepseek-flash'
        : model === 'deepseek-reasoner'
          ? 'deepseek-v4-pro'
          : model;
    try {
      const res = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: resolvedModel,
          messages: [{ role: 'user', content: prompt }],
          stream: true,
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`DeepSeek API 返回 ${res.status}: ${errText.slice(0, 300)}`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(jsonStr);
            const delta = parsed?.choices?.[0]?.delta?.content;
            if (delta) {
              send('ai:chunk', { requestId, delta });
            }
          } catch {}
        }
      }
      send('ai:done', { requestId });
    } catch (err) {
      if (controller.signal.aborted) {
        send('ai:done', { requestId, cancelled: true });
      } else {
        send('ai:error', { requestId, error: String(err.message || err) });
      }
    } finally {
      activeJobs.delete(requestId);
    }
    return;
  }

  if (provider === 'gemini-api') {
    if (!apiKey || !apiKey.trim()) {
      send('ai:error', { requestId, error: '未配置 Gemini API Key。请在右上角设置中填写，或切换到本机 Antigravity (agy) 免 Key 模式。' });
      return;
    }
    const controller = new AbortController();
    activeJobs.set(requestId, () => controller.abort());
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model || 'gemini-2.5-flash'
      )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey.trim())}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Gemini API 返回 ${res.status}: ${errText.slice(0, 300)}`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(jsonStr);
            const parts = parsed?.candidates?.[0]?.content?.parts || [];
            for (const part of parts) {
              if (part.text) {
                send('ai:chunk', { requestId, delta: part.text });
              }
            }
          } catch {}
        }
      }
      send('ai:done', { requestId });
    } catch (err) {
      if (controller.signal.aborted) {
        send('ai:done', { requestId, cancelled: true });
      } else {
        send('ai:error', { requestId, error: String(err.message || err) });
      }
    } finally {
      activeJobs.delete(requestId);
    }
    return;
  }

  // Default: local Antigravity (`agy`) CLI via stream-json stdin/stdout with pre-warmed process pool
  const proc = acquireAgyProcess(model);
  if (!proc) {
    send('ai:error', {
      requestId,
      error: '未找到本机 agy CLI。请先安装并登录 Antigravity (`agy login`)，或在设置中切换到 Gemini API Key 模式。',
    });
    return;
  }

  // Immediately pre-warm the next idle process in background for the next click
  setTimeout(() => prewarmAgy(model), 300);

  const guardedPrompt =
    'IMPORTANT: Answer directly using only the provided text and document context. ' +
    'Do NOT call any tools, read/write files, run commands, or search the web. ' +
    'Format output in clean Markdown.\n\n' +
    prompt;

  let cancelled = false;
  let emittedAny = false;
  let resultError = null;
  let stderrTail = '';
  let lineBuffer = '';

  activeJobs.set(requestId, () => {
    cancelled = true;
    try { proc.kill('SIGTERM'); } catch {}
    setTimeout(() => {
      try { if (!proc.killed) proc.kill('SIGKILL'); } catch {}
    }, 1500);
  });

  proc.stderr.on('data', (chunk) => {
    stderrTail = (stderrTail + chunk.toString('utf-8')).slice(-1000);
  });

  proc.stdout.on('data', (chunk) => {
    lineBuffer += chunk.toString('utf-8');
    const lines = lineBuffer.split(/\r?\n/);
    lineBuffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const evt = JSON.parse(trimmed);
        if (evt.event === 'step_update') {
          const upd = evt.step_update || {};
          if (upd.step_type === 'agent_response' && typeof upd.text_delta === 'string' && upd.text_delta) {
            emittedAny = true;
            send('ai:chunk', { requestId, delta: upd.text_delta });
          }
        } else if (evt.event === 'result') {
          const res = evt.result || {};
          if (res.status === 'ERROR') {
            resultError = res.error || 'agy 返回错误状态';
          } else if (!emittedAny && typeof res.response === 'string' && res.response) {
            emittedAny = true;
            send('ai:chunk', { requestId, delta: res.response });
          }
        }
      } catch {
        // Ignore non-JSON log lines
      }
    }
  });

  proc.on('error', (err) => {
    activeJobs.delete(requestId);
    if (!cancelled) {
      send('ai:error', { requestId, error: `启动 agy 失败: ${err.message}` });
    }
  });

  proc.on('close', (code) => {
    activeJobs.delete(requestId);
    if (cancelled) {
      send('ai:done', { requestId, cancelled: true });
    } else if (resultError) {
      send('ai:error', { requestId, error: resultError });
    } else if (code !== 0 && !emittedAny) {
      send('ai:error', { requestId, error: `agy 异常退出 (code ${code}): ${stderrTail || '请确认已执行 agy login'}` });
    } else {
      send('ai:done', { requestId });
    }
  });

  try {
    const ndjson = JSON.stringify({ event: 'user', message: { content: guardedPrompt } }) + '\n';
    proc.stdin.write(ndjson, 'utf-8');
    proc.stdin.end();
  } catch (err) {
    activeJobs.delete(requestId);
    send('ai:error', { requestId, error: `写入 agy 标准输入失败: ${err.message}` });
  }
});
