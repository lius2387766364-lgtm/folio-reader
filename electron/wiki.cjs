const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { spawn, execSync } = require('node:child_process');

const SKIP_DIRS = new Set([
  'node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out',
  '.next', '.nuxt', '__pycache__', '.venv', 'venv', 'target', '.cache',
  'coverage', '.turbo', '.idea', '.vscode', 'vendor', 'bin', 'obj',
]);

const SKIP_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.tiff',
  '.pdf', '.docx', '.xlsx', '.pptx', '.zip', '.tar', '.gz', '.7z', '.rar',
  '.exe', '.dll', '.so', '.dylib', '.wasm', '.pyc', '.class', '.jar',
  '.woff', '.woff2', '.ttf', '.eot', '.otf', '.mp3', '.mp4', '.wav', '.mov',
  '.sqlite', '.db', '.bin', '.lock', '.map',
]);

const SKIP_FILES = new Set([
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'uv.lock',
  'poetry.lock', 'Cargo.lock', 'go.sum', 'composer.lock',
]);

const MANIFEST_NAMES = new Set([
  'package.json', 'pyproject.toml', 'requirements.txt', 'Cargo.toml',
  'go.mod', 'pom.xml', 'build.gradle', 'composer.json', 'Gemfile',
  'docker-compose.yml', 'Dockerfile', 'Makefile', 'CMakeLists.txt',
  'tsconfig.json', 'vite.config.ts', 'next.config.ts', 'next.config.mjs',
]);

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getWikisDir(userDataPath) {
  return ensureDir(path.join(userDataPath, 'wikis'));
}

function getReposDir(userDataPath) {
  return ensureDir(path.join(userDataPath, 'repos'));
}

function makeWikiId(repoPath) {
  return crypto.createHash('sha1').update(path.resolve(repoPath).toLowerCase()).digest('hex').slice(0, 12);
}

function listWikis(userDataPath) {
  const dir = getWikisDir(userDataPath);
  const items = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf-8'));
      items.push({
        id: parsed.id,
        title: parsed.title,
        repoPath: parsed.repoPath,
        repoUrl: parsed.repoUrl || '',
        summary: parsed.summary || '',
        pageCount: Array.isArray(parsed.pages) ? parsed.pages.length : 0,
        generatedCount: Array.isArray(parsed.pages)
          ? parsed.pages.filter((p) => p.content && p.content.trim().length > 0).length
          : 0,
        updatedAt: parsed.updatedAt || Date.now(),
      });
    } catch {}
  }
  items.sort((a, b) => b.updatedAt - a.updatedAt);
  return items;
}

function loadWiki(userDataPath, wikiId) {
  const file = path.join(getWikisDir(userDataPath), `${wikiId}.json`);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return null;
  }
}

function saveWiki(userDataPath, wiki) {
  if (!wiki || !wiki.id) throw new Error('无效的 Wiki 数据');
  const file = path.join(getWikisDir(userDataPath), `${wiki.id}.json`);
  const tmp = `${file}.tmp`;
  const data = { ...wiki, updatedAt: Date.now() };
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, file);
  return data;
}

function deleteWiki(userDataPath, wikiId) {
  const file = path.join(getWikisDir(userDataPath), `${wikiId}.json`);
  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
    return true;
  }
  return false;
}

function scanRepository(repoPath) {
  const resolved = path.resolve(repoPath);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error(`目录不存在：${repoPath}`);
  }

  const allFiles = [];
  const treeLines = [];
  let maxReached = false;

  function walk(dir, depth) {
    if (allFiles.length >= 450 || depth > 5) {
      maxReached = true;
      return;
    }
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => {
      if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    const indent = '  '.repeat(depth);
    for (const entry of entries) {
      if (allFiles.length >= 450) {
        maxReached = true;
        return;
      }
      if (entry.name.startsWith('.') && entry.name !== '.env.example') continue;
      const full = path.join(dir, entry.name);
      const rel = path.relative(resolved, full).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        treeLines.push(`${indent}${entry.name}/`);
        walk(full, depth + 1);
      } else if (entry.isFile()) {
        if (SKIP_FILES.has(entry.name)) continue;
        const ext = path.extname(entry.name).toLowerCase();
        if (SKIP_EXTS.has(ext)) continue;
        let size = 0;
        try {
          size = fs.statSync(full).size;
        } catch {
          continue;
        }
        if (size > 1.5 * 1024 * 1024) continue;
        allFiles.push({ relPath: rel, size, ext });
        treeLines.push(`${indent}${entry.name}`);
      }
    }
  }

  walk(resolved, 0);

  // Read README
  let readme = '';
  for (const candidate of ['README.md', 'README.zh.md', 'README_CN.md', 'readme.md', 'README.rst', 'README.txt']) {
    const p = path.join(resolved, candidate);
    if (fs.existsSync(p)) {
      try {
        readme = fs.readFileSync(p, 'utf-8').slice(0, 8000);
        break;
      } catch {}
    }
  }

  // Read manifest excerpts
  const manifests = [];
  for (const f of allFiles) {
    const base = path.basename(f.relPath);
    if (MANIFEST_NAMES.has(base) && f.relPath.split('/').length <= 2) {
      try {
        const text = fs.readFileSync(path.join(resolved, f.relPath), 'utf-8').slice(0, 2600);
        manifests.push({ relPath: f.relPath, content: text });
        if (manifests.length >= 4) break;
      } catch {}
    }
  }

  return {
    id: makeWikiId(resolved),
    repoPath: resolved,
    name: path.basename(resolved),
    fileCount: allFiles.length,
    files: allFiles.map((f) => f.relPath),
    treeText: treeLines.slice(0, 320).join('\n') + (maxReached ? '\n... (已截断部分目录)' : ''),
    readme,
    manifests,
  };
}

