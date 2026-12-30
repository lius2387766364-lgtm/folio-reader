import type { LoadedDocument } from '../types';

export const WELCOME_DOC_PATH = 'folio://welcome-guide.md';

export const WELCOME_MARKDOWN = `---
title: Folio 墨阅 · 快速上手指南
edition: 本地桌面版 v1.0
engine: Antigravity (AGY) · Gemini / 可选 API Key
---

# 欢迎使用 Folio 墨阅

**Folio 墨阅** 是一款专为技术阅读与深度理解设计的本地桌面文档阅读器。你可以直接打开电脑上的 **Markdown、PDF、Word (\`.docx\`)、Jupyter Notebook (\`.ipynb\`)、CSV/TSV、HTML、纯文本以及 30+ 种编程语言源码**，无需部署任何服务器即可长期离线打开与批注。

> **立刻试一下核心功能**：用鼠标选中下面任意一段文字或代码，**点击鼠标右键**（或点击选中后出现的悬浮气泡），即可唤起 **Gemini** 解释概念、逐行解读代码、结合上下文阅读 API 文档、翻译或继续追问。

## 核心工作流

\`\`\`mermaid
flowchart LR
    A[本地打开 MD / PDF / 代码] --> B[鼠标选中任意文字或代码]
    B --> C[右键菜单选择 Gemini 指令]
    C --> D[右侧流式解读与多轮追问]
    D --> E[一键保存为本地文档批注]
\`\`\`

## 示例 1：试着右键解读这段代码

下面是一段经典的异步并发限流池实现，选中它并右键选择 **「逐行解读代码」**：

\`\`\`typescript
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runLane() {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await worker(items[current], current);
    }
  }

  const lanes = Array.from({ length: Math.min(limit, items.length) }, () => runLane());
  await Promise.all(lanes);
  return results;
}
\`\`\`

## 示例 2：试着右键解释技术术语与公式

在现代 Transformer 注意力机制中，Scaled Dot-Product Attention 的核心计算公式为：

$$
\\operatorname{Attention}(Q, K, V) = \\operatorname{softmax}\\!\\left(\\frac{Q K^{\\top}}{\\sqrt{d_k}}\\right) V
$$

之所以要除以 $\\sqrt{d_k}$，是为了在特征维度较大时防止点积方差线性放大，避免 $\\operatorname{softmax}$ 进入梯度极小的饱和区，从而保证反向传播训练稳定。

## 支持的文件格式一览

| 格式类别 | 扩展名 | 渲染特性 |
| --- | --- | --- |
| **Markdown** | \`.md\`, \`.mdx\`, \`.markdown\` | GFM 表格、LaTeX 公式、Mermaid 图表、代码高亮、Frontmatter 元数据、自动目录联动 |
| **PDF 文档** | \`.pdf\` | PDF.js 高清渲染、可选中文本层（支持右键 Gemini）、缩放、跳页、页内搜索、缩略图 |
| **Word 文档** | \`.docx\` | 本地解析为高可读性排版，完整保留标题层级、列表、表格与图片 |
| **Notebook** | \`.ipynb\` | Markdown 单元格、高亮代码单元格与输出预览 |
| **数据与网页** | \`.csv\`, \`.tsv\`, \`.html\` | 表格检索筛选、安全 HTML 阅读视图 |
| **源码与文本** | \`.py\`, \`.ts\`, \`.go\`, \`.rs\`, \`.java\`, \`.c/cpp\` 等 | 行号、语法高亮、一键复制、右键逐行解读 |

## 常用快捷键

- \`Ctrl + O\`：打开本地文件
- \`Ctrl + Shift + O\`：打开文档文件夹（支持目录树与跨文件搜索）
- \`Ctrl + F\`：文档内查找
- \`Ctrl + E\`：对当前选中文字立即调用 Gemini 解释
- \`Ctrl + \\\`：收起 / 展开左侧导航栏
- \`Ctrl + J\`：收起 / 展开右侧 Gemini 解读与批注栏
`;

export function createWelcomeDocument(): LoadedDocument {
  return {
    path: WELCOME_DOC_PATH,
    name: '快速上手指南.md',
    ext: '.md',
    size: WELCOME_MARKDOWN.length,
    mtime: Date.now(),
    isBinary: false,
    text: WELCOME_MARKDOWN,
    isVirtual: true,
  };
}
