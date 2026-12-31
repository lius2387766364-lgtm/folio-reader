import type { NoteItem, ReadingProgress, RecentFile } from '../types';

export type ConceptKind = 'code' | 'module' | 'term';

export interface GraphDocNode {
  id: string;
  kind: 'doc';
  path: string;
  name: string;
  ext: string;
  noteCount: number;
  lastOpened: number;
  progressPct?: number;
  page?: number;
  conceptCount: number;
}

export interface GraphConceptNode {
  id: string;
  kind: 'concept';
  conceptKind: ConceptKind;
  label: string;
  docCount: number;
  totalHits: number;
  docPaths: string[];
}

export type GraphNode = GraphDocNode | GraphConceptNode;

export interface GraphEdge {
  id: string;
  source: string; // doc node id
  target: string; // concept node id
  weight: number;
  snippets: Array<{
    noteId?: string;
    text: string;
    page?: number;
  }>;
}

export interface KnowledgeGraphData {
  docs: GraphDocNode[];
  concepts: GraphConceptNode[];
  edges: GraphEdge[];
  crossDocConceptCount: number;
}

export interface OpenDocSummary {
  path: string;
  name: string;
  ext: string;
  text?: string;
}

const CODE_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'true', 'false', 'null',
  'undefined', 'const', 'let', 'var', 'function', 'return', 'import', 'export',
  'default', 'class', 'interface', 'type', 'async', 'await', 'void', 'string',
  'number', 'boolean', 'object', 'array', 'props', 'state', 'value', 'index',
  'item', 'items', 'data', 'name', 'path', 'file', 'text', 'code', 'line',
  'page', 'node', 'list', 'map', 'set', 'get', 'key', 'keys', 'div', 'span',
  'button', 'input', 'style', 'className', 'width', 'height', 'color', 'http',
  'https', 'com', 'org', 'www', 'localhost', 'folio', 'md', 'pdf', 'docx',
  'html', 'json', 'yaml', 'yml', 'txt', 'csv', 'tsv', 'svg', 'png', 'jpg',
  'error', 'warn', 'info', 'log', 'console', 'window', 'document', 'event',
  'target', 'length', 'push', 'pop', 'filter', 'find', 'some', 'every',
  'forEach', 'then', 'catch', 'finally', 'try', 'else', 'switch', 'case',
  'break', 'continue', 'new', 'typeof', 'instanceof', 'delete', 'throw',
  'public', 'private', 'protected', 'static', 'readonly', 'extends', 'implements',
  'todo', 'note', 'example', 'demo', 'test', 'app', 'src', 'dist', 'build',
]);

const CJK_STOPWORDS = new Set([
  '可以', '这个', '那个', '我们', '你们', '他们', '如果', '因为', '所以', '但是',
  '以及', '或者', '并且', '通过', '进行', '使用', '实现', '支持', '需要', '用于',
  '没有', '不会', '可能', '应该', '已经', '正在', '这里', '那里', '什么', '怎么',
  '这样', '那样', '一个', '一些', '所有', '每个', '当前', '默认', '相关', '对应',
  '主要', '核心', '方式', '方法', '功能', '内容', '问题', '代码', '文档', '文件',
  '段落', '文字', '解读', '解释', '说明', '总结', '分析', '示例', '注意', '点击',
  '返回', '打开', '显示', '生成', '调用', '处理', '定义', '结构', '流程', '步骤',
  '同时', '此外', '因此', '比如', '例如', '包括', '包含', '作为', '根据', '关于',
  '其中', '之后', '之前', '然后', '接着', '最终', '首先', '其次', '另外',
]);

function getBaseName(filePath: string): string {
  if (filePath.startsWith('folio://')) {
    return decodeURIComponent(filePath.split('/').pop() || '文档');
  }
  return filePath.split(/[\\/]/).pop() || filePath;
}