function formatWithLineNumbers(content) {
  const lines = content.split(/\r?\n/);
  const width = String(lines.length).length;
  return lines.map((line, idx) => `${String(idx + 1).padStart(width, ' ')} | ${line}`).join('\n');
}

function readRepoFiles(repoPath, relPaths, maxTotalChars = 56000, maxPerFile = 14000) {
  const resolved = path.resolve(repoPath);
  const results = [];
  let used = 0;

  for (const rel of relPaths || []) {
    if (used >= maxTotalChars) break;
    const normalized = String(rel).replace(/\\/g, '/').replace(/^\/+/, '');
    const full = path.resolve(resolved, normalized);
    // Security: ensure resolved path stays inside repoPath
    if (!full.startsWith(resolved + path.sep) && full !== resolved) continue;
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
    try {
      const stat = fs.statSync(full);
      if (stat.size > 1024 * 1024) continue;
      const rawContent = fs.readFileSync(full, 'utf-8');
      const totalLines = rawContent.split(/\r?\n/).length;
      const numbered = formatWithLineNumbers(rawContent);
      const budget = Math.min(maxPerFile, maxTotalChars - used);
      const truncated = numbered.length > budget;
      const content = truncated
        ? numbered.slice(0, budget) + `\n... [文件共 ${totalLines} 行，后半部分已截断]`
        : numbered;
      results.push({ relPath: normalized, content, truncated, totalLines });
      used += content.length;
    } catch {}
  }

  return results;
}

function tokenizeQuery(query) {
  const q = String(query || '').toLowerCase();
  const latin = q.match(/[a-z0-9_.-]{2,}/g) || [];
  const cjk = q.match(/[\u4e00-\u9fff]{2,}/g) || [];
  const tokens = new Set([...latin, ...cjk]);
  // Also add 2-char n-grams for Chinese phrases
  for (const seg of cjk) {
    for (let i = 0; i < seg.length - 1; i += 1) {
      tokens.add(seg.slice(i, i + 2));
    }
  }
  return Array.from(tokens).filter((t) => t.length >= 2).slice(0, 20);
}

