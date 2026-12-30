import type { RepoFileSnippet, RepoScanResult, WikiPageData } from '../types';

export type WikiDepth = 'deep' | 'overview';

export interface PlannedWikiStructure {
  title: string;
  summary: string;
  pages: Array<{
    id: string;
    title: string;
    description: string;
    sourceFiles: string[];
  }>;
}

export function buildWikiStructurePrompt(scan: RepoScanResult): string {
  const manifestBlock = scan.manifests
    .map((m) => `### ${m.relPath}\n\`\`\`\n${m.content.slice(0, 1800)}\n\`\`\``)
    .join('\n\n');

  const readmeBlock = scan.readme
    ? `## README 摘要\n${scan.readme.slice(0, 4500)}`
    : '（该仓库没有 README 文件）';

  return `你是一位资深软件架构师，正在为一个代码仓库生成**深度源码精讲型**中文 DeepWiki 目录。

请仔细阅读以下仓库信息，并**只输出一个合法的 JSON 对象**（不要输出额外说明，用 \`\`\`json ... \`\`\` 包裹也可），格式严格如下：
\`\`\`json
{
  "title": "项目中文名或原名",
  "summary": "1-2 句话清晰概括项目定位与核心技术栈",
  "pages": [
    {
      "id": "overview",
      "title": "项目概览与整体架构",
      "description": "本页将精讲哪些核心文件、类/函数与执行链路",
      "sourceFiles": ["src/index.ts", "src/app.ts", "package.json"]
    }
  ]
}
\`\`\`

要求：
1. 生成 **6 到 8 个** 有逻辑递进的中文 Wiki 章节，覆盖：项目架构与入口、核心模块源码精讲（按子系统拆 3～5 页）、关键数据流与状态管理、配置/构建与扩展开发。
2. 每个章节的 \`sourceFiles\` 必须严格从下方真实「文件列表」中挑选 **3～7 个最核心的实现源码文件**（优先选业务实现代码，不要只选 README 或配置文件）。
3. \`id\` 仅使用小写英文字母、数字和连字符（如 \`core-pipeline\`）。

## 仓库名称
${scan.name}（共 ${scan.fileCount} 个文本/代码文件）

## 目录结构
\`\`\`
${scan.treeText.slice(0, 9000)}
\`\`\`

${readmeBlock}

${manifestBlock ? `## 关键配置文件\n${manifestBlock}` : ''}
`;
}

export function parseWikiStructureJson(raw: string, scan: RepoScanResult): PlannedWikiStructure {
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1].trim() : raw.trim();
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('模型未返回有效的 JSON 结构，请重试。');
  }

  const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  const validFiles = new Set(scan.files);

  const rawPages = Array.isArray(parsed.pages) ? parsed.pages : [];
  const pages = rawPages
    .slice(0, 12)
    .map((p: Record<string, unknown>, idx: number) => {
      const idBase = String(p.id || `page-${idx + 1}`)
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const srcList = Array.isArray(p.sourceFiles)
        ? p.sourceFiles
            .map((s) => String(s).replace(/\\/g, '/').replace(/^\.\//, ''))
            .filter((s) => validFiles.has(s))
            .slice(0, 8)
        : [];
      return {
        id: idBase || `page-${idx + 1}`,
        title: String(p.title || `章节 ${idx + 1}`),
        description: String(p.description || ''),
        sourceFiles: srcList,
      };
    });

  if (pages.length === 0) {
    throw new Error('解析出的 Wiki 章节为空，请重试。');
  }

  return {
    title: String(parsed.title || scan.name),
    summary: String(parsed.summary || `${scan.name} 代码库架构与源码精讲文档`),
    pages,
  };
}

export function buildWikiPagePrompt(params: {
  repoTitle: string;
  repoSummary: string;
  treeText: string;
  page: WikiPageData;
  allPages: WikiPageData[];
  snippets: RepoFileSnippet[];
  depth?: WikiDepth;
}): string {
  const {
    repoTitle,
    repoSummary,
    treeText,
    page,
    allPages,
    snippets,
    depth = 'deep',
  } = params;

  const outline = allPages
    .map(
      (p, i) =>
        `${i + 1}. ${p.title}（章节链接：[${p.title}](folio-wiki://${p.id})）${
          p.id === page.id ? ' ←（当前编写）' : ''
        }`
    )
    .join('\n');

  const codeBlock = snippets.length
    ? snippets
        .map(
          (s) =>
            `### 文件：\`${s.relPath}\`（左侧为真实行号）\n\`\`\`\n${s.content}\n\`\`\``
        )
        .join('\n\n')
    : '（未读取到特定源码片段，请基于目录结构准确阐述，不要编造不存在的函数细节）';

  if (depth === 'overview') {
    return `你是一位资深技术文档专家，正在为项目 **${repoTitle}**（${repoSummary}）撰写精炼的中文技术 Wiki 概览页。

## 全站章节目录
${outline}

## 当前章节
- **标题**：${page.title}
- **目标**：${page.description}

## 本页参考源码（带行号）
${codeBlock}

## 撰写要求
1. 直接从 \`# ${page.title}\` 开始输出简体中文 Markdown。
2. 包含 **1 张 Mermaid 图表**（\`flowchart\` 或 \`sequenceDiagram\`，含括号的节点文字用双引号包裹）。
3. 简明扼要概括本模块的架构、职责、核心文件与数据流，并附 1 张关键模块/接口表格。
4. 引用文件时可使用可点击链接格式 \`[文件名 L起始行](folio-src://相对路径#L起始行)\`。`;
  }

  return `你是一位以**源码精讲**著称的资深工程师导师（写作水准对标最顶级的开源源码阅读指南），正在为项目 **${repoTitle}**（${repoSummary}）撰写深度中文 Wiki 章节。

**核心目标**：让读者**不用一边翻代码一边猜**，直接看这一篇文档就能把本模块的核心源码读通、读透！
**严禁只写泛泛的概念概述！每一个核心实现都必须附上真实源码片段 + 配套逐段讲解。**

## 全站章节目录
${outline}

## 当前章节
- **标题**：${page.title}
- **目标**：${page.description}

## 仓库目录树（节选）
\`\`\`
${treeText.slice(0, 4500)}
\`\`\`

## 本页参考的真实源码（左侧为真实行号，摘录代码时请去掉行号前缀并保持原代码准确）
${codeBlock}

## 必须遵循的文档结构与写作要求
直接从 \`# ${page.title}\` 开始输出简体中文 Markdown，严格按以下层次组织：

### 1. 本节定位与核心职责（简短开场）
用 2～4 句话交代本模块解决什么问题、在整条链路里处于什么位置、依赖谁又被谁调用。

### 2. 架构与端到端执行流（Mermaid 图）
画 **1～2 张清晰的 Mermaid 图**（优先 \`sequenceDiagram\` 展示真实函数调用时序，或 \`flowchart TD/LR\` 展示数据流/状态流）。
- 节点文字若含括号、冒号、斜杠，必须用双引号包裹，例如 \`A["主入口 (main.ts)"]\`。
- 图中尽量标注真实的类名、函数名和文件名。

### 3. 核心源码逐段精讲（本章主体，篇幅占比 ≥ 60%！）
按执行顺序或职责，**逐个拆解本页关联源码中最核心的 3～6 个类 / 函数 / 逻辑块**。每一小节必须包含：
- **精确位置标题**：例如 \`#### 3.1 \\\`handleStream\\\` —— 流式解析与状态分发\`，紧跟一行可点击引用：\`源码位置：[path/to/file.ts L12–L58](folio-src://path/to/file.ts#L12)\`
- **真实关键代码片段**：从上方参考源码中摘录真实的核心代码块（**带正确语言标识**，如 \`\`\`typescript / \`\`\`python，去掉左侧行号前缀；若函数很长，摘录最关键的 15～55 行并注明省略位置）。
- **逐段 / 逐行配套讲解**：用清晰的编号列表或紧贴逻辑块的说明，逐段讲清楚：
  1. 这一步**做了什么**（变量、数据结构、状态变化）
  2. **为什么这么写**（设计意图、性能/安全/并发/兼容性考量）
  3. 关键分支、返回值与上游/下游的衔接关系
  4. **边界条件与异常处理**（例如空值、超时、取消、重试、并发冲突、回退路径）

### 4. 关键数据结构 / 接口 / 配置对照表
用 Markdown 表格列出本模块最重要的类型、函数签名、常量、配置项或 IPC/API 接口：
| 名称 | 源码位置 | 类型 / 签名 | 作用与关键细节 |

### 5. 端到端场景走查（Walkthrough）
选 **1 个最典型的真实使用场景**（例如“用户点击某个按钮 → 最终产出结果”），用 \`步骤 1 → 步骤 2 → ...\` 串起实际调用的函数名、关键数据形态变化和最终落盘/返回结果。

### 6. 设计权衡、潜在坑点与阅读建议
列出 2～4 条从真实源码中看出来的工程细节、权衡取舍、容易踩坑的地方或扩展修改入口（精确到文件和函数名）。

## 链接与真实性规范
- 所有源码位置链接必须严格使用格式 \`[相对路径 L起始行-L结束行](folio-src://相对路径#L起始行)\`，这样点击就能在 Folio 阅读器中直接打开对应源码！
- 当正文提到其他章节时，请使用上方给出的跨页 Wiki 链接格式 \`[章节标题](folio-wiki://章节ID)\`，方便读者点击互跳。
- **只允许引用上方参考源码中真实存在的文件、函数、变量和行号**，绝对不要编造代码。若某文件被截断未展示完整，请如实注明。`;
}

