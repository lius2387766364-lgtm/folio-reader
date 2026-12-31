import type { TocItem } from '../types';

export type DocKind = 'markdown' | 'pdf' | 'docx' | 'html' | 'csv' | 'ipynb' | 'video' | 'code' | 'text';

const EXT_TO_LANG: Record<string, string> = {
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.jsx': 'javascript',
  '.ts': 'typescript',
  '.mts': 'typescript',
  '.cts': 'typescript',
  '.tsx': 'typescript',
  '.py': 'python',
  '.pyw': 'python',
  '.java': 'java',
  '.kt': 'kotlin',
  '.kts': 'kotlin',
  '.scala': 'scala',
  '.groovy': 'groovy',
  '.go': 'go',
  '.rs': 'rust',
  '.rb': 'ruby',
  '.php': 'php',
  '.swift': 'swift',
  '.dart': 'dart',
  '.c': 'c',
  '.h': 'c',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.cxx': 'cpp',
  '.hpp': 'cpp',
  '.hh': 'cpp',
  '.cs': 'csharp',
  '.sql': 'sql',
  '.graphql': 'graphql',
  '.gql': 'graphql',
  '.json': 'json',
  '.jsonc': 'json',
  '.jsonl': 'json',
  '.yaml': 'yaml',
  '.yml': 'yaml',
  '.toml': 'ini',
  '.ini': 'ini',
  '.cfg': 'ini',
  '.env': 'bash',
  '.xml': 'xml',
  '.svg': 'xml',
  '.css': 'css',
  '.scss': 'scss',
  '.sass': 'scss',
  '.less': 'less',
  '.vue': 'xml',
  '.svelte': 'xml',
  '.astro': 'xml',
  '.sh': 'bash',
  '.bash': 'bash',
  '.zsh': 'bash',
  '.fish': 'bash',
  '.ps1': 'powershell',
  '.psm1': 'powershell',
  '.bat': 'dos',
  '.cmd': 'dos',
  '.lua': 'lua',
  '.r': 'r',
  '.m': 'matlab',
  '.tex': 'latex',
};

export function getDocKind(ext: string, fileName = ''): DocKind {
  const e = ext.toLowerCase();
  const base = fileName.toLowerCase();
  if (['.md', '.markdown', '.mdx', '.mkd'].includes(e)) return 'markdown';
  if (e === '.pdf') return 'pdf';
  if (e === '.docx') return 'docx';
  if (['.html', '.htm'].includes(e)) return 'html';
  if (['.csv', '.tsv'].includes(e)) return 'csv';
  if (e === '.ipynb') return 'ipynb';
  if (['.mp4', '.webm', '.mov', '.m4v', '.mkv', '.ogg', '.ogv'].includes(e)) return 'video';
  if (EXT_TO_LANG[e] || base === 'dockerfile' || base === 'makefile') return 'code';
  return 'text';
}

export function getHighlightLang(ext: string, fileName = ''): string {
  const base = fileName.toLowerCase();
  if (base === 'dockerfile') return 'dockerfile';
  if (base === 'makefile') return 'makefile';
  return EXT_TO_LANG[ext.toLowerCase()] || 'plaintext';
}

export function getFormatBadge(ext: string, fileName = ''): string {
  const kind = getDocKind(ext, fileName);
  switch (kind) {
    case 'markdown': return 'MD';
    case 'pdf': return 'PDF';
    case 'docx': return 'DOCX';
    case 'html': return 'HTML';
    case 'csv': return ext.toLowerCase() === '.tsv' ? 'TSV' : 'CSV';
    case 'ipynb': return 'IPYNB';
    case 'video': return (ext.replace('.', '') || 'VIDEO').toUpperCase().slice(0, 6);
    case 'code': return (ext.replace('.', '') || fileName).toUpperCase().slice(0, 6);
    default: return (ext.replace('.', '') || 'TXT').toUpperCase().slice(0, 6);
  }
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function countTextStats(text: string): { words: number; chars: number; lines: number } {
  const chars = text.length;
  const lines = text ? text.split('\n').length : 0;
  // Count CJK characters + whitespace-delimited words
  const cjk = (text.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
  const latin = (text.replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, ' ').match(/[A-Za-z0-9_]+/g) || []).length;
  return { words: cjk + latin, chars, lines };
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[`*_~()[\]{}.,:;!?/\\'"@#$%^&+=<>|]+/g, '')
    .replace(/\s+/g, '-')
    || 'section';
}

export function extractFrontmatter(markdown: string): {
  meta: Record<string, string>;
  body: string;
} {
  if (!markdown.startsWith('---')) return { meta: {}, body: markdown };
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { meta: {}, body: markdown };
  const meta: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
      if (k && v) meta[k] = v;
    }
  }
  return { meta, body: markdown.slice(match[0].length) };
}

export function extractMarkdownToc(markdown: string): TocItem[] {
  const { body } = extractFrontmatter(markdown);
  const lines = body.split(/\r?\n/);
  const items: TocItem[] = [];
  const usedIds = new Map<string, number>();
  let inFence = false;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/);
    if (m) {
      const level = m[1].length;
      const rawText = m[2].replace(/[`*_~]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
      const baseId = slugifyHeading(rawText);
      const count = usedIds.get(baseId) || 0;
      usedIds.set(baseId, count + 1);
      const id = count === 0 ? baseId : `${baseId}-${count}`;
      items.push({ id, level, text: rawText });
    }
  }
  return items;
}

export function parseCsv(text: string, delimiter = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      if (ch === '\r') i += 1;
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function getSelectionContext(rootEl: HTMLElement | null): { text: string; surrounding: string } | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed) return null;
  const text = sel.toString().trim();
  if (!text) return null;

  let surrounding = '';
  try {
    const anchorNode = sel.anchorNode;
    let block: HTMLElement | null =
      anchorNode instanceof HTMLElement ? anchorNode : anchorNode?.parentElement || null;
    while (
      block &&
      block !== rootEl &&
      !['P', 'PRE', 'BLOCKQUOTE', 'LI', 'SECTION', 'ARTICLE', 'TR', 'DIV'].includes(block.tagName)
    ) {
      block = block.parentElement;
    }
    if (block && block !== rootEl) {
      const prev = block.previousElementSibling?.textContent?.trim() || '';
      const curr = block.textContent?.trim() || '';
      const next = block.nextElementSibling?.textContent?.trim() || '';
      surrounding = [prev, curr, next].filter(Boolean).join('\n\n').slice(0, 2400);
    } else if (rootEl) {
      const full = rootEl.innerText || '';
      const idx = full.indexOf(text.slice(0, 40));
      if (idx !== -1) {
        surrounding = full.slice(Math.max(0, idx - 600), idx + text.length + 800);
      }
    }
  } catch {
    surrounding = text;
  }

  return { text, surrounding: surrounding || text };
}

export function looksLikeCode(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const patterns = [
    /\b(function|const|let|var|class|def|async|await|return|import|export|from|struct|impl|fn|interface|type)\b/,
    /[{}();]=>/,
    /->|::|!==|===/,
  ];
  return patterns.some((re) => re.test(trimmed));
}