function retrieveRelevantFiles(repoPath, query, topK = 6, maxTotalChars = 26000) {
  const scan = scanRepository(repoPath);
  const tokens = tokenizeQuery(query);
  const resolved = path.resolve(repoPath);

  const scored = [];
  for (const rel of scan.files.slice(0, 350)) {
    const lowerPath = rel.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (lowerPath.includes(tok)) score += 6;
    }
    let content = '';
    try {
      const full = path.join(resolved, rel);
      const stat = fs.statSync(full);
      if (stat.size <= 300 * 1024) {
        content = fs.readFileSync(full, 'utf-8');
        const lowerBody = content.toLowerCase();
        for (const tok of tokens) {
          let idx = lowerBody.indexOf(tok);
          let hits = 0;
          while (idx !== -1 && hits < 8) {
            hits += 1;
            idx = lowerBody.indexOf(tok, idx + tok.length);
          }
          score += hits * 1.5;
        }
      }
    } catch {}
    // Slight preference for README and entry files when scores tie
    if (/readme/i.test(rel)) score += 1.2;
    if (/(main|index|app|server|api)\./i.test(rel)) score += 0.6;
    if (score > 0 && content) {
      scored.push({ relPath: rel, score, content });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const picked = scored.slice(0, topK);

  // Fallback to README + top files if query matched nothing
  if (picked.length === 0) {
    const fallback = scan.files.filter((f) => /readme|main|index|app|package\.json|pyproject/i.test(f)).slice(0, topK);
    return readRepoFiles(resolved, fallback, maxTotalChars, 5000);
  }

  const out = [];
  let used = 0;
  for (const item of picked) {
    if (used >= maxTotalChars) break;
    const numbered = formatWithLineNumbers(item.content);
    const budget = Math.min(9000, maxTotalChars - used);
    const truncated = numbered.length > budget;
    const snippet = truncated ? numbered.slice(0, budget) + '\n... [已截断]' : numbered;
    out.push({ relPath: item.relPath, content: snippet, truncated, score: item.score });
    used += snippet.length;
  }
  return out;
}

function normalizeRepoUrl(input) {
  const trimmed = String(input || '').trim();
  if (/^https?:\/\/(github|gitlab|gitee)\.com\/[\w.-]+\/[\w.-]+/i.test(trimmed)) {
    const cleaned = trimmed.replace(/\/+$/, '').replace(/\.git$/i, '');
    return `${cleaned}.git`;
  }
  if (/^[\w.-]+\/[\w.-]+$/.test(trimmed)) {
    return `https://github.com/${trimmed}.git`;
  }
  throw new Error('请输入有效的 GitHub/GitLab/Gitee 仓库 URL，或 owner/repo 格式。');
}

function detectWindowsSystemProxy() {
  if (process.platform !== 'win32') return null;
  if (process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy) {
    return null;
  }
  try {
    const out = execSync(
      'reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ProxyEnable && reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings" /v ProxyServer',
      { encoding: 'utf-8', windowsHide: true, timeout: 2500, stdio: ['ignore', 'pipe', 'ignore'] }
    );
    const enabled = /ProxyEnable\s+REG_DWORD\s+0x1/i.test(out);
    if (!enabled) return null;
    const m = out.match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/i);
    if (!m) return null;
    let raw = m[1].trim();
    if (!raw) return null;
    if (raw.includes('=')) {
      const httpsMatch = raw.match(/https=([^;\s]+)/i);
      const httpMatch = raw.match(/http=([^;\s]+)/i);
      raw = (httpsMatch && httpsMatch[1]) || (httpMatch && httpMatch[1]) || '';
    }
    if (!raw) return null;
    return /^https?:\/\//i.test(raw) ? raw : `http://${raw}`;
  } catch {
    return null;
  }
}

function cloneRepo(userDataPath, rawUrl) {
  return new Promise((resolve, reject) => {
    let gitUrl;
    try {
      gitUrl = normalizeRepoUrl(rawUrl);
    } catch (err) {
      reject(err);
      return;
    }
    const repoName = gitUrl.split('/').slice(-2).join('__').replace(/\.git$/i, '');
    const targetDir = path.join(getReposDir(userDataPath), repoName);

    if (fs.existsSync(path.join(targetDir, '.git'))) {
      resolve({ repoPath: targetDir, repoUrl: gitUrl.replace(/\.git$/i, ''), reused: true });
      return;
    }

    // Remove stale partial directory if a previous clone aborted
    if (fs.existsSync(targetDir)) {
      try {
        fs.rmSync(targetDir, { recursive: true, force: true });
      } catch {}
    }

    const gitArgs = ['-c', 'http.version=HTTP/1.1', '-c', 'http.postBuffer=524288000'];
    const sysProxy = detectWindowsSystemProxy();
    if (sysProxy) {
      gitArgs.push('-c', `http.proxy=${sysProxy}`, '-c', `https.proxy=${sysProxy}`);
    }
    gitArgs.push('clone', '--depth', '1', gitUrl, targetDir);

    let stderr = '';
    const proc = spawn('git', gitArgs, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    proc.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk.toString('utf-8')).slice(-1200);
    });
    proc.on('error', (err) => {
      reject(new Error(`无法运行 git 命令：${err.message}`));
    });
    proc.on('close', (code) => {
      if (code === 0 && fs.existsSync(targetDir)) {
        resolve({ repoPath: targetDir, repoUrl: gitUrl.replace(/\.git$/i, ''), reused: false });
      } else {
        const hint = sysProxy ? `\n（已自动使用系统代理 ${sysProxy}）` : '\n（未检测到系统代理，如需访问 GitHub 请开启代理或为 git 配置 http.proxy）';
        reject(new Error(`克隆仓库失败 (code ${code})：${stderr || '请检查网络与仓库地址'}${hint}`));
      }
    });
  });
}