export function buildWikiQaPrompt(params: {
  repoTitle: string;
  repoSummary: string;
  treeText: string;
  question: string;
  snippets: RepoFileSnippet[];
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): string {
  const { repoTitle, repoSummary, treeText, question, snippets, history } = params;
  const codeBlock = snippets
    .map((s) => `### \`${s.relPath}\`（左侧为真实行号）\n\`\`\`\n${s.content}\n\`\`\``)
    .join('\n\n');
  const recent = history
    .slice(-4)
    .map((t) => `**${t.role === 'user' ? '用户' : 'AI'}**：${t.content.slice(0, 1400)}`)
    .join('\n\n');

  return `你是项目 **${repoTitle}**（${repoSummary}）的代码库源码精讲专家。请严格依据下面检索到的真实源码片段回答用户问题：
1. **必须给出相关真实代码片段**（去掉左侧行号前缀，标注正确语言）并做**配套逐段解读**，不要只给笼统概述。
2. 引用源码位置时使用可点击链接格式 \`[相对路径 L起始行](folio-src://相对路径#L起始行)\`。
3. 必要时用简短 Mermaid 图展示调用链；如果证据不足请如实说明。

## 仓库目录树（节选）
\`\`\`
${treeText.slice(0, 3500)}
\`\`\`

## 检索到的相关源码（带真实行号）
${codeBlock}

${recent ? `## 此前对话\n${recent}\n` : ''}
## 用户问题
${question}`;
}