function getExt(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

function makeSnippet(text: string, term: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const idx = clean.toLowerCase().indexOf(term.toLowerCase());
  if (idx < 0) return clean.slice(0, 88) + (clean.length > 88 ? '…' : '');
  const start = Math.max(0, idx - 26);
  const end = Math.min(clean.length, idx + term.length + 46);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(start, end)}${suffix}`;
}

interface RawMention {
  label: string;
  conceptKind: ConceptKind;
  count: number;
}

function extractMentionsFromText(raw: string): Map<string, RawMention> {
  const map = new Map<string, RawMention>();
  const add = (label: string, conceptKind: ConceptKind) => {
    const trimmed = label.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (key.length < 2 || key.length > 40) return;
    if (conceptKind === 'code' && (key.length < 3 || CODE_STOPWORDS.has(key) || CODE_STOPWORDS.has(trimmed))) {
      return;
    }
    if (conceptKind === 'term' && CJK_STOPWORDS.has(trimmed)) return;
    if (/^\d+$/.test(trimmed)) return;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, { label: trimmed, conceptKind, count: 1 });
    }
  };

  // 1. Module / file references (e.g., App.tsx, wiki.cjs, utils.py, package.json)
  const fileRegex = /\b([A-Za-z_][A-Za-z0-9_-]{1,28}\.(?:tsx|ts|jsx|js|cjs|mjs|py|go|rs|java|css|json|md|html|vue|yaml|yml))\b/g;
  for (const m of raw.matchAll(fileRegex)) {
    add(m[1], 'module');
  }

  // 2. Backtick code tokens (e.g., `useEffect`, `buildGraph()`)
  const backtickRegex = /`([A-Za-z_][A-Za-z0-9_.-]{2,32})(?:\(\))?`/g;
  for (const m of raw.matchAll(backtickRegex)) {
    const token = m[1];
    if (/\.(tsx|ts|jsx|js|cjs|mjs|py|go|rs|java|css|json|md|html|vue|yaml|yml)$/i.test(token)) {
      add(token, 'module');
    } else {
      add(token, 'code');
    }
  }

  // 3. camelCase / PascalCase / snake_case identifiers in prose or code
  const identRegex = /\b([A-Z][a-z]+[A-Z][A-Za-z0-9]*|[a-z]+[A-Z][A-Za-z0-9]*|[a-zA-Z]{2,}_[a-zA-Z0-9_]{2,})\b/g;
  for (const m of raw.matchAll(identRegex)) {
    add(m[1], 'code');
  }

  // 4. Markdown bold terms (**术语**) and Chinese corner-bracket terms (「术语」)
  const boldRegex = /\*\*([^\n*]{2,18})\*\*/g;
  for (const m of raw.matchAll(boldRegex)) {
    const term = m[1].trim().replace(/[：:，,。！？；;()（）]/g, '').trim();
    if (term.length >= 2 && term.length <= 16) {
      add(term, /[A-Za-z0-9_]+\.[A-Za-z]+/.test(term) ? 'module' : 'term');
    }
  }

  const bracketRegex = /[「『]([^」』\n]{2,14})[」』]/g;
  for (const m of raw.matchAll(bracketRegex)) {
    const term = m[1].trim();
    if (term.length >= 2 && term.length <= 14) {
      add(term, 'term');
    }
  }

  return map;
}

export function buildKnowledgeGraph(params: {
  notesMap: Record<string, NoteItem[]>;
  recentFiles: RecentFile[];
  progress: Record<string, ReadingProgress>;
  openDocs?: OpenDocSummary[];
  minDocCount?: number;
  maxConcepts?: number;
}): KnowledgeGraphData {
  const {
    notesMap,
    recentFiles,
    progress,
    openDocs = [],
    minDocCount = 2,
    maxConcepts = 36,
  } = params;

  // Collect all known documents
  const docMap = new Map<string, GraphDocNode>();
  const ensureDoc = (filePath: string, name?: string, ext?: string, lastOpened = 0) => {
    const existing = docMap.get(filePath);
    if (existing) {
      if (lastOpened > existing.lastOpened) existing.lastOpened = lastOpened;
      return existing;
    }
    const resolvedName = name || getBaseName(filePath);
    const resolvedExt = ext || getExt(resolvedName);
    const prog = progress[filePath];
    const node: GraphDocNode = {
      id: `doc:${filePath}`,
      kind: 'doc',
      path: filePath,
      name: resolvedName,
      ext: resolvedExt,
      noteCount: (notesMap[filePath] || []).length,
      lastOpened: lastOpened || prog?.updatedAt || 0,
      page: prog?.page,
      conceptCount: 0,
    };
    docMap.set(filePath, node);
    return node;
  };

  for (const rf of recentFiles) {
    ensureDoc(rf.path, rf.name, rf.ext, rf.lastOpened);
  }
  for (const od of openDocs) {
    ensureDoc(od.path, od.name, od.ext);
  }
  for (const [filePath, list] of Object.entries(notesMap || {})) {
    if (list && list.length > 0) {
      const latestNote = Math.max(...list.map((n) => n.createdAt || 0));
      ensureDoc(filePath, undefined, undefined, latestNote);
    }
  }

  // Extract per-document concept mentions
  type ConceptAgg = {
    key: string;
    label: string;
    conceptKind: ConceptKind;
    totalHits: number;
    perDoc: Map<string, { weight: number; snippets: GraphEdge['snippets'] }>;
  };
  const conceptMap = new Map<string, ConceptAgg>();

  const registerMention = (
    filePath: string,
    key: string,
    mention: RawMention,
    snippetText: string,
    noteId?: string,
    page?: number
  ) => {
    let agg = conceptMap.get(key);
    if (!agg) {
      agg = {
        key,
        label: mention.label,
        conceptKind: mention.conceptKind,
        totalHits: 0,
        perDoc: new Map(),
      };
      conceptMap.set(key, agg);
    }
    agg.totalHits += mention.count;
    let docHit = agg.perDoc.get(filePath);
    if (!docHit) {
      docHit = { weight: 0, snippets: [] };
      agg.perDoc.set(filePath, docHit);
    }
    docHit.weight += mention.count;
    if (docHit.snippets.length < 2) {
      docHit.snippets.push({
        noteId,
        text: makeSnippet(snippetText, mention.label),
        page,
      });
    }
  };

  // From saved notes (highest signal)
  for (const [filePath, notes] of Object.entries(notesMap || {})) {
    for (const note of notes || []) {
      const combined = `${note.quote}\n${note.response}`;
      const mentions = extractMentionsFromText(combined);
      for (const [key, mention] of mentions.entries()) {
        registerMention(
          filePath,
          key,
          mention,
          note.quote.length > 6 ? note.quote : note.response,
          note.id,
          note.page
        );
      }
    }
  }

  // From open documents text (capped for speed)
  for (const od of openDocs) {
    if (!od.text) continue;
    const sample = od.text.length > 24000 ? od.text.slice(0, 24000) : od.text;
    const mentions = extractMentionsFromText(sample);
    for (const [key, mention] of mentions.entries()) {
      // Only pull code/module/high-signal terms from raw docs
      if (mention.count >= 2 || mention.conceptKind === 'module') {
        registerMention(od.path, key, mention, sample);
      }
    }
  }

  const allAggs = Array.from(conceptMap.values());
  const crossDocConceptCount = allAggs.filter((a) => a.perDoc.size >= 2).length;

  const selectedAggs = allAggs
    .filter((a) => a.perDoc.size >= minDocCount)
    .sort((a, b) => {
      if (b.perDoc.size !== a.perDoc.size) return b.perDoc.size - a.perDoc.size;
      if (b.totalHits !== a.totalHits) return b.totalHits - a.totalHits;
      return a.label.localeCompare(b.label);
    })
    .slice(0, maxConcepts);

  const concepts: GraphConceptNode[] = [];
  const edges: GraphEdge[] = [];
  const usedDocPaths = new Set<string>();

  for (const agg of selectedAggs) {
    const conceptId = `concept:${agg.key}`;
    const docPaths = Array.from(agg.perDoc.keys());
    concepts.push({
      id: conceptId,
      kind: 'concept',
      conceptKind: agg.conceptKind,
      label: agg.label,
      docCount: docPaths.length,
      totalHits: agg.totalHits,
      docPaths,
    });
    for (const [docPath, hit] of agg.perDoc.entries()) {
      usedDocPaths.add(docPath);
      const docNode = ensureDoc(docPath);
      docNode.conceptCount += 1;
      edges.push({
        id: `${docNode.id}->${conceptId}`,
        source: docNode.id,
        target: conceptId,
        weight: hit.weight,
        snippets: hit.snippets,
      });
    }
  }

  const docs = Array.from(docMap.values())
    .filter((d) => usedDocPaths.has(d.path) || d.noteCount > 0)
    .sort((a, b) => b.lastOpened - a.lastOpened);

  return {
    docs,
    concepts,
    edges,
    crossDocConceptCount,
  };
}

export function formatRelativeTime(ts: number): string {
  if (!ts) return '未记录';
  const diff = Date.now() - ts;
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} 天前`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