function getSourceMtimes(repoPath, relPaths) {
  const resolved = path.resolve(repoPath);
  const mtimes = {};
  for (const rel of relPaths || []) {
    const normalized = String(rel).replace(/\\/g, '/').replace(/^\/+/, '');
    const full = path.resolve(resolved, normalized);
    if (!full.startsWith(resolved + path.sep) && full !== resolved) continue;
    try {
      if (fs.existsSync(full) && fs.statSync(full).isFile()) {
        mtimes[normalized] = Math.round(fs.statSync(full).mtimeMs);
      }
    } catch {}
  }
  return mtimes;
}

function checkStalePages(repoPath, pages) {
  const resolved = path.resolve(repoPath);
  const staleMap = {};
  for (const page of pages || []) {
    if (!page || !page.content || !Array.isArray(page.sourceFiles) || page.sourceFiles.length === 0) {
      continue;
    }
    const recorded = page.sourceMtimes || {};
    const changed = [];
    for (const rel of page.sourceFiles) {
      const normalized = String(rel).replace(/\\/g, '/').replace(/^\/+/, '');
      const full = path.resolve(resolved, normalized);
      if (!full.startsWith(resolved + path.sep) && full !== resolved) continue;
      try {
        if (!fs.existsSync(full)) {
          changed.push(normalized);
          continue;
        }
        const currentMtime = Math.round(fs.statSync(full).mtimeMs);
        const oldMtime = recorded[normalized];
        if (typeof oldMtime === 'number') {
          if (currentMtime > oldMtime + 500) {
            changed.push(normalized);
          }
        } else if (typeof page.generatedAt === 'number' && currentMtime > page.generatedAt + 500) {
          changed.push(normalized);
        }
      } catch {}
    }
    if (changed.length > 0) {
      staleMap[page.id] = changed;
    }
  }
  return staleMap;
}

function sanitizeFilename(name) {
  return String(name || 'doc')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'doc';
}

function exportWikiToDir(wiki, targetParentDir) {
  if (!wiki || !targetParentDir) throw new Error('无效的导出参数');
  const folderName = `${sanitizeFilename(wiki.title)}-wiki`;
  const outDir = path.join(targetParentDir, folderName);
  ensureDir(outDir);

  const indexLines = [
    `# ${wiki.title} — DeepWiki 离线文档`,
    '',
    `> ${wiki.summary || ''}`,
    `> 源码路径：\`${wiki.repoPath}\``,
    `> 导出时间：${new Date().toLocaleString('zh-CN')}`,
    '',
    '## 章节目录',
    '',
  ];

  const pages = Array.isArray(wiki.pages) ? wiki.pages : [];
  let exportedPages = 0;
  pages.forEach((p, idx) => {
    if (!p.content || !p.content.trim()) return;
    const prefix = String(idx + 1).padStart(2, '0');
    const fileName = `${prefix}-${sanitizeFilename(p.id || p.title)}.md`;
    const body = [
      p.content.trim(),
      '',
      '---',
      '',
      `*关联源码：${(p.sourceFiles || []).map((f) => `\`${f}\``).join('、') || '无'}*`,
      '',
    ].join('\n');
    fs.writeFileSync(path.join(outDir, fileName), body, 'utf-8');
    indexLines.push(`- [${prefix}. ${p.title}](./${fileName}) — ${p.description || ''}`);
    exportedPages += 1;
  });

  const studyDocs = Array.isArray(wiki.studyDocs) ? wiki.studyDocs : [];
  let exportedStudy = 0;
  if (studyDocs.some((d) => d.content && d.content.trim())) {
    const studyDir = path.join(outDir, 'study-docs');
    ensureDir(studyDir);
    indexLines.push('', '## 深度学习文档', '');
    studyDocs.forEach((d, idx) => {
      if (!d.content || !d.content.trim()) return;
      const prefix = String(idx + 1).padStart(2, '0');
      const fileName = `${prefix}-${sanitizeFilename(d.title)}.md`;
      fs.writeFileSync(path.join(studyDir, fileName), d.content.trim() + '\n', 'utf-8');
      indexLines.push(`- [${d.title}](./study-docs/${fileName})`);
      exportedStudy += 1;
    });
  }

  fs.writeFileSync(path.join(outDir, 'README.md'), indexLines.join('\n') + '\n', 'utf-8');
  return { outDir, exportedPages, exportedStudy };
}

module.exports = {
  listWikis,
  loadWiki,
  saveWiki,
  deleteWiki,
  scanRepository,
  readRepoFiles,
  retrieveRelevantFiles,
  cloneRepo,
  makeWikiId,
  getSourceMtimes,
  checkStalePages,
  exportWikiToDir,
};
